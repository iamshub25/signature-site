import { useCallback, useEffect, useRef, useState } from 'react'
import { LOOKS } from '../lib/data.js'
import { still } from '../lib/store.js'
import Drape from './Drape.jsx'
import LookPanel from './LookPanel.jsx'

export default function Show() {
  const room = useRef(null), stage = useRef(null), drape = useRef(null), line = useRef(null), pull = useRef(null), slid = useRef(0)
  const [open, setOpen] = useState(false), [ready, setReady] = useState(false), [at, setAt] = useState(1), [look, setLook] = useState(null)

  const draw = useCallback((to) => { drape.current?.draw(to ? 1 : 0); setOpen(to) }, [])
  // Scrolling on also opens it, so nobody can miss what is behind.
  useEffect(() => { let done = false; const f = () => { const p = scrollY - room.current.offsetTop; if (!done && p > innerHeight * .10) { done = true; draw(true) } if (p < 4) done = false }; addEventListener('scroll', f, { passive: true }); return () => removeEventListener('scroll', f) }, [draw])

  const step = () => line.current.children[1].offsetLeft - line.current.children[0].offsetLeft
  const go = useCallback((n, smooth = true) => { const l = line.current, e = l.children[Math.min(41, Math.max(1, n)) - 1]; l.scrollTo({ left: e.offsetLeft + e.offsetWidth / 2 - l.clientWidth / 2, behavior: smooth && !still() ? 'smooth' : 'instant' }) }, [])
  // Look 1 starts in the middle, and a turned phone keeps the look it was on.
  const now = useRef(1); useEffect(() => { now.current = at }, [at])
  useEffect(() => { const ro = new ResizeObserver(() => go(now.current, false)); ro.observe(stage.current); return () => ro.disconnect() }, [go])
  const onSlide = () => { const l = line.current; setAt(Math.min(41, Math.max(1, Math.round((l.scrollLeft + l.clientWidth / 2 - l.children[0].offsetLeft - l.children[0].offsetWidth / 2) / step()) + 1))) }

  const down = (e) => {
    if (e.target.closest('button:not([data-look]), a, input') || e.button) return
    const c = drape.current?.cloth
    if (c?.grab(e.clientX, e.clientY)) { pull.current = { cloth: true }; stage.current.setPointerCapture(e.pointerId); return }
    if (open && e.pointerType === 'mouse') { pull.current = { x: e.clientX, left: line.current.scrollLeft, v: 0, last: e.clientX, t: performance.now() }; slid.current = 0 }
  }
  const move = (e) => {
    drape.current?.cloth?.move(e.clientX, e.clientY)
    const p = pull.current; if (!p || p.cloth) return
    const d = e.clientX - p.x; slid.current = Math.max(slid.current, Math.abs(d)); if (slid.current > 5 && !stage.current.hasPointerCapture(e.pointerId)) stage.current.setPointerCapture(e.pointerId)
    line.current.scrollLeft = p.left - d; const n = performance.now(); p.v = p.v * .6 + ((e.clientX - p.last) / Math.max(4, n - p.t)) * .4; p.last = e.clientX; p.t = n
  }
  const up = () => {
    const p = pull.current; pull.current = null; if (!p) return
    if (p.cloth) { const r = drape.current?.cloth?.drop(); if (r !== null && r !== undefined) setOpen(r); return }
    let v = -p.v * 16; if (Math.abs(v) < 1 || still()) return
    const roll = () => { if (pull.current) return; line.current.scrollLeft += v; v *= .94; if (Math.abs(v) > .4) requestAnimationFrame(roll) }; requestAnimationFrame(roll)
  }

  return (
    <section ref={room} id="show" className="relative h-[170svh] bg-carpet" aria-labelledby="show-h">
      <div ref={stage} className={`sticky top-0 h-svh min-h-130 select-none overflow-hidden ${open ? 'cursor-ew-resize' : 'cursor-grab touch-pan-y active:cursor-grabbing'}`} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onPointerLeave={() => drape.current?.cloth?.leave()}>
        <h1 id="show-h" className="sr-only">Brand name. The show.</h1>
        <ol ref={line} onScroll={onSlide} inert={!open} className="no-bar flex h-full overflow-x-auto overscroll-x-contain bg-[#b9a88f] bg-[url(/looks/end.webp)] bg-local bg-[length:auto_100%] px-[max(0px,calc(50vw-36svh))]" aria-label="41 looks">
          {LOOKS.map((l) => (
            <li key={l.n} className="group relative h-full shrink-0 not-first:-ml-[7svh]" style={{ width: '72.6svh', zIndex: l.n, maskImage: l.n < 41 ? 'linear-gradient(90deg, transparent, #000 9.5%)' : 'linear-gradient(90deg, transparent, #000 9.5% 90.5%, transparent)' }}>
              <button type="button" data-look onClick={() => slid.current < 6 && setLook(l.n)} aria-label={`Look ${l.n}${l.pieces.length ? `, ${l.pieces.length} in the shop` : ''}`} className="block size-full cursor-[inherit]">
                <img src={`/looks/${l.n}.webp`} alt="" width="720" height="992" draggable="false" loading={l.n < 5 ? 'eager' : 'lazy'} className="size-full object-cover" />
              </button>
              <p aria-hidden="true" className="pointer-events-none absolute inset-x-0 bottom-[13svh] text-center font-semibold text-white opacity-[.01] group-hover:opacity-100 group-focus-within:opacity-100"><span className="inline-block bg-ink px-4 py-2">Look {l.n}{l.pieces.length ? ', shop it' : ''}</span></p>
            </li>
          ))}
        </ol>
        <Drape ref={drape} onReady={() => setReady(true)} onFail={() => { setReady(true); setOpen(true) }} className="pointer-events-none absolute inset-0 z-50 size-full" />
        {!ready && <div className="absolute inset-0 z-50 bg-linen" />}
        <div className={`absolute inset-x-0 bottom-0 z-60 will-change-[opacity] transition-opacity duration-300 ${open ? 'pointer-events-none opacity-[.01]' : ''}`} inert={open}>
          <div className="wrap max-w-none flex flex-wrap items-end justify-between gap-5 pb-7 md:pb-10"><p className="max-w-xs text-xl font-medium leading-snug">Forty-one looks behind one curtain. Go on, pull it.</p><button type="button" className="btn" onClick={() => draw(true)}>Open the curtain</button></div>
        </div>
        {/* Kept at 1% instead of 0, so it is painted during load. At 0 its first paint froze the opening for a quarter of a second. */}
        <div className={`absolute inset-x-0 bottom-0 z-60 text-white will-change-[opacity] transition-opacity duration-500 ${open ? 'delay-500' : 'pointer-events-none opacity-[.01]'}`} inert={!open}>
          <div className="flex items-center gap-4 px-[11vw] pb-5 md:gap-8 md:pb-7">
            <p className="w-24 shrink-0 font-semibold tabular-nums">Look {at} <span className="text-white/70">/ 41</span></p>
            <input type="range" min="1" max="41" value={at} onChange={(e) => go(+e.target.value, false)} aria-label="Walk along the looks" aria-valuetext={`Look ${at}`} className="scrub min-w-0 flex-1" />
            <button type="button" className="min-h-11 shrink-0 font-semibold underline-offset-5 hover:underline max-sm:hidden" onClick={() => draw(false)}>Close the curtain</button>
          </div>
        </div>
      </div>
      {look && <LookPanel n={look} onClose={() => setLook(null)} onGo={(n) => { setLook(n); go(n) }} />}
    </section>
  )
}
