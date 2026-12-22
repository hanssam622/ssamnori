// play.js — shared helpers for the two picture games (index.html, hidden.html)
//   Play.zoomable(frames, opts)  pinch / drag / ctrl-wheel / +- zoom, taps reported in picture coordinates,
//                                arrow-key crosshair for keyboard players; several frames move together
//   Play.sound(kind)             short WebAudio cues ('found' | 'miss' | 'done' | 'hint'), with a saved on/off
//   Play.say(text)               polite screen-reader announcement
//   Play.dialog(el, focusEl)     open a modal with focus kept inside; Play.closeDialog(el)
//   Play.twoStep(btn, ask, ms)   first press arms the button, second press within `ms` confirms
window.Play = (() => {
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');

  /* ---------- zoom & pan ---------- */
  function zoomable(frames, { onTap, onZoom, max = 4, label = '그림' } = {}) {
    let z = 1, tx = 0, ty = 0;              // stage transform, translation as a fraction of the frame
    const cur = { x: .5, y: .5, on: false }; // keyboard crosshair, picture coordinates
    const stages = frames.map(f => f.querySelector('.stage'));

    const fit = () => { tx = clamp(tx, 1 - z, 0); ty = clamp(ty, 1 - z, 0); };
    function apply(anim = false) {
      fit();
      stages.forEach(s => {
        s.style.transition = anim && !reduced.matches ? 'transform .22s ease-out' : '';
        s.style.transform = z === 1 ? '' : `translate(${tx * 100}%,${ty * 100}%) scale(${z})`;
      });
      frames.forEach(f => f.classList.toggle('zoomed', z > 1.001));
      drawCursor();
      onZoom?.(z);
    }
    // zoom to `nz`, keeping the frame point (fx, fy) (0..1) over the same picture point
    function zoomAt(nz, fx = .5, fy = .5, anim = false) {
      nz = clamp(nz, 1, max);
      const cx = (fx - tx) / z, cy = (fy - ty) / z;
      z = nz; tx = fx - cx * z; ty = fy - cy * z;
      apply(anim);
    }
    const reset = () => { z = 1; tx = ty = 0; apply(true); };
    // keep a picture point inside the visible window (used by the keyboard crosshair)
    function reveal(px, py) {
      if (z === 1) return;
      const m = .08 / z;
      const vx0 = -tx / z, vy0 = -ty / z, vw = 1 / z;
      if (px < vx0 + m) tx = -(px - m) * z; else if (px > vx0 + vw - m) tx = -(px + m - vw) * z;
      if (py < vy0 + m) ty = -(py - m) * z; else if (py > vy0 + vw - m) ty = -(py + m - vw) * z;
      apply(true);
    }
    // put a picture point in the middle of the view (hints while zoomed)
    function center(px, py) {
      if (z === 1) return;
      tx = .5 - px * z; ty = .5 - py * z;
      apply(true);
    }

    function drawCursor() {
      frames.forEach(f => {
        const c = f.querySelector('.cursor');
        if (!c) return;
        c.style.display = cur.on ? '' : 'none';
        c.setAttribute('transform', `translate(${cur.x * 1000} ${cur.y * 750}) scale(${1 / z})`);
      });
    }

    frames.forEach((f, k) => {
      const pts = new Map();
      let start = null, moved = false, pinch = null, multi = false;
      const rect = () => f.getBoundingClientRect();
      const frac = (x, y) => { const r = rect(); return [(x - r.left) / r.width, (y - r.top) / r.height]; };

      f.addEventListener('pointerdown', e => {
        if (e.pointerType === 'mouse' && e.button !== 0) return;
        try { f.setPointerCapture(e.pointerId); } catch (_) {}
        pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
        if (pts.size === 1) { start = { x: e.clientX, y: e.clientY, tx, ty }; moved = false; multi = false; }
        if (pts.size === 2) {
          const [a, b] = [...pts.values()];
          pinch = { d: Math.hypot(a.x - b.x, a.y - b.y) || 1, z, tx, ty, m: frac((a.x + b.x) / 2, (a.y + b.y) / 2) };
          multi = true;
        }
      });
      f.addEventListener('pointermove', e => {
        if (!pts.has(e.pointerId)) return;
        pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
        if (pinch && pts.size >= 2) {
          const [a, b] = [...pts.values()];
          const d = Math.hypot(a.x - b.x, a.y - b.y);
          const m = frac((a.x + b.x) / 2, (a.y + b.y) / 2);
          const nz = clamp(pinch.z * d / pinch.d, 1, max);
          const cx = (pinch.m[0] - pinch.tx) / pinch.z, cy = (pinch.m[1] - pinch.ty) / pinch.z;
          z = nz; tx = m[0] - cx * z; ty = m[1] - cy * z;
          apply();
          return;
        }
        if (!start || multi) return;
        const r = rect();
        const dx = (e.clientX - start.x) / r.width, dy = (e.clientY - start.y) / r.height;
        if (!moved && Math.hypot(e.clientX - start.x, e.clientY - start.y) > 9) moved = true;
        if (moved && z > 1) { tx = start.tx + dx; ty = start.ty + dy; apply(); }
      });
      const end = (e, cancelled) => {
        if (!pts.has(e.pointerId)) return;
        pts.delete(e.pointerId);
        if (pts.size < 2) pinch = null;
        if (pts.size === 0) {
          if (!cancelled && start && !moved && !multi) {
            const r = stages[k].getBoundingClientRect();
            onTap?.(f, (e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height, r.width);
          }
          start = null;
        }
      };
      f.addEventListener('pointerup', e => end(e, false));
      f.addEventListener('pointercancel', e => end(e, true));
      f.addEventListener('lostpointercapture', e => { if (pts.has(e.pointerId)) end(e, true); });

      // trackpad pinch (ctrl+wheel) zooms; a plain wheel keeps scrolling the page
      f.addEventListener('wheel', e => {
        if (!e.ctrlKey) return;
        e.preventDefault();
        const [fx, fy] = frac(e.clientX, e.clientY);
        zoomAt(z * Math.exp(-e.deltaY * 0.01), fx, fy);
      }, { passive: false });

      // keyboard: arrows move a crosshair, Enter / Space chooses, + / - / 0 zoom
      f.tabIndex = 0;
      f.setAttribute('role', 'application');
      f.setAttribute('aria-roledescription', '그림 찾기 판');
      f.setAttribute('aria-label', `${label}. 화살표 키로 동그라미 표시를 움직이고 Enter로 고르세요. 더하기·빼기 키로 확대해요.`);
      f.addEventListener('focus', () => { if (f.matches(':focus-visible')) { cur.on = true; drawCursor(); } });
      f.addEventListener('blur', () => { setTimeout(() => { if (!frames.includes(document.activeElement)) { cur.on = false; drawCursor(); } }); });
      f.addEventListener('keydown', e => {
        if (e.ctrlKey || e.metaKey || e.altKey) return;   // browser zoom (Ctrl/⌘ +/-/0) and back/forward stay the browser's
        const step = (e.shiftKey ? .01 : .035);
        let used = true;
        if (e.key === 'ArrowLeft') cur.x -= step;
        else if (e.key === 'ArrowRight') cur.x += step;
        else if (e.key === 'ArrowUp') cur.y -= step * 4 / 3;
        else if (e.key === 'ArrowDown') cur.y += step * 4 / 3;
        else if (e.key === 'Enter' || e.key === ' ') {
          const r = stages[k].getBoundingClientRect();
          onTap?.(f, cur.x, cur.y, r.width);
        } else if (e.key === '+' || e.key === '=') zoomAt(z * 1.5, cur.x * z + tx, cur.y * z + ty, true);
        else if (e.key === '-' || e.key === '_') zoomAt(z / 1.5, .5, .5, true);
        else if (e.key === '0') reset();
        else used = false;
        if (!used) return;
        e.preventDefault(); e.stopPropagation();
        cur.x = clamp(cur.x, 0, 1); cur.y = clamp(cur.y, 0, 1); cur.on = true;
        reveal(cur.x, cur.y); drawCursor();
      });
    });

    apply();
    return {
      in: () => zoomAt(z * 1.6, .5, .5, true),
      out: () => zoomAt(z / 1.6, .5, .5, true),
      reset,
      center,
      reveal,
      get z() { return z; },
      cursor: cur
    };
  }

  /* ---------- sound ---------- */
  const SKEY = 'play-sound-v1';
  let on = true, ctx = null;
  try { on = localStorage.getItem(SKEY) !== 'off'; } catch (_) {}
  function tone(t0, f, dur, type = 'sine', vol = .09) {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(f, t0);
    g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(vol, t0 + .012); g.gain.exponentialRampToValueAtTime(.0001, t0 + dur);
    o.connect(g).connect(ctx.destination); o.start(t0); o.stop(t0 + dur + .02);
  }
  function sound(kind) {
    if (!on) return;
    try {
      ctx = ctx || new (window.AudioContext || window.webkitAudioContext)();
      if (ctx.state === 'suspended') ctx.resume();
      const t = ctx.currentTime + .01;
      if (kind === 'found') { tone(t, 784, .16); tone(t + .09, 1175, .22); }
      else if (kind === 'miss') { tone(t, 196, .16, 'triangle', .07); }
      else if (kind === 'hint') { tone(t, 988, .3, 'sine', .05); tone(t + .12, 1319, .35, 'sine', .04); }
      else if (kind === 'done') { [523, 659, 784, 1047].forEach((f, i) => tone(t + i * .11, f, .35, 'sine', .08)); }
    } catch (_) {}
  }
  const soundOn = v => { if (v !== undefined) { on = !!v; try { localStorage.setItem(SKEY, on ? 'on' : 'off'); } catch (_) {} } return on; };

  /* ---------- screen-reader announcements ---------- */
  let live = null;
  function say(text) {
    if (!live) {
      live = document.createElement('div');
      live.setAttribute('aria-live', 'polite'); live.setAttribute('role', 'status');
      live.style.cssText = 'position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap';
      document.body.appendChild(live);
    }
    live.textContent = '';
    clearTimeout(live._t);   // two calls in a row: only the latest is read
    live._t = setTimeout(() => { live.textContent = text; }, 30);
  }

  /* ---------- modal dialog ---------- */
  let lastFocus = null;
  function dialog(el, focusEl) {
    lastFocus = document.activeElement;
    el.classList.add('on'); el.removeAttribute('aria-hidden');
    [...document.body.children].forEach(c => { if (c !== el && c !== live && c.tagName !== 'SCRIPT') c.inert = true; });
    setTimeout(() => (focusEl || el.querySelector('button,a'))?.focus(), 30);
  }
  function closeDialog(el) {
    if (!el.classList.contains('on')) return;
    el.classList.remove('on'); el.setAttribute('aria-hidden', 'true');
    [...document.body.children].forEach(c => { c.inert = false; });
    if (lastFocus && document.contains(lastFocus)) lastFocus.focus({ preventScroll: true });
  }

  /* ---------- press twice to confirm ---------- */
  // first press: the button turns yellow and reads `ask` (keep it short, it must fit the same width),
  // `why` is announced and shown as a tooltip; a second press within `ms` confirms
  let armedBtn = null;
  function twoStep(btn, ask, ms = 3000, why = '') {
    if (btn.dataset.armed) { clearTimeout(btn._t); disarm(btn); return true; }
    if (armedBtn && armedBtn !== btn) { clearTimeout(armedBtn._t); disarm(armedBtn); }   // only one question at a time
    if (btn.classList.contains('keepw')) {
      // same box, slimmer padding, so a slightly longer question never moves the row
      btn.style.width = btn.getBoundingClientRect().width + 'px'; btn.style.paddingInline = '4px'; btn.style.whiteSpace = 'nowrap';
    }
    armedBtn = btn;
    btn.dataset.armed = '1'; btn.dataset.label = btn.textContent; btn.dataset.title = btn.title;
    btn.textContent = ask; btn.classList.add('armed');
    if (why) btn.title = why;
    say(why || ask);   // every confirm step is announced, even ones whose question is the whole label
    btn._t = setTimeout(() => disarm(btn), ms);
    return false;
  }
  function disarm(btn) {
    if (!btn.dataset.armed) return;
    btn.textContent = btn.dataset.label; btn.title = btn.dataset.title || '';
    delete btn.dataset.armed; btn.classList.remove('armed');
    btn.style.width = btn.style.paddingInline = btn.style.whiteSpace = '';
    if (armedBtn === btn) armedBtn = null;
  }

  // Korean subject particle: 연필이 / 바나나가
  const ga = w => { const c = w.charCodeAt(w.length - 1) - 0xac00; return w + (c >= 0 && c < 11172 && c % 28 ? '이' : '가'); };

  return { zoomable, sound, soundOn, say, dialog, closeDialog, twoStep, disarm, clamp, ga };
})();
