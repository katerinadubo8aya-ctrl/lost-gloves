/* About intro: a dotted Earth in space and one (made-up) dramatic number, played by scrolling.
   Land is drawn as dots, like the gloves on the map; a few of them blink yellow: a glove just lost. */
(() => {
const sec = document.getElementById('intro'); if (!sec) return;
const cv = sec.querySelector('canvas'), ctx = cv.getContext('2d');
const phrases = [...sec.querySelectorAll('.say')], note = sec.querySelector('.note'), hint = sec.querySelector('.hint'), veil = sec.querySelector('.veil'), skip = sec.querySelector('.skip');
const N = 1274900;
const STR = {
  ru:{say:['Каждый день','люди теряют','<b class="num">0</b><sup>*</sup>','перчаток.','Это надо<br>остановить.'],
      note:'* Число выдумано для драматизма. Сколько перчаток теряют на самом деле, никто не считал. Но много.', hint:'Листайте', skip:'Пропустить', loc:'ru'},
  en:{say:['Every day','people lose','<b class="num">0</b><sup>*</sup>','gloves.','This has<br>to stop.'],
      note:'* We made this number up for dramatic effect. Nobody has actually counted. But it’s a lot.', hint:'Scroll', skip:'Skip', loc:'en'}
};
let S = STR.en;
window.introLang = L => {
  S = STR[L] || STR.en;
  phrases.forEach((el, i) => el.innerHTML = S.say[i]);
  note.textContent = S.note; hint.querySelector('span').textContent = S.hint; skip.textContent = S.skip;
  last = -1; draw();
};

/* ---- land dots, unpacked once to unit vectors ---- */
const STEP = 1.8, TOP = 84.0, ROWS = [21,27,33,40,46,52,58,64,70,76,81,87,93,98,104,109,114,119,124,129,134,138,143,147,151,155,159,163,167,170,173,176,179,182,184,187,189,191,193,194,196,197,198,199,199,200,200,200,200,199,199,198,197,196,195,193,191,190,187,185,183,180,177,174,171,168,164,161,157,153,149,144,140,135,131,126,121,116,111];
const BITS = Uint8Array.from(atob('AAAAsAEAAH4AAgD6RwABAKAfACEAABY+AMJhADCMDwDgFwCA6/gBQPr/AF+u5gcw4P9/yv+1xAPw//7///3/j3gEfP7////i/7+Mw8D/////f/j/PwICgPv/////B///BwMAwPv///9/Djj8f7gAAHD+////BwEQ8P/hAwCI+f///38wAAH8//sBAAz4////f2AAAMD/3z8A4P3//////xAAAMD/v38AAPv//////wcAAAD4//8TAAD+//////8PAAAAwP//zwAA/P///////wAAAADw//8HAAD4/3n/////BQAAAID//38AAACfD+f///9/AAAAAID//x8AAMBHHpz///9/CAAAAAD8//8AAAB4tPvn////HQIAAAAA/P9/AAAAeED5n////2MQAAAAAMD//wcAAAAORP73////NwYAAAAAgP//BwAAAOADwP////+PHAAAAAAA8P8/AAAAgP8A+P////8DAwAAAAAA8P8fAAAAwP9z+P////8fAAAAAAAAAP9nAAAAAPz//7//////AQAAAAAAAOA/IAAAAID////f/////wAAAAAAAABAP0AAAACA//9/fvj///8DAAAAAAAAAPQDCAAAAPj//9+f4P//fwEAAAAAAAAA8IABAAAA/P//z//g//+fAAAAAAAAAADgIQgAAAD4//9//wP/+RcAAAAAAAAAAAAfAwYAAID////nP8APfgIAAAAAAAAAAAB/AAAAAOD////zB/ABPyAAAAAAAAAAAAD4AAAAAPD////3AeAB/EAAAAAAAAAAAADAAwAAAMD/////AYAD8AMDAAAAAAAAAAAACAAAAAD+////AwA4ADwAAAAAAAAAAAAAAOEPAACA/////wMAAxABAAAAAAAAAAAAAMD+BwAA4P////8AQAEEEAMAAAAAAAAAAAAA/wcAAPD///8/AIAABIAAAAAAAAAAAAAAgP8fAAAw8f//DwAAwAYGAAAAAAAAAAAAAMD/HwAAAMD//wcAAICCAwAAAAAAAAAAAADg/x8AAADA//8DAAAAxwcBAAAAAAAAAAAA8P8/AAAAwP//AQAAAMYLBAAAAAAAAAAAAPD//wAAAMD//wAAAADGG2gAAAAAAAAAAADw//8HAACA/38AAAAABgD4EQAAAAAAAAAA+P//DwAAwP8fAAAAAAQA8AUAAAAAAAAAAPz//wcAAOD/DwAAAAAcAFwgAAAAAAAAAAD+//8AAAD4/wEAAAAAgAAQAAAAAAAAAADA//8PAACA/z8AAAAAAAAgAAAAAAAAAAAA/P9/AAAA/P9BAAAAAAAcAQAAAAAAAAAA4P//AQAA8P+HAQAAAAA+BgAAAAAAAAAAgP//AQAA8P/jAAAAAIB/BwAQAAAAAAAAgP9/AAAA/H84AAAAAPD/AQAAAAAAAAAA8P8PAACA/4cDAAAAwP8/AAAAAAAAAADA/x8AAAD8HwYAAADg/38AAAAAAAAAAID/BwAAAPwfBgAAAPD//wAAAAAAAAAA4P8AAACA/wAAAAAA/v8fAAAAAAAAAAD/BwAAAPwHAAAAAPj/PwAAAAAAAACA/wMAAAD8AQAAAAD8/w8AAAAAAAAA8D8AAACAHwAAAADg/38AAAAAAAAAgH8AAAAAHwAAAADAg38AAAAAAAAA4B8AAAAAAAAAAAAI4AcAAAAAAAAAfwAAAAAAAAAAAACAD0AAAAAAAIA/AAAAAAAAAAAAAKAAEAAAAAAA+AAAAAAAAAAAAAAAACAAAAAAAHgAAAAAAAAAAAAAQAADAAAAAIADAAAAAAAAAAAAAAABAAAAAOAAAAAAAAAAAAAAAAgAAAAAgAcAAAAAAAAAAAAAAAAAAADgAAAAAAAAAgAAAAAAAAAAgAEAAAAAAAAAAAAAAAAAABAAAAAAAAAAAAAAAAAAADAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA='), c => c.charCodeAt(0));
const land = [];
{ let k = 0, lat = TOP;
  for (const cols of ROWS) {
    const la = lat * Math.PI / 180;
    for (let i = 0; i < cols; i++, k++) if (BITS[k >> 3] >> (k & 7) & 1) {
      const lo = (-180 + (i + .5) * 360 / cols) * Math.PI / 180;
      land.push([Math.cos(la) * Math.sin(lo), Math.sin(la), Math.cos(la) * Math.cos(lo)]);
    }
    lat -= STEP;
  }
}
// gloves being lost right now: random land dots that blink yellow, each on its own clock
const lost = Array.from({length:70}, () => ({p:land[Math.random() * land.length | 0], t:Math.random() * 6, d:2.5 + Math.random() * 4}));
const stars = Array.from({length:260}, () => [Math.random(), Math.random(), Math.random() * .9 + .2, Math.random()]);

const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
let W = 0, H = 0, DPR = 1, p = 0, last = -1, spin = 0, prevT = 0, live = true;
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const ease = t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
const outQ = t => 1 - Math.pow(1 - t, 3);

function size(){
  DPR = Math.min(2, devicePixelRatio || 1);
  W = cv.clientWidth; H = cv.clientHeight;
  cv.width = W * DPR; cv.height = H * DPR;
}

// timeline (0..1 of the scroll through the section): one phrase at a time slides in from the left,
// holds, and leaves to the right; the last one stays, then the Earth rushes up and the page comes in
const WIN = [[.04,.22],[.19,.37],[.34,.56],[.50,.68],[.64,.86]];
function phrasesAt(p){
  phrases.forEach((el, i) => {
    const [a, b] = WIN[i], t = clamp((p - a) / (b - a));
    const lastOne = i === phrases.length - 1;
    let x, o;
    if (t <= .4) { const e = outQ(t / .4); x = -(1 - e); o = e; }
    else if (t <= .7 || lastOne) { x = 0; o = 1; }
    else { const e = ease((t - .7) / .3); x = e; o = 1 - e; }
    if (p <= a || (!lastOne && p >= b)) o = 0;
    const w = el.offsetWidth;
    el.style.transform = `translate(-50%,-50%) translateX(${x * (W / 2 + w / 2 + 24)}px)`;
    el.style.opacity = o;
  });
  // the number counts up while it slides in
  const num = sec.querySelector('.num');
  if (num) { const [a] = WIN[2], t = clamp((p - a) / ((WIN[2][1] - a) * .55)); num.textContent = Math.round(N * outQ(t)).toLocaleString(S.loc); }
  note.style.opacity = clamp((p - WIN[2][0] - .05) / .05) * (1 - clamp((p - .88) / .05));
  hint.style.opacity = 1 - clamp(p / .04);
  const out = clamp((p - .86) / .14);
  veil.style.opacity = ease(clamp((out - .35) / .65));
  if (p > WIN[4][0]) phrases[phrases.length - 1].style.opacity = 1 - clamp(out / .5);
  skip.style.opacity = 1 - clamp(out / .3);
  return out;
}

function draw(now = performance.now()){
  const dt = prevT ? Math.min(.05, (now - prevT) / 1000) : 0; prevT = now;
  if (!reduce) spin += dt * .06;
  const out = phrasesAt(p);
  const c = ctx; c.setTransform(DPR, 0, 0, DPR, 0, 0); c.clearRect(0, 0, W, H);
  // stars drift a little with the scroll
  for (const [x, y, r, tw] of stars) {
    c.globalAlpha = .25 + .5 * (reduce ? .5 : (Math.sin(now / 900 + tw * 40) * .5 + .5)) * tw;
    c.fillStyle = '#fff'; c.fillRect(((x * W - p * 60 * r) % W + W) % W, y * H, r, r);
  }
  c.globalAlpha = 1;
  // the Earth: grows a bit while you read, then rushes at you for the hand-over
  const R0 = Math.min(W, H) * (W > H ? .38 : .46);
  const R = R0 * (1 + p * .12) * (1 + 7 * Math.pow(out, 2.2));
  const cx = W / 2, cy = H / 2 + R0 * .08 + out * R0 * .9;
  // night side glow
  const g = c.createRadialGradient(cx, cy, R * .9, cx, cy, R * 1.18);
  g.addColorStop(0, 'rgba(255,255,255,.09)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  c.fillStyle = g; c.beginPath(); c.arc(cx, cy, R * 1.18, 0, 7); c.fill();
  const o = c.createRadialGradient(cx - R * .3, cy - R * .35, R * .1, cx, cy, R);
  o.addColorStop(0, '#17181a'); o.addColorStop(1, '#050505');
  c.fillStyle = o; c.beginPath(); c.arc(cx, cy, R, 0, 7); c.fill();
  // rotate: slow spin plus a turn as you scroll; tilted so Europe and Africa face you at the start
  const lon = -.35 + spin + p * 2.6, tilt = .38;
  const cl = Math.cos(lon), sl = Math.sin(lon), ct = Math.cos(tilt), st = Math.sin(tilt);
  const dot = Math.max(1, R * .0085);
  c.fillStyle = '#fff';
  for (const [x, y, z] of land) {
    const x1 = x * cl - z * sl, z1 = x * sl + z * cl;
    const y2 = y * ct - z1 * st, z2 = y * st + z1 * ct;
    if (z2 <= 0) continue;
    const px = cx + x1 * R, py = cy - y2 * R;
    if (px < -4 || px > W + 4 || py < -4 || py > H + 4) continue;
    c.globalAlpha = .12 + .55 * z2;
    c.fillRect(px - dot / 2, py - dot / 2, dot, dot);
  }
  // lost gloves: a yellow dot flares with a ring, then fades
  const sec_ = now / 1000;
  for (const L of lost) {
    const [x, y, z] = L.p;
    const x1 = x * cl - z * sl, z1 = x * sl + z * cl;
    const y2 = y * ct - z1 * st, z2 = y * st + z1 * ct;
    if (z2 <= .05) continue;
    const ph = ((sec_ + L.t) % L.d) / L.d; if (!reduce && ph > .35) continue;
    const k = reduce ? .6 : Math.sin(ph / .35 * Math.PI);
    const px = cx + x1 * R, py = cy - y2 * R;
    c.globalAlpha = k * z2; c.fillStyle = '#ffd400';
    c.beginPath(); c.arc(px, py, dot * 1.1, 0, 7); c.fill();
    c.strokeStyle = '#ffd400'; c.lineWidth = 1; c.globalAlpha = k * z2 * (1 - ph / .35) * .9;
    c.beginPath(); c.arc(px, py, dot * (1.5 + ph * 9), 0, 7); c.stroke();
  }
  c.globalAlpha = 1;
}

function readScroll(){
  const r = sec.getBoundingClientRect();
  p = clamp(-r.top / Math.max(1, r.height - innerHeight));
}
function loop(now){
  if (live) { readScroll(); draw(now); }
  requestAnimationFrame(loop);
}
new IntersectionObserver(es => { live = es[0].isIntersecting; prevT = 0; }).observe(sec);
addEventListener('resize', () => { size(); draw(); });
skip.onclick = () => { scrollTo({top:sec.offsetTop + sec.offsetHeight, behavior:reduce ? 'auto' : 'smooth'}); };
size(); window.introLang(document.documentElement.lang); requestAnimationFrame(loop);
})();
