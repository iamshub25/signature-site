// Films a site in use: a drawn cursor, eased moves and scrolls, every frame with its own time. The moves below are Curtain's; write your own.
// Run it in an empty scratch folder. It replaces the folder fr/ there. Then:
// cd fr && ffmpeg -f concat -i list.txt -vf fps=30 -c:v libx264 -crf 20 -pix_fmt yuv420p film.mp4
import { execSync } from 'node:child_process'
import { mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { join } from 'node:path'

const load = () => {
  const roots = [process.cwd() + '/x.js']
  try { const g = execSync('npm root -g', { encoding: 'utf8' }).trim(); roots.push(join(g, '@playwright/cli/package.json'), join(g, 'x.js')) } catch { /* no npm on the path */ }
  for (const r of roots) for (const n of ['playwright-core', 'playwright']) { try { return createRequire(r)(n) } catch { /* try the next place */ } }
  throw new Error('playwright-core not found. Run: npm i -g @playwright/cli')
}
const { chromium } = load()
rmSync('fr', { recursive: true, force: true }); mkdirSync('fr'); const b = await chromium.launch({ args: ['--use-angle=d3d11', '--ignore-gpu-blocklist'] }), c = await b.newContext({ viewport: { width: 1600, height: 900 } }), p = await c.newPage(); await p.goto('http://localhost:5195'); await p.waitForTimeout(2600)
await p.evaluate(() => { const d = document.createElement('div'); d.innerHTML = '<svg width="30" height="30" viewBox="0 0 24 24"><path d="M4 2l15 12-7 .8 4 7-3 1.500-3.800-7.200L4 21z" fill="#fff" stroke="#111" stroke-width="1.300"/></svg>'; d.style.cssText = 'position:fixed;left:0;top:0;z-index:9999;pointer-events:none;will-change:transform'; document.body.append(d); addEventListener('pointermove', (e) => { d.style.transform = `translate(${e.clientX - 4}px,${e.clientY - 2}px)` }, true) })
const s = await c.newCDPSession(p), list = []; let n = 0; s.on('Page.screencastFrame', (f) => { const name = `fr/${String(n++).padStart(5, '0')}.jpg`; writeFileSync(name, Buffer.from(f.data, 'base64')); list.push([name, f.metadata.timestamp]); s.send('Page.screencastFrameAck', { sessionId: f.sessionId }).catch(() => {}) })
let X = 1060, Y = 600; const w = (t) => p.waitForTimeout(t), ease = (t) => t < .5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2, to = async (x, y, ms = 600, bend = 0) => { const a = X, d = Y, t0 = Date.now(); for (;;) { const t = Math.min(1, (Date.now() - t0) / ms), e = ease(t); await p.mouse.move(a + (x - a) * e, d + (y - d) * e + Math.sin(t * Math.PI) * bend); if (t === 1) break; await w(12) } X = x; Y = y }
const scroll = (y, ms) => p.evaluate(([y, ms]) => new Promise((ok) => { const a = scrollY, t0 = performance.now(); const f = (n) => { const t = Math.min(1, (n - t0) / ms), e = t < .5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2; scrollTo({ top: a + (y - a) * e, behavior: 'instant' }); t < 1 ? requestAnimationFrame(f) : ok() }; requestAnimationFrame(f) }), [y, ms]), top = (q) => p.evaluate((q) => document.querySelector(q).getBoundingClientRect().top + scrollY, q)
await p.mouse.move(X, Y); await s.send('Page.startScreencast', { format: 'jpeg', quality: 92, everyNthFrame: 1 }); await w(500)
await to(520, 420, 1100, -40); await to(840, 470, 500); await p.mouse.down(); await to(700, 480, 500, 20); await to(860, 470, 350); await to(1330, 520, 900, 40); await p.mouse.up(); await w(2100)
await to(1200, 430, 400); for (const [a, z] of [[1250, 330], [1250, 330], [1200, 420]]) { await to(a, 430, 260); await p.mouse.down(); await to(z, 440, 480); await p.mouse.up(); await w(520) }
await p.getByLabel('Walk along the looks').evaluate(() => { const l = document.querySelector('ol[aria-label="41 looks"]'), e = l.children[14]; l.scrollTo({ left: e.offsetLeft + e.offsetWidth / 2 - l.clientWidth / 2, behavior: 'smooth' }) }); await w(1300); await to(800, 380, 500); await p.mouse.down(); await p.mouse.up(); await w(1500); await p.keyboard.press('Escape'); await w(200)
const y1 = await top('#first-h'); await scroll(y1 - 200, 1300); await to(1000, 300, 400); await to(1400, 420, 900, -60); await to(1130, 640, 800, 60); await to(1150, 450, 500)
const y2 = await top('#pieces'); await scroll(y2 + 20, 1200); const bt = await p.getByRole('button', { name: 'Tell me when it opens' }).first().boundingBox(); if (bt) { await to(bt.x + bt.width / 2, bt.y + bt.height / 2, 700); await w(250); await p.mouse.down(); await p.mouse.up(); await w(1300) }
const y3 = await top('.book'); await scroll(y3 - 90, 1600); await w(1300); const r = await p.locator('.book canvas').boundingBox(), L = r.x + r.width * .09, T = r.y + r.height * .42, u = r.width * .052
const strokes = [[[0, 0], [.35, 1], [.8, 0]], [[1.15, .3], [1.15, 1]], [[1.45, .1], [1.85, 1], [2.35, 0]], [[2.7, .55], [3.2, .5], [3.05, .15], [2.72, .4], [2.8, .95], [3.3, .9]], [[3.8, -.3], [3.72, .95], [4.1, .9]], [[3.5, .2], [4.2, .12]], [[-.1, 1.5], [2, 1.35], [4.5, 1.45]]]
for (const k of strokes) { await to(L + k[0][0] * u, T + k[0][1] * u, 90); await p.mouse.down(); for (const [a, z] of k.slice(1)) await to(L + a * u, T + z * u, 130, 3); await p.mouse.up() } await w(700)
await scroll(1e6, 1700).catch(() => {}); await to(1000, 330, 900); await w(1800); await s.send('Page.stopScreencast'); await b.close()
writeFileSync('fr/list.txt', list.map(([f, t], i) => `file '${f.slice(3)}'\nduration ${Math.max(.004, (list[i + 1]?.[1] ?? t + .3) - t).toFixed(4)}`).join('\n')); console.log(n, 'frames', (list.at(-1)[1] - list[0][1]).toFixed(1), 's')
