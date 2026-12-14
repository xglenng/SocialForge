import { animatedReelOptions, animatedReelLooks } from './web/campaign-refresh.js';
import { createHash } from 'node:crypto';
import { respond } from './campaign-store.mjs';
import { assembleStoryClips, cleanVideoDirection, parseVideoCaptions, readReferenceFrame, readReferenceRequest, recipeImageJpeg, referenceFrame, renderProductReferenceReel } from './reels.mjs';
import { downloadRunwayAsset, runway } from './video-reels.mjs';

export const similarVideoRenderCost = 130;
export const productReferenceRenderCost = 15;

const recipes = [
  {id:'product_ad',name:'Product Ad Reel',description:'Turn a product photo into a short vertical promo.',cost:236,duration:5,reference:true,outputs:1},
  {id:'multi_shot_video',name:'Multi-Shot Reel',description:'Turn one story prompt into a vertical video with multiple scenes.',cost:similarVideoRenderCost,duration:10,reference:false,outputs:1,productReferenceCost:productReferenceRenderCost},
  {id:'product_campaign_image',name:'Product Campaign Image',description:'Create four campaign images from a product photo.',cost:144,reference:true,outputs:4},
  {id:'product_swap',name:'Product Swap',description:'Replace a product in an existing video.',cost:428,duration:10,outputs:1,brief:false,files:[
    {name:'referenceVideo',label:'Original product video (1.8–15 seconds)',type:'video/mp4'},
    {name:'originalProductImage',label:'Original product photo',type:'image/jpeg'},
    {name:'replacementImage',label:'Replacement product photo',type:'image/jpeg'}
  ]},
  {id:'product_ugc',name:'Product UGC',description:'Create a presenter-led vertical product video.',cost:408,duration:10,outputs:1,brief:'optional',files:[
    {name:'characterImage',label:'Creator photo',type:'image/jpeg'},
    {name:'productImage',label:'Product photo',type:'image/jpeg'}
  ]},
  {id:'ad_localization',name:'Ad Localization',description:'Localize an existing ad image.',cost:21,outputs:1,brief:false,language:true,files:[
    {name:'referenceImage',label:'Source ad image',type:'image/jpeg'}
  ]},
  {id:'marketing_stock_image',name:'Marketing Stock Image',description:'Create four high-quality marketing images.',cost:88,outputs:4,files:[
    {name:'referenceImage',label:'Brand logo (optional)',type:'image/jpeg',optional:true}
  ]}
];
const animatedRecipes = Object.values(animatedReelOptions).map((option, index) => ({
  ...option, name:index === 0 ? 'Animated opening shot' : 'Animated reel', outputs:1, animated:true
}));

const uuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const checking = new Map();
function recipeInput(recipe,prompt,image) {
  if (recipe.id === 'product_campaign_image') return {version:'2026-06',prompt,image};
  const direction = recipe.id === 'multi_shot_video'
    ? 'Show the brand’s actual offer in use. When the brief calls for software, show relevant product actions or use supplied screen references. Avoid fabricated UI labels, logos, and claims.'
    : cleanVideoDirection;
  const brief = direction + ' Use clear English for spoken dialogue. ' + prompt;
  const options = {duration:recipe.duration,ratio:'720:1280',audio:true};
  return recipe.id === 'product_ad'
    ? {...options,version:'2026-07',productImages:[image],userConcept:brief}
    : {...options,version:'2026-06',mode:'auto',prompt:brief.slice(0,2500),...(image ? {firstFrame:image} : {})};
}

async function uploadRecipeReference(key, file) {
  if (file.bytes.length <= 3 * 1024 * 1024) {
    return {uri:'data:' + file.type + ';base64,' + file.bytes.toString('base64')};
  }
  const filename = file.type === 'video/mp4' ? 'reference.mp4' : 'reference.jpg';
  const {uploadUrl, fields, runwayUri} = await runway(key,'/uploads',{filename,type:'ephemeral'});
  const url = new URL(uploadUrl);
  if (url.protocol !== 'https:' || url.username || url.password || !runwayUri?.startsWith('runway://')) {
    throw new Error('Runway did not return a valid upload target.');
  }
  const form = new FormData();
  for (const [name,value] of Object.entries(fields)) form.append(name,value);
  form.append('file',new Blob([file.bytes],{type:file.type}),filename);
  const response = await fetch(url,{method:'POST',body:form,redirect:'error',signal:AbortSignal.timeout(45000)});
  if (!response.ok) throw new Error('Runway could not upload the reference.');
  return {uri:runwayUri};
}

async function documentedRecipeInput(recipe, input, key) {
  const fields = await Promise.all(recipe.files.filter(field => Buffer.isBuffer(input.files?.[field.name]?.bytes))
    .map(async ({name}) => [name,await uploadRecipeReference(key,input.files[name])]));
  const assets = Object.fromEntries(fields);
  const base = {version:'2026-06'};
  if (recipe.id === 'product_swap') {
    const {replacementImage,...source} = assets;
    return {...base,...source,newProductImages:[replacementImage],resolution:'720p',duration:recipe.duration,audio:true};
  }
  if (recipe.id === 'product_ugc') {
    const userConcept = input.prompt.trim();
    return {...base,...assets,duration:recipe.duration,ratio:'720:1280',audio:true,...(userConcept ? {userConcept} : {})};
  }
  if (recipe.id === 'ad_localization') return {...base,...assets,targetLanguage:input.targetLanguage.trim()};
  return {...base,...assets,prompt:input.prompt.trim(),quality:'high',outputCount:recipe.outputs};
}

async function checkRecipe(store,key,workspace,recipe,job) {
  if (job.status !== 'running') return;
  if (Date.now() - new Date(job.created_at).getTime() > (job.task ? 23 * 3600000 : 120000)) {
    await store.finishRecipe(workspace,job.id,[],'The generation request expired. Try again.');
    return;
  }
  if (!job.task || !key) return;
  const token = workspace + ':' + job.id;
  if (!checking.has(token)) checking.set(token,(async () => {
    const task = await runway(key,'/tasks/' + job.task);
    if (['FAILED','CANCELED','CANCELLED'].includes(task.status)) {
      await store.finishRecipe(workspace,job.id,[],'Generation could not finish this recipe. Try a different brief or reference.');
      return;
    }
    if (task.status !== 'SUCCEEDED') {
      return { progress:task.status === 'RUNNING' && typeof task.progress === 'number' &&
        task.progress >= 0 && task.progress < 1 ? task.progress : null };
    }
    if (!Array.isArray(task.output) || task.output.length < recipe.outputs) {
      await store.finishRecipe(workspace,job.id,[],'Generation returned fewer assets than expected.');
      return;
    }
    const items = [];
    for (const [index,url] of task.output.slice(0,recipe.outputs).entries()) {
      let bytes = await downloadRunwayAsset(url,recipe.duration ? 24 * 1024 * 1024 : 12 * 1024 * 1024);
      const type = recipe.duration ? 'video/mp4' : 'image/jpeg';
      if (recipe.duration) {
        if (bytes.toString('ascii',4,8) !== 'ftyp') throw new Error('Generation returned an invalid MP4.');
        bytes = await assembleStoryClips([{ bytes }], null, job.overlay, recipe.duration, [recipe.duration], recipe.id === 'product_swap');
      } else {
        bytes = await recipeImageJpeg(bytes);
        if (bytes.length > 8 * 1024 * 1024) throw new Error('The generated image exceeds 8 MB.');
      }
      items.push({bytes,type,name:(job.overlay && !recipe.animated ? 'Similar video ad' : recipe.name) + (recipe.outputs > 1 ? ' · ' + (index + 1) : '') + (recipe.duration ? '.mp4' : '.jpg')});
    }
    if (await store.finishRecipe(workspace,job.id,items,null) === false) {
      return { progress:null, warning:'Recipe finished. Make room in the Media Library to save the results.' };
    }
  })().finally(()=>checking.delete(token)));
  return checking.get(token);
}

export async function handleRunwayRecipes(request,response,url,workspace,store,key,profile) {
  if (!store) return respond(response,503,{error:'Recipe storage is unavailable.'});
  const recipe = [...recipes,...animatedRecipes].find(item => item.id === url.searchParams.get('recipe'));
  if (request.method === 'GET' && !url.searchParams.has('recipe')) {
    const trends = await store.recipeTrends();
    return respond(response,200,{enabled:Boolean(key),recipes:recipes.map(item=>({...item,uses:trends[item.id] ?? 0}))});
  }
  if (!recipe) return respond(response,404,{error:'Choose a creative template.'});
  const requestId = url.searchParams.get('requestId');
  if (requestId !== null && !uuid.test(requestId)) return respond(response,400,{error:'Invalid generation request.'});
  if (request.method === 'POST' && request.headers.origin !== url.origin) return respond(response,403,{error:'Open SocialForge to run a recipe.'});
  if (request.method !== 'GET' && request.method !== 'POST') return respond(response,405,{error:'Method not allowed.'});
  try {
    if (request.method === 'GET') {
      const job = await store.recipeJob(workspace,requestId,recipe.id);
      let warning;
      let progress = null;
      if (job?.status === 'running') {
        try {
          const result = await checkRecipe(store,key,workspace,recipe,job);
          warning = result?.warning;
          progress = result?.progress ?? null;
        }
        catch { warning = 'Still checking generation status. Try again if this persists.'; }
      }
      const current = job?.status === 'running' ? await store.recipeJob(workspace,job.id,recipe.id) : job;
      return respond(response,200,{job:current ? {status:current.status,error:current.error?.replace(/Runway/gi, 'Generation'),outputs:current.outputs,progress} : null,warning});
    }
    let input;
    try { input = await readReferenceRequest(request, recipe.files); }
    catch { return respond(response,400,{error:'Could not read the recipe brief or reference.'}); }
    if (url.searchParams.get('action') === 'caption') {
      if (!recipe.duration || !uuid.test(input?.mediaId ?? '')) return respond(response,400,{error:'Choose a generated recipe video.'});
      const job = await store.recipeJob(workspace,requestId,recipe.id);
      if (!job?.outputs.some(item=>item.id===input.mediaId)) return respond(response,404,{error:'Recipe video not found.'});
      const file = await store.readMedia(workspace,input.mediaId);
      if (!file) return respond(response,404,{error:'Recipe video not found.'});
      let captions;
      try { captions = parseVideoCaptions(input.captions,recipe.duration); }
      catch (error) { return respond(response,400,{error:error.message}); }
      if (!captions.length) return respond(response,200,{item:job.outputs.find(item=>item.id===input.mediaId)});
      const hash = createHash('sha256').update(JSON.stringify([workspace,input.mediaId,captions])).digest('hex');
      const id = [hash.slice(0,8),hash.slice(8,12),hash.slice(12,16),hash.slice(16,20),hash.slice(20,32)].join('-');
      const existing = (await store.listMedia(workspace)).find(item=>item.id===id);
      if (existing) return respond(response,200,{item:existing});
      const bytes = await assembleStoryClips([file],null,{captions},recipe.duration,[recipe.duration],recipe.id === 'product_swap');
      const item = await store.addMedia(workspace,id,{type:'video/mp4',name:recipe.name + ' · Captioned.mp4',bytes});
      return item ? respond(response,201,{item}) : respond(response,409,{error:'Make room in the Media Library for the captioned video.'});
    }
    const productGraphics = recipe.id === 'multi_shot_video' && input?.overlay?.layout === 'product_graphics';
    const cost = productGraphics ? productReferenceRenderCost : recipe.cost;
    if (!key && !productGraphics) return respond(response,503,{error:'Generation is unavailable.'});
    if (!uuid.test(input?.requestId ?? '') || typeof input.prompt !== 'string' ||
        ((recipe.brief ?? true) === true && !input.prompt.trim()) || input.prompt.length > 1500 || input.quotedCost !== cost) {
      return respond(response,400,{error:'Enter a short brief and check the recipe price.'});
    }
    if (recipe.animated && (typeof input.look !== 'string' || !Object.hasOwn(animatedReelLooks,input.look) ||
        !Array.isArray(input.shots) || input.shots.length !== recipe.duration / 5 ||
        input.shots.some(shot => typeof shot !== 'string' || !shot.trim() || shot.length > 320))) {
      return respond(response,400,{error:'Review the storyboard and choose an animation look.'});
    }
    if (recipe.files?.some(field => !field.optional && !Buffer.isBuffer(input.files?.[field.name]?.bytes))) {
      return respond(response,400,{error:'Add the required reference files.'});
    }
    if (recipe.language && (typeof input.targetLanguage !== 'string' ||
        !/^[a-z]{2,3}(?:-[A-Za-z0-9]{2,8}){0,2}$/.test(input.targetLanguage.trim()))) {
      return respond(response,400,{error:'Enter a target language code, such as es or zh-Hant.'});
    }
    if (recipe.brief !== false && /\[(?:the problem|product or service|product|one benefit|relatable problem|subject|audience|channel|location|lighting and mood)\]/i.test(input.prompt)) {
      return respond(response,400,{error:'Replace the bracketed example text with details about your business before generating.'});
    }
    const brandContext = [
      ['Brand',profile?.name,100], ['Offer',profile?.offer,300], ['Audience',profile?.audience,150],
      ['Goal',profile?.goal,120], ['Voice',profile?.voice,100], ['Call to action',profile?.cta,100]
    ].filter(([, value]) => typeof value === 'string' && value.trim())
      .map(([label,value,limit]) => label + ': ' + value.trim().slice(0,limit)).join('\n');
    const brandedPrompt = recipe.brief === false || !brandContext ? input.prompt.trim() :
      [brandContext,'Creative direction: ' + input.prompt.trim()].join('\n\n');
    let image;
    const attachedReference = Buffer.isBuffer(input.reference?.bytes);
    const libraryReference = recipe.animated && input.referenceId != null;
    if (attachedReference && libraryReference) return respond(response,400,{error:'Choose one reference.'});
    if (attachedReference || libraryReference) {
      try {
        const bytes = attachedReference
          ? await referenceFrame(input.reference,true)
          : await readReferenceFrame(store,workspace,input.referenceId,true);
        image = {uri:'data:image/jpeg;base64,' + bytes.toString('base64')};
      } catch (error) { return respond(response,422,{error:error.message}); }
    }
    if (recipe.reference && !image) return respond(response,400,{error:'Add a product photo to use this recipe.'});
    let overlay = null;
    if (recipe.id === 'multi_shot_video' && input.overlay) {
      const clean = (value, limit) => typeof value === 'string' ? value.trim().slice(0, limit) : '';
      const { brand, headline, dashboardTitle, dashboardRows, cta } = input.overlay;
      overlay = { layout: input.overlay.layout === 'upper_dashboard' && clean(dashboardTitle,30)
        ? 'upper_dashboard' : ['presenter_demo', 'interview', 'product_graphics'].includes(input.overlay.layout) ? input.overlay.layout : 'full_frame', brand:clean(brand,28), headline:clean(headline,48), cta:clean(cta,38),
        dashboardTitle:clean(dashboardTitle,30), dashboardRows:Array.isArray(dashboardRows)
          ? dashboardRows.slice(0,3).map(row=>clean(row,24)).filter(Boolean) : [] };
      if (!overlay.headline || !overlay.cta) return respond(response,400,{error:'The video is missing its overlay copy.'});
      try {
        overlay.captions = parseVideoCaptions(input.captions, recipe.duration);
        overlay.neutralCaptions = true;
      } catch (error) {
        return respond(response,400,{error:error.message});
      }
    }
    let animatedShots;
    if (recipe.animated) {
      const profileCta = typeof profile?.cta === 'string' ? profile.cta.trim().replace(/[↗.!?\s]+$/, '') : '';
      const closing = input.shots.length - 1;
      const explicitCta = input.shots.length > 1
        ? input.shots[closing].match(/(?:^|[.!?]\s+|\n)CTA:\s*([^\n]+)/i)?.[1]?.trim().replace(/[↗.!?\s]+$/, '') : '';
      const cta = explicitCta || profileCta;
      const removeCta = text => [explicitCta, profileCta].filter(Boolean).reduce((shot, phrase) =>
        shot.replaceAll(new RegExp(phrase.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '[↗.!?]*', 'gi'), ''), text);
      animatedShots = input.shots.map(shot => removeCta(shot.replace(/(?:^|(?<=[.!?])\s+|\n)CTA:\s*[^\n]*/gi, ''))
        .trim() || 'Continue the visual story and show the customer benefit.');
      if (input.shots.length > 1 && cta) {
        overlay = { captions: [{ start: recipe.duration - 3, end: recipe.duration, text: cta.slice(0, 75) }] };
      }
    }
    let productMedia;
    if (productGraphics) {
      if (!uuid.test(input.productMediaId ?? '')) return respond(response,422,{error:'Choose a real product screenshot or screen recording.'});
      productMedia = await store.readMedia(workspace,input.productMediaId);
      if (!['image/jpeg','video/mp4'].includes(productMedia?.type)) {
        return respond(response,422,{error:'Choose an available product screenshot or screen recording.'});
      }
    }
    const claim = await store.startRecipe(workspace,input.requestId,recipe.id,cost,recipe.outputs,overlay);
    if (claim.error) return respond(response,409,{error:claim.error});
    if (claim.started) {
      try {
        if (productMedia) {
          const bytes = await renderProductReferenceReel(productMedia,overlay,recipe.duration);
          const saved = await store.finishRecipe(workspace,input.requestId,[{bytes,type:'video/mp4',name:'Similar video ad.mp4'}],null);
          if (!saved) throw new Error('Make room in the Media Library for the finished video.');
          return respond(response,202,{});
        }
        const task = recipe.animated
          ? await runway(key,image ? '/image_to_video' : '/text_to_video',{
            model:'kling3.0_standard', ratio:'720:1280', duration:recipe.duration, audio:true,
            ...(image ? {promptImage:image.uri} : {}),
            promptText:(animatedReelLooks[input.look] + (image ? ' Open on the supplied frame, then animate its subject and carry the reference subject into later shots where appropriate.' : '') + ' Generate continuous subject movement within each shot. Include subtle natural sound. Keep the footage free of on-screen lettering, logos, and fabricated interfaces. ' +
              (input.shots.length === 1 ? 'One continuous shot. ' + animatedShots[0] : animatedShots.map((shot,index) =>
                (index * 5) + '–' + ((index + 1) * 5) + ' seconds: ' + shot.trim()).join(' '))).slice(0,1000),
            ...(input.shots.length > 1 ? {providerSettings:{multiPrompt:animatedShots.map(shot=>({
              prompt:(cleanVideoDirection + ' ' + animatedReelLooks[input.look] + ' ' + shot).slice(0,512), duration:5
            }))}} : {})
          })
          : overlay
          ? await runway(key,'/text_to_video',{model:'kling3.0_standard',ratio:'720:1280',duration:recipe.duration,audio:true,
            promptText:('Create original branded footage. Include a quiet instrumental soundtrack. Use unmarked props and backgrounds. Keep camera-facing phone, tablet and computer screens out of frame. Render no text, logos, notifications, app interfaces or graphic overlays. ' +
              (overlay.layout === 'upper_dashboard' ? 'Keep the upper half clear for a separate overlay and keep the subject below it. ' : '') +
              (overlay.layout === 'presenter_demo'
                ? 'One continuous centered, direct-to-camera chest-up shot of an original presenter. Keep space above their head. ' +
                  'Deliver only these two short lines, without ad-libs. Start speaking immediately: "' +
                  overlay.headline.split(/\s+/).slice(0, 7).join(' ') + '." Pause briefly, then say: "' +
                  overlay.cta.split(/\s+/).slice(0, 6).join(' ') + '." Finish speaking by second 8, close your mouth naturally, and hold eye contact through the end. ' +
                  'Match the lighting and energy described here: ' + input.prompt.trim().slice(0,220)
                : overlay.layout === 'interview'
                  ? 'Keep the newly cast interview subject on camera throughout their answer. Follow the described shot size, eyeline, and microphone placement. Use cuts between interview angles or speakers only. Speak naturally about the brand’s offer. Keep phones and screens out of the shot. Shot direction: ' + input.prompt.trim().slice(0,440)
                  : input.prompt.trim())).slice(0,1000)})
          : await runway(key,'/recipes/' + recipe.id,recipe.files
            ? await documentedRecipeInput(recipe,{...input,prompt:brandedPrompt},key)
            : recipeInput(recipe,brandedPrompt,image));
        if (!uuid.test(task.id ?? '')) throw new Error('Generation did not confirm the recipe task.');
        await store.recordRecipeTask(workspace,input.requestId,task.id);
      } catch (error) {
        await store.finishRecipe(workspace,input.requestId,[],error.message);
        const message = error.code === 'RUNWAY_INSUFFICIENT_CREDITS'
          ? error.message + ' SocialForge render credits were released.'
          : 'Generation could not start this recipe. SocialForge credits were released.';
        return respond(response,502,{error:message});
      }
    }
    return respond(response,202,{});
  } catch (error) {
    console.warn('Runway recipe request failed:',error.code ?? error.name);
    return respond(response,502,{error:'Could not complete this recipe request. Try again.'});
  }
}
