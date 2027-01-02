/* The gloves that circled the globe in the intro fall to the bottom of the page when the footer comes into view.
   A small physics world: gravity, a soft bounce, friction that turns sliding into rolling, and gloves that knock
   into each other and settle into a pile on the floor. It runs once per visit and stops when everything is still.
   The gloves can be dragged and thrown; a hand rises from the floor wearing one glove of a pair: find the
   other one in the pile and drop it on the hand; it takes it away, and the next person's hand comes up.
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
  // each drawing is turned into pixels once, at the size it is shown, and then only moved: redrawing the vector
  // art of 49 gloves every frame is what made the fall stutter on big screens
  const baked = new Map();
  const bake = (img, w, h) => {
    if (!img.complete || !img.naturalWidth) return null;
    const pw = Math.max(1, Math.round(w * DPR)), ph = Math.max(1, Math.round(h * DPR)), key = img.src + '|' + pw + 'x' + ph;
    let c = baked.get(key);
    if (!c) { c = document.createElement('canvas'); c.width = pw; c.height = ph; c.getContext('2d').drawImage(img, 0, 0, pw, ph); baked.set(key, c); }
    return c;
  };

  const RR = (x, y, w, h, r, t) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}"${t ? ` transform="${t}"` : ''}/>`;
  // the drawn gloves, the same ones that circle the globe; each keeps its own proportions
  const imgs = G.gloves.map(g => Object.assign(new Image(), {src:g.src}));
  const aspect = G.gloves.map(g => g.aspect);
  const palm = G.gloves.map(g => g.k || 1);   // each drawing's own size, so all the palms come out the same width
  const YELLOW = '#fece0a';   // the gloves' own yellow
  // the drawn thumbs-up (a gloved fist, thumb up, cuff at the bottom): shown once the glove is on
  const THUMB = Object.assign(new Image(), {src:'img/thumbup.svg?v=2'});
  const THUMB_VB = [-10.8, -10.8, 328.61, 631.14], THUMB_MID = 165, THUMB_CUFF = 600, THUMB_FIST = 215;   // in the drawing's units
  // each glove's own thumbs-up drawing, where there is one: [viewBox x, y, w, h, fist middle, cuff hem, fist width], 0 = none yet
  const THUMBS = [[-10.8,-10.8,350.56,631.55,154.7,600.5,216.0],[-10.8,-10.8,354.77,638.11,179.5,607.0,230.4],[-10.6,-10.6,321.01,616.76,153.7,585.7,209.3],[-10.8,-10.8,336.24,631.33,170.1,600.0,216.7],[-10.9,-10.9,336.74,642.4,158.9,610.9,216.7],[-10.9,-10.9,346.95,639.17,171.9,607.9,227.4],[-10.9,-10.9,339.35,639.08,161.2,607.9,219.3],[-10.7,-10.7,351.04,626.92,169.9,595.6,230.4],[-10.8,-10.8,344.81,631.47,183.5,600.0,223.0],[-12.5,-12.5,332.59,742.42,160.7,709.3,218.0],[-10.8,-10.8,341.68,631.76,167.5,600.5,224.0],[-11.7,-11.7,351.42,692.54,179,660.6,230.0],[-10.5,-10.5,322.08,616.29,152.7,585.3,210.3],[-10.7,-10.7,335.69,628.55,169.7,597.6,216.7],[-11.1,-11.1,346.44,654.83,174.4,623.2,223.7],[-11.8,-11.8,345.13,701.94,168,669.5,226.0],[-11.1,-11.1,356.46,650.29,169.5,618.7,233.4],[-11.8,-11.8,348.75,694.85,167.9,662.5,228.7],[-11.1,-11.1,331.06,654.6,153.4,623.2,213.0],[-11.3,-11.3,333.72,667.25,153.5,635.5,216.7],[-11,-11,339.56,648.44,162,616.8,219.7],[-10.7,-10.7,321.21,626.17,155.9,595.1,209.7],[-10.7,-10.7,322.19,628.74,154.2,597.6,209.7],[-10.2,-10.2,337.57,592.17,159.5,561.6,221.3],[-11.2,-11.2,338.99,657.96,164.1,626.1,222.0],[-12.5,-12.5,342.82,743.58,150.6,710.8,220.0],[-10.9,-10.9,328,644,161.4,612.4,214.7],[-11.2,-11.2,335.86,658.73,167.9,627.1,220.0],[-10.4,-10.4,328.44,608.28,160.7,577.4,213.0],[-10.8,-10.8,342.17,634.48,160,603.0,223.0],[-11.1,-11.1,335.16,650.65,162.9,619.2,219.0],[-11.1,-11.1,335.42,649.78,164.4,618.2,218.0],[-11.2,-11.2,371.31,664.34,184.8,632.6,219.7],[-12,-12,396.92,711.44,188,598.8,228.4],[-11.2,-11.2,360.54,662.51,183,622.6,225.7],[-11.4,-11.4,391.98,676.75,208.1,636.4,245.0],[-10.6,-10.6,367.66,620.12,177,581.7,230.4],[-13.3,-13.3,307.54,799.35,140.8,756.5,220.3],[-11.7,-11.7,354.58,693.71,168.9,653.1,219.7],[-10.8,-10.8,324.08,635.14,155.2,604.0,211.7],[-10.3,-10.3,332.06,601.72,166.2,571.0,216.0],[-10.2,-10.2,301.57,592.01,142.9,561.6,195.6],[-10.2,-10.2,366.35,592.34,200.3,561.6,226.0],[-10.8,-10.8,362.43,630.34,180.9,599.0,236.7],[-10.9,-10.9,337.77,641.66,163.2,610.4,214.7],[-11.3,-11.3,354.99,667.13,177,627.0,220.0],[-12.4,-12.4,359.69,736.79,163.3,694.9,211.0],[-10.9,-10.9,367,643.56,178.8,604.4,220.3],[-10.8,-10.8,366.5,632.07,179.1,593.0,229.7]];
  // a glove on the arm: [scale, cuff centre], so it sits centred on the forearm (cuff centre as a share of the drawing's width)
  const FIT = [[1,0],[1,0.067],[1,-0.026],[1,0.189],[1,0.069],[1,-0.094],[1,-0.115],[1,-0.007],[1,0.057],[1,-0.008],[1,0.002],[1,0.154],[1,0.006],[1,-0.18],[1,0.03],[1,0.09],[1,0.096],[1,-0.031],[1,-0.211],[1,0],[1,0.003],[1,-0.031],[1,-0.018],[1,-0.037],[1,0.024],[1,-0.067],[1,-0.022],[1,0.045],[1,0.021],[1,-0.065],[1,-0.078],[1,0.068],[1,0.059],[1,-0.066],[1,0.071],[1,-0.04],[1,-0.14],[1,-0.044],[1,-0.074],[1,-0.067],[1,0.066],[1,0.052],[1,-0.035],[1,0.014],[1,-0.006],[1,0.082],[1,-0.013],[1,0.049],[1,-0.098]];
  const SLEEVE_X = -.042;   // the sleeve's middle, as a share of the hand's size, from the pivot
  // how each glove sits on the arm. The layers, bottom to top: inside of the cuff, forearm and hand, glove, sleeve, bare fingertips.
  // OVER: gloves whose cuff is the pretty part (ruffles, fur, fringe, pompoms): the sleeve goes under the glove instead of over it
  const OVER = new Set([0, 23, 25, 28, 29, 32, 33, 36, 38, 40, 46, 47, 48]);   // glove numbers minus one: fur, baseball, bubbles, paw, foam finger, fringe, pompoms, ruffles, zigzag, strap, frills, fishnet, fluffy
  // each glove's outline, left and right edge (hundredths of its width) at 25 heights from top to bottom: to widen the sleeve when a glove is wider than its cuff
  const EDGE = ["5050118808970396019703920490118814891390129210950997089808990899079806960690088910891688298534695050", "5050367429822487219119931893189319920191019004890885118116822484258425852588239021951899179425835050", "5050427719841785048501850185019401990298039505920689088610861384158115861788177915811382118512855050", "5050447638843388299029922992299204920193019303930694089411941493189223913091379340964098409943925050", "5050477529832694269826992699279927980197019605951094169325922891288830853283318428872688249028875050", "5050345315721478037900790179017802780398059907980995099210881084118011751270127012701170117112715050", "5050265819751878057903790379037903790497069904970493038704810578057805770475067303740375017501765050", "5050217417810382008100800196029903990399039804970596069507930990148616831782178217821782188219825050", "5050277821832083209920990197029604950793099211911490188822862684298230843182308329842786238924895050", "5050307021851188049002910291039104910692069306940694069405950597049702970197019702970298029801985050", "5050203708680770047100710171029803990495049104880683087910780877067706781380187722762376237824795050", "5050306627762581268502880191049408951096129714971796219523932695319534943494349334953397339936985050", "5050286422812084108401840084018402820399059506910789098710851383158011761371177122752479208220815050", "5050155511771080109910991197039500920188028404790775117212701069106709641062096208610660045911605050", "5050239111960598029901980198019801980199029903990498069608930989128714911394119511970997109718625050", "5050258323862196209901970194019303940593069009881287178623852785308828912693259424942495249625885050", "5050257419821883199204950196029706980899119916981798199720962394239424942991319130903089308930905050", "5050207407790179017802970499059807970896089402930491069006900889118710831281118310850888088712805050", "5050265415690370037004700498039903980494058905850581057705720568056505640562045902580257015623555050", "5050236210720977068101820385059606990898109711941292129013901489158617791286088907920793079408945050", "5050306420830484018402830482069708991098129713961394139214911590158915891587168616851785168515855050", "5050286923882191039101900190028904990599079708951093119012881384148015771674167415771479138214825050", "5050357025951398049902990398039802980198019701970197019702970496059604960296019402901483148314835050", "5050265215671373147914830487018901930398059907981094129015861781197620742272237122722172217220725050", "5050457829822683279328992999309806970194019205891187178521832482268125802481208318832083248125815050", "5050255921742176077508741172149916971890208422792474247224722273217419741875017604760878088105825050", "5050375616741676037501750475067506920999109811931190138414811679187720742370177116781580158214835050", "5050426027822383249426992999309804960195029307911288168721862585288429842885288527852684258425845050", "5050256823712273097403890192019401940294029302920491069007891088128714871293079607970698069908945050", "5050224819531954185416531351125110500949085907820698059905980497029701950193038904840681088011795050", "5050295619681773107301730173047406960999129814921685187819741971197019691468147314731769166915705050", "5050447929812481259626992699279805950195029307891589238828863386348532853087278925912193179633655050", "5050195316720472017102710570099811991396149115871682187819762177228921902091199318941698149815675050", "5050125407610465026701680168029503960394049205890686078209771271117412741375149114996699629365865050", "5050468138873591349532973199319906990299019802980597089613941993259222952195219418971897189718955050", "5050177104730173037304980699089710921188128313801476167416731772167516751676167616771677157819715050", "5050225717721674167302720171027003970699089710911284147715721668166517631761165914600962066612685050", "5050478429852999119701940492098917872584278126782577247622762178208020811984168413821279117821755050", "5050395621702073207201710170039806990896109212871382147716721769176716681670157014721274137214715050", "5050195316681672037201720172027003970599069808950990118413791573167215721573137411761077107811775050", "5050427826832482249824992499259804980198039705950894129315921991228925872786278627872687268733865050", "5050417624842283239924982595019204900888138818862285258128783276348524872486288224852090159618955050", "5050155209600664046702680168016802960299039903960492058707810776087210711070097106760593069509925050", "5050317722861692139610980899079903980198019802970594089210891286158317811782188320832083218323825050", "5050416140792182208120952199219703960194039207901287178420812278257823792377227819811683128814895050", "5050447728822482259126982799299705960194029105891287198524862886318633882989288927902691269125905050", "5050384824672168196803690168016702990598109514921787198120772274227222722174158313811585127819795050", "5050438327832393249926981196049501930591128918892288258726862885308527872686228719891694139812965050", "5050215616631267117110731074097507740693049903990399039704930589078508810976027201790180017904795050"].map(t => Array.from({length: 25}, (_, i) => [+t.slice(i * 4, i * 4 + 2) / 100, +t.slice(i * 4 + 2, i * 4 + 4) / 100]));
  let edgePts = [];   // the worn glove's outline in screen space, filled in when it's drawn
  const UPSIDE = {0: 1};
  const NO_MIRROR = new Set([29]);   // the foam finger has a "1" on it: never drawn mirrored, in the pile or on the arm   // drawn fingers-down (the fur-cuffed one): turned the right way up on the arm
  // fingerless gloves: a bare hand drawn for each (img/hands/<n>.svg, in the glove drawing's own units, with room
  // added around it: [share of width on each side, share of height on top]); it shows only where a finger comes out.
  // Each opening: [middle x, y (shares of the drawing), width (share of width), lean in degrees]
  const HANDS = {
    40: [[.095, .36, .13, -52], [.343, .096, .13, -8], [.52, .044, .165, -3], [.713, .08, .165, 4], [.9, .176, .14, 18]],
    47: [[.107, .30, .145, -52], [.348, .124, .17, -6], [.545, .056, .19, -4], [.73, .05, .19, 2], [.904, .16, .16, 18]],
    35: [[.104, .104, .14, -15], [.285, .036, .175, -3], [.479, .036, .158, 2], [.648, .064, .135, 8]],
  }, HAND_PAD = [.12, .3], handImg = [];
  function tips(k, x, y, gw, gh){   // the fingertips out of the openings: the hand drawn over the glove, only above each opening's middle
    const T = HANDS[k]; if (!T) return;
    const im = handImg[k] || (handImg[k] = Object.assign(new Image(), {src:`img/hands/${k + 1}.svg?v=1`}));
    if (!im.complete || !im.naturalWidth) return;
    ctx.save(); ctx.beginPath();
    for (const [fx, fy, fw, deg] of T) {
      const w = fw * gw, a = deg * Math.PI / 180, c = Math.cos(a), s = Math.sin(a), ox = x + fx * gw, oy = y + fy * gh;
      const P = (u, v) => [ox + u * c - v * s, oy + u * s + v * c];
      [[-w, 0], [-w, -w * 3], [w, -w * 3], [w, 0]].forEach(([u, v], n) => ctx[n ? 'lineTo' : 'moveTo'](...P(u, v)));
      ctx.closePath();
    }
    ctx.clip();
    const [sx, sy] = HAND_PAD, hw = gw * (1 + 2 * sx), hh = gh * (1 + sy);
    ctx.drawImage(bake(im, hw * 1.2, hh * 1.2) || im, x - sx * gw, y - sy * gh, hw, hh);
    ctx.restore();
  }
  function wearGlove(k, im, flip, dry){   // dry: only work out where its outline is   // the glove on the arm (mirrored when it's the other hand), with fingertips where it has none
    const [x, y, gw, gh] = onArm(k, flip); ctx.save(); ctx.scale(flip, 1);
    if (UPSIDE[k]) { const cx = x + gw / 2, cy = y + gh / 2; ctx.translate(cx, cy); ctx.rotate(Math.PI); ctx.translate(-cx, -cy); }
    if (!dry) ctx.drawImage(bake(im, gw * 1.2, gh * 1.2) || im, x, y, gw, gh);
    const m = ctx.getTransform(); edgePts = (EDGE[k] || []).flatMap(([a, b], i) => [m.transformPoint({x: x + a * gw, y: y + i / 24 * gh}), m.transformPoint({x: x + b * gw, y: y + i / 24 * gh})]);
    if (!UPSIDE[k] && !dry) tips(k, x, y, gw, gh);
    ctx.restore(); return y + gh;
  }
  function onArm(k, flip){   // size and place a glove drawn on the arm: [x, top, width, height], in the drawing's own (maybe mirrored) space
    const [sc, cx] = FIT[k] || [1, 0], gh = HS * 1.2 * palm[k] * sc, gw = gh * aspect[k];
    return [HS * SLEEVE_X * flip - cx * gw - gw / 2, -HS * 1.2 * .52, gw, gh];   // fingertips stay put; a bigger glove reaches further down the sleeve
  }
  const thumbImg = [];   // loaded only when that glove is picked up
  const loadThumb = k => { if (THUMBS[k] && !thumbImg[k]) thumbImg[k] = Object.assign(new Image(), {src:`img/thumbs/${k + 1}.svg?v=2`}); };

  // the drawn arm (hand and sleeve in one, fingers up) rises out of the floor and waits: drop a glove on it and it puts the glove on
  // the arm, in two layers: sleeve, forearm and hand under the glove; the front of the knit cuff over it, so a glove's cuff goes into the sleeve
  const ARM = Object.assign(new Image(), {src:'img/arm-back.svg?v=3'}), ARM_FRONT = Object.assign(new Image(), {src:'img/arm-front.svg?v=2'}),
    ARM_INSIDE = Object.assign(new Image(), {src:'img/arm-inside.svg?v=3'});   // the cuff's oval opening, always behind the glove
  const ARM_VB = [-17, -17, 538.72, 1724.22], WRIST = 880, CUT = 858, MID = 250;   // in the drawing's units
  const CUFF = [226, 880, 170];   // the knit cuff's opening in the arm drawing: middle x, y, half its width
  const RU = document.documentElement.lang === 'ru';
  const T = {try:RU ? 'Найдите пару' : 'Find my pair', nope:RU ? 'Не моя' : 'Not mine', row:n => RU ? `${n} подряд` : `${n} in a row`,
             miss:RU ? 'Время вышло' : 'Time’s up', again:b => RU ? `Заново! Рекорд: ${b}` : `Start again · Best: ${b}`};
  // a little game: hands come up one after another at different spots; each glove you give makes the next one quicker
  // and less patient; miss one and it all starts again, slow. The first hand of a round waits for as long as it takes.
  // wait → rise → up (waits for a glove) → cheer (puts it on, thumbs up) → down (leaves with it) → gap → the next person rises
  //                       up → miss (time's up: shakes its head) → down (empty) → gap → …
  const HAND_AT = 1.8;
  let hand = {x:0, y:1e6, ty:0, phase:'wait', t:0, who:0, rise:reduce ? .01 : .9, cheerFor:1, down:.6, gap:.6, no:0}, HS = 70, worn = null;
  // the glove this hand still wears: each person comes with a different one, and wants its pair from the pile
  let want = null, wantFlip = 1, nope = 0, hintAt = 0, hintTimer = 0;   // hintAt: in real seconds, so it counts while the page rests
  function pickWant(){
    // one near the top of the pile, not the last one asked for, so it can be found without digging
    const ok = bodies.filter(b => b.k !== want && b !== held).sort((a, b) => a.y - b.y);
    const top = ok.slice(0, Math.max(1, Math.ceil(ok.length * .45))), b = top[Math.floor(Math.random() * top.length)];
    if (!b) return; want = b.k; wantFlip = NO_MIRROR.has(b.k) ? 1 : -b.flip; loadThumb(want); hintAt = performance.now() / 1000 + 7 + HAND_AT;   // drawn as the mirror of the one in the pile: its pair
  }
  const game = {streak:0, best:+(localStorage.getItem('lg-glove-best') || 0), limit:0, msg:''};
  const pace = () => Math.pow(.87, game.streak);
  const dur = {rise:() => reduce ? .01 : Math.max(.22, .9 * pace()), cheer:() => reduce ? .01 : Math.max(.7, 1.2 * pace()),
               down:() => reduce ? .01 : Math.max(.22, .6 * pace()), gap:() => reduce ? .01 : Math.max(.1, .6 * pace()),
               wait:() => Math.max(5, 14 * pace())};   // looking for one glove in a pile takes a moment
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
    const S0 = W >= 900 ? 92 : Math.min(72, Math.max(52, W * .14));   // bigger on desktop
    S = S0 * Math.min(1, Math.sqrt(24 / imgs.length) * (W >= 900 ? 1.15 : 1.3));   // with many kinds of glove, each a little smaller, so the pile stays low
    cv.style.height = H + 'px'; cv.width = W * DPR; cv.height = H * DPR; baked.clear();
    HS = S * 1.35; hand.ty = H - HS * 1.15;   // the hand keeps to the gloves' size
    hand.x = hand.x ? Math.min(W - HS * .5, Math.max(HS * .5, hand.x)) : W - HS * .5;   // the first one at the right edge
  }

  function spawn(){
    // one of each drawn glove, never two alike; more of them land in the middle
    const n = imgs.length, half = W / 2 - S;   // across the whole width
    // they appear right under the header of the last screen of the page: seen at once, both while still scrolling and at the very end
    const hd = document.querySelector('header'), top = H - innerHeight + Math.max(0, hd ? hd.getBoundingClientRect().bottom : 0);
    bodies = Array.from({length:n}, (_, i) => ({
      img:imgs[i % imgs.length], k:i % imgs.length, r:S * .48 * Math.sqrt(palm[i % imgs.length]),
      x:W / 2 + (Math.random() * 1.6 + Math.random() * .4 - 1) * half, y:top + S * .3 - S * (i * .3 + Math.random() * .6),   // one after another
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
    if (ph === 'wait') { hand.y = low; if (clock >= HAND_AT) { pickWant(); setPhase('rise'); } }
    else if (ph === 'rise') { const t = Math.min(1, hand.t / hand.rise); hand.y = low + (hand.ty - low) * backOut(t); if (t === 1) setPhase('up'); }
    else if (ph === 'up') { hand.y = hand.ty; if (game.limit && hand.t > game.limit) miss();
      if (!reduce && performance.now() / 1000 > hintAt) {   // a hint for the stuck: the pair gives a little hop, then again every few seconds
        hintAt = performance.now() / 1000 + 5; const b = bodies.find(b => b.k === want && b !== held);
        if (b && b.y > H - b.r - 8) { b.vy = -520; b.w = (Math.random() - .5) * 3; }
      } }
    else if (ph === 'cheer') { hand.y = hand.ty; if (hand.t >= hand.cheerFor) setPhase('down'); }
    else if (ph === 'miss') { hand.y = hand.ty; if (hand.t > .6) setPhase('down'); }
    else if (ph === 'down') { const t = Math.min(1, hand.t / hand.down); hand.y = hand.ty + (low - hand.ty) * t * t;
      if (t === 1) { worn = null; hand.who++; newSpot(); setPhase('gap'); } }   // off it goes, glove and all (or none)
    else if (ph === 'gap') { hand.y = low; if (hand.t >= hand.gap) { hand.rise = dur.rise(); game.limit = game.streak ? dur.wait() : 0; pickWant(); if (game.msg === T.miss) game.msg = T.again(game.best); setPhase('rise'); } }   // after a miss the next person says: start again
    else hand.y = low;
    if (hand.no > 0) hand.no = Math.max(0, hand.no - dt);
    if (nope > 0) nope = Math.max(0, nope - dt);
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
    : hand.no > 0 ? Math.sin(hand.no * 34) * .12 * (hand.no / .6) : 0;   // or the wrong one
  // after the glove goes on: a beat with the open gloved hand, then it pops into a thumbs-up
  const ON = .16, thumbUp = () => hand.phase === 'down' || (hand.phase === 'cheer' && (reduce || hand.t > ON));
  const popScale = () => { if (hand.phase !== 'cheer' || reduce) return 1; const t = Math.min(1, Math.max(0, (hand.t - ON) / .28));
    return t <= 0 ? 1 : 1 + .22 * Math.sin(t * Math.PI) * (1 - t * .4); };
  function miss(){
    game.msg = T.miss; game.streak = 0; setPhase('miss');
    hand.down = dur.down(); hand.gap = .9;
  }
  function wear(b){   // dropped on the hand: it puts the glove on, gives a thumbs-up, and leaves with it; a new glove falls to replace it
    if (b.k !== want) {   // not its pair: a shake of the head, and the glove is tossed back onto the pile
      hand.no = .6; nope = 1.1; const sg = b.x < hand.x ? -1 : 1;
      b.vx = sg * (420 + Math.random() * 200); b.vy = -780; b.w = sg * 6; return;
    }
    bodies.splice(bodies.indexOf(b), 1); worn = b; loadThumb(b.k);
    game.streak++; game.msg = '';
    if (game.streak > game.best) { game.best = game.streak; try { localStorage.setItem('lg-glove-best', game.best); } catch (e) {} }
    hand.cheerFor = dur.cheer(); hand.down = dur.down(); hand.gap = dur.gap(); setPhase('cheer');
    const k = b.k;   // the same glove falls back in, so there is still only one of each
    bodies.push({img:imgs[k], k, r:S * .48 * Math.sqrt(palm[k]), x:S + Math.random() * (W - 2 * S), y:H - innerHeight - S,
      vx:(Math.random() - .5) * 160, vy:0, a:Math.random() * 6.28, flip:Math.random() < .5 ? -1 : 1, w:(Math.random() - .5) * 8, ph:Math.random() * 6.28});
  }
  function drawGlove(b){
    if (!b.img.complete || b.y < -S) return;
    ctx.save(); ctx.translate(b.x, b.y); ctx.rotate(b.a); ctx.scale(NO_MIRROR.has(b.k) ? 1 : b.flip, 1);
    const h = S * 1.45 * palm[b.k], w = h * aspect[b.k];   // tall drawings: about as tall as the old square gloves, narrower
    ctx.drawImage(bake(b.img, w, h) || b.img, -w / 2, -h / 2, w, h); ctx.restore();
  }
  function draw(){
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0); ctx.clearRect(0, 0, W, H);
    for (const b of bodies) if (b !== held) drawGlove(b);
    if (hand.y < H + HS && ARM.complete) {
      // the hand (and the glove it wears), turning from the wrist; once gloved, a thumbs-up
      const px = hand.x, py = hand.y + HS * .4, up = worn && thumbUp(), own = up && thumbImg[worn.k];
      const mine = own && own.complete && own.naturalWidth, th = up && (mine ? own : THUMB);
      const [tx, ty, tw, tht, tmid, tcuff, tfist] = mine ? THUMBS[worn.k] : [...THUMB_VB, THUMB_MID, THUMB_CUFF, THUMB_FIST];
      ctx.save(); ctx.translate(px, py); ctx.rotate(handAngle()); const sc = popScale();
      // the arm: the wrist sits a little above the pivot, the sleeve runs on down past the floor
      const k = HS * 1.22 / WRIST;   // a bit bigger than the glove, so it reads as the hand that fills it
      const armSpace = () => { ctx.translate(0, -HS * .1); ctx.scale(k, k); ctx.translate(-MID, -WRIST); };
      const drawArm = (im = ARM) => ctx.drawImage(bake(im, ARM_VB[2] * k, ARM_VB[3] * k) || im, ARM_VB[0], ARM_VB[1], ARM_VB[2], ARM_VB[3]);
      const gk = worn ? worn.k : want, gl = worn || (want != null && imgs[want]);
      // gloved: the bare forearm shows from just inside the glove's cuff down to the sleeve
      let fore = CUT;
      if (gl && !th) { const [, y, , gh] = onArm(gk, 1); fore = Math.min(CUT, ((y + gh - HS * .48) * sc + HS * .1) / k + WRIST - 25); }
      edgePts = []; const over = th || (gl && OVER.has(gk));   // the thumbs-up always sits over the sleeve
      if (gl && !over) { ctx.save(); ctx.scale(sc, sc); ctx.translate(0, -HS * .4 - HS * .08); wearGlove(gk, worn ? worn.img : imgs[gk], worn ? 1 : wantFlip, true); ctx.restore(); }
      // a glove wider than the cuff where it goes in: the cuff (its oval opening and the sleeve) a little wider too, so it covers it
      let sx = 1;
      { ctx.save(); armSpace(); const inv = ctx.getTransform().inverse(); let need = 0;
        for (const q of edgePts) { const a = inv.transformPoint(q); if (a.y > CUFF[1] - 30 && a.y < CUFF[1] + 130) need = Math.max(need, Math.abs(a.x - CUFF[0]) + 8); }
        sx = Math.min(1.45, Math.max(1, need / CUFF[2])); ctx.restore(); }
      const widen = () => { ctx.translate(CUFF[0], 0); ctx.scale(sx, 1); ctx.translate(-CUFF[0], 0); };
      if (ARM_INSIDE.complete) { ctx.save(); armSpace(); widen(); drawArm(ARM_INSIDE); ctx.restore(); }
      ctx.save(); armSpace();
      if (gl) { ctx.beginPath(); ctx.rect(-200, fore, 1000, 2000); ctx.clip(); }
      drawArm(); ctx.restore();
      const front = () => { if (ARM_FRONT.complete) { ctx.save(); armSpace(); widen(); drawArm(ARM_FRONT); ctx.restore(); } };
      if (over) front();   // a glove worn over the sleeve: the sleeve first
      ctx.save(); ctx.scale(sc, sc); ctx.translate(0, -HS * .4 - HS * .08);
      if (th && th.complete) {   // the fist about as wide as the glove's palm; the cuff's hem just over the top of the sleeve
        const k = HS * .55 / tfist; ctx.save(); ctx.translate(0, HS * .52); ctx.scale(k, k); ctx.translate(-tmid, -tcuff);
        ctx.drawImage(bake(th, tw * k * 1.2, tht * k * 1.2) || th, tx, ty, tw, tht); ctx.restore();
      }
      else if (worn && worn.img.complete) wearGlove(worn.k, worn.img, 1);   // fingertips in place
      else if (want != null && imgs[want].complete) wearGlove(want, imgs[want], wantFlip);   // the glove it came with, the mirror of its pair in the pile
      ctx.restore();
      if (!over) front();   // the sleeve over the glove: its cuff goes in
      ctx.restore();
    }
    if (held) drawGlove(held);   // the one in your hand is drawn on top
    // a small pill above the hand (so the pile never hides it): what to do, the score, or the miss; a bar for the time left
    const label = hand.phase === 'miss' || (hand.phase === 'down' && !worn) ? game.msg
      : nope > 0 && hand.phase === 'up' ? T.nope
      : hand.phase === 'up' || hand.phase === 'rise' ? (game.streak ? T.row(game.streak) : game.msg || T.try) : '';
    if (label && hand.y < H) {
      // while it waits, the pill also shows the glove it wears, so you know which pair to look for in the yellow pile
      const show = (hand.phase === 'up' || hand.phase === 'rise') && want != null && imgs[want].complete;
      const ih = 36, im = show && imgs[want], iw = show ? Math.min(40, ih * aspect[want] * palm[want]) : 0, pad = show ? iw + 8 : 0;
      ctx.font = '500 13px Inter, system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      const ph = show ? 46 : 28, tw = ctx.measureText(label).width + 24 + pad, lx = Math.min(W - tw / 2 - 8, Math.max(tw / 2 + 8, hand.x)), ly = hand.y - HS * .9 - 22 - (show ? 9 : 0);
      const pill = () => { ctx.beginPath(); ctx.roundRect ? ctx.roundRect(lx - tw / 2, ly - ph / 2, tw, ph, ph / 2) : ctx.rect(lx - tw / 2, ly - ph / 2, tw, ph); };
      ctx.fillStyle = '#fff'; ctx.shadowColor = 'rgba(0,0,0,.12)'; ctx.shadowBlur = 10; ctx.shadowOffsetY = 2; pill(); ctx.fill();
      ctx.shadowColor = 'transparent';
      if (game.limit && hand.phase === 'up') {   // time left: a yellow bar along the bottom of the pill, running out
        ctx.save(); pill(); ctx.clip(); ctx.fillStyle = '#ffd400';
        ctx.fillRect(lx - tw / 2, ly + ph / 2 - 4, tw * Math.max(0, 1 - hand.t / game.limit), 4); ctx.restore();
      }
      if (show) {   // the glove to find: its pair, the mirror of the one the hand wears (as it lies in the pile)
        const gh = ih, gw = gh * aspect[want], k = Math.min(1, iw / gw), x0 = lx - tw / 2 + 12 + iw / 2, f = NO_MIRROR.has(want) ? 1 : -wantFlip;
        ctx.save(); ctx.translate(x0, ly); ctx.scale(f * k, k); ctx.drawImage(bake(im, gw, gh) || im, -gw / 2, -gh / 2, gw, gh); ctx.restore();
      }
      ctx.fillStyle = '#111'; ctx.fillText(label, lx + pad / 2, ly);
    }
  }

  function tick(now){
    const dt = Math.min(.033, (now - last) / 1000 || .016); last = now;
    const n = Math.ceil(dt / (1 / 240));
    for (let i = 0; i < n; i++) step(dt / n);
    draw();
    const moving = !!held || !(hand.phase === 'up' && !game.limit) || bodies.some(b => Math.abs(b.vx) + Math.abs(b.vy) > 6 || Math.abs(b.w) > .05);
    still = moving ? 0 : still + dt;
    if (still < .6) requestAnimationFrame(tick);
    else { running = false;   // everything at rest: stop, and wake up again when the next hint is due
      if (hand.phase === 'up' && !reduce) { clearTimeout(hintTimer); hintTimer = setTimeout(wake, Math.max(50, (hintAt - performance.now() / 1000) * 1000 + 30)); } }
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
    e.preventDefault(); held = h.b; loadThumb(held.k); grab = {x:h.x, y:h.y}; downAt = performance.now(); moved = 0;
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
  new IntersectionObserver((es, o) => { if (es.some(e => e.isIntersecting)) { o.disconnect(); drop(); } }, {rootMargin:'0px 0px 8px 0px'}).observe(box);   // only at the very end of the page, so the whole pile and the hand land in view
  addEventListener('resize', () => { if (!started) return; const oldW = W; size(); bodies.forEach(b => b.x = Math.min(W - b.r, b.x * W / oldW)); wake(); });
})();
