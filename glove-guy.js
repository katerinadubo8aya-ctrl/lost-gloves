/* The shy glove.
   A yellow glove walks on two fingers. It only comes out when the visitor goes quiet,
   creeps in from a side edge, looks around, and leaves. Any sign of attention
   (pointer coming close, a tap, a key, a scroll) and it runs back the way it came.
   Decorative only: aria-hidden, never catches clicks, and skipped entirely for reduced motion. */
(() => {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  const css = `
.gg{position:fixed;left:0;top:0;z-index:4;width:60px;height:92px;pointer-events:none;will-change:transform}
.gg .flip{position:relative;width:100%;height:100%;transform-origin:50% 100%}
.gg.left .flip{transform:scaleX(-1)}
.gg .body{position:absolute;inset:0;transform-origin:60% 100%}
.gg .body img{position:absolute;left:0;top:0;height:auto;visibility:hidden}
.gg .body img.on{visibility:visible}
.gg .shadow{position:absolute;left:30%;bottom:-3px;width:62%;height:7px;border-radius:50%;background:rgba(0,0,0,.12)}
.gg.peek .body{animation:gg-peek 1.3s ease-in-out}
.gg.hop .body{animation:gg-hop .9s ease-out}
@keyframes gg-peek{0%,100%{transform:translateY(0)}30%,70%{transform:translateY(-5px)}}   /* up on its fingertips, a look, and down */
@keyframes gg-hop{0%,40%,100%{transform:translateY(0)}20%{transform:translateY(-9px)}60%{transform:translateY(-5px)}80%{transform:translateY(0)}}   /* a small happy hop, twice */
@media(max-width:600px){.gg{width:48px;height:74px}}`;
  const st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);

  // eight hand-drawn frames of a glove walking on two fingers, facing right; flipped with .left.
  // Each file is trimmed to its own drawing, but the cuff sits at the same top-left spot in all of them,
  // so they line up when drawn from the top-left corner at one shared scale (the widest frame fills the box).
  const FRAMES = [[476.61,726.05],[469.97,721.88],[476.61,741.11],[482.94,731.67],[476.61,726.23],[469.97,721.81],[476.61,741.46],[482.94,731.72]];
  const MAXW = Math.max(...FRAMES.map(f => f[0]));
  const el = document.createElement('div');
  el.className = 'gg'; el.setAttribute('aria-hidden', 'true'); el.hidden = true;
  el.innerHTML = `<div class="flip"><span class="shadow"></span><div class="body">${FRAMES.map((f, i) =>
    `<img src="img/walk/${i + 1}.svg?v=1" alt="" draggable="false" style="width:${(f[0] / MAXW * 100).toFixed(2)}%"${i ? '' : ' class="on"'}>`).join('')}</div></div>`;
  const imgs = el.querySelectorAll('img');
  let frame = 0, frameAt = 0;
  const show = k => { imgs[frame].classList.remove('on'); frame = k % imgs.length; imgs[frame].classList.add('on'); };
  document.body.appendChild(el);

  const W = () => el.offsetWidth || 60;
  let x = 0, y = 0, side = 'left', state = 'off', target = 0, speed = 0, then = 0, raf = 0, nextAt = 0;
  let lastInput = Date.now(), timer = 0;

  const place = () => { el.style.transform = `translate(${x}px, ${y}px)`; };
  const busy = () => document.hidden || document.querySelector('.card:not([hidden]), #more:not([hidden]), #view:not([hidden]), .results:not(:empty), dialog[open]');
  const set = (...c) => { el.classList.remove('walk', 'run', 'peek', 'hop'); el.classList.add(...c.filter(Boolean)); };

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
    el.hidden = false; place();
    walked = 0; nextStop = stopAfter();
    go('in', CREEP * wide());
  }
  // it creeps: slow steps, and every so often it stops, looks around, and only then dares a little further
  const wide = () => Math.min(1.6, Math.max(1, innerWidth / 700));   // on big screens the way is longer: slightly bigger steps, fewer stops
  const CREEP = 30, stopAfter = () => (70 + Math.random() * 90) * wide();
  let walked = 0, nextStop = 0;
  // standing still: drawing 7 (index 6) has both fingers together on the ground; drawing 8 (index 7) lifts one a little
  const STAND = 6, LIFT = 7;
  const faceIn = () => el.classList.toggle('left', side === 'right');
  function tap(st){   // taps one finger a few times, as if thinking
    let n = 0;
    const t = () => { if (state !== st) return; show(n % 2 ? STAND : LIFT); if (++n < 6) setTimeout(t, n % 2 ? 160 : 230); };
    t();
  }
  function lookBack(st){   // turns to glance behind it, then back
    setTimeout(() => { if (state === st) el.classList.toggle('left'); }, 200);
    setTimeout(() => { if (state === st) el.classList.toggle('left'); }, 1100);
  }
  function fidget(st){ const r = Math.random(); if (r < .4) tap(st); else if (r < .75) lookBack(st); else set('peek'); }
  function pause(){
    state = 'pause'; set(); show(STAND); fidget('pause');
    setTimeout(() => { if (state === 'pause') { faceIn(); walked = 0; nextStop = stopAfter(); go('in', CREEP * wide()); } }, 1500 + Math.random() * 900);
  }
  function go(s, v){ state = s; speed = v; set(s === 'flee' ? 'run' : null, 'walk'); then = performance.now(); cancelAnimationFrame(raf); raf = requestAnimationFrame(step); }
  function step(now){
    const dt = Math.min(.05, (now - then) / 1000); then = now;
    const home = side === 'left' ? -W() - 8 : innerWidth + 8;
    const goal = state === 'in' ? target : home;
    const d = goal - x, move = Math.sign(d) * Math.min(Math.abs(d), speed * dt);
    x += move; place(); walked += Math.abs(move);
    const every = state === 'flee' ? 35 : state === 'in' ? 130 / wide() : 90;   // ms per drawing: tiptoeing in, a bit quicker out, a scurry when it runs
    if (now - frameAt >= every) { frameAt = now; show(frame + 1); }
    if (state === 'in' && walked >= nextStop && Math.abs(goal - x) > 40) return pause();
    if (Math.abs(goal - x) > .5) { raf = requestAnimationFrame(step); return; }
    if (state === 'in') return linger();
    // back home
    state = 'off'; el.hidden = true; set();
    schedule(preview ? 8000 : 15000 + Math.random() * 15000);   // back again in 15–30 s
  }
  function linger(){
    state = 'wait'; set(); show(STAND); fidget('wait');   // made it to the middle: stands, fidgets
    // then another little thing, and sometimes a moment of courage: a small hop, as if saying hello
    setTimeout(() => { if (state === 'wait') { faceIn(); set(); show(STAND); Math.random() < .4 ? set('hop') : fidget('wait'); } }, 1900);
    setTimeout(() => { if (state === 'wait') { faceIn(); leave(); } }, 4200 + Math.random() * 2000);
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
  addEventListener('resize', () => { if (state !== 'off') flee(); });

  const preview = /[?&]shy\b/.test(location.search);   // ?shy: comes out soon, for trying it
  schedule(preview ? 2000 : 5000 + Math.random() * 4000);   // first visit: after 5–9 s of quiet
  window.__shyGlove = {appear:() => { lastInput = 0; state = 'off'; tryAppear(); }};   // for testing
})();
