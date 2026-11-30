const tagPattern = /(^|\s)#([\p{L}\p{N}_]+)/gu;
const urlPattern = /https?:\/\/\S+/gi;
const stopWords = new Set(('about across after along also and are been before being best both business can could every for from get getting good have help how into just learn made make making more most much need next offer offers only our out over ready same service services should some take than that the their them there these they this through time too under use using very want was way well were what when where which who will with work would you your').split(' '));
const studio = {
  name: 'Embellished Studios',
  offer: 'Tattoo and piercing studio',
  audience: 'St George Utah tattoo and piercing clients'
};

function asTag(words) {
  return words.map(word => word[0].toLocaleUpperCase('en-US') + word.slice(1)).join('').slice(0, 50);
}

function phrases(text) {
  const words = (text ?? '').replace(urlPattern, ' ').toLocaleLowerCase('en-US').match(/[\p{L}\p{N}]+/gu) ?? [];
  const useful = word => word && word.length > 2 && /\p{L}/u.test(word) && !stopWords.has(word);
  return {
    pairs: words.flatMap((word, index) => useful(word) && useful(words[index + 1]) && word !== words[index + 1]
      ? [asTag([word, words[index + 1]])] : []),
    singles: words.filter(useful).map(word => asTag([word]))
  };
}

export function instagramCaption(copy, title, profile = studio) {
  profile ??= studio;
  const tags = [];
  const seen = new Set();
  function add(tag) {
    if (!tag || tags.length === 5 || !/\p{L}/u.test(tag)) return;
    const key = tag.normalize('NFKC').toLocaleLowerCase('en-US');
    if (!seen.has(key)) {
      seen.add(key);
      tags.push('#' + tag);
    }
  }

  const body = copy.replace(tagPattern, (_, space, tag) => {
    add(tag);
    return space;
  }).split('\n').map(line => line.trimEnd()).join('\n').replace(/\n{3,}/g, '\n\n').trim();
  const post = phrases(title);
  const offer = phrases(profile.offer);
  const audience = phrases(profile.audience);
  const context = phrases(body);
  const brand = asTag(profile.name?.match(/[\p{L}\p{N}]+/gu) ?? []);
  for (const tag of [
    post.pairs[0], offer.pairs[0], audience.pairs[0], brand, context.pairs[0],
    ...post.pairs, ...offer.pairs, ...audience.pairs, ...context.pairs,
    ...post.singles, ...offer.singles, ...audience.singles, ...context.singles,
    ...['News', 'Updates', 'Community', 'Inspiration'].map(suffix => brand ? brand + suffix : null)
  ]) add(tag);
  return [body, tags.join(' ')].filter(Boolean).join('\n\n');
}
