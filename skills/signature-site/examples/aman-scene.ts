/* One sheet of paper and one pen in a transparent scene laid over the page.
   Poses are plain numbers set by the stage; every value here eases toward them, so any scroll can interrupt any move. */
import {
  AmbientLight, CanvasTexture, Color, CylinderGeometry, DirectionalLight, DoubleSide, Group, LatheGeometry, LinearFilter, LinearMipmapLinearFilter,
  Mesh, MeshStandardMaterial, NoColorSpace, PerspectiveCamera, PlaneGeometry, Scene, ShaderMaterial, SRGBColorSpace, Vector2, WebGLRenderer,
} from 'three';
import type { Copy } from '../copy';
import { ASPECT, T, canvas, drawInk, drawPrint, drawStamp, type Run } from './draw';

/* x and y: the slip's centre in screens from the middle. h: its height in screens. */
export interface Pose { x: number; y: number; h: number; rx: number; ry: number; rz: number; bend: number; dir: number; curl: number }

const BEND = /* glsl */ `
  uniform float uBend, uDir, uCurl, uTime, uFlutter;
  vec3 sheet(vec2 p) {
    vec2 d = vec2(cos(uDir), sin(uDir));
    float s = dot(p, d), k = abs(uBend) < .001 ? .001 : uBend;
    float z = (1. - cos(s * k)) / k;
    p += d * (sin(s * k) / k - s);
    z += uFlutter * sin(p.y * 5. + p.x * 3. + uTime * 1.4) * .011;
    float c = max(0., p.x - p.y - .85 + uCurl);
    z += c * c * 4.2;
    p -= vec2(.7, -.7) * c * c * 1.6;
    return vec3(p, z);
  }`;
const VERTEX = /* glsl */ `
  ${BEND}
  varying vec2 vUv; varying vec3 vN;
  void main() {
    vUv = uv;
    vec2 p = position.xy; float e = .004;
    vec3 a = sheet(p), n = cross(sheet(p + vec2(e, 0.)) - a, sheet(p + vec2(0., e)) - a);
    vN = normalize(normalMatrix * n);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(a, 1.);
  }`;
const FRAGMENT = /* glsl */ `
  uniform sampler2D uPrint, uInk, uStampMap;
  uniform float uClock, uStamp; uniform vec3 uBiro, uPen, uRed;
  varying vec2 vUv; varying vec3 vN;
  void main() {
    vec4 sheet = texture2D(uPrint, vUv);
    if (sheet.a < .02) discard;
    vec3 c = sheet.rgb;
    /* uploaded premultiplied and divided back here, so soft edges keep the time of their own stroke */
    vec4 ink = texture2D(uInk, vUv);
    ink.rg /= max(ink.a, .002);
    float wet = ink.a * (1. - smoothstep(uClock - .004, uClock, ink.r)) * step(.0001, uClock);
    vec3 pen = mix(uBiro, uPen, step(.5, ink.g));
    /* ink soaks in: a touch darker while it is fresh */
    float fresh = 1. - smoothstep(0., .05, uClock - ink.r);
    c = mix(c, pen * (1. - .35 * fresh), wet * .96);
    /* the stamp comes down from above the page */
    float s = mix(2.4, 1., uStamp); vec2 q = (vUv - vec2(.42, .215)) * vec2(${ASPECT.toFixed(3)}, 1.);
    float a = .2; q = mat2(cos(a), -sin(a), sin(a), cos(a)) * q / s;
    vec2 st = q / vec2(.5, .25) + .5;
    float in01 = step(0., st.x) * step(st.x, 1.) * step(0., st.y) * step(st.y, 1.);
    float press = texture2D(uStampMap, st).a * in01 * smoothstep(.35, 1., uStamp);
    c = mix(c, c * mix(vec3(1.), uRed, .94), press * .92);
    vec3 n = normalize(gl_FrontFacing ? vN : -vN);
    float l = dot(n, normalize(vec3(-.45, .6, 1.)));
    c *= mix(.66, 1.03, smoothstep(.35, .98, l));
    if (!gl_FrontFacing) c = mix(vec3(.93, .94, .96) * mix(.7, 1., l), c, .12);
    gl_FragColor = vec4(c, sheet.a);
    #include <colorspace_fragment>
  }`;
const SHADOW = /* glsl */ `
  uniform float uSoft, uDark; varying vec2 vUv;
  void main() {
    vec2 d = abs(vUv - .5) * 1.5 - .5; float f = length(max(d + uSoft, 0.)) / uSoft;
    gl_FragColor = vec4(.02, .04, .16, uDark * pow(1. - clamp(f / 1.6, 0., 1.), 1.8));
  }`;

const damp = (from: number, to: number, rate: number, dt: number) => to + (from - to) * Math.exp(-rate * dt);

export class SlipScene {
  target: Pose = { x: 0.3, y: -1.4, h: 0.8, rx: 0.5, ry: -0.6, rz: 0.4, bend: 1.4, dir: 0.4, curl: 0 };
  clock = 0;
  stamp = 0;
  hidden = false;
  still = false;
  pointer = { x: 0, y: 0 };
  private pose: Pose = { ...this.target };
  private lean = { x: 0, y: 0 };
  private clockNow = 0;
  private stampNow = 0;
  private knock = 0;
  private lift = 1;
  private gust = 0;
  private time = 0;
  private runs: Run[] = [];
  private renderer: WebGLRenderer;
  private scene = new Scene();
  private camera = new PerspectiveCamera(30, 1, 0.1, 60);
  private slip = new Group();
  private pen = new Group();
  private barrel = new MeshStandardMaterial({ color: '#1f3fd6', roughness: 0.28 });
  private printCanvas = canvas();
  private inkCanvas = canvas();
  private print = new CanvasTexture(this.printCanvas);
  private ink = new CanvasTexture(this.inkCanvas);
  private uniforms;
  private shadow: ShaderMaterial;
  private drawn = false;

  constructor(host: HTMLCanvasElement, copy: Copy, text: string, slim: boolean) {
    /* a phone has a form at the foot, so there the sheet comes in from the side */
    if (slim) this.pose = { ...this.pose, x: 1.3, y: 0.1, h: 0.5 };
    this.renderer = new WebGLRenderer({ canvas: host, alpha: true, antialias: true, powerPreference: 'high-performance' });
    this.renderer.setClearColor(0, 0);
    this.camera.position.z = 10;
    this.print.colorSpace = SRGBColorSpace;
    this.ink.colorSpace = NoColorSpace;
    this.ink.premultiplyAlpha = true;
    for (const map of [this.print, this.ink]) {
      map.anisotropy = Math.min(8, this.renderer.capabilities.getMaxAnisotropy());
      map.minFilter = LinearMipmapLinearFilter;
      map.magFilter = LinearFilter;
    }
    const linear = (hex: string) => new Color(hex);
    this.uniforms = {
      uBend: { value: 0 }, uDir: { value: 0 }, uCurl: { value: 0 }, uTime: { value: 0 }, uFlutter: { value: 1 },
      uPrint: { value: this.print }, uInk: { value: this.ink }, uStampMap: { value: new CanvasTexture(drawStamp(copy)) },
      uClock: { value: 0 }, uStamp: { value: 0 }, uBiro: { value: linear('#1a35c4') }, uPen: { value: linear('#11152b') }, uRed: { value: linear('#e0291a') },
    };
    const sheet = new Mesh(new PlaneGeometry(ASPECT, 1, 44, 64), new ShaderMaterial({ uniforms: this.uniforms, vertexShader: VERTEX, fragmentShader: FRAGMENT, side: DoubleSide, transparent: true }));
    sheet.renderOrder = 1;
    this.shadow = new ShaderMaterial({
      uniforms: { ...this.uniforms, uSoft: { value: 0.16 }, uDark: { value: 0.34 } }, transparent: true, depthWrite: false,
      vertexShader: `${BEND} varying vec2 vUv; void main(){ vUv = uv; vec3 a = sheet(position.xy / 1.5); gl_Position = projectionMatrix * modelViewMatrix * vec4(a.xy * 1.5 + vec2(.035, -.05), a.z * .4 - .1, 1.); }`,
      fragmentShader: SHADOW,
    });
    this.slip.add(new Mesh(new PlaneGeometry(ASPECT * 1.5, 1.5, 24, 32), this.shadow), sheet);
    this.buildPen();
    this.slip.add(this.pen);
    this.scene.add(this.slip, new AmbientLight('#dfe8ff', 1.5));
    const key = new DirectionalLight('#ffffff', 3.2);
    key.position.set(-4, 6, 9);
    this.scene.add(key);
    this.setCopy(copy, text);
  }

  /* a plain stick ballpoint: metal tip, tapered nose, long barrel, cap at the end. Its point is at 0,0,0. */
  private buildPen() {
    const metal = new MeshStandardMaterial({ color: '#c9ced8', roughness: 0.22, metalness: 0.65 });
    const white = new MeshStandardMaterial({ color: '#f5f7ff', roughness: 0.35 });
    const body = new Group();
    const tip = new Mesh(new LatheGeometry([[0, 0], [0.0025, 0.002], [0.004, 0.02], [0.009, 0.05]].map(([x, y]) => new Vector2(x, y)), 24), metal);
    const nose = new Mesh(new LatheGeometry([[0.009, 0.05], [0.0145, 0.1], [0.0155, 0.13]].map(([x, y]) => new Vector2(x, y)), 32), this.barrel);
    const barrel = new Mesh(new CylinderGeometry(0.0155, 0.0155, 0.42, 32), white);
    barrel.position.y = 0.34;
    const cap = new Mesh(new CylinderGeometry(0.0165, 0.0175, 0.16, 32), this.barrel);
    cap.position.y = 0.63;
    body.add(tip, nose, barrel, cap);
    body.rotation.set(0.62, 0, -0.62);
    this.pen.add(body);
    this.pen.traverse((o) => { o.renderOrder = 2; });
  }

  setCopy(copy: Copy, text: string) {
    drawPrint(this.printCanvas, copy);
    this.print.needsUpdate = true;
    this.uniforms.uStampMap.value.dispose();
    this.uniforms.uStampMap.value = new CanvasTexture(drawStamp(copy));
    this.setText(copy, text);
  }
  setText(copy: Copy, text: string) {
    this.runs = drawInk(this.inkCanvas, copy, text);
    this.ink.needsUpdate = true;
  }
  /* takes the target at once, for a slip that comes back from off the screen */
  jump() { this.pose = { ...this.target }; this.clockNow = this.clock; this.stampNow = this.stamp; }
  /* writing restarts from an earlier moment, so a new letter is seen being written */
  rewind(clock: number) { this.clockNow = Math.min(this.clockNow, clock); }
  push(speed: number) { this.gust = Math.max(-1, Math.min(1, speed)); }

  resize(width: number, height: number) {
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, width < 700 ? 2 : 1.75));
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
  }

  /* the sheet's shape again, for the pen that rides on it */
  private heightAt(x: number, y: number) {
    const { uBend, uDir } = this.uniforms;
    const k = Math.abs(uBend.value) < 0.001 ? 0.001 : uBend.value;
    return (1 - Math.cos((x * Math.cos(uDir.value) + y * Math.sin(uDir.value)) * k)) / k;
  }

  tick(dt: number) {
    if (this.hidden) {
      if (this.drawn) { this.renderer.clear(); this.drawn = false; }
      return;
    }
    const snap = this.still ? 1e4 : 1;
    this.time += this.still ? 0 : dt;
    for (const key of Object.keys(this.pose) as (keyof Pose)[]) this.pose[key] = damp(this.pose[key], this.target[key], 6.5 * snap, dt);
    this.lean.x = damp(this.lean.x, this.pointer.x, 4, dt);
    this.lean.y = damp(this.lean.y, this.pointer.y, 4, dt);
    this.gust = damp(this.gust, 0, 5, dt);
    const before = this.clockNow;
    this.clockNow = damp(this.clockNow, this.clock, 5 * snap, dt);
    if (Math.abs(this.clockNow - this.clock) < 0.0008) this.clockNow = this.clock;

    /* the stamp falls fast and lifts slowly; the sheet jumps when it lands */
    const landed = this.stampNow > 0.96;
    this.stampNow = this.still ? this.stamp : this.stamp > this.stampNow ? Math.min(this.stamp, this.stampNow + dt * 5.5) : damp(this.stampNow, this.stamp, 9, dt);
    if (!landed && this.stampNow > 0.96) this.knock = 1;
    this.knock = damp(this.knock, 0, 9, dt);

    const p = this.pose, u = this.uniforms, view = 2 * 10 * Math.tan(Math.PI / 12);
    const jolt = this.still ? 0 : this.knock * Math.cos((1 - this.knock) * 14);
    u.uBend.value = p.bend + this.gust * 1.1 + jolt * 0.35;
    u.uDir.value = p.dir;
    u.uCurl.value = p.curl;
    u.uTime.value = this.time;
    u.uFlutter.value = this.still ? 0 : 1 + Math.abs(this.gust) * 1.6;
    u.uClock.value = this.clockNow;
    u.uStamp.value = this.stampNow;
    this.slip.position.set(p.x * view * this.camera.aspect, p.y * view, 0);
    this.slip.scale.setScalar(p.h * view * (1 - jolt * 0.025));
    this.slip.rotation.set(p.rx - this.lean.y * 0.12, p.ry + this.lean.x * 0.2, p.rz + jolt * 0.02);

    /* the pen follows whatever is being written, and lifts away when nothing is */
    const moving = Math.abs(this.clockNow - before) > 1e-5 && this.clockNow > 0;
    const run = moving ? this.runs.find((r) => this.clockNow >= r.t0 && this.clockNow <= r.t1) : undefined;
    this.lift = damp(this.lift, run ? 0 : moving ? 0.12 : 1, run ? 16 : 5, dt);
    if (run) {
      const f = (this.clockNow - run.t0) / Math.max(run.t1 - run.t0, 1e-6);
      const x = run.x0 + (run.x1 - run.x0) * f, y = run.y0 + (run.y1 - run.y0) * f + run.wiggle * Math.sin(f * 120);
      this.pen.userData.x = x;
      this.pen.userData.y = y;
    }
    const px = this.pen.userData.x ?? 0, py = this.pen.userData.y ?? 0, l = this.lift;
    this.pen.position.set(px + l * 0.5, py - l * 0.1, this.heightAt(px, py) + 0.004 + l * 0.5);
    this.pen.rotation.z = -l * 0.5;
    this.pen.visible = l < 0.97 && !this.still;
    this.barrel.color.set(this.clockNow < T.note[0] - 0.02 ? '#1f3fd6' : '#14182e');

    this.renderer.render(this.scene, this.camera);
    this.drawn = true;
  }

  dispose() {
    this.renderer.dispose();
    this.scene.traverse((o) => { if (o instanceof Mesh) { o.geometry.dispose(); (o.material as ShaderMaterial).dispose(); } });
    this.print.dispose(); this.ink.dispose(); this.uniforms.uStampMap.value.dispose();
  }
}
