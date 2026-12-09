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

  let cx = 0, W = 0, H = 0, DPR = 1, S = 56, bodies = [], running = false, started = false, still = 0, last = 0;
  function size(){
    DPR = Math.min(2, devicePixelRatio || 1);
    W = document.documentElement.clientWidth; H = Math.round(innerHeight * 1.3);
    S = Math.min(72, Math.max(52, W * .14));
    cv.style.height = H + 'px'; cv.width = W * DPR; cv.height = H * DPR;
  }

  function spawn(){
    // they fall unevenly: different sizes, at different moments, mostly into one spot so they land on each other
    cx = W * (.4 + Math.random() * .2); const spread = Math.min(W * .42, S * 7);
    let y = H - innerHeight - S;
    bodies = imgs.map(img => {
      const s = S * (.85 + Math.random() * .3), tilt = (Math.random() - .5) * .9;
      y -= S * (.25 + Math.random() * 1.1);                                   // uneven gaps between them
      const g = Math.random() + Math.random() - 1;                            // more in the middle, some to the sides
      return {
        img, s, r:s * .36, drag:.9975 + Math.random() * .002,
        x:Math.max(s, Math.min(W - s, cx + g * spread)), y,
        vx:(Math.random() - .5) * 60, vy:Math.random() * 60,
        a0:tilt, a:tilt, ph:Math.random() * 6.28, rest:0
      };
    });
  }

  let clock = 0;
  const GRAV = 1900, BOUNCE = .28, PAIR_BOUNCE = .1, FRICTION = .8;
  function step(dt){
    clock += dt;
    for (const b of bodies) {
      b.vy += GRAV * dt;
      b.touch = false;
      if (b.y < H - b.r - 4) { b.vy *= b.drag; b.vx += Math.sin(clock * 3.2 + b.ph) * 180 * dt; }   // air drag and a little flutter on the way down
      b.x += b.vx * dt; b.y += b.vy * dt;
    }
    for (let k = 0; k < 6; k++) {
      // gloves against each other: they land on top and hold, instead of sliding off
      for (let i = 0; i < bodies.length; i++) for (let j = i + 1; j < bodies.length; j++) {
        const A = bodies[i], B = bodies[j], dx = B.x - A.x, dy = B.y - A.y, d = Math.hypot(dx, dy), m = A.r + B.r;
        if (d >= m || d === 0) continue;
        const nx = dx / d, ny = dy / d, push = (m - d) / 2;
        A.x -= nx * push; A.y -= ny * push; B.x += nx * push; B.y += ny * push;
        A.touch = B.touch = true;
        const rv = (B.vx - A.vx) * nx + (B.vy - A.vy) * ny;
        if (rv < 0) {
          const jn = -(1 + PAIR_BOUNCE) * rv / 2;
          A.vx -= jn * nx; A.vy -= jn * ny; B.vx += jn * nx; B.vy += jn * ny;
        }
        // a glove sitting right on top of another doesn't balance there: it tips off to one side, so the pile stays a low mound, never a tower
        if (k === 0 && Math.abs(nx) < .6) {
          const up = A.y < B.y ? A : B, lo = up === A ? B : A;
          up.vx += (up.x < lo.x ? -1 : up.x > lo.x ? 1 : (Math.random() < .5 ? -1 : 1)) * 1400 * dt; up.rest = 0;
        }
        // fabric grips fabric: most of the sideways sliding between them is cancelled
        const tx = -ny, ty = nx, tv = ((B.vx - A.vx) * tx + (B.vy - A.vy) * ty) * .2;
        A.vx += tv * tx; A.vy += tv * ty; B.vx -= tv * tx; B.vy -= tv * ty;
      }
      // floor and walls
      for (const b of bodies) {
        if (b.y > H - b.r) {
          b.y = H - b.r; b.touch = true;
          if (b.vy > 0) b.vy = b.vy > 160 ? -b.vy * BOUNCE : 0;
          b.vx *= FRICTION;
        }
        if (b.x < b.r) { b.x = b.r; b.vx = Math.abs(b.vx) * .3; }
        if (b.x > W - b.r) { b.x = W - b.r; b.vx = -Math.abs(b.vx) * .3; }
      }
    }
    for (const b of bodies) {
      // the pile never grows higher than about two gloves: one that comes to rest higher slides down the side of it
      if (b.touch && b.y < H - S * 1.75) { b.vx += (b.x < cx ? -1 : 1) * 1400 * dt; b.rest = 0; }
      // no turning at all: in the air a glove only rocks a little around its own tilt, like a leaf;
      // the moment it touches something its angle freezes
      if (!b.touch && !b.landed) b.a += (b.a0 + Math.sin(clock * 2.6 + b.ph) * .22 - b.a) * Math.min(1, dt * 5);
      else b.landed = true;
      // settled gloves go to sleep so the pile stays put
      if (b.touch && Math.abs(b.vx) + Math.abs(b.vy) < 25) { b.rest += dt; if (b.rest > .15) { b.vx = 0; b.vy = Math.min(b.vy, 0); } }
      else b.rest = 0;
    }
  }

  function draw(){
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0); ctx.clearRect(0, 0, W, H);
    for (const b of bodies) {
      if (!b.img.complete || b.y < -S) continue;
      ctx.save(); ctx.translate(b.x, b.y); ctx.rotate(b.a);
      ctx.drawImage(b.img, -b.s / 2, -b.s / 2, b.s, b.s); ctx.restore();
    }
  }

  function tick(now){
    const dt = Math.min(.033, (now - last) / 1000 || .016); last = now;
    const n = Math.ceil(dt / (1 / 240));
    for (let i = 0; i < n; i++) step(dt / n);
    draw();
    const moving = bodies.some(b => Math.abs(b.vx) + Math.abs(b.vy) > 8 );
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
