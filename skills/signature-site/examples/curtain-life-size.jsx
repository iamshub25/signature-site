import { useRef, useState } from 'react'
import { Link } from 'react-router'

// The close-up the label publishes is 1528 px wide and shows the stitched cross 181 px across. The cross is 4 cm. So 1 cm is 45.25 px.
// The picture here is that fabric without its white frame (122 px), carried on by 500 px each way so it fills any screen.
const W = 2284, PHOTO = W / 45.25, CROSS = [(776 - 122 + 500) / W, (587 - 122 + 500) / W], CARD = [8.56, 5.398]

export default function FirstHoodie() {
  const box = useRef(null)
  const [cm, setCm] = useState(() => { try { return +localStorage.getItem('life-size-cm') || 37.8 } catch { return 37.8 } })
  const [fit, setFit] = useState(false)
  const size = (v) => { setCm(v); try { localStorage.setItem('life-size-cm', v) } catch { /* It just will not be remembered. */ } }
  const lamp = (e) => { const r = box.current.getBoundingClientRect(); box.current.style.setProperty('--x', `${e.clientX - r.left}px`); box.current.style.setProperty('--y', `${e.clientY - r.top}px`) }
  const w = PHOTO * cm, photo = { width: w, left: `calc(50% - ${CROSS[0] * w}px)`, top: `calc(50% - ${CROSS[1] * w}px)` }
  return (
    <section className="overflow-hidden bg-black text-lining" aria-labelledby="first-h">
      <div className="grid lg:grid-cols-[minmax(360px,5fr)_7fr]">
        <div className="wrap flex flex-col justify-center py-16 lg:py-28 lg:pr-14">
          <h2 id="first-h" className="show text-[clamp(48px,6.4vw,118px)]">The first hoodie, at its real size</h2>
          <p className="mt-7 max-w-md text-xl leading-relaxed">600 gsm cotton, with a 4 cm cross stitched on the chest.</p>
          <p className="mt-4 max-w-md text-xl leading-relaxed">Move the light over it.</p>
          <div className="mt-8 flex flex-wrap items-center gap-x-7 gap-y-3"><Link to="/p/hoodie" viewTransition className="btn btn-pale">Shop the hoodie</Link><button type="button" className="link min-h-11 font-semibold" aria-expanded={fit} onClick={() => setFit(!fit)}>{fit ? 'It fits, thanks' : 'Is it really life size?'}</button></div>
          {fit && <div className="mt-7 max-w-md border-t border-white/25 pt-6"><p>Screens differ. Hold any bank card against the outline and drag until they match.</p><input type="range" min="24" max="68" step="0.1" value={cm} onChange={(e) => size(+e.target.value)} aria-label="Match the outline to a bank card" className="scrub mt-3 w-full" /></div>}
        </div>
        <div ref={box} onPointerMove={lamp} onPointerDown={lamp} className="relative min-h-[88svh] cursor-crosshair overflow-hidden bg-[#0b0b0c] lg:min-h-svh" style={{ '--x': '50%', '--y': '46%' }} role="img" aria-label="The chest of the hoodie at life size, with its stitched cross">
          <img src="/hoodie-dim.webp" alt="" width="2284" height="2284" decoding="async" className="absolute max-w-none" style={photo} />
          <div className="absolute inset-0" style={{ maskImage: 'radial-gradient(circle clamp(170px, 24vw, 340px) at var(--x) var(--y), #000 10%, transparent)' }}><img src="/hoodie-lit.webp" alt="" width="2284" height="2284" decoding="async" className="absolute max-w-none" style={photo} /></div>
          {fit && <div className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 rounded-[.32cm] border-2 border-plum bg-plum/15" style={{ width: CARD[0] * cm, height: CARD[1] * cm, marginTop: 3 * cm }}><span className="absolute inset-0 grid place-items-center font-semibold">Your card here</span></div>}
        </div>
      </div>
    </section>
  )
}
