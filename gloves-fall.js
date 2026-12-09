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

  let W = 0, H = 0, DPR = 1, S = 56, bodies = [], running = false, started = false, still = 0, last = 0;
  function size(){
    DPR = Math.min(2, devicePixelRatio || 1);
    W = document.documentElement.clientWidth; H = Math.round(innerHeight * 1.3);
    S = Math.min(72, Math.max(52, W * .14));
    cv.style.height = H + 'px'; cv.width = W * DPR; cv.height = H * DPR;
  }

  function spawn(){
    bodies = imgs.map((img, i) => ({
      img, r:S * .36,
      x:S + Math.random() * (W - 2 * S), y:H - innerHeight - S * (1 + i * .45 + Math.random() * .6),   // just above the screen, one after another
      vx:(Math.random() - .5) * 160, vy:Math.random() * 80,
      a:Math.random() * 6.28, w:(Math.random() - .5) * 8, ph:Math.random() * 6.28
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
          // rubbing past each other sets them turning
          const tv = (B.vx - A.vx) * -ny + (B.vy - A.vy) * nx;
          A.w += tv / A.r * .15; B.w -= tv / B.r * .15;
          A.vx *= .98; B.vx *= .98;
        }
      }
      // floor and walls
      for (const b of bodies) {
        if (b.y > H - b.r) {
          b.y = H - b.r;
          if (b.vy > 0) b.vy = b.vy > 120 ? -b.vy * BOUNCE : 0;
          b.vx *= FRICTION; b.w = b.w * .6 + (b.vx / b.r) * .4;   // sliding turns into rolling, which then dies away
        }
        if (b.x < b.r) { b.x = b.r; b.vx = Math.abs(b.vx) * .4; }
        if (b.x > W - b.r) { b.x = W - b.r; b.vx = -Math.abs(b.vx) * .4; }
      }
    }
  }

  function draw(){
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0); ctx.clearRect(0, 0, W, H);
    for (const b of bodies) {
      if (!b.img.complete || b.y < -S) continue;
      ctx.save(); ctx.translate(b.x, b.y); ctx.rotate(b.a);
      ctx.drawImage(b.img, -S / 2, -S / 2, S, S); ctx.restore();
    }
  }

  function tick(now){
    const dt = Math.min(.033, (now - last) / 1000 || .016); last = now;
    const n = Math.ceil(dt / (1 / 240));
    for (let i = 0; i < n; i++) step(dt / n);
    draw();
    const moving = bodies.some(b => Math.abs(b.vx) + Math.abs(b.vy) > 6 || Math.abs(b.w) > .2);
    still = moving ? 0 : still + dt;
    if (still < .6) requestAnimationFrame(tick); else running = false;   // everything at rest: stop
  }

  function drop(){
    if (started) return; started = true;
    size(); spawn();
    if (reduce) { for (let i = 0; i < 2400; i++) step(1 / 240); draw(); return; }
    running = true; last = performance.now(); requestAnimationFrame(tick);
  }

  // start when the very bottom of the page comes into view, so the landing is always seen
  new IntersectionObserver((es, o) => { if (es.some(e => e.isIntersecting)) { o.disconnect(); drop(); } }).observe(box);
  addEventListener('resize', () => { if (!started) return; const oldW = W; size(); bodies.forEach(b => b.x = Math.min(W - b.r, b.x * W / oldW)); if (!running) { running = true; still = 0; last = performance.now(); requestAnimationFrame(tick); } });
})();
