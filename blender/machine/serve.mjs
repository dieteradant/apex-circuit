// node serve.mjs <dir> <port> : plain local file server
import { createReadStream, statSync } from 'node:fs'; import { createServer } from 'node:http'; import { extname, join, normalize } from 'node:path';
const [dir, port] = process.argv.slice(2), type = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.json': 'application/json', '.svg': 'image/svg+xml' };
createServer((q, r) => { let f = join(dir, normalize(decodeURIComponent(new URL(q.url, 'http://x').pathname))); if (f.endsWith('/')) f += 'index.html'; try { if (!statSync(f).isFile()) throw 0; r.writeHead(200, { 'content-type': type[extname(f)] ?? 'application/octet-stream' }); createReadStream(f).pipe(r); } catch { r.writeHead(404); r.end(); } }).listen(+port, '127.0.0.1');
