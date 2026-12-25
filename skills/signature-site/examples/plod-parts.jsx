import { useEffect, useRef, useState } from 'react'
import { useInView } from 'motion/react'
import * as m from 'motion/react-client'
import { MODELS, variant } from '../data/shoes.js'

// How far each layer travels when the shoe comes apart, as a share of the picture height.
const LIFT = { laces: -30, upper: -17, insole: 0, sole: 16, outsole: 29 }
const DRAW = ['outsole', 'sole', 'insole', 'upper', 'laces']

export default function Parts({ model, colour }) {
  const M = MODELS[model]
  const v = variant(model, colour)
  const ref = useRef(null)
  const seen = useInView(ref, { amount: .55 })
  const [open, setOpen] = useState(false)
  const [on, setOn] = useState(null)
  const touched = useRef(false)
  // It opens by itself the first time it is properly on screen. After that the button is in charge.
  useEffect(() => { if (seen && !touched.current) { touched.current = true; setOpen(true) } }, [seen])
  const keys = Object.keys(M.parts)
  return (
    <section ref={ref} className="transition-colors duration-300" style={{ background: v.ground }} aria-labelledby="parts-h">
      <div className="wrap grid items-center gap-x-12 py-14 lg:grid-cols-[1.25fr_1fr] lg:py-20">
        <div className="relative mx-auto my-[9%] aspect-7/5 w-full max-w-4xl">
          {DRAW.filter((k) => M.parts[k]).map((k) => (
            <m.img key={k} src={`${v.dir}/l-${k}.webp`} alt="" width="1400" height="1000" loading="lazy" className="absolute inset-0 size-full" initial={false}
              animate={{ y: open ? `${LIFT[k]}%` : '0%', x: on === k ? '3%' : '0%', opacity: open && on && on !== k ? .28 : 1 }}
              transition={{ y: { type: 'spring', stiffness: 260, damping: 24, delay: open ? Math.abs(LIFT[k]) * .002 : 0 }, x: { type: 'spring', stiffness: 420, damping: 26 }, opacity: { duration: .15 } }} />
          ))}
        </div>
        <div>
          <h2 id="parts-h" className="wide text-[clamp(32px,3.8vw,60px)]">What is in {/^[aeiou]/i.test(M.name) ? 'an' : 'a'} {M.name}</h2>
          <ul className="mt-7" onPointerLeave={() => setOn(null)}>
            {keys.map((k) => (
              <li key={k} className="border-t-2 border-ink/15 last:border-b-2">
                <button type="button" className="w-full py-3.5 text-left transition-[padding] duration-200 aria-pressed:pl-4" aria-pressed={on === k} onPointerEnter={(e) => e.pointerType === 'mouse' && setOn(k)} onFocus={() => setOn(k)} onBlur={() => setOn(null)} onClick={() => { setOpen(true); setOn(k) }}>
                  <span className="block text-lg font-bold">{M.parts[k][0]}</span><span className="block">{M.parts[k][1]}</span>
                </button>
              </li>
            ))}
          </ul>
          <button type="button" className="btn mt-7" onClick={() => { setOpen(!open); setOn(null) }}>{open ? 'Put it back together' : 'Take it apart'}</button>
        </div>
      </div>
    </section>
  )
}
