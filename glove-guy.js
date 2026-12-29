/* The shy glove.
   A yellow glove walks on two fingers. It only comes out when the visitor goes quiet,
   creeps in from a side edge, looks around, and leaves. Any sign of attention
   (pointer coming close, a tap, a key, a scroll) and it runs back the way it came.
   Decorative only: aria-hidden, never catches clicks, and skipped entirely for reduced motion. */
(() => {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  const css = `
.gg{position:fixed;left:0;top:0;z-index:4;width:64px;height:84px;pointer-events:none;will-change:transform}
.gg .flip{width:100%;height:100%;transform-origin:50% 100%}
.gg.left .flip{transform:scaleX(-1)}
.gg svg{display:block;width:100%;height:100%;overflow:visible}
.gg .body{transform-origin:36px 86px}
.gg .leg{transform-box:view-box}
.gg .l{transform-origin:29.5px 50px}.gg .r{transform-origin:38.5px 50px}
.gg.walk .l{animation:gg-step .5s ease-in-out infinite}
.gg.walk .r{animation:gg-step .5s ease-in-out infinite reverse}
.gg.walk .body{animation:gg-bob .25s ease-in-out infinite alternate}
.gg.run .l,.gg.run .r{animation-duration:.2s}
.gg.run .body{animation-duration:.1s}
.gg.look .body{animation:gg-look 1.6s ease-in-out}
.gg.brave .body{animation:gg-wave 1.2s ease-in-out}
@keyframes gg-step{0%{transform:rotate(22deg)}50%{transform:rotate(-22deg)}100%{transform:rotate(22deg)}}
@keyframes gg-bob{from{transform:translateY(0)}to{transform:translateY(-3px)}}
@keyframes gg-look{0%,100%{transform:rotate(0)}30%{transform:rotate(-8deg)}65%{transform:rotate(6deg)}}
@keyframes gg-wave{0%,100%{transform:translateY(0) rotate(0)}25%{transform:translateY(-6px) rotate(-4deg)}50%{transform:translateY(0)}75%{transform:translateY(-4px) rotate(3deg)}}
@media(max-width:600px){.gg{width:52px;height:68px}}`;
  const st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);

  // drawn facing right; flipped with .left. Legs are the index and middle fingers.
  // drawn like the site's hand-drawn gloves: their yellow, a thin black outline, seams and an uneven ribbed cuff
  const Y = '#fece0a', K = '#000';
  const el = document.createElement('div');
  el.className = 'gg'; el.setAttribute('aria-hidden', 'true'); el.hidden = true;
  el.innerHTML = `<div class="flip"><svg viewBox="0 0 70 92" fill="${Y}" stroke="${K}" stroke-width=".75" stroke-linejoin="round" stroke-linecap="round">
  <ellipse cx="36" cy="88" rx="17" ry="2.5" fill="rgba(0,0,0,.12)" stroke="none"/>
  <defs><filter id="gg-out" x="-20%" y="-20%" width="140%" height="140%"><feMorphology in="SourceAlpha" operator="dilate" radius="1.1" result="o"/><feFlood flood-color="#000"/><feComposite in2="o" operator="in"/><feMerge><feMergeNode/><feMergeNode in="SourceGraphic"/></feMerge></filter></defs>
  <g class="body" filter="url(#gg-out)">
    <g class="leg l"><path d="M25.6 47.2c2.4-1.1 6.6-1 8.6.2l-.6 35.6c-.3 2.9-2.4 4.4-4.6 4.2-2.3-.2-4-2-3.9-4.6z" transform="rotate(14 29.5 50)"/><path d="M27.6 80.5q2.3.8 4.6 0" fill="none" transform="rotate(14 29.5 50)"/></g>
    <g class="leg r"><path d="M34.4 48c2.6-1.2 6.5-.8 8.6.4l-.4 35.2c-.4 3-2.5 4.4-4.7 4.3-2.4-.1-4.1-2.1-4-4.7z" transform="rotate(-12 38.5 50)"/><path d="M36.5 81q2.2.9 4.5.1" fill="none" transform="rotate(-12 38.5 50)"/></g>
    <g transform="rotate(-24 34 52)">
      <path d="M22.3 39.6c-4.7-.7-7.2 2.6-6.6 6.1s4.2 5.2 6.7 3.4M22.1 48.2c-4.2-.2-6.2 3.1-5.1 6.2s4.7 3.4 7.1 1.3"/>
      <path d="M21.2 25.5c.4-6.4 6-10.2 13.6-10.1 7.9.2 13.5 3.8 14 10.4l.6 21.4c-.1 7.4-5.6 11.6-13.9 11.4-8.4-.1-14.4-4.6-14.6-11.8z"/>
      <path d="M26.5 27.5c3.2 5.8 3.4 14 1.3 21.6M37.5 23.8q4.2 1.4 7.6 5.2" fill="none" stroke-width=".6"/>
      <path d="M46 38c5.2 1.1 9.1 5.2 10 10.2s-1.2 7-4.1 5.9-5.1-5.1-7-8"/>
      <path d="M18.6 3.2c5.3-1.6 26.1-1.9 31.9-.5l.4 16.4c-5.8 1.3-26.7 1.6-32.6.4z"/>
      <path d="M23.5 4.2q.5 7 0 14M28.6 4q-.4 7.2.2 14.2M33.5 4q.6 7 0 14.3M38.6 4q-.5 7.1.1 14.2M43.4 4.1q.5 7-.1 14M47.6 4.4q-.3 6.8.2 13.8" stroke-width=".55" fill="none"/>
    </g>
  </g></svg></div>`;
  document.body.appendChild(el);

  const W = () => el.offsetWidth || 60;
  let x = 0, y = 0, side = 'left', state = 'off', target = 0, speed = 0, then = 0, raf = 0, nextAt = 0;
  let lastInput = Date.now(), timer = 0;

  const place = () => { el.style.transform = `translate(${x}px, ${y}px)`; };
  const busy = () => document.hidden || document.querySelector('.card:not([hidden]), #more:not([hidden]), #view:not([hidden]), .results:not(:empty), dialog[open]');
  const set = (...c) => { el.classList.remove('walk', 'run', 'look', 'brave'); el.classList.add(...c.filter(Boolean)); };

  function schedule(ms){ clearTimeout(timer); timer = setTimeout(tryAppear, ms); }
  function tryAppear(){
    if (state !== 'off') return;
    const quiet = Date.now() - lastInput;
    if (busy() || quiet < 6000) return schedule(4000 + Math.random() * 4000);
    side = Math.random() < .5 ? 'left' : 'right';
    el.classList.toggle('left', side === 'right');      // walking in from the right means facing left
    const vw = innerWidth, vh = innerHeight, w = W();
    y = vh * (.24 + Math.random() * .3);
    x = side === 'left' ? -w - 4 : vw + 4;
    const reach = Math.min(vw * .3, 70 + Math.random() * 110);
    target = side === 'left' ? reach - w * .4 : vw - reach - w * .6;
    el.hidden = false; place();
    go('in', 45);
  }
  function go(s, v){ state = s; speed = v; set(s === 'flee' ? 'run' : null, 'walk'); then = performance.now(); cancelAnimationFrame(raf); raf = requestAnimationFrame(step); }
  function step(now){
    const dt = Math.min(.05, (now - then) / 1000); then = now;
    const home = side === 'left' ? -W() - 8 : innerWidth + 8;
    const goal = state === 'in' ? target : home;
    const d = goal - x, move = Math.sign(d) * Math.min(Math.abs(d), speed * dt);
    x += move; place();
    if (Math.abs(goal - x) > .5) { raf = requestAnimationFrame(step); return; }
    if (state === 'in') return linger();
    // back home
    state = 'off'; el.hidden = true; set();
    schedule(preview ? 8000 : 45000 + Math.random() * 75000);
  }
  function linger(){
    state = 'wait'; set('look');
    // a moment of courage: sometimes it bobs, as if saying hello
    setTimeout(() => { if (state === 'wait') set(Math.random() < .45 ? 'brave' : 'look'); }, 1700);
    setTimeout(() => { if (state === 'wait') leave(); }, 3400 + Math.random() * 2600);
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

  // first visit: not straight away, let people meet the map first
  const preview = /[?&]shy\b/.test(location.search);   // ?shy: comes out soon, for trying it
  schedule(preview ? 2000 : 18000 + Math.random() * 14000);
  window.__shyGlove = {appear:() => { lastInput = 0; state = 'off'; tryAppear(); }};   // for testing
})();
