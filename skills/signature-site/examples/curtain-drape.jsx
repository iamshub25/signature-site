import { useEffect, useImperativeHandle, useRef } from 'react'
import { still } from '../lib/store.js'

/** The simulated curtain as a component. It only exists while it is near the screen. */
export default function Drape({ ref, open = 0, print = true, className = '', onReady, onFail, ...look }) {
  const host = useRef(null), cloth = useRef(null), start = useRef({ open, print, look, onReady, onFail })
  const aim = useRef(null)
  // A tap can come before the cloth has loaded. It is remembered and carried out on arrival.
  useImperativeHandle(ref, () => ({ get cloth() { return cloth.current }, draw(to) { aim.current = to; cloth.current?.draw(to) } }), [])
  useEffect(() => {
    let frame = 0, last = 0, gone = false, seen = false, making = false
    const loop = (now) => { frame = requestAnimationFrame(loop); const gap = (now - last) / 1000; last = now; const c = cloth.current; if (!c || !seen) return; if (c.awake) c.pace(gap); c.frame(Math.min(.05, gap)) }
    const make = async () => {
      if (making) return
      making = true
      try { const { Curtain } = await import('../lib/cloth.js'); if (gone) return; const s = start.current, c = new Curtain(host.current, { calm: still(), open: s.open, print: s.print, ...s.look }); c.resize(); c.frame(.016); cloth.current = c; if (aim.current !== null) c.draw(aim.current); s.onReady?.() } catch (e) { console.warn('The curtain could not be hung.', e); start.current.onFail?.() }
    }
    const io = new IntersectionObserver(([e]) => { seen = e.isIntersecting; if (seen) { make(); if (cloth.current) cloth.current.awake = 60 } }, { rootMargin: '20%' }), ro = new ResizeObserver(() => cloth.current?.resize())
    io.observe(host.current); ro.observe(host.current); last = performance.now(); frame = requestAnimationFrame(loop)
    return () => { gone = true; cancelAnimationFrame(frame); io.disconnect(); ro.disconnect(); cloth.current?.dispose(); cloth.current = null }
  }, [])
  return <canvas ref={host} aria-hidden="true" className={className} />
}
