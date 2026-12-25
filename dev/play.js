// Loaded by hand while testing: drives the real app from the browser console.
window.sleep = (ms) => new Promise((r) => setTimeout(r, ms));
window.key = (c, d) => window.dispatchEvent(new KeyboardEvent(d ? 'keydown' : 'keyup', { code: c, bubbles: true }));
window.btns = () => [...document.querySelectorAll('.overlay button,.shell:not([hidden]) button')].filter((b) => b.offsetParent).map((b) => b.textContent.trim());
window.btn = (t) => { const o = [...document.querySelectorAll('.overlay')].pop(); const b = [...(o ?? document).querySelectorAll('button')].filter((q) => q.offsetParent).find((q) => q.textContent.trim().startsWith(t)); if (!b) throw new Error('no button ' + t + ' in ' + btns().join(' | ')); b.focus(); b.click(); };
window.ready = async (old) => { for (let i = 0; i < 300; i++) { if (app.race && app.race !== old && !app.busy && app.race.phase === 'drive') return; await sleep(80); } throw new Error('no race'); };
window.toEnd = async (dt = 0.1, max = 9000) => { let t = performance.now(); for (let i = 0; i < max && app.race.phase !== 'results'; i++) { app.race.frame(dt); if (performance.now() - t > 150) { await sleep(0); t = performance.now(); } } };
/** Stop test, with real key presses. */
window.stop = async (at) => { const e = app.race.s.players[0], box = app.race.s.def.segment.stopZone; key('KeyW', 1); let b = false; for (let n = 0; n < 1500 && app.race.phase === 'drive'; n++) { if (!b && box[0] - e.progress < at) { b = true; key('KeyW', 0); key('KeyS', 1); } app.race.frame(1 / 60); } key('KeyS', 0); key('KeyW', 0); await toEnd(); return [app.race.s.result, app.race.s.failWhy, e.finishTime]; };
window.auto = async () => { app.race.s.players.forEach((p) => { p.auto = true; if (p.driver) p.driver.skill.pace = 0.985; }); await toEnd(); return [app.race.s.result, app.race.s.failWhy, app.race.s.players[0].finishTime, app.race.s.players[0].position]; };
window.panel = () => document.querySelector('.overlay')?.innerText.replace(/\n+/g, ' | ');
