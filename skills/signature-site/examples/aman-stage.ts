import Lenis from 'lenis';
import { useEffect, useRef } from 'react';
import type { Copy } from './copy';
import type { Pose, SlipScene } from './slip/scene';

/* the slip's poses, desktop then phone: hero, five chapters, close */
const P = (x: number, y: number, h: number, rx: number, ry: number, rz: number, bend: number, dir: number, curl: number): Pose => ({ x, y, h, rx, ry, rz, bend, dir, curl });
const WIDE = {
  hero: P(0.285, -0.045, 0.8, -0.1, -0.42, -0.13, 0.95, 0.5, 0.2),
  story: [
    P(0.245, -0.09, 1.04, -0.12, -0.2, 0.05, 0.4, 0.2, 0.12),
    P(0.265, 0.02, 1.2, 0.06, -0.12, -0.03, 0.3, 1.2, 0.06),
    P(0.25, 0.0, 0.98, -0.05, 0.42, 0.07, -0.7, 0.15, 0.1),
    P(0.265, 0.2, 1.3, 0.12, -0.1, -0.035, 0.35, 1.5, 0),
    P(0.25, -0.01, 0.88, -0.06, -0.16, 0.05, 0.3, 0.5, 0.26),
  ],
  close: P(0.285, -0.04, 0.8, -0.08, -0.36, 0.14, 0.8, 0.5, 0.3),
};
const SLIM = {
  hero: P(0.1, 0.015, 0.4, -0.1, -0.36, -0.12, 0.9, 0.5, 0.2),
  story: [
    P(0.02, 0.1, 0.6, -0.1, -0.14, 0.04, 0.4, 0.2, 0.12),
    P(0.02, 0.14, 0.66, 0.05, -0.1, -0.03, 0.3, 1.2, 0.06),
    P(0.02, 0.14, 0.6, -0.05, 0.34, 0.06, -0.6, 0.15, 0.1),
    P(0.0, 0.2, 0.74, 0.1, -0.08, -0.03, 0.3, 1.5, 0),
    P(0.02, 0.15, 0.6, -0.05, -0.12, 0.04, 0.3, 0.5, 0.26),
  ],
  close: P(0.08, -0.06, 0.42, -0.08, -0.3, 0.12, 0.8, 0.5, 0.3),
};
/* On a first visit the graphics driver compiles each new kind of layer the moment it is drawn, a stall of up to half a
   second in the middle of a scroll. Drawing a speck of the later layers while the page loads moves that to the start. */
function warmUp() {
  const speck = document.createElement('div');
  speck.className = 'warm';
  speck.setAttribute('aria-hidden', 'true');
  speck.inert = true;
  for (const selector of ['.sky__stage', '.close footer']) speck.append(document.querySelector(selector)!.cloneNode(true));
  speck.querySelectorAll('[id]').forEach((el) => el.removeAttribute('id'));
  document.querySelector('main')!.append(speck);
  return () => speck.remove();
}

/* the slip's clock at the end of each chapter (see T in slip/draw.ts) */
const WRITTEN = [0.2, 0.39, 0.61, 0.85, 0.98];
const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const smooth = (v: number) => { const c = clamp(v); return c * c * (3 - 2 * c); };
const mix = (a: Pose, b: Pose, f: number) => Object.fromEntries(Object.keys(a).map((k) => [k, a[k as keyof Pose] + (b[k as keyof Pose] - a[k as keyof Pose]) * f])) as unknown as Pose;

export interface Stage { toDay: (t: number, now?: boolean) => void }

export function useStage(copy: Copy, text: string) {
  const live = useRef({ copy, text, clock: 0, scene: null as SlipScene | null });
  const stage = useRef<Stage>({ toDay: () => {} });

  /* new words or a new language: redraw the ink and write only what is new */
  useEffect(() => {
    const now = live.current, before = now.text, sameCopy = now.copy === copy;
    now.copy = copy;
    now.text = text;
    if (!now.scene) return;
    if (!sameCopy) { now.scene.setCopy(copy, text); now.clock = 0; now.scene.rewind(0); return; }
    if (before === text) return;
    now.scene.setText(copy, text);
    let same = 0;
    while (same < text.length && same < before.length && text[same] === before[same]) same++;
    now.clock = 0.2 * same / Math.max(text.length, 1);
    now.scene.rewind(now.clock);
  }, [copy, text]);

  useEffect(() => {
    const $ = <E extends HTMLElement>(s: string) => document.querySelector<E>(s)!;
    const root = document.documentElement;
    const hero = $('#hero'), story = $('#how'), sky = $('#dose'), close = $('#start'), host = $<HTMLCanvasElement>('#slip');
    const chapters = [...document.querySelectorAll<HTMLElement>('.chapter')];
    const titles = [...hero.querySelectorAll<HTMLElement>('.mega__line')];
    const skies = [...sky.querySelectorAll<HTMLElement>('.sky__light')];
    const digits = [...sky.querySelectorAll<HTMLElement>('.digit')];
    const rows = [...document.querySelectorAll<HTMLElement>('.row')];
    const sun = $('.sun'), range = $<HTMLInputElement>('#day'), sections = [...document.querySelectorAll<HTMLElement>('[data-tone]')];
    const calm = matchMedia('(prefers-reduced-motion: reduce)');

    let vh = 1, vw = 1, at = { story: 0, end: 0, sky: 0, skyEnd: 0, close: 0, tones: [] as [number, string][], rows: [] as number[] };
    const measure = () => {
      vh = window.innerHeight; vw = window.innerWidth;
      const top = (el: HTMLElement) => el.getBoundingClientRect().top + scrollY;
      at = {
        story: top(story), end: top(story) + story.offsetHeight - vh, sky: top(sky), skyEnd: top(sky) + sky.offsetHeight - vh, close: top(close),
        tones: sections.map((s) => [top(s), s.dataset.tone!]), rows: rows.map((r) => top(r) + r.offsetHeight / 2),
      };
      live.current.scene?.resize(host.clientWidth, host.clientHeight);
    };

    const lenis = calm.matches ? null : new Lenis({ lerp: 0.11, wheelMultiplier: 1, anchors: true });
    stage.current.toDay = (t, now = true) => {
      const y = at.sky + (at.skyEnd - at.sky) * clamp(t, 0.001, 0.999);
      if (lenis) lenis.scrollTo(y, { immediate: now }); else scrollTo(0, y);
    };

    let chapter = -2, tone = '', day = -1, row = -1, last = performance.now(), lastY = scrollY, wasHidden = true, frame = 0, started = 0, barY = scrollY, barAway = false;
    const loop = (now: number) => {
      frame = requestAnimationFrame(loop);
      lenis?.raf(now);
      const dt = Math.min((now - last) / 1000, 0.05);
      last = now;
      /* Lenis already knows the position; asking the page for it here would force a layout every frame */
      const y = lenis ? lenis.animatedScroll : scrollY, speed = (y - lastY) / vh / Math.max(dt, 0.001);
      lastY = y;

      /* which chapter, and how far into it */
      const step = (at.end - at.story) / 5, q = (y - at.story) / step;
      const n = q < -0.25 ? -1 : clamp(Math.floor(q), 0, 4), f = clamp(q - n);
      if (n !== chapter) {
        /* only the chapter leaving and the one arriving move; any others jumped over change unseen */
        const left = chapter;
        chapter = n;
        chapters.forEach((c, i) => { c.classList.toggle('cut', i !== n && i !== left); c.dataset.on = i === n ? 'now' : i < n ? 'past' : 'next'; });
      }

      if (y < vh * 1.2 && !calm.matches) titles.forEach((line, i) => { line.style.transform = `translate3d(${(i ? 1 : -1) * (y / vh) * 7}vw,0,0)`; });

      const scene = live.current.scene;
      if (scene) {
        const set = vw < 900 ? SLIM : WIDE;
        const nearClose = y > at.close - vh * 1.15;
        let pose: Pose;
        if (nearClose) {
          pose = { ...set.close };
          pose.y -= (at.close - y) / vh;
          scene.clock = 0; scene.stamp = 0;
        } else {
          const keys = [set.hero, ...set.story];
          /* each pose holds, then changes over the last part of its chapter */
          const pos = q < 0 ? clamp(1 + (y - at.story) / Math.max(at.story, 1)) : 1 + n + (n < 4 ? smooth((f - 0.72) / 0.28) : 0);
          const i = clamp(Math.floor(pos), 0, 5), j = Math.min(i + 1, 5);
          pose = mix(keys[i], keys[j], q < 0 ? smooth(pos - i) : pos - i);
          pose.y += Math.max(0, y - at.end) / vh;
          if (q < 0.02) {
            if (now - started > 700) live.current.clock = Math.min(0.2, live.current.clock + dt * 0.085);
            scene.clock = live.current.clock;
          } else {
            const from = n ? WRITTEN[n - 1] : 0.2;
            scene.clock = from + (WRITTEN[n] - from) * clamp((f - 0.06) / (n === 4 ? 0.42 : 0.6));
            live.current.clock = 0.2;
          }
          scene.stamp = n === 4 && f > 0.62 ? 1 : 0;
        }
        scene.target = pose;
        scene.hidden = !nearClose && y > at.end + vh * 1.2;
        if (wasHidden && !scene.hidden && started && y > vh) scene.jump();
        wasHidden = scene.hidden;
        scene.still = calm.matches;
        if (Math.abs(speed) > 0.4) scene.push(-speed * 0.09);
        scene.tick(dt);
      }

      /* the day: one number moves the light, the sun and the digits */
      const t = clamp((y - at.sky) / Math.max(at.skyEnd - at.sky, 1));
      if (t !== day && y > at.sky - vh && y < at.skyEnd + vh) {
        day = t;
        skies[0].style.opacity = String(1 - smooth((t - 0.16) / 0.24));
        skies[2].style.opacity = String(smooth((t - 0.6) / 0.24));
        const a = Math.PI * (1 - t), rx = vw / 3, ry = vh * (vw < 900 ? 0.2 : 0.18);
        sun.style.transform = `translate3d(${vw / 2 + Math.cos(a) * rx}px,${vh * (vw < 900 ? 0.67 : 0.52) - Math.sin(a) * ry}px,0) translate(-50%,-50%)`;
        const slot = t < 0.33 ? 0 : t < 0.67 ? 1 : 2;
        sky.dataset.time = String(slot);
        digits.forEach((d, i) => { d.dataset.on = String(i === slot); });
        range.value = String(Math.round(t * 100));
      }

      if (rows.length) {
        let best = 0;
        at.rows.forEach((r, i) => { if (Math.abs(r - y - vh * 0.5) < Math.abs(at.rows[best] - y - vh * 0.5)) best = i; });
        if (best !== row) { row = best; rows.forEach((r, i) => { r.dataset.on = String(i === best); }); }
      }

      let under = 'dark';
      for (const [top, name] of at.tones) if (y + 40 >= top) under = name;
      if (y + 40 >= at.sky && y < at.skyEnd + vh - 40 && day > 0.67) under = 'dark';
      if (under !== tone) root.dataset.tone = tone = under;

      /* the bar steps aside while reading on, and comes back on the way up */
      if (Math.abs(y - barY) > 24) { const away = y > barY && y > vh * 0.4; if (away !== barAway) { barAway = away; root.classList.toggle('bar-away', away); } barY = y; }
    };

    /* the sun can be dragged: it moves the page, so scroll stays the only source of truth */
    const drag = (e: PointerEvent) => stage.current.toDay((e.clientX / vw - 1 / 6) * 1.5);
    const drop = () => { removeEventListener('pointermove', drag); root.classList.remove('is-dragging'); };
    const grab = (e: PointerEvent) => { e.preventDefault(); root.classList.add('is-dragging'); addEventListener('pointermove', drag); addEventListener('pointerup', drop, { once: true }); addEventListener('pointercancel', drop, { once: true }); };
    sun.addEventListener('pointerdown', grab);
    const move = (e: PointerEvent) => { if (live.current.scene && e.pointerType === 'mouse') live.current.scene.pointer = { x: e.clientX / vw - 0.5, y: e.clientY / vh - 0.5 }; };
    addEventListener('pointermove', move, { passive: true });

    const cool = warmUp();
    const cooled = setTimeout(cool, 2500);
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(document.body);
    addEventListener('resize', measure);
    frame = requestAnimationFrame(loop);

    /* the 3D part loads after the page can be read; without WebGL the drawn slip in the HTML stays */
    let gone = false;
    (async () => {
      const faces = ['800 100px "Anek Latin"', '500 40px "Anek Latin"', '700 90px "Anek Devanagari"', '400 90px Kalam'];
      const [{ SlipScene: Scene }] = await Promise.all([import('./slip/scene'), ...faces.map((f) => document.fonts.load(f, 'Aaप').catch(() => []))]);
      if (gone) return;
      const now = live.current;
      now.scene = new Scene(host, now.copy, now.text, vw < 900);
      measure();
      if (scrollY > vh) now.scene.jump();
      started = performance.now();
      root.classList.add('has-slip');
    })().catch((e) => { root.classList.add('no-gl'); console.warn('The 3D slip could not start; the drawn one stays.', e); });

    return () => {
      gone = true;
      clearTimeout(cooled);
      cool();
      cancelAnimationFrame(frame);
      lenis?.destroy();
      watch.disconnect();
      removeEventListener('resize', measure);
      removeEventListener('pointermove', move);
      sun.removeEventListener('pointerdown', grab);
      drop();
      live.current.scene?.dispose();
      live.current.scene = null;
      root.classList.remove('has-slip');
    };
  }, []);
  return stage;
}
