// Still pictures and frame times of the real renderer, in a private headless Chromium.
// Usage: node scripts/shots.mjs <port> <out dir> [--bench] [--size 1280x720] name="race query" …     e.g. alder="t=alder-park&n=11&cam=chase&at=25&q=high"
// A query that starts with / opens that page as it is (for example /dev/cars.html?n=1).
import { spawn } from 'node:child_process'; import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs'; import { homedir, tmpdir } from 'node:os'; import { join } from 'node:path';
const args = process.argv.slice(2), take = (f, v) => { const i = args.indexOf(f); return i < 0 ? null : args.splice(i, v ? 2 : 1)[v ? 1 : 0]; }, bench = !!take('--bench'), [W, H] = (take('--size', 1) ?? '1280x720').split('x').map(Number), [port, out, ...jobs] = args;
const find = () => { if (process.env.CHROME) return process.env.CHROME; const d = join(homedir(), 'Library/Caches/ms-playwright'); for (const n of existsSync(d) ? readdirSync(d).filter((x) => /^chromium-\d/.test(x)).sort().reverse() : []) for (const a of ['chrome-mac-arm64', 'chrome-mac']) for (const b of ['Google Chrome for Testing', 'Chromium']) { const p = join(d, n, a, b + '.app/Contents/MacOS/' + b); if (existsSync(p)) return p; } return '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'; };
mkdirSync(out, { recursive: true }); const home = mkdtempSync(join(tmpdir(), 'apex-shot-'));
const ch = spawn(find(), ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${home}`, ...(process.env.ANGLE ?? '--use-angle=gl-egl').split(' '), '--enable-gpu', '--ignore-gpu-blocklist', '--hide-scrollbars', '--mute-audio', '--no-first-run', '--disable-gpu-vsync', '--disable-frame-rate-limit', `--window-size=${W},${H}`, 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
const stop = () => { ch.kill(); }; process.on('exit', stop); process.on('SIGTERM', () => process.exit(1));
const ws0 = await new Promise((ok, no) => { let b = ''; ch.stderr.on('data', (d) => { b += d; const m = b.match(/ws:\/\/\S+/); if (m) ok(m[0]); }); ch.on('exit', () => no(new Error('browser did not start: ' + b.slice(-400)))); });
let page; for (let i = 0; i < 80 && !page; i++) { page = (await (await fetch(`http://127.0.0.1:${new URL(ws0).port}/json`)).json()).find((t) => t.type === 'page'); if (!page) await new Promise((r) => setTimeout(r, 100)); }
const ws = new WebSocket(page.webSocketDebuggerUrl); await new Promise((r) => (ws.onopen = r));
let id = 0; const wait = new Map(), errs = []; ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id) { wait.get(m.id)?.(m); wait.delete(m.id); } else if (m.method === 'Runtime.exceptionThrown') errs.push(m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text); else if (m.method === 'Runtime.consoleAPICalled' && ['error', 'warning'].includes(m.params.type)) errs.push(m.params.type + ': ' + m.params.args.map((a) => a.value ?? a.description).join(' ')); };
const send = (method, params = {}) => new Promise((ok) => { wait.set(++id, ok); ws.send(JSON.stringify({ id, method, params })); }), ev = async (expression) => { const m = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true }); if (m.result?.exceptionDetails) errs.push(m.result.exceptionDetails.exception?.description ?? 'error'); return m.result?.result?.value; };
await send('Page.enable'); await send('Runtime.enable'); await send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: 1, mobile: false });
let bad = 0;
for (const j of jobs) {
  const i = j.indexOf('='), name = j.slice(0, i), query = j.slice(i + 1), t0 = Date.now(); errs.length = 0;
  const nav = await send('Page.navigate', { url: `http://127.0.0.1:${port}${query.startsWith('/') ? query : '/dev/race.html?shot&' + query}` }); if (nav.result?.errorText) errs.push(nav.result.errorText);
  let ok = false; while (Date.now() - t0 < 90000 && !errs.some((e) => !e.startsWith('warning'))) { await new Promise((r) => setTimeout(r, 120)); if (await ev(query.startsWith('/') ? 'document.readyState==="complete"&&performance.now()>2500' : 'window.READY===true')) { ok = true; break; } }
  const perf = ok && bench ? await ev('JSON.stringify(window.bench?.())') : ''; if (ok) await ev('window.again?.()');
  const p = await send('Page.captureScreenshot', { format: 'jpeg', quality: 92 }); if (p.result) writeFileSync(join(out, name + '.jpg'), Buffer.from(p.result.data, 'base64'));
  if (!ok) bad++; console.log(name, ok ? 'ok' : 'FAILED', ((Date.now() - t0) / 1000).toFixed(1) + 's', perf ?? '', [...new Set(errs)].slice(0, 3).join(' | '));
}
await send('Browser.close').catch(() => {}); stop(); await new Promise((r) => setTimeout(r, 300)); try { rmSync(home, { recursive: true, force: true }); } catch {} process.exit(bad ? 1 : 0);
