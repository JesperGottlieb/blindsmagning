// Fejring: en champagneflaske glider op, ryster, proppen springer, og fyrværkeriet skydes op fra flaskehalsen.
// celebrate(title, sub): starter showet. Tryk hvor som helst for at lukke det. Ingen eksterne biblioteker.
const COLORS = ['#c3dc63', '#ffd36e', '#ff6b8b', '#ffffff', '#e46a8a', '#8fd3ff'];
const G = 420;                      // tyngdekraft for raketter (px/s²)
const SLIDE = 700, SHAKE = 800;     // ms: flasken glider op, flasken ryster
const POP = SLIDE + SHAKE, SHOW = 5200;
let stop = null;

export function celebrate(title, sub = ''){
  stop?.();
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const box = document.createElement('div');
  box.className = 'fw' + (reduce ? ' pop' : '');
  box.setAttribute('role', 'dialog');
  box.setAttribute('aria-label', title.replace('\n', ' '));
  box.innerHTML = `<canvas></canvas><div class="fwmsg"><p class="fwt"></p><p class="fws"></p><small>Tryk for at lukke</small></div>`;
  box.querySelector('.fwt').textContent = title;
  box.querySelector('.fws').textContent = sub;
  document.body.append(box);

  const cv = box.querySelector('canvas'), cx = cv.getContext('2d');
  let w, h, raf = 0, timer = 0, parts = [], rockets = [], cork = null, popped = false, nextLaunch = 0;
  const t0 = performance.now(); let last = t0;
  const dpr = Math.min(2, devicePixelRatio || 1);
  const size = () => {w = innerWidth; h = innerHeight; cv.width = w * dpr; cv.height = h * dpr; cx.setTransform(dpr, 0, 0, dpr, 0, 0)};
  size(); addEventListener('resize', size);

  // Flaskens mål (beregnes ud fra skærmen, så den passer på både telefon og computer)
  const dims = () => {const H = Math.min(h * .36, 300); return {H, bw: H * .3, nw: H * .1}};
  const bottle = el => {
    const {H, bw, nw} = dims(), slide = Math.min(1, el / SLIDE), ease = 1 - (1 - slide) ** 3;
    const shake = el > SLIDE && el < POP ? Math.sin(el / 22) * 5 * ((el - SLIDE) / SHAKE) : 0;
    return {x: w / 2 + shake, y: h + 8 + (1 - ease) * (H + 20), H, bw, nw, tilt: shake * .012};
  };
  const neckTop = b => ({x: b.x + Math.sin(b.tilt) * b.H, y: b.y - b.H});

  function drawBottle(b){
    const {H, bw, nw} = b;
    cx.save(); cx.translate(b.x, b.y); cx.rotate(b.tilt);
    // Krop, skulder og hals
    const g = cx.createLinearGradient(-bw / 2, 0, bw / 2, 0);
    g.addColorStop(0, '#0b2a17'); g.addColorStop(.35, '#1f5a34'); g.addColorStop(.55, '#2f7a48'); g.addColorStop(1, '#0a2414');
    cx.fillStyle = g; cx.beginPath();
    cx.moveTo(-bw / 2, 0); cx.lineTo(-bw / 2, -H * .5);
    cx.bezierCurveTo(-bw / 2, -H * .66, -nw / 2, -H * .7, -nw / 2, -H * .78);
    cx.lineTo(-nw / 2, -H); cx.lineTo(nw / 2, -H); cx.lineTo(nw / 2, -H * .78);
    cx.bezierCurveTo(nw / 2, -H * .7, bw / 2, -H * .66, bw / 2, -H * .5);
    cx.lineTo(bw / 2, 0); cx.closePath(); cx.fill();
    // Guldfolie på halsen
    const f = cx.createLinearGradient(-nw, 0, nw, 0);
    f.addColorStop(0, '#9a7420'); f.addColorStop(.45, '#f3d27a'); f.addColorStop(1, '#8a6618');
    cx.fillStyle = f; cx.fillRect(-nw / 2 - 1, -H, nw + 2, H * .2);
    // Etiket
    cx.fillStyle = '#f4ecd8'; cx.fillRect(-bw * .4, -H * .42, bw * .8, H * .2);
    cx.fillStyle = '#5e0f27'; cx.font = `600 ${Math.round(H * .055)}px Georgia, serif`; cx.textAlign = 'center'; cx.textBaseline = 'middle';
    cx.fillText('BRUT', 0, -H * .32);
    // Glans
    cx.fillStyle = 'rgba(255,255,255,.18)'; cx.fillRect(-bw * .32, -H * .5, bw * .07, H * .46);
    // Prop, så længe den sidder i
    if (!popped){cx.fillStyle = '#e9c98a'; cx.fillRect(-nw * .4, -H - nw * .7, nw * .8, nw * .7)}
    cx.restore();
  }

  function pop(b){
    popped = true; box.classList.add('pop');
    const n = neckTop(b);
    cork = {x: n.x, y: n.y, vx: (Math.random() - .5) * 120, vy: -h * 1.1, r: 0, s: b.nw};
    for (let i = 0; i < 90; i++){      // skum
      const a = -Math.PI / 2 + (Math.random() - .5) * .9, v = 150 + Math.random() * 420;
      parts.push({x: n.x, y: n.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 1, fade: .7 + Math.random() * .6, c: Math.random() < .8 ? '#fffbea' : '#ffd36e', r: 1.5 + Math.random() * 2.5, g: 380});
    }
  }

  // Raket fra flaskehalsen til et tilfældigt punkt højt på skærmen
  function launch(b){
    const n = neckTop(b), tx = w * (.12 + Math.random() * .76), ty = h * (.1 + Math.random() * .32);
    const vy = -Math.sqrt(2 * G * Math.max(60, n.y - ty)), tt = -vy / G;
    rockets.push({x: n.x, y: n.y, vx: (tx - n.x) / tt, vy, c: COLORS[Math.random() * COLORS.length | 0]});
  }
  function burst(r){
    const n = 60 + (Math.random() * 40 | 0), sp = 120 + Math.random() * 140, c2 = COLORS[Math.random() * COLORS.length | 0];
    for (let i = 0; i < n; i++){
      const a = i / n * Math.PI * 2, v = sp * (.55 + Math.random() * .45);
      parts.push({x: r.x, y: r.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 1, fade: .45 + Math.random() * .35, c: Math.random() < .7 ? r.c : c2, r: 2, g: 110});
    }
  }

  const frame = now => {
    const el = now - t0, dt = Math.min(.05, (now - last) / 1000); last = now;
    const b = bottle(el);
    if (!popped && el >= POP) pop(b);
    const firing = popped && el < POP + SHOW;
    if (firing && el > POP + 250 && now > nextLaunch){launch(b); if (Math.random() < .35) launch(b); nextLaunch = now + 260 + Math.random() * 380}

    // Spor, der langsomt toner ud
    cx.globalCompositeOperation = 'destination-out';
    cx.fillStyle = 'rgba(0,0,0,.22)'; cx.fillRect(0, 0, w, h);
    cx.globalCompositeOperation = 'lighter';
    rockets = rockets.filter(r => {
      r.x += r.vx * dt; r.y += r.vy * dt; r.vy += G * dt;
      cx.fillStyle = r.c; cx.beginPath(); cx.arc(r.x, r.y, 2.4, 0, 7); cx.fill();
      if (r.vy >= 0){burst(r); return false}
      return true;
    });
    parts = parts.filter(p => {
      p.vx *= .985; p.vy = p.vy * .985 + p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.life -= p.fade * dt;
      if (p.life <= 0) return false;
      cx.globalAlpha = p.life; cx.fillStyle = p.c; cx.beginPath(); cx.arc(p.x, p.y, p.r, 0, 7); cx.fill();
      return true;
    });
    cx.globalAlpha = 1; cx.globalCompositeOperation = 'source-over';
    if (cork){
      cork.x += cork.vx * dt; cork.y += cork.vy * dt; cork.vy += 900 * dt; cork.r += 9 * dt;
      cx.save(); cx.translate(cork.x, cork.y); cx.rotate(cork.r); cx.fillStyle = '#e9c98a'; cx.fillRect(-cork.s * .4, -cork.s * .35, cork.s * .8, cork.s * .7); cx.restore();
      if (cork.y > h + 50) cork = null;
    }
    // Flasken tegnes til sidst, så den står foran gnisterne.
    drawBottle(b);
    if (firing || rockets.length || parts.length || cork || !popped) raf = requestAnimationFrame(frame);
  };

  const close = () => {cancelAnimationFrame(raf); clearTimeout(timer); removeEventListener('resize', size); box.remove(); if (stop === close) stop = null};
  stop = close;
  box.addEventListener('click', close);
  if (!reduce) raf = requestAnimationFrame(frame);
  timer = setTimeout(() => {box.classList.add('out'); setTimeout(close, 600)}, reduce ? 4000 : POP + SHOW + 3000);
}
