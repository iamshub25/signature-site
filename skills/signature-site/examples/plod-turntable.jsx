import { useCallback, useEffect, useImperativeHandle, useRef, useState } from 'react'
import { animate } from 'motion'
import { still } from '../lib/motion.js'

const FRAMES = 20
const cache = new Map()
/** Loads the turntable frames for a shoe once, and only when somebody wants to turn it. */
function frames(dir) {
  if (!cache.has(dir)) {
    cache.set(dir, Promise.all(Array.from({ length: FRAMES }, (_, i) => new Promise((res, rej) => {
      const im = new Image()
      im.onload = () => (im.decode ? im.decode().then(() => res(im), () => res(im)) : res(im))
      im.onerror = rej
      im.src = `${dir}/s${String(i).padStart(2, '0')}.webp`
    }))).catch((e) => { cache.delete(dir); throw e }))
  }
  return cache.get(dir)
}
const mod = (n) => ((n % FRAMES) + FRAMES) % FRAMES

/**
 * A shoe you can turn.
 * mode="hover": it follows the pointer across `area` and settles back when the pointer leaves.
 * mode="drag": drag it, or use the arrow keys. It keeps rolling when you let go.
 */
export default function Turntable({ v, mode = 'hover', area, alt = '', eager, className = '', imgRef, big, entrance, ref }) {
  const canvas = useRef(null)
  const shadow = useRef(null)
  const s = useRef({ at: 0, set: null, run: null })
  const [live, setLive] = useState(false)

  const paint = useCallback((at) => {
    const st = s.current
    st.at = at
    if (!st.set || !canvas.current) return
    const f = st.set[Math.round(mod(at)) % FRAMES], c = canvas.current
    if (c.width !== f.naturalWidth) { c.width = f.naturalWidth; c.height = f.naturalHeight }
    const x = c.getContext('2d')
    x.clearRect(0, 0, c.width, c.height)
    x.drawImage(f, 0, 0)
    // Seen end-on, the shoe covers less ground.
    if (shadow.current) shadow.current.style.scale = `${.45 + .55 * Math.abs(Math.cos((at / FRAMES) * 2 * Math.PI))} 1`
  }, [])
  const load = useCallback(async () => {
    try { s.current.set = await frames(v.dir); return true } catch { return false }
  }, [v.dir])
  const settle = useCallback((to, opts) => {
    s.current.run?.stop()
    s.current.run = animate(s.current.at, to, { duration: .5, ease: [.2, .9, .25, 1], ...opts, onUpdate: paint, onComplete: () => { if (mod(to) === 0) { s.current.at = 0; setLive(false) } } })
    return s.current.run
  }, [paint])
  useImperativeHandle(ref, () => ({ home: () => settle(Math.round(s.current.at / FRAMES) * FRAMES, { duration: .25 }) }), [settle])

  useEffect(() => {
    const st = s.current
    return () => { st.run?.stop(); st.set = null; st.at = 0 }
  }, [v.dir])

  // One full turn on arrival, so it is plain that this picture moves.
  useEffect(() => {
    if (!entrance || still()) return
    let off = false
    load().then((ok) => { if (ok && !off) { setLive(true); paint(0); settle(FRAMES, { duration: 1.1, ease: [.3, 0, .15, 1] }) } })
    return () => { off = true }
  }, [entrance, load, paint, settle])

  useEffect(() => {
    if (mode !== 'hover') return
    const el = area?.current
    if (!el || !matchMedia('(hover: hover) and (pointer: fine)').matches) return
    let x0 = 0, from = 0, inside = false
    const enter = async (e) => {
      inside = true; x0 = e.clientX
      if (!(await load()) || !inside) return
      s.current.run?.stop(); from = s.current.at; paint(from); setLive(true)
    }
    const move = (e) => { if (inside && s.current.set) paint(from + ((e.clientX - x0) / el.clientWidth) * FRAMES) }
    const leave = () => { inside = false; if (s.current.set) settle(Math.round(s.current.at / FRAMES) * FRAMES) }
    el.addEventListener('pointerenter', enter); el.addEventListener('pointermove', move); el.addEventListener('pointerleave', leave)
    return () => { el.removeEventListener('pointerenter', enter); el.removeEventListener('pointermove', move); el.removeEventListener('pointerleave', leave) }
  }, [mode, area, load, paint, settle])

  const drag = useRef(null)
  const dragProps = mode !== 'drag' ? {} : {
    tabIndex: 0, role: 'slider', 'aria-label': `Turn the ${v.name}`, 'aria-valuemin': 0, 'aria-valuemax': 360, 'aria-valuenow': 0, 'aria-valuetext': 'Drag, or use the arrow keys',
    onPointerDown: async (e) => {
      const el = e.currentTarget, id = e.pointerId
      drag.current = { x: e.clientX, from: s.current.at, vx: 0, lx: e.clientX, t: performance.now() }
      el.setPointerCapture(id)
      if (await load()) { s.current.run?.stop(); if (drag.current) drag.current.from = s.current.at; paint(s.current.at); setLive(true) }
    },
    onPointerMove: (e) => {
      const d = drag.current
      if (!d) return
      const now = performance.now(), k = FRAMES / (e.currentTarget.clientWidth * .9)
      d.vx = ((e.clientX - d.lx) * k) / Math.max(8, now - d.t); d.lx = e.clientX; d.t = now
      paint(d.from + (e.clientX - d.x) * k)
    },
    onPointerUp: () => {
      const d = drag.current; drag.current = null
      if (d && s.current.set && Math.abs(d.vx) > .004) settle(Math.round(s.current.at + Math.max(-14, Math.min(14, d.vx * 260))), { duration: .7 })
    },
    onPointerCancel: () => { drag.current = null },
    onKeyDown: async (e) => {
      const d = { ArrowRight: 2, ArrowLeft: -2 }[e.key]
      if (!d) return
      e.preventDefault()
      if (await load()) { setLive(true); settle(Math.round(s.current.at) + d, { duration: .2 }) }
    },
  }

  return (
    <div {...dragProps} className={`relative aspect-7/5 ${mode === 'drag' ? 'cursor-grab touch-pan-y select-none active:cursor-grabbing' : ''} ${className}`}>
      <div ref={shadow} className="shoe-shadow" />
      <img ref={imgRef} src={`${v.dir}/${big ? 'side' : 's00'}.webp`} alt={alt} width="770" height="550" draggable="false" loading={eager ? 'eager' : 'lazy'} fetchPriority={eager ? 'high' : undefined} className={`relative size-full ${live ? 'opacity-0' : ''}`} />
      <canvas ref={canvas} aria-hidden="true" className={`pointer-events-none absolute inset-0 size-full ${live ? '' : 'opacity-0'}`} />
    </div>
  )
}
