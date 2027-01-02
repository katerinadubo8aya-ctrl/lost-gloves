/* The shy glove.
   A yellow glove walks on two fingers. It only comes out when the visitor goes quiet,
   creeps in from a side edge to the middle, freezing now and then, and leaves. Any sign of attention
   (pointer coming close, a tap, a key, a scroll) and it runs back the way it came.
   Decorative only: aria-hidden, never catches clicks, and skipped entirely for reduced motion. */
(() => {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  const css = `
.gg{position:fixed;left:0;top:0;z-index:4;width:60px;height:92px;pointer-events:none;will-change:transform}
.gg .flip{position:relative;width:100%;height:100%;transform-origin:50% 100%}
.gg.left .flip{transform:scaleX(-1)}
.gg .body{position:absolute;inset:0;transform-origin:60% 100%}
.gg .body img{position:absolute;height:auto;visibility:hidden}
.gg .body img.on{visibility:visible}
.gg .shadow{position:absolute;left:30%;bottom:-3px;width:62%;height:7px;border-radius:50%;background:rgba(0,0,0,.12)}
@media(max-width:600px){.gg{width:48px;height:74px}}`;
  const st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);

  // hand-drawn frames, facing right; flipped with .left. 0–7: the walk. 8–12: standing poses (tap, look around).
  // All share one scale. Walk and tap files line up by their top-left corner; the look files are trimmed
  // differently, so each carries its shift [dx, dy] (in drawing units) that puts its legs where the tap legs are.
  const FRAMES = [
    ['1',476.61],['2',469.97],['3',476.61],['4',482.94],['5',476.61],['6',469.97],['7',476.61],['8',482.94],
    ['tap-1',476.61],['tap-2',533.15],['look-1',418.81,84.36,31.08],['look-2',353.29,159.51,10.24],['look-3',458.63,.77,73.88]];
  const UNITS = 482.94;   // the widest walk drawing fills the box
  const TAP = 8, UP = 9, VIEWER = 10, SIDE = 11, BACK = 12;
  const el = document.createElement('div');
  el.className = 'gg'; el.setAttribute('aria-hidden', 'true'); el.hidden = true;
  el.innerHTML = `<div class="flip"><span class="shadow"></span><div class="body">${FRAMES.map((f, i) =>
    `<img src="img/walk/${f[0]}.svg?v=1" alt="" draggable="false"${i ? '' : ' class="on"'}>`).join('')}</div></div>`;
  const imgs = el.querySelectorAll('img');
  let frame = 0, frameAt = 0;
  const fit = () => {   // size and place every drawing for the current box size (it is smaller on phones)
    const k = el.offsetWidth / UNITS;
    imgs.forEach((im, i) => { const [, w, dx = 0, dy = 0] = FRAMES[i];
      im.style.width = w * k + 'px'; im.style.left = dx * k + 'px'; im.style.top = dy * k + 'px'; });
  };
  const show = k => { imgs[frame].classList.remove('on'); frame = k % imgs.length; imgs[frame].classList.add('on'); };
  document.body.appendChild(el);

  const W = () => el.offsetWidth || 60;
  let x = 0, y = 0, side = 'left', state = 'off', target = 0, speed = 0, then = 0, raf = 0, nextAt = 0;
  let lastInput = Date.now(), timer = 0;

  const place = () => { el.style.transform = `translate(${x}px, ${y}px)`; };
  const busy = () => document.hidden || document.querySelector('.card:not([hidden]), #more:not([hidden]), #view:not([hidden]), .results:not(:empty), dialog[open]');
  const set = (...c) => { el.classList.remove('walk', 'run'); el.classList.add(...c.filter(Boolean)); };

  function schedule(ms){ clearTimeout(timer); timer = setTimeout(tryAppear, ms); }
  function tryAppear(){
    if (state !== 'off') return;
    const quiet = Date.now() - lastInput;
    if (busy() || quiet < 3000) return schedule(2000 + Math.random() * 2000);
    side = Math.random() < .5 ? 'left' : 'right';
    el.classList.toggle('left', side === 'right');      // walking in from the right means facing left
    const vw = innerWidth, vh = innerHeight, w = W();
    y = vh * (.4 + Math.random() * .15) - el.offsetHeight / 2;
    x = side === 'left' ? -w - 4 : vw + 4;
    target = vw / 2 - w / 2 + (Math.random() - .5) * 60;   // all the way to the middle of the screen
    el.hidden = false; fit(); place();
    walked = 0; nextStop = stopAfter();
    go('in', CREEP * wide());
  }
  // it creeps: slow steps, and every so often it stops, looks around, and only then dares a little further
  const wide = () => Math.min(1.6, Math.max(1, innerWidth / 700));   // on big screens the way is longer: slightly bigger steps, fewer stops
  const CREEP = 30, stopAfter = () => (70 + Math.random() * 90) * wide();
  let walked = 0, nextStop = 0;
  // standing routines, timed after the designer's recording: quick taps (~0.2 s) and looks held 0.5–1 s. [pose, ms]
  const TAPS = [[TAP,400],[UP,200],[TAP,250],[UP,200],[TAP,500]];
  const LOOKS = [[TAP,250],[SIDE,900],[TAP,150],[BACK,800],[TAP,400]];
  const LOOKS2 = [[TAP,250],[VIEWER,800],[SIDE,900],[TAP,400]];
  const MIDDLE = [[SIDE,1000],[TAP,150],[BACK,800],[TAP,600],[UP,250],[TAP,900],[VIEWER,700],[SIDE,900],
                  [VIEWER,150],[BACK,800],[TAP,600],[UP,200],[TAP,300],[UP,150],[TAP,500]];
  function play(seq, st, done){
    let n = 0;
    const next = () => { if (state !== st) return; if (n >= seq.length) return done();
      const [k, ms] = seq[n++]; show(k); setTimeout(next, ms); };
    next();
  }
  function pause(){
    state = 'pause'; set();
    const r = Math.random(), seq = r < .45 ? TAPS : r < .75 ? LOOKS : LOOKS2;
    play(seq, 'pause', () => { walked = 0; nextStop = stopAfter(); go('in', CREEP * wide()); });
  }
  function go(s, v){ state = s; speed = v; set(s === 'flee' ? 'run' : null, 'walk'); then = performance.now(); cancelAnimationFrame(raf); raf = requestAnimationFrame(step); }
  function step(now){
    const dt = Math.min(.05, (now - then) / 1000); then = now;
    const home = side === 'left' ? -W() - 8 : innerWidth + 8;
    const goal = state === 'in' ? target : home;
    const d = goal - x, move = Math.sign(d) * Math.min(Math.abs(d), speed * dt);
    x += move; place(); walked += Math.abs(move);
    const every = state === 'flee' ? 35 : state === 'in' ? 130 / wide() : 90;   // ms per drawing: tiptoeing in, a bit quicker out, a scurry when it runs
    if (now - frameAt >= every) { frameAt = now; show(frame >= 7 ? 0 : frame + 1); }
    if (state === 'in' && walked >= nextStop && Math.abs(goal - x) > 40) return pause();
    if (Math.abs(goal - x) > .5) { raf = requestAnimationFrame(step); return; }
    if (state === 'in') return linger();
    // back home
    state = 'off'; el.hidden = true; set();
    schedule(preview ? 8000 : 15000 + Math.random() * 15000);   // back again in 15–30 s
  }
  function linger(){
    state = 'wait'; set();   // made it to the middle: taps and looks around, then heads back
    play(MIDDLE, 'wait', leave);
  }
  function leave(){ el.classList.toggle('left', side === 'left'); go('out', 40); }
  function flee(){
    if (state === 'off' || state === 'flee') return;
    el.classList.toggle('left', side === 'left');         // turn around, run home
    go('flee', 320);
  }

  // attention: the pointer getting close, or any deliberate input
  addEventListener('pointermove', e => {
    lastInput = Date.now();
    if (state === 'off' || e.pointerType === 'touch') return;
    const cx = x + W() / 2, cy = y + el.offsetHeight / 2;
    if (Math.hypot(e.clientX - cx, e.clientY - cy) < 230) flee();
  }, {passive:true});
  for (const ev of ['pointerdown', 'wheel', 'keydown', 'touchstart'])
    addEventListener(ev, () => { lastInput = Date.now(); flee(); }, {passive:true, capture:true});
  document.addEventListener('visibilitychange', () => { if (document.hidden && state !== 'off') { cancelAnimationFrame(raf); state = 'off'; el.hidden = true; set(); schedule(30000); } });
  addEventListener('resize', () => { if (state !== 'off') { fit(); flee(); } });

  const preview = /[?&]shy\b/.test(location.search);   // ?shy: comes out soon, for trying it
  schedule(preview ? 2000 : 5000 + Math.random() * 4000);   // first visit: after 5–9 s of quiet
  window.__shyGlove = {appear:() => { lastInput = 0; state = 'off'; tryAppear(); }};   // for testing
})();
