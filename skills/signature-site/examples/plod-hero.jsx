import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router'
import { animate } from 'motion'
import { MODELS, money, variant } from '../data/shoes.js'
import { carry, still, useHeadGround } from '../lib/motion.js'
import { Letter, letterWidth } from './Wordmark.jsx'

const PICKS = [['amble', 'tomato'], ['saunter', 'butter'], ['trudge', 'spruce'], ['potter', 'sky'], ['amble', 'ink']].map(([m, c]) => variant(m, c))
// Where the shoe can stand, as a share of the stage width, and how much of its weight each letter takes there.
const WIDE = [{ x: .17, w: [1, .35, 0, 0] }, { x: .45, w: [.1, .9, .8, 0] }, { x: .73, w: [0, 0, .8, 1] }]
const NARROW = [{ x: .5, w: [.3, 1, 1, .3] }]

export default function Hero() {
  const [at, setAt] = useState(0)
  const v = PICKS[at]
  const block = useRef(null)
  useHeadGround(v.ground, block)
  const stage = useRef(null), mover = useRef(null), body = useRef(null), shadow = useRef(null), img = useRef(null), letters = useRef([])
  const here = useRef(0), busy = useRef(false), swap = useRef(null)

  const stops = () => (stage.current.clientWidth < 768 ? NARROW : WIDE)
  const px = (i) => { const s = stops(); return s[Math.min(i, s.length - 1)].x * stage.current.clientWidth - mover.current.offsetWidth / 2 }
  const depth = () => letters.current[0].getBoundingClientRect().height

  /** The landing: letters flatten under the weight, and the shoe rides them down and back up. */
  const land = useCallback((i, force = 1) => {
    const s = stops(), w = s[Math.min(i, s.length - 1)].w, h = letters.current[0].parentElement.clientHeight
    const t = { duration: .5, times: [0, .22, .6, 1], ease: 'easeOut' }
    letters.current.forEach((el, k) => { const d = .3 * w[k] * force; if (d) animate(el, { scaleY: [1, 1 - d, 1 + d * .22, 1], scaleX: [1, 1 + d * .1, 1, 1] }, t) })
    animate(mover.current, { y: [0, h * .3 * force, -h * .066 * force, 0] }, t)
    animate(body.current, { scaleY: [1, .9, 1.03, 1], scaleX: [1, 1.05, .99, 1], rotate: 0 }, t)
  }, [])

  const hop = useCallback(async (to, from = px(here.current)) => {
    const x = px(to), dir = Math.sign(x - from) || 1, h = stage.current.clientWidth * .075, d = .36
    here.current = to
    animate(shadow.current, { opacity: [1, .25, 1], scaleX: [1, .7, 1] }, { duration: d })
    animate(mover.current, { x: [from, x] }, { duration: d, ease: [.4, 0, .5, 1] })
    // Heel up, swing through, heel down.
    animate(body.current, { rotate: [0, 15 * dir, -11 * dir, 0] }, { duration: d, times: [0, .3, .78, 1], ease: 'easeInOut' })
    await animate(mover.current, { y: [0, -h, 0] }, { duration: d, ease: ['easeOut', 'easeIn'] })
    land(to)
  }, [land])

  // Walk in from the left, one letter at a time.
  useEffect(() => {
    let off = false
    const last = stops().length - 1
    const rest = () => { here.current = last; animate(mover.current, { x: px(last) }, { duration: 0 }); mover.current.style.visibility = 'visible' }
    const walk = async () => {
      busy.current = true
      animate(mover.current, { x: -mover.current.offsetWidth }, { duration: 0 })
      mover.current.style.visibility = 'visible'
      let from = -mover.current.offsetWidth
      for (let i = 0; i <= last && !off; i++) { await hop(i, from); from = px(i); if (i < last) await new Promise((r) => setTimeout(r, 90)) }
      busy.current = false
    }
    if (still()) rest()
    else (img.current.decode?.() ?? Promise.resolve()).catch(() => {}).then(() => { if (!off) walk() })
    const ro = new ResizeObserver(() => { if (!busy.current) rest() })
    ro.observe(stage.current)
    ro.observe(mover.current)
    return () => { off = true; busy.current = false; ro.disconnect() }
  }, [hop])

  const step = async (i) => {
    const s = stops().length
    const to = s === 1 ? 0 : [0, 1, here.current === 1 ? 2 : 1, 2][i]
    if (busy.current || still()) return
    busy.current = true
    if (to === here.current) { await animate(mover.current, { y: [0, -depth() * .4, 0] }, { duration: .34, ease: ['easeOut', 'easeIn'] }); land(to) } else await hop(to)
    busy.current = false
  }

  /** The old shoe jumps off, the new one drops in and lands. */
  const change = async (i) => {
    if (i === at || busy.current) return
    if (still()) return setAt(i)
    busy.current = true
    const next = new Image()
    next.src = `${PICKS[i].dir}/side.webp`
    const ready = next.decode().catch(() => {})
    const up = -(stage.current.clientHeight + 80)
    animate(shadow.current, { opacity: 0 }, { duration: .2 })
    animate(body.current, { rotate: -16 }, { duration: .24, ease: 'easeIn' })
    await Promise.all([ready, animate(mover.current, { y: [0, depth() * .06, up] }, { duration: .3, times: [0, .25, 1], ease: 'easeIn' })])
    await new Promise((r) => { swap.current = r; setAt(i) })
    animate(shadow.current, { opacity: 1 }, { duration: .26, ease: 'easeIn' })
    animate(body.current, { rotate: [10, 0] }, { duration: .28 })
    await animate(mover.current, { y: [up, 0] }, { duration: .28, ease: 'easeIn' })
    land(here.current, 1.35)
    busy.current = false
  }
  useEffect(() => { swap.current?.(); swap.current = null }, [at])

  return (
    <section ref={block} className="overflow-hidden transition-colors duration-300" style={{ background: v.ground }}>
      <div className="wrap flex min-h-[max(560px,calc(100svh-68px))] flex-col pb-4 md:pb-7">
        <div className="relative z-10 flex flex-wrap items-start justify-between gap-6 pt-5 md:pt-9">
          <div className="max-w-5xl">
            <h1 className="wide text-[clamp(35px,4.9vw,80px)]">Shoes for walking. <span className="md:block">Running can wait.</span></h1>
            <div className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-3">
              <Link to={v.url} viewTransition onClick={() => carry(img.current)} className="btn">Shop {v.name}, {money(v.price)}</Link>
              <Link to="/shoes" viewTransition className="link inline-flex min-h-11 items-center font-semibold">See all shoes</Link>
            </div>
          </div>
          <div className="flex gap-1 rounded-[18px] bg-white/45 p-1 max-md:order-last" role="group" aria-label="Change the shoe">
            {PICKS.map((p, i) => <button key={p.id} type="button" className="swatch" style={{ '--a': p.a, '--b': p.b }} aria-label={`${p.name} in ${p.label}`} aria-pressed={i === at} onClick={() => change(i)}><span /></button>)}
          </div>
        </div>
        <div ref={stage} className="relative mt-auto pt-[56vw] md:pt-[min(16vw,30svh)]">
          <div className="flex h-[30vw] items-end gap-[1.1vw] transition-colors duration-300 md:h-[min(19vw,31svh)]" style={{ color: v.deep }}>
            {[...'PLOD'].map((ch, i) => (
              <button key={ch} type="button" tabIndex={-1} aria-hidden="true" onClick={() => step(i)} style={{ flex: letterWidth(ch) }} className="h-full">
                <Letter ch={ch} ref={(e) => { letters.current[i] = e }} className="size-full origin-bottom" />
              </button>
            ))}
          </div>
          <div ref={mover} style={{ visibility: 'hidden' }} className="pointer-events-none absolute left-0 bottom-[calc(30vw-22.5vw*.7143*4*.235)] w-[90vw] md:bottom-[calc(min(19vw,31svh)-44vw*.7143*.235)] md:w-[44vw]">
            <div className="relative aspect-7/5">
              <div ref={shadow} className="shoe-shadow" />
              <div ref={body} className="absolute inset-0 origin-[50%_76%]"><img ref={img} src={`${v.dir}/side.webp`} alt={`${v.name} in ${v.label}, seen from the side`} width="1680" height="1200" fetchPriority="high" className="size-full" /></div>
            </div>
          </div>
        </div>
      </div>
      <p className="sr-only" aria-live="polite">{v.name} in {v.label}. {MODELS[v.model].line}</p>
    </section>
  )
}
