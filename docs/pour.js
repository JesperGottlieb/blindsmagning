// Skænke-animation mellem vinene i budskemaet: en flaske skænker rødvin op i et glas under teksten "Klar til vin N".
// Når glasset er fyldt, kommer knappen "Start", og først når den trykkes, lukkes billedet. Ingen eksterne biblioteker.
const IN = 450, POUR = 1050, OUT = 400, FADE = 350;   // ms: flaske ind, skænk, flaske ud, udtoning
let stop = null;

export function pour(n){
  stop?.();
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const box = document.createElement('div');
  box.className = 'pour';
  box.setAttribute('role', 'dialog');
  box.setAttribute('aria-label', `Klar til vin ${n}`);
  box.innerHTML = `<canvas></canvas><p class="pourt">Klar til vin ${n}</p><button class="pourgo" type="button">Start</button>`;
  document.body.append(box);

  const cv = box.querySelector('canvas'), cx = cv.getContext('2d');
  let w, h, raf = 0, timer = 0;
  const t0 = performance.now(), dpr = Math.min(2, devicePixelRatio || 1);
  const size = () => {w = innerWidth; h = innerHeight; cv.width = w * dpr; cv.height = h * dpr; cx.setTransform(dpr, 0, 0, dpr, 0, 0)};
  size(); addEventListener('resize', size);

  const ease = t => t < .5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2;
  const clamp = t => Math.max(0, Math.min(1, t));

  function glassPath(g){
    const {x, y0, bw, bh} = g;
    const p = new Path2D();
    p.moveTo(x - bw / 2, y0);
    p.bezierCurveTo(x - bw / 2, y0 + bh * .9, x - bw * .15, y0 + bh, x, y0 + bh);
    p.bezierCurveTo(x + bw * .15, y0 + bh, x + bw / 2, y0 + bh * .9, x + bw / 2, y0);
    return p;
  }

  function drawBottle(mx, my, ang, L){
    // Flasken tegnes vandret med mundingen i (0,0) og kroppen ud mod højre, og drejes så.
    const nw = L * .11, bw = L * .3;
    cx.save(); cx.translate(mx, my); cx.rotate(ang);
    const g = cx.createLinearGradient(0, -bw / 2, 0, bw / 2);
    g.addColorStop(0, '#0b2a17'); g.addColorStop(.4, '#2f7a48'); g.addColorStop(1, '#0a2414');
    cx.fillStyle = g; cx.beginPath();
    cx.moveTo(0, -nw / 2); cx.lineTo(L * .24, -nw / 2);
    cx.bezierCurveTo(L * .32, -nw / 2, L * .36, -bw / 2, L * .46, -bw / 2);
    cx.lineTo(L, -bw / 2); cx.lineTo(L, bw / 2); cx.lineTo(L * .46, bw / 2);
    cx.bezierCurveTo(L * .36, bw / 2, L * .32, nw / 2, L * .24, nw / 2);
    cx.lineTo(0, nw / 2); cx.closePath(); cx.fill();
    cx.fillStyle = '#f4ecd8'; cx.fillRect(L * .58, -bw * .4, L * .26, bw * .8);
    cx.fillStyle = 'rgba(255,255,255,.18)'; cx.fillRect(L * .5, -bw * .34, L * .46, bw * .07);
    cx.restore();
  }

  const frame = now => {
    const el = now - t0;
    const GH = Math.min(h * .34, 260), g = {x: w / 2, foot: h * .8, bw: GH * .55, bh: GH * .55};
    g.y0 = g.foot - GH;
    const L = GH * 1.15, mx = g.x + g.bw * .32, my = g.y0 - GH * .28;

    cx.clearRect(0, 0, w, h);
    // Flaskens bevægelse: ind fra højre og ned i skænkestilling, skænk, tilbage og ud igen.
    const tin = ease(clamp(el / IN)), tout = ease(clamp((el - IN - POUR) / OUT));
    const ang = 1.2 + (-.42 - 1.2) * tin + (1.2 + .42) * tout;
    const bx = mx + (1 - tin) * w * .6 + tout * w * .6, by = my - (1 - tin) * GH * .2 - tout * GH * .2;
    const fill = ease(clamp((el - IN * .8) / POUR));
    const pouring = el > IN * .8 && el < IN + POUR + OUT * .3;

    // Vinen i glasset
    const top = g.y0 + g.bh, level = top - g.bh * .55 * fill;
    if (fill > 0){
      cx.save(); cx.clip(glassPath(g));
      const wg = cx.createLinearGradient(0, level, 0, top);
      wg.addColorStop(0, '#9b1c3c'); wg.addColorStop(1, '#4a0a1f');
      cx.fillStyle = wg; cx.beginPath(); cx.moveTo(g.x - g.bw, top + 2);
      for (let x = -g.bw; x <= g.bw; x += 6) cx.lineTo(g.x + x, level + Math.sin(x / 9 + el / 90) * 2.2 * (pouring ? 1 : .4));
      cx.lineTo(g.x + g.bw, top + 2); cx.closePath(); cx.fill();
      cx.restore();
    }
    // Strålen fra flaskehalsen ned i glasset
    if (pouring){
      cx.strokeStyle = '#8e1836'; cx.lineWidth = Math.max(4, GH * .022); cx.lineCap = 'round';
      cx.beginPath(); cx.moveTo(bx, by); cx.quadraticCurveTo(bx - g.bw * .05, (by + level) / 2, g.x + g.bw * .12, level); cx.stroke();
    }
    // Glasset: skål, stilk og fod
    cx.strokeStyle = 'rgba(255,255,255,.85)'; cx.lineWidth = 2.5; cx.stroke(glassPath(g));
    cx.beginPath(); cx.moveTo(g.x, top); cx.lineTo(g.x, g.foot); cx.stroke();
    cx.beginPath(); cx.ellipse(g.x, g.foot, g.bw * .38, g.bw * .07, 0, 0, 7); cx.stroke();
    cx.fillStyle = 'rgba(255,255,255,.12)'; cx.fill(new Path2D(`M${g.x - g.bw * .38} ${g.y0 + 6}q${-g.bw * .02} ${g.bh * .45} ${g.bw * .1} ${g.bh * .7}l${g.bw * .05} 0q${-g.bw * .1} ${-g.bh * .25} ${-g.bw * .07} ${-g.bh * .7}z`));
    drawBottle(bx, by, ang, L);

    if (el < IN + POUR + OUT) raf = requestAnimationFrame(frame);
  };

  const close = () => {cancelAnimationFrame(raf); clearTimeout(timer); removeEventListener('resize', size); box.remove(); if (stop === close) stop = null};
  const fadeOut = () => {clearTimeout(timer); box.classList.add('out'); timer = setTimeout(close, FADE)};
  stop = close;
  const go = box.querySelector('.pourgo');
  go.addEventListener('click', fadeOut);
  if (!reduce) raf = requestAnimationFrame(frame);
  // Start-knappen kommer frem, når glasset er fyldt
  timer = setTimeout(() => {box.classList.add('ready'); go.focus({preventScroll: true})}, reduce ? 0 : IN + POUR + OUT);
}
