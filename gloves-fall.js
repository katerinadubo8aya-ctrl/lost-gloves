/* The gloves that circled the globe in the intro fall to the bottom of the page when the footer comes into view.
   A small physics world: gravity, a soft bounce, friction that turns sliding into rolling, and gloves that knock
   into each other and settle into a pile on the floor. It runs once per visit and stops when everything is still.
   Decorative: aria-hidden and never catches clicks. Reduced motion: the pile is simply there, already settled. */
(() => {
  const G = window.lgGloves, foot = document.querySelector('main footer:not([hidden])') || document.querySelector('footer');
  if (!G || !foot) return;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

  // a layer glued to the bottom of the page: its floor is the page's floor
  const box = document.createElement('div');
  box.setAttribute('aria-hidden', 'true');
  box.style.cssText = 'position:relative;height:1px;margin-top:-1px;pointer-events:none';   // 1px so it can be watched
  const cv = document.createElement('canvas');
  cv.style.cssText = 'position:absolute;left:0;bottom:0;width:100%;pointer-events:none';
  box.appendChild(cv); document.body.appendChild(box);
  const ctx = cv.getContext('2d');

  const imgs = Array.from({length:G.count}, (_, i) => {
    const im = new Image(); im.src = 'data:image/svg+xml,' + encodeURIComponent(G.svg(G.kinds[i % G.kinds.length], G.colour(i))); return im;
  });

  let held = null, grab = {x:0, y:0}, W = 0, H = 0, DPR = 1, S = 56, bodies = [], running = false, started = false, still = 0, last = 0;
  function size(){
    DPR = Math.min(2, devicePixelRatio || 1);
    W = document.documentElement.clientWidth; H = Math.round(innerHeight * 1.5);
    S = W >= 900 ? 92 : Math.min(72, Math.max(52, W * .14));   // bigger on desktop
    cv.style.height = H + 'px'; cv.width = W * DPR; cv.height = H * DPR;
  }

  function spawn(){
    // more gloves than circled the globe, so they make a real pile; more of them land in the middle
    const n = W < 600 ? 26 : 30, half = Math.min(W / 2 - S, W < 900 ? 440 : 600);
    // they appear right under the header of the last screen of the page: seen at once, both while still scrolling and at the very end
    const hd = document.querySelector('header'), top = H - innerHeight + Math.max(0, hd ? hd.getBoundingClientRect().bottom : 0);
    bodies = Array.from({length:n}, (_, i) => ({
      img:imgs[i % imgs.length], r:S * .36,
      x:W / 2 + (Math.random() + Math.random() - 1) * half, y:top + S * .3 - S * (i * .3 + Math.random() * .6),   // one after another
      vx:(Math.random() - .5) * 160, vy:Math.random() * 80,
      a:Math.random() * 6.28, flip:Math.random() < .5 ? -1 : 1, w:(Math.random() - .5) * 8, ph:Math.random() * 6.28
    }));
  }

  let clock = 0;
  const GRAV = 1900, BOUNCE = .32, PAIR_BOUNCE = .15, FRICTION = .86, AIR = .999;
  function step(dt){
    clock += dt;
    for (const b of bodies) {
      b.vy += GRAV * dt; b.vx *= AIR; b.w *= .995;
      if (b.y < H - b.r - 4) { b.vy *= .9985; b.vx += Math.sin(clock * 3.2 + b.ph) * 260 * dt; }   // light things: air drag and a little flutter on the way down
      b.x += b.vx * dt; b.y += b.vy * dt; b.a += b.w * dt;
    }
    if (held) {   // the glove under the finger or cursor follows it, pushing the others out of the way
      held.vx = (grab.x - held.x) * 22; held.vy = (grab.y - held.y) * 22; held.w *= .9;
    }
    for (let k = 0; k < 4; k++) {
      // gloves against each other
      for (let i = 0; i < bodies.length; i++) for (let j = i + 1; j < bodies.length; j++) {
        const A = bodies[i], B = bodies[j], dx = B.x - A.x, dy = B.y - A.y, d = Math.hypot(dx, dy), m = A.r + B.r;
        if (d >= m || d === 0) continue;
        const nx = dx / d, ny = dy / d, push = (m - d) / 2;
        A.x -= nx * push; A.y -= ny * push; B.x += nx * push; B.y += ny * push;
        const rv = (B.vx - A.vx) * nx + (B.vy - A.vy) * ny;
        if (rv < 0) {
          const jn = -(1 + PAIR_BOUNCE) * rv / 2;
          A.vx -= jn * nx; A.vy -= jn * ny; B.vx += jn * nx; B.vy += jn * ny;
          A.vx *= .98; B.vx *= .98;
          A.w *= .5; B.w *= .5;   // touching another glove stops the turning
        }
      }
      // floor and walls
      for (const b of bodies) {
        if (b.y > H - b.r) {
          b.y = H - b.r;
          if (b.vy > 0) b.vy = b.vy > 120 ? -b.vy * BOUNCE : 0;
          b.vx *= FRICTION; b.w *= .5;   // they spin only in the air: on the floor the turning stops at once, no rolling
        }
        // one that comes to rest high on top of the pile slides down its side, so the pile never reaches the links
        if (k === 0 && b !== held && b.y < H - S * 1.7 && Math.abs(b.vy) < 60) b.vx += (b.x < W / 2 ? -1 : 1) * 900 * dt;
        if (b.x < b.r) { b.x = b.r; b.vx = Math.abs(b.vx) * .4; }
        if (b.x > W - b.r) { b.x = W - b.r; b.vx = -Math.abs(b.vx) * .4; }
      }
    }
  }

  function draw(){
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0); ctx.clearRect(0, 0, W, H);
    for (const b of bodies) {
      if (!b.img.complete || b.y < -S) continue;
      ctx.save(); ctx.translate(b.x, b.y); ctx.rotate(b.a); ctx.scale(b.flip, 1);
      ctx.drawImage(b.img, -S / 2, -S / 2, S, S); ctx.restore();
    }
  }

  function tick(now){
    const dt = Math.min(.033, (now - last) / 1000 || .016); last = now;
    const n = Math.ceil(dt / (1 / 240));
    for (let i = 0; i < n; i++) step(dt / n);
    draw();
    const moving = !!held || bodies.some(b => Math.abs(b.vx) + Math.abs(b.vy) > 6 || Math.abs(b.w) > .05);
    still = moving ? 0 : still + dt;
    if (still < .6) requestAnimationFrame(tick); else running = false;   // everything at rest: stop
  }

  function drop(){
    if (started) return; started = true;
    size(); spawn();
    if (reduce) { for (let i = 0; i < 2400; i++) step(1 / 240); draw(); return; }
    running = true; last = performance.now(); requestAnimationFrame(tick);
  }

  function wake(){ if (!running) { running = true; still = 0; last = performance.now(); requestAnimationFrame(tick); } }

  // pick the gloves up: drag them with the mouse or a finger and throw them; a quick tap tosses one into the air
  function at(e){
    const R = cv.getBoundingClientRect(), x = e.clientX - R.left, y = e.clientY - R.top;
    let best = null, bd = 1e9;
    for (const b of bodies) { const d = Math.hypot(b.x - x, b.y - y); if (d < S * .55 && d < bd) { bd = d; best = b; } }
    return {b:best, x, y};
  }
  let downAt = 0, moved = 0;
  addEventListener('pointerdown', e => {
    if (!started || e.button > 0) return;
    const h = at(e); if (!h.b) return;
    e.preventDefault(); held = h.b; grab = {x:h.x, y:h.y}; downAt = performance.now(); moved = 0;
    document.documentElement.style.cursor = 'grabbing'; wake();
  });
  addEventListener('pointermove', e => {
    if (held) { const h = at(e); moved += Math.hypot(h.x - grab.x, h.y - grab.y); grab = {x:Math.max(S / 2, Math.min(W - S / 2, h.x)), y:Math.max(S / 2, Math.min(H - held.r, h.y))}; return; }
    if (started && e.pointerType === 'mouse') document.documentElement.style.cursor = at(e).b ? 'grab' : '';
  });
  const letGo = () => {
    if (!held) return;
    if (moved < 6 && performance.now() - downAt < 300) { held.vy = -700 - Math.random() * 300; held.vx = (Math.random() - .5) * 300; }   // a tap: it hops up
    held.w = Math.max(-9, Math.min(9, held.vx / held.r * .35 + (Math.random() - .5) * 4));   // thrown things turn in the air
    held.vx = Math.max(-2400, Math.min(2400, held.vx)); held.vy = Math.max(-2400, Math.min(2400, held.vy));
    held = null; document.documentElement.style.cursor = ''; wake();
  };
  addEventListener('pointerup', letGo); addEventListener('pointercancel', letGo);
  // on phones, a finger on a glove moves the glove, not the page
  addEventListener('touchstart', e => { if (started && at(e.touches[0]).b) e.preventDefault(); }, {passive:false});
  addEventListener('touchmove', e => { if (held) e.preventDefault(); }, {passive:false});

  // start just before the very bottom of the page comes into view
  new IntersectionObserver((es, o) => { if (es.some(e => e.isIntersecting)) { o.disconnect(); drop(); } }, {rootMargin:'0px 0px 40% 0px'}).observe(box);   // a little before the very end, so there is no wait
  addEventListener('resize', () => { if (!started) return; const oldW = W; size(); bodies.forEach(b => b.x = Math.min(W - b.r, b.x * W / oldW)); wake(); });
})();
