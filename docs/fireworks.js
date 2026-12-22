// Fejring: en champagneflaske glider op og ryster, proppen springer med et brag, flasken sprøjter
// champagne ud over skærmen, guldkonfetti daler ned, og et stort fyrværkeri skydes op fra flaskehalsen.
// celebrate(title, sub): starter showet. Tryk hvor som helst for at lukke det. Ingen eksterne biblioteker.
const COLORS = ['#c3dc63', '#ffd36e', '#ff6b8b', '#ffffff', '#e46a8a', '#8fd3ff', '#ffb347'];
const CONFETTI = ['#ffd36e', '#f3d27a', '#c3dc63', '#ffffff', '#e46a8a', '#b8862b'];
const G = 420;                                   // tyngdekraft for raketter (px/s²)
const SLIDE = 600, SHAKE = 1000;                 // ms: flasken glider op, flasken ryster
const POP = SLIDE + SHAKE, SPRAY = 2600, SHOW = 6500, FINALE = POP + 5200;
const MAXP = 3200;                               // loft over antal gnister, så ældre telefoner kan følge med
// Faste prikker i korken (x, y, størrelse), så mønstret ikke flimrer
const SPECKS = Array.from({length: 22}, (_, i) => [Math.sin(i * 12.9898) * .9, ((i * 0.618) % 1) * .95, .6 + (i % 3) * .35]);
let stop = null;

export function celebrate(title, sub = ''){
  stop?.();
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const box = document.createElement('div');
  box.className = 'fw' + (reduce ? ' pop' : '');
  box.setAttribute('role', 'dialog');
  box.setAttribute('aria-label', title.replace('\n', ' '));
  box.innerHTML = `<canvas></canvas><canvas></canvas><div class="fwmsg"><p class="fwt"></p><p class="fws"></p><small>Tryk for at lukke</small></div>`;
  box.querySelector('.fwt').textContent = title;
  box.querySelector('.fws').textContent = sub;
  document.body.append(box);

  // Nederste lag: gnister med spor. Øverste lag (tegnes forfra hver gang): flaske, konfetti, bobler, prop og lysglimt.
  const [cv, cv2] = box.querySelectorAll('canvas'), base = cv.getContext('2d'), top = cv2.getContext('2d');
  let cx = base;
  let w, h, raf = 0, timer = 0, popped = false, finale = false, nextLaunch = 0, flash = 0, quake = 0;
  let parts = [], rockets = [], confetti = [], bubbles = [], waves = [], cork = null;
  const t0 = performance.now(); let last = t0;
  const dpr = Math.min(2, devicePixelRatio || 1);
  const size = () => {w = innerWidth; h = innerHeight; for (const c of [cv, cv2]){c.width = w * dpr; c.height = h * dpr}};
  size(); addEventListener('resize', size);
  const rnd = (a, b) => a + Math.random() * (b - a), pick = a => a[Math.random() * a.length | 0];

  // ---------- Flasken ----------
  // Flasken tegnes med bunden i (0,0) og halsen opad, og drejes om bunden.
  const dims = () => {const H = Math.min(h * .46, 390, w * 1.05); return {H, bw: H * .3, nw: H * .105}};
  function bottle(el){
    const d = dims(), s = Math.min(1, el / SLIDE), ease = 1 - (1 - s) ** 3;
    let ang = 0;
    if (el > SLIDE && el < POP){const k = (el - SLIDE) / SHAKE; ang = Math.sin(el / (26 - k * 14)) * (.03 + k * .09)}
    if (el >= POP){
      const k = Math.min(1, (el - POP) / 350);                         // vip ud i sprøjtestilling
      ang = k * (-.12 + Math.sin((el - POP) / 300) * .36);
      if (el > POP + SPRAY) ang *= Math.max(0, 1 - (el - POP - SPRAY) / 900);
    }
    return {x: w / 2, y: h + d.H * .08 + (1 - ease) * d.H * 1.1, ang, ...d};
  }
  const neck = b => ({x: b.x + Math.sin(b.ang) * b.H, y: b.y - Math.cos(b.ang) * b.H, dx: Math.sin(b.ang), dy: -Math.cos(b.ang)});

  function drawBottle(b){
    const {H, bw, nw} = b;
    cx.save(); cx.translate(b.x, b.y); cx.rotate(b.ang);
    const body = new Path2D();
    body.moveTo(-bw / 2, 0); body.lineTo(-bw / 2, -H * .52);
    body.bezierCurveTo(-bw / 2, -H * .68, -nw / 2, -H * .7, -nw / 2, -H * .8);
    body.lineTo(-nw / 2, -H); body.lineTo(nw / 2, -H); body.lineTo(nw / 2, -H * .8);
    body.bezierCurveTo(nw / 2, -H * .7, bw / 2, -H * .68, bw / 2, -H * .52);
    body.lineTo(bw / 2, 0); body.closePath();
    const g = cx.createLinearGradient(-bw / 2, 0, bw / 2, 0);
    g.addColorStop(0, '#04140a'); g.addColorStop(.28, '#123d22'); g.addColorStop(.42, '#2c6e42'); g.addColorStop(.5, '#1a4d2c'); g.addColorStop(1, '#020a05');
    cx.fillStyle = g; cx.fill(body);
    // Blanke lysstriber
    cx.fillStyle = 'rgba(255,255,255,.28)'; cx.fillRect(-bw * .3, -H * .54, bw * .06, H * .5);
    cx.fillStyle = 'rgba(255,255,255,.1)'; cx.fillRect(-bw * .2, -H * .5, bw * .03, H * .46);
    // Guldfolie over halsen og skulderen
    const f = cx.createLinearGradient(-bw / 2, 0, bw / 2, 0);
    f.addColorStop(0, '#6e5112'); f.addColorStop(.38, '#f7dc8a'); f.addColorStop(.5, '#fff3c4'); f.addColorStop(.62, '#d7ad4a'); f.addColorStop(1, '#5c430d');
    cx.save(); cx.clip(body); cx.fillStyle = f; cx.fillRect(-bw, -H + nw * .55, bw * 2, H * .3 - nw * .55);
    cx.fillStyle = 'rgba(255,240,190,.6)'; cx.fillRect(-bw, -H + nw * .55, bw * 2, Math.max(1, nw * .04));
    cx.fillStyle = 'rgba(0,0,0,.25)'; cx.fillRect(-bw, -H * .71, bw * 2, H * .012); cx.restore();
    // Etiket med guldkant
    const lw = bw * .84, lh = H * .22, ly = -H * .44;
    cx.fillStyle = '#f6efdc'; cx.fillRect(-lw / 2, ly, lw, lh);
    cx.strokeStyle = '#c9a043'; cx.lineWidth = Math.max(1.5, H * .006); cx.strokeRect(-lw / 2 + 4, ly + 4, lw - 8, lh - 8);
    cx.fillStyle = '#5e0f27'; cx.textAlign = 'center'; cx.textBaseline = 'middle';
    cx.font = `italic ${Math.round(H * .034)}px Georgia, serif`; cx.fillText('Cuvée', 0, ly + lh * .3);
    // "Gottlieb" skaleres, så navnet altid kan være på etiketten
    let fs = Math.round(H * .06); cx.font = `700 ${fs}px Georgia, serif`;
    const tw = cx.measureText('Gottlieb').width; if (tw > lw * .82){fs = Math.floor(fs * lw * .82 / tw); cx.font = `700 ${fs}px Georgia, serif`}
    cx.fillText('Gottlieb', 0, ly + lh * .62);
    cx.fillStyle = '#c9a043'; cx.fillRect(-lw * .18, ly + lh * .82, lw * .36, H * .004);
    // Proppen som på en rigtig champagneflaske: korken stikker op over folien,
    // holdt af ståltråd med en sølvplade på toppen.
    // Grøn glaskant (flaskens læbe) over folien, som korken kommer op af
    const glass = cx.createLinearGradient(-nw * .6, 0, nw * .6, 0);
    glass.addColorStop(0, '#03120a'); glass.addColorStop(.3, '#1d5232'); glass.addColorStop(.42, '#5f9c74'); glass.addColorStop(.55, '#1a4a2d'); glass.addColorStop(1, '#020a05');
    cx.fillStyle = glass;
    cx.beginPath(); cx.roundRect(-nw * .5, -H + nw * .2, nw, nw * .37, 2); cx.fill();
    cx.beginPath(); cx.roundRect(-nw * .56, -H, nw * 1.12, nw * .26, nw * .08); cx.fill();
    const steel = cx.createLinearGradient(-nw * .6, 0, nw * .6, 0);
    steel.addColorStop(0, '#7d848a'); steel.addColorStop(.4, '#f5f7f9'); steel.addColorStop(.6, '#c9ced3'); steel.addColorStop(1, '#6f767c');
    if (!popped){
      // Korken: svampeformet. Smal, hvor den går ned i flasken, buler ud over læben og har en rund top.
      const c = nw, ck = cx.createLinearGradient(-c * .55, 0, c * .55, 0);
      ck.addColorStop(0, '#7f5c32'); ck.addColorStop(.38, '#d8bd8c'); ck.addColorStop(.6, '#c6a571'); ck.addColorStop(1, '#6f5029');
      cx.fillStyle = ck; cx.beginPath();
      cx.moveTo(-c * .36, -H + 1);
      cx.bezierCurveTo(-c * .62, -H - c * .08, -c * .64, -H - c * .4, -c * .56, -H - c * .6);
      cx.bezierCurveTo(-c * .48, -H - c * .8, -c * .28, -H - c * .88, 0, -H - c * .88);
      cx.bezierCurveTo(c * .28, -H - c * .88, c * .48, -H - c * .8, c * .56, -H - c * .6);
      cx.bezierCurveTo(c * .64, -H - c * .4, c * .62, -H - c * .08, c * .36, -H + 1);
      cx.closePath(); cx.fill();
      cx.fillStyle = 'rgba(70,45,20,.32)';
      for (const [x, y, r] of SPECKS) {cx.beginPath(); cx.arc(x * c * .4, -H - (.08 + y * .7) * c, r * c * .02, 0, 7); cx.fill()}
      // Ståltråd: ring om læben og ben, der følger korkens bule op til pladen
      cx.strokeStyle = steel; cx.lineWidth = Math.max(1.2, c * .045); cx.lineCap = 'round';
      cx.beginPath(); cx.moveTo(-c * .52, -H + c * .1); cx.lineTo(c * .52, -H + c * .1); cx.stroke();
      for (const k of [-1, 1]){
        cx.beginPath(); cx.moveTo(k * c * .2, -H - c * .88);
        cx.quadraticCurveTo(k * c * .56, -H - c * .8, k * c * .6, -H - c * .45);
        cx.quadraticCurveTo(k * c * .6, -H - c * .12, k * c * .42, -H + c * .1); cx.stroke();
      }
      cx.beginPath(); cx.moveTo(-c * .04, -H - c * .88); cx.lineTo(-c * .07, -H + c * .1); cx.stroke();
      cx.beginPath(); cx.moveTo(-c * .07, -H + c * .1); cx.lineTo(-c * .13, -H + c * .3); cx.stroke();    // den snoede ende
      // Sølvpladen midt på toppen
      cx.fillStyle = steel; cx.beginPath(); cx.roundRect(-c * .26, -H - c * .94, c * .52, c * .11, c * .04); cx.fill();
    } else {
      cx.fillStyle = '#010804'; cx.beginPath(); cx.ellipse(0, -H + 1, nw * .36, nw * .07, 0, 0, 7); cx.fill();   // åben munding
    }
    cx.restore();
  }

  // Den løse prop: svampeform med bred top og sammenpresset skaft, ståltrådskurven sidder stadig på.
  function drawCork(x, y, r, s){
    cx.save(); cx.translate(x, y); cx.rotate(r);
    const g = cx.createLinearGradient(-s * .6, 0, s * .6, 0);
    g.addColorStop(0, '#a9824a'); g.addColorStop(.45, '#e8cf9c'); g.addColorStop(1, '#9c7640');
    cx.fillStyle = g; cx.beginPath();
    cx.moveTo(-s * .36, s * .85); cx.lineTo(-s * .34, -s * .05);
    cx.bezierCurveTo(-s * .62, -s * .1, -s * .62, -s * .7, 0, -s * .7);
    cx.bezierCurveTo(s * .62, -s * .7, s * .62, -s * .1, s * .34, -s * .05);
    cx.lineTo(s * .36, s * .85); cx.closePath(); cx.fill();
    cx.fillStyle = 'rgba(90,60,25,.45)'; cx.fillRect(-s * .36, s * .55, s * .72, s * .05); cx.fillRect(-s * .36, s * .7, s * .72, s * .05);
    cx.strokeStyle = '#dfe3e6'; cx.lineWidth = Math.max(1.2, s * .05);
    cx.beginPath(); cx.moveTo(-s * .45, -s * .35); cx.lineTo(s * .45, -s * .35); cx.moveTo(0, -s * .7); cx.lineTo(0, -s * .05); cx.stroke();
    cx.fillStyle = '#d9dde2'; cx.beginPath(); cx.ellipse(0, -s * .7, s * .3, s * .08, 0, 0, 7); cx.fill();
    cx.restore();
  }

  // ---------- Effekter ----------
  function popIt(b){
    popped = true; flash = 1; quake = 1; box.classList.add('pop');
    const n = neck(b);
    cork = {x: n.x, y: n.y, vx: rnd(-140, 140), vy: -h * 1.25, r: 0, s: b.nw};
    waves.push({x: n.x, y: n.y, r: 10, a: 1}, {x: n.x, y: n.y, r: 2, a: .7, slow: 1});
    for (let i = 0; i < 160; i++){
      const a = rnd(0, Math.PI * 2), v = rnd(80, 520);
      parts.push({x: n.x, y: n.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 200, life: 1, fade: rnd(.9, 1.6), c: pick(['#fffbea', '#ffffff', '#ffe9a8']), r: rnd(1.5, 3.5), g: 500});
    }
    for (let i = 0; i < 220; i++) addConfetti(true);
  }
  function spray(b, dt){
    const n = neck(b), k = Math.max(0, 1 - (performance.now() - t0 - POP) / (SPRAY + 400));
    const count = Math.round(1100 * dt * (.35 + k));
    for (let i = 0; i < count && parts.length < MAXP; i++){
      const spread = rnd(-.22, .22), dx = n.dx * Math.cos(spread) - n.dy * Math.sin(spread), dy = n.dx * Math.sin(spread) + n.dy * Math.cos(spread);
      const v = rnd(520, 1050) * (.6 + k * .5);
      parts.push({x: n.x, y: n.y, vx: dx * v + rnd(-30, 30), vy: dy * v, life: 1, fade: rnd(.55, 1), c: pick(['#fffbea', '#fff4cf', '#ffe08a', '#ffffff', '#f3d27a']), r: rnd(1.8, 4.2), g: 620});
    }
    if (Math.random() < 18 * dt) bubbles.push({x: n.x + rnd(-20, 20), y: n.y, vx: rnd(-90, 90), vy: rnd(-260, -120), r: rnd(3, 9), ph: rnd(0, 6), life: 1});
  }
  function addConfetti(burst){
    confetti.push({x: burst ? rnd(0, w) : rnd(-20, w + 20), y: burst ? rnd(-h * .5, -10) : -20, vy: rnd(60, 150), sway: rnd(.8, 2.2), ph: rnd(0, 6), rot: rnd(0, 6), vr: rnd(-6, 6), s: rnd(6, 12), c: pick(CONFETTI)});
  }

  // Raket fra flaskehalsen til et tilfældigt punkt højt på skærmen. type: peony, willow, ring, crackle
  function launch(b, type){
    const n = neck(b), tx = w * rnd(.1, .9), ty = h * rnd(.08, .4);
    const vy = -Math.sqrt(2 * G * Math.max(80, n.y - ty)), tt = -vy / G;
    rockets.push({x: n.x, y: n.y, vx: (tx - n.x) / tt, vy, c: pick(COLORS), type: type || pick(['peony', 'peony', 'willow', 'ring', 'crackle'])});
  }
  function burst(r){
    const big = Math.min(w, h) / 390;
    if (r.type === 'willow'){
      for (let i = 0; i < 110; i++){const a = rnd(0, Math.PI * 2), v = rnd(40, 190) * big;
        parts.push({x: r.x, y: r.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 1, fade: rnd(.22, .35), c: pick(['#ffd36e', '#f3b44a', '#fff1b8']), r: 1.8, g: 70, drag: .975})}
    } else if (r.type === 'ring'){
      const tilt = rnd(.35, 1), rot = rnd(0, Math.PI), v = rnd(170, 230) * big;
      for (let i = 0; i < 72; i++){const a = i / 72 * Math.PI * 2, x = Math.cos(a), y = Math.sin(a) * tilt;
        parts.push({x: r.x, y: r.y, vx: (x * Math.cos(rot) - y * Math.sin(rot)) * v, vy: (x * Math.sin(rot) + y * Math.cos(rot)) * v, life: 1, fade: rnd(.5, .7), c: r.c, r: 2.4, g: 90})}
    } else {
      const crackle = r.type === 'crackle', n = crackle ? 90 : 130, c2 = pick(COLORS);
      for (let i = 0; i < n; i++){const a = i / n * Math.PI * 2 + rnd(-.03, .03), v = rnd(110, 260) * big;
        parts.push({x: r.x, y: r.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 1, fade: rnd(.45, .8), c: crackle ? '#fff6d6' : Math.random() < .7 ? r.c : c2, r: 2.2, g: 110, flick: crackle})}
    }
    waves.push({x: r.x, y: r.y, r: 4, a: .45, small: 1});
  }

  // ---------- Animation ----------
  const frame = now => {
    const el = now - t0, dt = Math.min(.05, (now - last) / 1000); last = now;
    const b = bottle(el);
    if (!popped && el >= POP) popIt(b);
    if (popped && el < POP + SPRAY + 500) spray(b, dt);
    const firing = popped && el > POP + 500 && el < POP + SHOW;
    if (firing && now > nextLaunch){launch(b); if (Math.random() < .45) launch(b); nextLaunch = now + rnd(200, 480)}
    if (!finale && el >= FINALE){finale = true; for (let i = 0; i < 7; i++) setTimeout(() => launch(bottle(performance.now() - t0), i % 2 ? 'willow' : 'peony'), i * 90)}
    if (popped && el < POP + SHOW && Math.random() < 30 * dt) addConfetti(false);

    // Rystelse: før proppen springer, og et kort, kraftigt ryk når den gør
    let sx = 0, sy = 0;
    if (el > SLIDE && el < POP){const k = (el - SLIDE) / SHAKE; sx = rnd(-1, 1) * k * 4; sy = rnd(-1, 1) * k * 3}
    if (quake > 0){sx += rnd(-1, 1) * 14 * quake; sy += rnd(-1, 1) * 10 * quake; quake = Math.max(0, quake - dt * 2.2)}
    cx = base; cx.setTransform(dpr, 0, 0, dpr, sx * dpr, sy * dpr);

    // Spor, der langsomt toner ud
    cx.globalCompositeOperation = 'destination-out';
    cx.fillStyle = 'rgba(0,0,0,.24)'; cx.fillRect(-30, -30, w + 60, h + 60);
    cx.globalCompositeOperation = 'lighter';
    rockets = rockets.filter(r => {
      r.x += r.vx * dt; r.y += r.vy * dt; r.vy += G * dt;
      cx.fillStyle = r.c; cx.beginPath(); cx.arc(r.x, r.y, 2.6, 0, 7); cx.fill();
      if (Math.random() < .6) parts.push({x: r.x, y: r.y, vx: rnd(-20, 20), vy: rnd(10, 40), life: .6, fade: 1.6, c: '#ffd9a0', r: 1.2, g: 0});
      if (r.vy >= 0){burst(r); return false}
      return true;
    });
    parts = parts.filter(p => {
      const d = p.drag || .985;
      p.vx *= d; p.vy = p.vy * d + p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.life -= p.fade * dt;
      if (p.life <= 0 || p.y > h + 40) return false;
      if (p.flick && Math.random() < .35) return true;                       // knitren: gnisten blinker
      cx.globalAlpha = Math.min(1, p.life * 1.2); cx.fillStyle = p.c; cx.beginPath(); cx.arc(p.x, p.y, p.r, 0, 7); cx.fill();
      return true;
    });
    cx.globalAlpha = 1; cx.globalCompositeOperation = 'source-over';
    cx = top; cx.setTransform(1, 0, 0, 1, 0, 0); cx.clearRect(0, 0, cv2.width, cv2.height); cx.setTransform(dpr, 0, 0, dpr, sx * dpr, sy * dpr);
    bubbles = bubbles.filter(u => {
      u.ph += dt * 5; u.x += (u.vx + Math.sin(u.ph) * 40) * dt; u.y += u.vy * dt; u.life -= dt * .45;
      if (u.life <= 0) return false;
      cx.globalAlpha = u.life * .8; cx.strokeStyle = '#ffe9a8'; cx.lineWidth = 1.5; cx.beginPath(); cx.arc(u.x, u.y, u.r, 0, 7); cx.stroke();
      return true;
    });
    waves = waves.filter(v => {
      v.r += dt * (v.small ? 260 : v.slow ? 700 : 1500); v.a -= dt * (v.small ? 1.4 : 1.6);
      if (v.a <= 0) return false;
      cx.globalAlpha = v.a; cx.strokeStyle = '#fff6d6'; cx.lineWidth = v.small ? 2 : 6; cx.beginPath(); cx.arc(v.x, v.y, v.r, 0, 7); cx.stroke();
      return true;
    });

    cx.globalAlpha = 1; cx.globalCompositeOperation = 'source-over';
    confetti = confetti.filter(c => {
      c.ph += dt * c.sway; c.rot += c.vr * dt; c.y += c.vy * dt; c.x += Math.sin(c.ph) * 40 * dt;
      if (c.y > h + 20) return false;
      cx.save(); cx.translate(c.x, c.y); cx.rotate(c.rot); cx.scale(1, Math.cos(c.ph * 2)); cx.fillStyle = c.c; cx.fillRect(-c.s / 2, -c.s / 4, c.s, c.s / 2); cx.restore();
      return true;
    });
    if (cork){
      cork.x += cork.vx * dt; cork.y += cork.vy * dt; cork.vy += 1100 * dt; cork.r += 12 * dt;
      drawCork(cork.x, cork.y, cork.r, cork.s);
      if (cork.y > h + 60) cork = null;
    }
    // Flasken tegnes til sidst, så den står foran gnisterne.
    drawBottle(b);
    // Hvidt lysglimt, når proppen springer
    if (flash > 0){cx.fillStyle = `rgba(255,250,235,${flash * .85})`; cx.fillRect(-30, -30, w + 60, h + 60); flash = Math.max(0, flash - dt * 3.2)}

    const busy = !popped || el < POP + SHOW + 600 || rockets.length || parts.length || confetti.length || cork;
    if (busy) raf = requestAnimationFrame(frame);
  };

  const close = () => {cancelAnimationFrame(raf); clearTimeout(timer); removeEventListener('resize', size); box.remove(); if (stop === close) stop = null};
  stop = close;
  box.addEventListener('click', close);
  if (!reduce) raf = requestAnimationFrame(frame);
  timer = setTimeout(() => {box.classList.add('out'); setTimeout(close, 600)}, reduce ? 4000 : POP + SHOW + 3200);
}
