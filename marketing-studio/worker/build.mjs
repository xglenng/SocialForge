import { mkdir, readFile, writeFile } from 'node:fs/promises';

const base = new URL('../', import.meta.url);
const entry = await readFile(new URL('worker/index.js', base), 'utf8');
const paths = { '/': 'index.html', '/app.js': 'app.js', '/styles.css': 'styles.css', '/socialforge-icon.svg': 'socialforge-icon.svg', '/account': 'account.html', '/account.js': 'account.js', '/connections': 'connections.html', '/connections.js': 'connections.js' };
const pages = Object.fromEntries(await Promise.all(Object.entries(paths).map(async ([path, file]) => [
  path, await readFile(new URL('web/' + file, base), 'utf8')
])));
await mkdir(new URL('dist/server/', base), { recursive: true });
await writeFile(new URL('dist/server/index.js', base), 'const pages = ' + JSON.stringify(pages) + ';\n' + entry);
