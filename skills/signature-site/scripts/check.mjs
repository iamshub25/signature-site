// Page check for a running site. Read-only: it opens pages, scrolls and measures.
// node check.mjs <base-url> [--routes .,shop,about] [--shots <dir>] [--gpu]
// Needs playwright-core, from the project or from a global @playwright/cli.
import { execSync } from 'node:child_process'
import { existsSync, mkdirSync } from 'node:fs'
import { createRequire } from 'node:module'
import { join } from 'node:path'

const load = () => {
  const roots = [process.cwd() + '/x.js']
  try { const g = execSync('npm root -g', { encoding: 'utf8' }).trim(); roots.push(join(g, '@playwright/cli/package.json'), join(g, 'x.js')) } catch { /* no npm on the path */ }
  for (const r of roots) for (const n of ['playwright-core', 'playwright']) { try { return createRequire(r)(n) } catch { /* try the next place */ } }
  throw new Error('playwright-core not found. Run: npm i -g @playwright/cli')
}
const { chromium } = load()
const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i > 0 ? process.argv[i + 1] : d }
const base = process.argv[2].replace(/\/$/, ''), routes = arg('routes', '.').split(',').map((r) => '/' + r.replace(/^\.?\/*/, '')), shots = arg('shots', '')
if (shots && !existsSync(shots)) mkdirSync(shots, { recursive: true })
if (routes.some((r) => /^\/[A-Z]:/i.test(r))) throw new Error('Git Bash turned a route into a Windows path. Write routes without the leading slash: .,shop,about')
const gpu = process.argv.includes('--gpu') ? ['--use-angle=d3d11', '--ignore-gpu-blocklist'] : []
const b = await chromium.launch({ args: gpu }).catch(() => chromium.launch({ channel: 'chrome' }))
const SIZES = [[1440, 900], [1024, 768], [820, 1180], [390, 844], [320, 640]]
const jobs = routes.flatMap((r) => SIZES.map(([w, h]) => [r, w, h]))
let bad = 0
await Promise.all(Array.from({ length: 4 }, async () => {
  for (let j; (j = jobs.shift());) {
    const [route, w, h] = j, c = await b.newContext({ viewport: { width: w, height: h }, reducedMotion: 'reduce' }), p = await c.newPage(), errs = new Set()
    p.on('pageerror', (e) => errs.add(String(e).slice(0, 160)))
    p.on('console', (m) => m.type() === 'error' && errs.add(m.text().slice(0, 160)))
    p.on('response', (r) => r.status() >= 400 && errs.add(`${r.status()} ${r.url()}`))
    await p.goto(base + route); await p.waitForSelector('h1', { timeout: 10000 }).catch(() => errs.add('no h1 within 10 s'))
    await p.evaluate(async () => { for (let y = 0; y < document.documentElement.scrollHeight; y += 600) { scrollTo(0, y); await new Promise((r) => setTimeout(r, 40)) } scrollTo(0, 0); await Promise.all([...document.images].map((i) => i.complete || new Promise((r) => { i.onload = i.onerror = r; setTimeout(r, 3000) }))) })
    await p.waitForTimeout(600)
    const r = await p.evaluate(() => {
      const W = document.documentElement.clientWidth, seen = (e) => { const q = e.getBoundingClientRect(), s = getComputedStyle(e); return q.width > 1 && q.height > 1 && s.visibility !== 'hidden' ? [q, s] : null }
      const small = [...document.querySelectorAll('a,button,select,input:not([type=radio],[type=checkbox])')].filter((e) => { const v = seen(e); if (!v || /^skip/i.test(e.textContent.trim()) || v[1].display === 'inline' || v[0].bottom + scrollY <= 0) return false; const a = getComputedStyle(e, '::after'); const grown = a.content !== 'none' && a.position === 'absolute' ? parseFloat(a.height) || 0 : 0; return Math.max(v[0].height, grown) < 43.5 }).map((e) => (e.ariaLabel || e.textContent).trim().slice(0, 24))
      // Text that runs past the page edge is hidden by overflow: clip, so scrollWidth alone misses it.
      const cut = [...document.querySelectorAll('h1,h2,h3,p,button,a,td,th,label')].filter((e) => { const v = seen(e); return v && !e.closest('[aria-hidden=true]') && v[0].right > W + 1 && v[0].left < W && ![...(function* (x) { while ((x = x.parentElement)) yield x })(e)].some((x) => /auto|scroll/.test(getComputedStyle(x).overflowX) && x !== document.documentElement && x !== document.body) }).map((e) => e.textContent.trim().slice(0, 30))
      return { sideways: document.documentElement.scrollWidth - W, broken: [...document.images].filter((i) => i.complete && !i.naturalWidth && i.src).map((i) => i.src.split('/').slice(-2).join('/')), h1: [...document.querySelectorAll('h1')].filter(seen).length, small: [...new Set(small)], cut: [...new Set(cut)] }
    })
    const out = []
    if (r.sideways > 0) out.push(`scrolls sideways ${r.sideways}px`)
    if (r.broken.length) out.push(`broken images: ${r.broken.slice(0, 4).join(', ')}`)
    if (r.h1 !== 1) out.push(`${r.h1} visible h1 elements`)
    if (r.cut.length) out.push(`text cut at the edge: ${r.cut.slice(0, 3).join(' | ')}`)
    if (w < 500 && r.small.length) out.push(`under 44px tall: ${r.small.slice(0, 5).join(' | ')}`)
    out.push(...errs)
    if (out.length) { bad++; console.log(`${route} ${w}px\n  ${out.join('\n  ')}`) }
    if (shots) await p.screenshot({ path: join(shots, `${route.replace(/\W+/g, '_') || '_'}${w}.jpg`), type: 'jpeg', quality: 80, fullPage: true })
    await c.close()
  }
}))
console.log(bad ? `${bad} page sizes with findings` : `clean: ${routes.length} routes at ${SIZES.map((s) => s[0]).join(', ')}px`)
// Scroll frame times, alone, motion on. The first run is a cold visit.
for (const run of ['first visit', 'second run']) {
  const p = await b.newPage({ viewport: { width: 1440, height: 900 } }); await p.goto(base + routes[0]); await p.waitForTimeout(3000)
  const t = await p.evaluate(() => new Promise((res) => { const t = []; let l = performance.now(), y = 0; const end = document.documentElement.scrollHeight - innerHeight, step = Math.max(24, end / 400); const f = (n) => { t.push(n - l); l = n; y += step; scrollTo({ top: y, behavior: 'instant' }); if (y < end) requestAnimationFrame(f); else res(t.slice(1).sort((a, b) => a - b)) }; requestAnimationFrame(f) }))
  if (t.length) console.log(`scroll, ${run}: median ${t[t.length >> 1].toFixed(1)} ms, p95 ${t[Math.floor(t.length * .95)].toFixed(1)}, worst ${t.at(-1).toFixed(0)}, over 34 ms: ${t.filter((x) => x > 34).length} of ${t.length}`)
  await p.close()
}
await b.close()
