// Captures reference sites: the first screen, then the page while it scrolls, so motion can be judged as well as looks.
// node research.mjs <out-dir> [--slow] site1.com site2.com ...
// --slow: for heavy 3D sites. Two at a time, 14 s to get past the loading screen. Makes one contact strip per site, plus index.txt.
// Sites that refuse automated browsers are listed and skipped. Never work around a block.
import { execSync } from 'node:child_process'
import { mkdirSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { join } from 'node:path'

const load = () => {
  const roots = [process.cwd() + '/x.js']
  try { const g = execSync('npm root -g', { encoding: 'utf8' }).trim(); roots.push(join(g, '@playwright/cli/package.json'), join(g, 'x.js')) } catch { /* no npm on the path */ }
  for (const r of roots) for (const n of ['playwright-core', 'playwright']) { try { return createRequire(r)(n) } catch { /* try the next place */ } }
  throw new Error('playwright-core not found. Run: npm i -g @playwright/cli')
}
const { chromium } = load()
const slow = process.argv.includes('--slow'), [out, ...sites] = process.argv.slice(2).filter((a) => a !== '--slow')
if (!out || !sites.length) throw new Error('usage: node research.mjs <out-dir> <site> [site ...]')
mkdirSync(out, { recursive: true })
const b = await chromium.launch({ args: process.platform === 'win32' ? ['--use-angle=d3d11', '--ignore-gpu-blocklist'] : ['--ignore-gpu-blocklist'] }).catch(() => chromium.launch({ channel: 'chrome' })), q = [...new Set(sites)], ok = [], no = []
const within = (p, ms) => Promise.race([p, new Promise((_, r) => setTimeout(() => r(new Error('too slow')), ms))])
async function one(site) {
  const c = await b.newContext({ viewport: { width: 1280, height: 800 } }), p = await c.newPage(), shots = []
  try {
    await within((async () => {
      const r = await p.goto(/^https?:/.test(site) ? site : 'https://' + site, { waitUntil: 'domcontentloaded', timeout: 12000 })
      await p.waitForTimeout(slow ? 14000 : 4000); await p.keyboard.press('Escape')
      const text = (await p.title() + ' ' + await p.evaluate(() => (document.body?.innerText ?? '').slice(0, 600)))
      if (r.status() >= 400 || /access denied|just a moment|security verification|you have been blocked|are a human|not a bot/i.test(text)) throw new Error('blocked')
      const snap = async () => shots.push((await p.screenshot({ type: 'jpeg', quality: 70, timeout: 6000 })).toString('base64'))
      await snap()
      for (let i = 0; i < 5; i++) { for (let k = 0; k < 4; k++) { await p.mouse.wheel(0, 260); await p.waitForTimeout(70) } if (slow) await p.waitForTimeout(900); await snap() }
    })(), slow ? 60000 : 34000)
    ok.push(site)
  } catch (e) { no.push(`${site} (${e.message.split('\n')[0].slice(0, 40)})`) }
  if (shots.length) {
    const s = await c.newPage(); await s.setViewportSize({ width: 1536, height: 640 })
    await s.setContent(`<body style="margin:0;background:#f0f;display:grid;grid-template-columns:repeat(3,1fr);gap:4px">${shots.map((x) => `<img style="width:100%;display:block" src="data:image/jpeg;base64,${x}">`).join('')}`)
    await s.screenshot({ path: join(out, site.replace(/^https?:\/\//, '').replace(/\W+/g, '-') + '.jpg'), type: 'jpeg', quality: 80 }).catch(() => {})
  }
  await c.close().catch(() => {})
}
await Promise.all(Array.from({ length: slow ? 2 : 5 }, async () => { for (let s; (s = q.shift());) await one(s) }))
await b.close()
const report = `loaded ${ok.length} of ${ok.length + no.length}\n${ok.join('\n')}\n\nnot seen\n${no.join('\n')}\n`
writeFileSync(join(out, 'index.txt'), report); console.log(report + '\nLook at every strip: a loading screen, a cookie wall or a country pop-up is not a site you have seen.')
