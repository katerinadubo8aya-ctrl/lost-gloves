/* The gloves that circled the globe in the intro fall to the bottom of the page when the footer comes into view.
   A small physics world: gravity, a soft bounce, friction that turns sliding into rolling, and gloves that knock
   into each other and settle into a pile on the floor. It runs once per visit and stops when everything is still.
   The gloves can be dragged and thrown; a hand rises from the floor, wears the one dropped on it and
   takes it away; then the next person's hand comes up.
   Decorative: aria-hidden. Reduced motion: the pile and the hand are simply there, already settled. */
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
  box.appendChild(cv); document.body.appendChild(box);   // last on the page, so the pile is drawn over anything else down there
  const ctx = cv.getContext('2d');

  const RR = (x, y, w, h, r, t) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}"${t ? ` transform="${t}"` : ''}/>`;
  // the drawn gloves, the same ones that circle the globe; each keeps its own proportions
  const imgs = G.gloves.map(g => Object.assign(new Image(), {src:g.src}));
  const aspect = G.gloves.map(g => g.aspect);
  const YELLOW = '#fece0a';   // the gloves' own yellow
  // the same glove, worn, as a thumbs-up: a fist with the thumb up, in the glove's own colour
  // seen from the side: the thumb tilted up and out, the four fingers curled into the palm, stacked one above another
  const THUMB = RR(16, 2, 13, 28, 6.5, 'rotate(-20 22 30)') + RR(12, 22, 22, 29, 8)
    + [[23, 28], [31, 27], [39, 25], [47, 20]].map(([y, w]) => RR(22, y, w, 8, 4)).join('') + RR(13, 49, 22, 13, 3);
  // hand-drawn details, like the drawn gloves: slightly wavy knuckle lines, a seam on the thumb, uneven ribs on the cuff
  const THUMB_DET = 'M27 31q11-1.2 22 .3M27 39q10 .8 20-.4M27 47q8-.6 15 .4M21.5 9q-1.6 8 .8 15M17.5 52.5q.4 3.5-.3 7M23.5 52q.5 4 .1 7.5M29.5 52.5q-.3 3.6.3 7M15 49.5q10 1 20-.2';
  // (built for each glove colour up front, so the thumbs-up is ready the moment it is needed)
  const thumbs = {};
  const thumbImg = c => thumbs[c] || (thumbs[c] = Object.assign(new Image(), {src:'data:image/svg+xml,' + encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-6 -6 76 76" width="152" height="152">`
    // in the drawn gloves' style: a thin black outline (the fill sits a hair off it, as if drawn by hand), no shadow
    + `<g fill="#000" stroke="#000" stroke-width="2.3" stroke-linejoin="round">${THUMB}</g>`
    + `<g fill="${c}" transform="translate(-.2 .15)">${THUMB}</g><g fill="none" stroke="#000" stroke-width=".65" stroke-linecap="round"><path d="${THUMB_DET}"/></g></svg>`)}));
  thumbImg(YELLOW);

  // a bare hand in a coat sleeve rises out of the floor and waits: drop a glove on it and it puts the glove on
  const HAND = RR(16.5, 10, 6, 24, 3) + RR(23.5, 7, 6, 26, 3) + RR(30.5, 8, 6, 25, 3) + RR(37.5, 12, 5.5, 21, 2.75)
    + RR(7, 27, 6, 15, 3, 'rotate(-35 10 34)') + RR(16, 27, 27, 22, 9) + RR(20, 44, 19, 18, 4);
  // a new person each time: their own skin and their own coat
  const PEOPLE = [['#f2cfae', '#111'], ['#a8714a', '#2f3e5c'], ['#e0b089', '#6b2b2b'], ['#7a4e2d', '#3d4f3a'], ['#f6dcc6', '#5a5a5a'], ['#c68e62', '#111']]
    .map(([skin, coat]) => { const im = new Image(); im.src = 'data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="-6 -6 76 76" width="152" height="152">`
      + `<g fill="#000" stroke="#000" stroke-width="2.3" stroke-linejoin="round">${HAND}</g>`
      + `<g fill="${skin}">${HAND}</g></svg>`); return {img:im, coat}; });
  const RU = document.documentElement.lang === 'ru';
  const T = {try:RU ? 'Примерьте' : 'Try one on', row:n => RU ? `${n} подряд` : `${n} in a row`,
             miss:b => RU ? `Мимо! Рекорд: ${b}` : `Missed! Best: ${b}`};
  // a little game: hands come up one after another at different spots; each glove you give makes the next one quicker
  // and less patient; miss one and it all starts again, slow. The first hand of a round waits for as long as it takes.
  // wait → rise → up (waits for a glove) → cheer (puts it on, thumbs up) → down (leaves with it) → gap → the next person rises
  //                       up → miss (time's up: shakes its head) → down (empty) → gap → …
  const HAND_AT = 1.8;
  let hand = {x:0, y:1e6, ty:0, phase:'wait', t:0, who:0, rise:reduce ? .01 : .9, cheerFor:1, down:.6, gap:.6}, HS = 70, worn = null;
  const game = {streak:0, best:+(localStorage.getItem('lg-glove-best') || 0), limit:0, msg:''};
  const pace = () => Math.pow(.87, game.streak);
  const dur = {rise:() => reduce ? .01 : Math.max(.22, .9 * pace()), cheer:() => reduce ? .01 : Math.max(.7, 1.2 * pace()),
               down:() => reduce ? .01 : Math.max(.22, .6 * pace()), gap:() => reduce ? .01 : Math.max(.1, .6 * pace()),
               wait:() => Math.max(1.1, 4.5 * pace())};
  const setPhase = ph => { hand.phase = ph; hand.t = 0; };
  function newSpot(){   // anywhere along the bottom, away from the last one
    const lo = HS * .5, hi = W - HS * .5; let x = hand.x;
    for (let i = 0; i < 12; i++) { x = lo + Math.random() * (hi - lo); if (Math.abs(x - hand.x) > Math.min(W * .3, HS * 2.5)) break; }
    hand.x = x;
  }
  const backOut = t => 1 + 2.2 * Math.pow(t - 1, 3) + 1.2 * Math.pow(t - 1, 2);

  let held = null, grab = {x:0, y:0}, W = 0, H = 0, DPR = 1, S = 56, bodies = [], running = false, started = false, still = 0, last = 0;
  function size(){
    DPR = Math.min(2, devicePixelRatio || 1);
    W = document.documentElement.clientWidth; H = Math.round(innerHeight * 1.5);
    S = W >= 900 ? 92 : Math.min(72, Math.max(52, W * .14));   // bigger on desktop
    cv.style.height = H + 'px'; cv.width = W * DPR; cv.height = H * DPR;
    HS = S * 1.35; hand.ty = H - HS * 1.15;
    hand.x = hand.x ? Math.min(W - HS * .5, Math.max(HS * .5, hand.x)) : W - HS * .5;   // the first one at the right edge
  }

  function spawn(){
    // more gloves than circled the globe, so they make a real pile; more of them land in the middle
    const n = W < 600 ? 26 : 30, half = Math.min(W / 2 - S, W < 900 ? 440 : 600);
    // they appear right under the header of the last screen of the page: seen at once, both while still scrolling and at the very end
    const hd = document.querySelector('header'), top = H - innerHeight + Math.max(0, hd ? hd.getBoundingClientRect().bottom : 0);
    bodies = Array.from({length:n}, (_, i) => ({
      img:imgs[i % imgs.length], k:i % imgs.length, r:S * .48,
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
    // the hand: hidden under the floor, then it rises with a little overshoot; a thumbs-up when it gets a glove
    const low = H + HS * 1.2, ph = hand.phase; hand.t += dt;
    if (ph === 'wait') { hand.y = low; if (clock >= HAND_AT) setPhase('rise'); }
    else if (ph === 'rise') { const t = Math.min(1, hand.t / hand.rise); hand.y = low + (hand.ty - low) * backOut(t); if (t === 1) setPhase('up'); }
    else if (ph === 'up') { hand.y = hand.ty; if (game.limit && hand.t > game.limit) miss(); }
    else if (ph === 'cheer') { hand.y = hand.ty; if (hand.t >= hand.cheerFor) setPhase('down'); }
    else if (ph === 'miss') { hand.y = hand.ty; if (hand.t > .6) setPhase('down'); }
    else if (ph === 'down') { const t = Math.min(1, hand.t / hand.down); hand.y = hand.ty + (low - hand.ty) * t * t;
      if (t === 1) { worn = null; hand.who++; newSpot(); setPhase('gap'); } }   // off it goes, glove and all (or none)
    else if (ph === 'gap') { hand.y = low; if (hand.t >= hand.gap) { hand.rise = dur.rise(); game.limit = game.streak ? dur.wait() : 0; setPhase('rise'); } }
    else hand.y = low;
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
      // the hand and its sleeve are solid: gloves are pushed aside, and lifted as the hand comes up
      for (const b of bodies) {
        if (b === held) continue;
        let dx = b.x - hand.x, dy = b.y - hand.y, d = Math.hypot(dx, dy), m = HS * .42 + b.r;
        if (d < m && d > 0) {
          const nx = dx / d, ny = dy / d, vn = b.vx * nx + b.vy * ny;
          b.x = hand.x + nx * m; b.y = hand.y + ny * m;
          if (vn < 0) { b.vx -= 1.2 * vn * nx; b.vy -= 1.2 * vn * ny; }
        }
        // away from the hand, toward the open side (never into a wall)
        let sg = dx < 0 ? -1 : 1;
        if (sg < 0 && hand.x - HS * .45 - 2 * b.r < 0) sg = 1; else if (sg > 0 && hand.x + HS * .45 + 2 * b.r > W) sg = -1;
        if (k === 0 && hand.y < H && b.y < hand.y + HS * .2 && Math.abs(dx) < HS * .45 + b.r) b.vx += sg * 1500 * dt;   // nothing rests on the hand or above it
        m = HS * .24 + b.r;
        if (b.y > hand.y && Math.abs(dx) < m) { b.x = hand.x + sg * m; if (b.vx * sg < 0) b.vx = 0; }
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

  const handAngle = () => hand.phase === 'miss' ? Math.sin(hand.t * 34) * .12 * (1 - hand.t / .6)   // shakes its head: no glove
    : 0;
  // after the glove goes on: a beat with the open gloved hand, then it pops into a thumbs-up
  const ON = .16, thumbUp = () => hand.phase === 'down' || (hand.phase === 'cheer' && (reduce || hand.t > ON));
  const popScale = () => { if (hand.phase !== 'cheer' || reduce) return 1; const t = Math.min(1, Math.max(0, (hand.t - ON) / .28));
    return t <= 0 ? 1 : 1 + .22 * Math.sin(t * Math.PI) * (1 - t * .4); };
  function miss(){
    game.msg = T.miss(game.best); game.streak = 0; setPhase('miss');
    hand.down = dur.down(); hand.gap = .9;
  }
  function wear(b){   // dropped on the hand: it puts the glove on, gives a thumbs-up, and leaves with it; a new glove falls to replace it
    bodies.splice(bodies.indexOf(b), 1); worn = b;
    game.streak++; game.msg = '';
    if (game.streak > game.best) { game.best = game.streak; try { localStorage.setItem('lg-glove-best', game.best); } catch (e) {} }
    hand.cheerFor = dur.cheer(); hand.down = dur.down(); hand.gap = dur.gap(); setPhase('cheer');
    const k = Math.random() * imgs.length | 0;
    bodies.push({img:imgs[k], k, r:S * .48, x:S + Math.random() * (W - 2 * S), y:H - innerHeight - S,
      vx:(Math.random() - .5) * 160, vy:0, a:Math.random() * 6.28, flip:Math.random() < .5 ? -1 : 1, w:(Math.random() - .5) * 8, ph:Math.random() * 6.28});
  }
  function drawGlove(b){
    if (!b.img.complete || b.y < -S) return;
    ctx.save(); ctx.translate(b.x, b.y); ctx.rotate(b.a); ctx.scale(b.flip, 1);
    const h = S * 1.45, w = h * aspect[b.k];   // tall drawings: about as tall as the old square gloves, narrower
    ctx.drawImage(b.img, -w / 2, -h / 2, w, h); ctx.restore();
  }
  function draw(){
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0); ctx.clearRect(0, 0, W, H);
    for (const b of bodies) if (b !== held) drawGlove(b);
    const who = PEOPLE[hand.who % PEOPLE.length];
    if (hand.y < H + HS && who.img.complete) {
      // the sleeve, straight down out of the floor
      const sw = HS * .5, top = hand.y + HS * .3;
      ctx.fillStyle = who.coat; ctx.beginPath(); ctx.roundRect ? ctx.roundRect(hand.x - sw / 2, top, sw, H - top + 20, [8, 8, 0, 0]) : ctx.rect(hand.x - sw / 2, top, sw, H - top + 20); ctx.fill();
      // the hand (and the glove it wears), turning from the wrist; once gloved, a thumbs-up
      const px = hand.x, py = hand.y + HS * .4, up = worn && thumbUp(), th = up && thumbImg(YELLOW);
      ctx.save(); ctx.translate(px, py); ctx.rotate(handAngle()); const sc = popScale(); ctx.scale(sc, sc); ctx.translate(0, -HS * .4 - HS * .08);
      if (th && th.complete) ctx.drawImage(th, -HS * .45, -HS * .53, HS * 1.06, HS * 1.06);   // nudged right: its cuff sits on the sleeve
      else {
        ctx.drawImage(who.img, -HS / 2, -HS / 2, HS, HS);
        if (worn && worn.img.complete) { const gh = HS * 1.2, gw = gh * aspect[worn.k]; ctx.drawImage(worn.img, -gw / 2, -gh * .52, gw, gh); }
      }
      ctx.restore();
    }
    if (held) drawGlove(held);   // the one in your hand is drawn on top
    // a small pill above the hand (so the pile never hides it): what to do, the score, or the miss; a bar for the time left
    const label = hand.phase === 'miss' || (hand.phase === 'down' && !worn) ? game.msg
      : hand.phase === 'up' || hand.phase === 'rise' ? (game.streak ? T.row(game.streak) : game.msg || T.try) : '';
    if (label && hand.y < H) {
      ctx.font = '500 13px Inter, system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      const tw = ctx.measureText(label).width + 24, lx = Math.min(W - tw / 2 - 8, Math.max(tw / 2 + 8, hand.x)), ly = hand.y - HS * .62 - 22;
      const pill = () => { ctx.beginPath(); ctx.roundRect ? ctx.roundRect(lx - tw / 2, ly - 14, tw, 28, 14) : ctx.rect(lx - tw / 2, ly - 14, tw, 28); };
      ctx.fillStyle = '#fff'; ctx.shadowColor = 'rgba(0,0,0,.12)'; ctx.shadowBlur = 10; ctx.shadowOffsetY = 2; pill(); ctx.fill();
      ctx.shadowColor = 'transparent';
      if (game.limit && hand.phase === 'up') {   // time left: a yellow bar along the bottom of the pill, running out
        ctx.save(); pill(); ctx.clip(); ctx.fillStyle = '#ffd400';
        ctx.fillRect(lx - tw / 2, ly + 10, tw * Math.max(0, 1 - hand.t / game.limit), 4); ctx.restore();
      }
      ctx.fillStyle = '#111'; ctx.fillText(label, lx, ly);
    }
  }

  function tick(now){
    const dt = Math.min(.033, (now - last) / 1000 || .016); last = now;
    const n = Math.ceil(dt / (1 / 240));
    for (let i = 0; i < n; i++) step(dt / n);
    draw();
    const moving = !!held || !(hand.phase === 'up' && !game.limit) || bodies.some(b => Math.abs(b.vx) + Math.abs(b.vy) > 6 || Math.abs(b.w) > .05);
    still = moving ? 0 : still + dt;
    if (still < .6) requestAnimationFrame(tick); else running = false;   // everything at rest: stop
  }

  function drop(){
    if (started) return; started = true;
    size(); spawn();
    if (reduce) { for (let i = 0; i < 2400; i++) step(1 / 240); draw(); return; }   // the hand is already up, too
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
    if ((hand.phase === 'up' || (hand.phase === 'rise' && hand.t > hand.rise * .4)) && Math.hypot(held.x - hand.x, held.y - hand.y) < HS * .6) {
      wear(held); held = null; document.documentElement.style.cursor = ''; wake(); return;
    }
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
