// The curtain: two sheets of cloth on a rail, simulated point by point. Grab it anywhere.
import { BufferAttribute, BufferGeometry, CanvasTexture, DynamicDrawUsage, Mesh, PerspectiveCamera, Scene, ShaderMaterial, Vector2, WebGLRenderer } from 'three'
import wordmark from './wordmark.json'        // { w, h, d }: the new site's own wordmark as one SVG path (scripts/glyph-outlines.py)

const PLEATS = 9, PER = 10, C = PLEATS * PER + 1, R = 32, N = C * R, FULL = 1.62        // cloth is 1.62 times as wide as the space it covers
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), mix = (a, b, t) => a + (b - a) * t

const VERT = `attribute vec2 rest; attribute float depth; uniform float uWide; varying vec2 vRest; varying vec3 vN, vP; varying float vD;
  void main() { vRest = rest; vN = normalMatrix * normal; vD = depth; vec4 p = modelViewMatrix * vec4(position, 1.); vP = p.xyz; gl_Position = projectionMatrix * p; }`
const FRAG = `uniform sampler2D uPrint; uniform vec3 uLit, uDark, uInk; uniform vec2 uLamp; uniform float uWide, uPrintOn; varying vec2 vRest; varying vec3 vN, vP; varying float vD;
  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
  void main() {
    vec3 n = normalize(vN);
    // Slubs in the yarn: long and thin, down the cloth and across it.
    vec2 q = vRest * vec2(560., 560.); float yarn = noise(vec2(q.x, q.y * .045)) * .55 + noise(vec2(q.x * .05, q.y)) * .45, crease = noise(vRest * vec2(26., 7.)) * .6 + noise(vRest * vec2(60., 19.)) * .4;
    n = normalize(n + vec3((yarn - .5) * .16 + (crease - .5) * .22, (crease - .5) * .12, 0.));
    vec3 lamp = normalize(vec3(-.52 + uLamp.x * .35, .42 + uLamp.y * .2, .74)); float wrap = clamp(dot(n, lamp) * .72 + .28, 0., 1.), side = clamp(dot(n, normalize(vec3(.8, .1, .35))), 0., 1.);
    float fold = smoothstep(-1.05, .85, vD), top = smoothstep(1.12, .35, vP.y + .0), foot = smoothstep(-1.25, -.55, vP.y);
    float light = (wrap * .92 + side * .14) * mix(.30, 1.05, fold) * mix(.62, 1., top) * mix(.72, 1., foot);
    vec3 c = mix(uDark, uLit, clamp(light * 1.26, 0., 1.)); c *= .955 + yarn * .09;
    float ink = texture2D(uPrint, vec2(vRest.x / uWide + .5, vRest.y * .5 + .5)).a * uPrintOn; c = mix(c, uInk * (.55 + light * .9), ink * (.93 - yarn * .10));
    gl_FragColor = vec4(c, 1.);
    #include <colorspace_fragment>
  }`

/** One half. side is -1 for the left sheet, 1 for the right. Units: the screen is 2 high. */
class Sheet {
  constructor(side) {
    this.side = side; this.open = 0; this.aim = 0; this.p = new Float32Array(N * 3); this.o = new Float32Array(N * 3); this.nrm = new Float32Array(N * 3); this.rest = new Float32Array(N * 2); this.depth = new Float32Array(N)
    const idx = new Uint16Array((C - 1) * (R - 1) * 6); let k = 0
    for (let r = 0; r < R - 1; r++) for (let c = 0; c < C - 1; c++) { const a = r * C + c; idx.set([a, a + C, a + 1, a + 1, a + C, a + C + 1], k); k += 6 }
    const g = this.geo = new BufferGeometry(); g.setIndex(new BufferAttribute(idx, 1)); for (const [n, a, s] of [['position', this.p, 3], ['normal', this.nrm, 3], ['depth', this.depth, 1]]) g.setAttribute(n, new BufferAttribute(a, s).setUsage(DynamicDrawUsage)); g.setAttribute('rest', new BufferAttribute(this.rest, 2))
    this.rail = new Float32Array(C * 2)
  }
  /** Where the hooks sit for a given amount of opening. Bunched cloth folds deeper, by exactly as much as its length demands. */
  hooks(open) {
    const half = this.half, w = mix(half * 1.085, half * .17 + .02, open), cloth = half * FULL, wave = w / PLEATS, long = cloth / PLEATS, amp = Math.sqrt(Math.max(0, (long / 4) ** 2 - (wave / 4) ** 2)) * mix(.92, .62, open)
    this.amp = Math.max(amp, .01)
    for (let c = 0; c < C; c++) { // No two folds are the same width or depth.
      const u = c / (C - 1), e = u * (1 - u) * 4, warp = u + e * (.016 * Math.sin(u * 17 + this.side * 2) + .010 * Math.sin(u * 41 + 1)); this.rail[c * 2] = this.side * (half * 1.05 - warp * w); this.rail[c * 2 + 1] = Math.sin(u * PLEATS * Math.PI * 2 + (this.side < 0 ? .6 : 2.1) + .9 * Math.sin(u * 11 + this.side)) * amp * (.80 + .30 * Math.sin(u * 19 + this.side * 3)) }
  }
  lay(half, top, bottom) {
    Object.assign(this, { half, top, bottom }); this.dx = half * FULL / (C - 1); this.dy = (top - bottom) / (R - 1); this.hooks(this.open)
    for (let r = 0; r < R; r++) for (let c = 0; c < C; c++) { const i = r * C + c, j = i * 3; this.p[j] = this.o[j] = this.rail[c * 2]; this.p[j + 1] = this.o[j + 1] = top - r * this.dy; this.p[j + 2] = this.o[j + 2] = this.rail[c * 2 + 1] * (1 + r / R * .25) }
    // The print is laid on flat, so it can be read across the folds.
    const was = this.open; this.hooks(0); for (let r = 0; r < R; r++) for (let c = 0; c < C; c++) { const i = r * C + c; this.rest[i * 2] = this.rail[c * 2]; this.rest[i * 2 + 1] = top - r * this.dy } this.hooks(was); this.geo.attributes.rest.needsUpdate = true
  }
  step(dt, time, hand) {
    const { p, o, rail, dx, dy, side } = this, h = dt * dt; this.hooks(this.open)
    for (let r = 1; r < R; r++) {
      const v = r / (R - 1), hold = (.085 * (1 - v) ** 2 + .010) * Math.min(1, dt * 60), drag = .972
      for (let c = 0; c < C; c++) {
        const i = (r * C + c) * 3, x = p[i], y = p[i + 1], z = p[i + 2]
        const air = Math.sin(time * .9 + c * .11 + r * .16) * Math.sin(time * .37 + c * .03) * .10 * v
        let vx = (x - o[i]) * drag, vy = (y - o[i + 1]) * drag, vz = (z - o[i + 2]) * drag
        if (hand.near) { const ax = x - hand.x, ay = y - hand.y, q = ax * ax + ay * ay, f = Math.exp(-q * 26) * hand.push; vx += hand.vx * f * .10; vy += hand.vy * f * .03; vz -= f * .0042 * Math.min(1, Math.abs(hand.vx) + Math.abs(hand.vy)) }
        o[i] = x; o[i + 1] = y; o[i + 2] = z
        p[i] = x + vx + (rail[c * 2] - x) * hold; p[i + 1] = y + vy - 5.2 * h; p[i + 2] = z + vz + air * h * 6 + (rail[c * 2 + 1] * (1 + v * .3) - z) * hold * 1.5
      }
    }
    if (hand.grab && hand.sheet === this) this.pull(hand, .55)
    for (let k = 0; k < 5; k++) {
      for (let c = 0; c < C; c++) { p[c * 3] = rail[c * 2]; p[c * 3 + 1] = this.top; p[c * 3 + 2] = rail[c * 2 + 1] }
      for (let r = 0; r < R; r++) for (let c = 0; c < C; c++) { const a = (r * C + c) * 3; if (r < R - 1) this.tie(a, a + C * 3, dy, r === 0); if (c < C - 1 && r > 0) this.tie(a, a + 3, dx, false) }
    }
    if (hand.grab && hand.sheet === this) this.pull(hand, .5)
    // Woven cloth resists shear: threads side by side cannot slip up and down past each other.
    for (let r = 1; r < R; r++) { let was = p[r * C * 3 + 1]; for (let c = 1; c < C - 1; c++) { const j = (r * C + c) * 3 + 1, y = p[j], d = ((was + p[j + 3]) / 2 - y) * .62; was = y; p[j] += d; o[j] += d } }
    const low = this.bottom - .12; for (let i = (R - 5) * C * 3; i < N * 3; i += 3) if (p[i + 1] < low) p[i + 1] = low
    if (side) this.shade()
  }
  tie(a, b, len, fixed) {
    const p = this.p, x = p[b] - p[a], y = p[b + 1] - p[a + 1], z = p[b + 2] - p[a + 2], d = Math.sqrt(x * x + y * y + z * z) + 1e-9, k = (d - len) / d * (fixed ? .96 : .48)
    if (!fixed) { p[a] += x * k; p[a + 1] += y * k; p[a + 2] += z * k } p[b] -= x * k; p[b + 1] -= y * k; p[b + 2] -= z * k
  }
  pull(hand, k) { const p = this.p; for (const [i, w, ox, oy] of hand.hold) { const j = i * 3; p[j] += (hand.x + ox - p[j]) * w * k; p[j + 1] += (hand.y + oy - p[j + 1]) * w * k; p[j + 2] += (.16 - p[j + 2]) * w * k * .5 } }
  grab(x, y) { const p = this.p; let best = 9, at = 0; for (let i = C; i < N; i++) { const q = (p[i * 3] - x) ** 2 + (p[i * 3 + 1] - y) ** 2 - p[i * 3 + 2] * .02; if (q < best) { best = q; at = i } } this.near = best; if (best > .05) return null; const X = p[at * 3], Y = p[at * 3 + 1], hold = []; for (let i = C; i < N; i++) { const ox = p[i * 3] - X, oy = p[i * 3 + 1] - Y, w = Math.exp(-(ox * ox + oy * oy) * 60); if (w > .06) hold.push([i, w, ox * .55, oy * .8]) } return hold }
  shade() {
    const { p, nrm, depth } = this, inv = 1 / this.amp
    for (let r = 0; r < R; r++) for (let c = 0; c < C; c++) {
      const i = r * C + c, l = (c ? i - 1 : i) * 3, q = (c < C - 1 ? i + 1 : i) * 3, u = (r ? i - C : i) * 3, d = (r < R - 1 ? i + C : i) * 3, ax = p[q] - p[l], ay = p[q + 1] - p[l + 1], az = p[q + 2] - p[l + 2], bx = p[u] - p[d], by = p[u + 1] - p[d + 1], bz = p[u + 2] - p[d + 2]
      let x = ay * bz - az * by, y = az * bx - ax * bz, z = ax * by - ay * bx; const m = 1 / (Math.sqrt(x * x + y * y + z * z) + 1e-9); if (z < 0) { x = -x; y = -y; z = -z } nrm[i * 3] = x * m; nrm[i * 3 + 1] = y * m; nrm[i * 3 + 2] = z * m; depth[i] = p[i * 3 + 2] * inv
    }
    for (const k of ['position', 'normal', 'depth']) this.geo.attributes[k].needsUpdate = true
  }
}

export class Curtain {
  constructor(host, { calm = false, open = 0, print = true, lit = '#dccbb0', dark = '#3c2f2a', ink = '#17120f' } = {}) {
    this.host = host; this.calm = calm; const g = this.gl = new WebGLRenderer({ canvas: host, antialias: true, alpha: true, powerPreference: 'high-performance' }); g.setClearColor(0, 0)
    this.scene = new Scene(); this.cam = new PerspectiveCamera(24, 1, .1, 20); this.cam.position.z = 1 / Math.tan(12 * Math.PI / 180); this.time = 0; this.hand = { x: 0, y: 0, vx: 0, vy: 0, push: 0, near: false, grab: false, hold: [] }
    this.page = document.createElement('canvas'); this.print = new CanvasTexture(this.page); this.print.anisotropy = 8
    const col = (h) => { const c = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255); return { value: c.map((v) => (v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4)) } }
    this.u = { uPrint: { value: this.print }, uLit: col(lit), uDark: col(dark), uInk: col(ink), uLamp: { value: new Vector2() }, uWide: { value: 2 }, uPrintOn: { value: print ? 1 : 0 } }
    this.sheets = [new Sheet(-1), new Sheet(1)]; this.sheets.forEach((s) => { s.open = s.aim = open; const m = new Mesh(s.geo, new ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms: this.u, side: 2 })); m.frustumCulled = false; this.scene.add(m) })
    this.acc = 0; this.awake = 99
  }
  resize() {
    const w = this.host.clientWidth, h = this.host.clientHeight; if (!w || !h || (w === this.w && h === this.h)) return
    const top = Math.min(devicePixelRatio, 1.6); this.sharp = Math.min(this.sharp ?? top, top); Object.assign(this, { w, h, top }); this.gl.setPixelRatio(this.sharp); this.gl.setSize(w, h, false); const a = w / h; this.cam.aspect = a; this.cam.updateProjectionMatrix(); this.u.uWide.value = 2 * a
    this.sheets.forEach((s) => s.lay(a * 1.02, 1.07, -1.05)); this.letter(); for (let i = 0; i < 40; i++) this.sheets.forEach((s) => s.step(1 / 60, 0, this.hand)); this.awake = 99
  }
  /** The name, across the whole width of the cloth. */
  letter() {
    const { w, h } = this, k = Math.min(2, 2400 / w), c = this.page, x = c.getContext('2d'); c.width = w * k; c.height = h * k; x.scale(k, k); const slim = w < 700, s = (slim ? w * .90 : w * .90) / wordmark.w, tall = slim ? 1.9 : Math.min(2.15, h * .5 / (wordmark.h * s))
    x.translate(w / 2 - wordmark.w * s / 2, h * (slim ? .40 : .46) - wordmark.h * s * tall / 2); x.scale(s, s * tall); x.fillStyle = '#000'; x.fill(new Path2D(wordmark.d), 'evenodd'); this.print.dispose(); this.print.needsUpdate = true
  }
  at(cx, cy) { const r = this.host.getBoundingClientRect(); return [((cx - r.left) / r.width * 2 - 1) * this.w / this.h, 1 - (cy - r.top) / r.height * 2] }
  move(cx, cy) { const [x, y] = this.at(cx, cy), h = this.hand; if (h.near) { h.vx = clamp((x - h.x) * 9, -1.4, 1.4); h.vy = clamp((y - h.y) * 9, -1.4, 1.4); h.push = 1 } h.x = x; h.y = y; h.near = true; this.awake = 90; if (h.grab) { const s = h.sheet, d = (x - h.from) * s.side / (this.w / this.h * .75); s.aim = clamp(h.was + d); h.far = Math.max(h.far, Math.abs(x - h.from)) } }
  leave() { this.hand.near = false }
  /** Take hold of whichever sheet is under the pointer. A gust can push one sheet across the middle, so its side does not matter. */
  grab(cx, cy) {
    const [x, y] = this.at(cx, cy), h = this.hand, [got] = this.sheets.map((s) => ({ s, hold: s.grab(x, y), near: s.near })).filter((g) => g.hold).sort((a, b) => a.near - b.near); if (!got) return false
    Object.assign(h, { grab: true, sheet: got.s, hold: got.hold, from: x, was: got.s.aim, far: 0, x, y, near: true }); this.awake = 90; return true
  }
  /** Let go. A firm pull either way opens it; an open sheet closes when it is drawn back in. Returns whether the curtain ends up open. */
  drop() { const h = this.hand; if (!h.grab) return null; h.grab = false; const go = h.was > .5 ? h.sheet.aim > .72 : h.far > .3; this.draw(go ? 1 : 0); return go }
  draw(to) {
    this.sheets.forEach((s) => { s.aim = to }); this.awake = 240; if (!this.calm || !this.w) return
    // Reduced motion: hang it in its new place, already settled.
    this.sheets.forEach((s) => { s.open = to; s.lay(s.half, s.top, s.bottom); for (let i = 0; i < 40; i++) s.step(1 / 60, 0, this.hand) })
  }
  get opened() { return (this.sheets[0].open + this.sheets[1].open) / 2 }
  frame(dt) {
    this.time += dt; const moving = this.sheets.some((s) => Math.abs(s.open - s.aim) > .0008); if (moving) this.awake = 150; if (!this.awake) return; this.awake--
    this.sheets.forEach((s, i) => { const d = s.aim - s.open; if (this.calm) s.open = s.aim; else { s.pace = (s.pace ?? 0) + (d * 14 - (s.pace ?? 0) * 6.6) * dt * (i ? 1.06 : 1); s.open = clamp(s.open + s.pace * dt, 0, 1.02) } })
    this.acc = Math.min(.05, this.acc + dt); let n = 0; while (this.acc >= 1 / 60 && n++ < 2) { this.acc -= 1 / 60; this.sheets.forEach((s) => s.step(1 / 60, this.calm ? 0 : this.time, this.hand)); this.hand.push *= .86; this.hand.vx *= .86; this.hand.vy *= .86 }
    const l = this.u.uLamp.value; l.x += ((this.hand.near ? this.hand.x / 2 : 0) - l.x) * .06; l.y += ((this.hand.near ? this.hand.y / 2 : 0) - l.y) * .06; this.gl.render(this.scene, this.cam)
  }
  pace(gap) { if (gap > .2) { this.gaps = []; return } const g = (this.gaps ??= []); g.push(gap); if (g.length < 24) return; const mid = g.sort((a, b) => a - b)[14] * 1000; this.gaps = []; if (mid > 19 && this.sharp > .65) { this.sharp = Math.max(.65, this.sharp * .85); this.gl.setPixelRatio(this.sharp); this.gl.setSize(this.w, this.h, false) } }
  dispose() { this.sheets.forEach((s) => s.geo.dispose()); this.print.dispose(); this.gl.dispose() }
}
