import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises';

const base = new URL('../', import.meta.url);
const entry = await readFile(new URL('worker/index.js', base), 'utf8');
const paths = { '/': 'index.html', '/app.js': 'app.js', '/studio-app-text-reel.js': 'app.js', '/campaign-refresh.js': 'campaign-refresh.js', '/caption-hashtags.js': 'caption-hashtags.js', '/styles.css': 'styles.css', '/theme.js': 'theme.js', '/socialforge-icon.svg': 'socialforge-icon.svg', '/ember-tiger.png': 'ember-tiger.png', '/apple-touch-icon.png': 'apple-touch-icon.png', '/account': 'account.html', '/account.js': 'account.js', '/maia-account-avatar.png': 'maia-account-avatar.png', '/auto-posting': 'auto-posting.html', '/auto-posting.js': 'auto-posting.js', '/growth': 'growth.html', '/growth.js': 'growth.js', '/billing': 'billing.html', '/billing.js': 'billing.js', '/admin': 'admin.html', '/admin.js': 'admin.js', '/paid-ads': 'paid-ads.html', '/paid-ads.js': 'paid-ads.js', '/paid-ads-account.js': 'paid-ads.js', '/connections': 'connections.html', '/connections.js': 'connections.js', '/competitor-directory.js': 'competitor-directory.js', '/competitors.js': 'competitors.js', '/competitor-library.js': 'competitors.js', '/competitor-import.js': 'competitors.js', '/competitor-references.js': 'competitors.js', '/competitor-thumbnails.js': 'competitors.js', '/competitor-gallery.js': 'competitors.js', '/competitor-gallery.css': 'styles.css', '/ad-reference.js': 'ad-reference.js', '/reference-preview.js': 'ad-reference.js', '/video-captions.js': 'video-captions.js' };
for (const file of await readdir(new URL('web/idea-previews/', base))) {
  if (/^[a-z-]+\.jpg$/.test(file) || file === 'selfie-reel.mp4') paths['/idea-previews/' + file] = 'idea-previews/' + file;
}
const pages = Object.fromEntries(await Promise.all(Object.entries(paths).map(async ([path, file]) => [
  path, await readFile(new URL('web/' + file, base), /\.(png|jpg|mp4)$/.test(file) ? 'base64' : 'utf8')
])));
const competitorView = await readFile(new URL('web/competitors.html', base), 'utf8');
pages['/recipes'] = pages['/'].replace('<title>SocialForge · Marketing Studio</title>', '<title>Runway recipes · SocialForge</title>');
pages['/competitors'] = pages['/']
  .replace('<title>SocialForge · Marketing Studio</title>', '<title>Competitors · SocialForge</title>')
  .replace('<!-- competitors-view -->', () => competitorView)
  .replace('href="/styles.css?v=storyboard-wide"', 'href="/competitor-gallery.css"')
  .replace('</head>', '<script type="module" src="/competitor-gallery.js?v=related-youtube"></script>\n</head>');
await mkdir(new URL('dist/server/', base), { recursive: true });
await writeFile(new URL('dist/server/index.js', base), 'const pages = ' + JSON.stringify(pages) + ';\n' + entry);
