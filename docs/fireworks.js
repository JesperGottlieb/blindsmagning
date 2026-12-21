// Fyrværkeri over hele skærmen med en tekst i midten. Ingen eksterne biblioteker.
// celebrate(title, sub): starter showet. Tryk hvor som helst for at lukke det.
const COLORS = ['#c3dc63', '#ffd36e', '#ff6b8b', '#ffffff', '#e46a8a', '#8fd3ff'];
let stop = null;

export function celebrate(title, sub = ''){
  stop?.();
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const box = document.createElement('div');
  box.className = 'fw';
  box.setAttribute('role', 'dialog');
  box.setAttribute('aria-label', title);
  box.innerHTML = `<canvas></canvas><div class="fwmsg"><p class="fwt"></p><p class="fws"></p><small>Tryk for at lukke</small></div>`;
  box.querySelector('.fwt').textContent = title;
  box.querySelector('.fws').textContent = sub;
  document.body.append(box);

  const cv = box.querySelector('canvas'), cx = cv.getContext('2d');
  let w, h, raf = 0, timer = 0, parts = [], rockets = [], t0 = performance.now(), last = t0, nextLaunch = 0;
  const dpr = Math.min(2, devicePixelRatio || 1);
  const size = () => {w = innerWidth; h = innerHeight; cv.width = w * dpr; cv.height = h * dpr; cx.setTransform(dpr, 0, 0, dpr, 0, 0)};
  size(); addEventListener('resize', size);

  const launch = () => rockets.push({x: w * (.15 + Math.random() * .7), y: h, vx: (Math.random() - .5) * 60, vy: -(h * (.9 + Math.random() * .45)), ty: h * (.12 + Math.random() * .35), c: COLORS[Math.random() * COLORS.length | 0]});
  const burst = r => {
    const n = 60 + (Math.random() * 40 | 0), sp = 120 + Math.random() * 140, c2 = COLORS[Math.random() * COLORS.length | 0];
    for (let i = 0; i < n; i++){
      const a = i / n * Math.PI * 2, v = sp * (.55 + Math.random() * .45);
      parts.push({x: r.x, y: r.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 1, fade: .45 + Math.random() * .35, c: Math.random() < .7 ? r.c : c2});
    }
  };

  const frame = now => {
    const dt = Math.min(.05, (now - last) / 1000); last = now;
    const running = now - t0 < 5500;
    if (running && now > nextLaunch){launch(); if (Math.random() < .35) launch(); nextLaunch = now + 260 + Math.random() * 380}
    cx.globalCompositeOperation = 'destination-out';
    cx.fillStyle = 'rgba(0,0,0,.22)'; cx.fillRect(0, 0, w, h);
    cx.globalCompositeOperation = 'lighter';
    rockets = rockets.filter(r => {
      r.x += r.vx * dt; r.y += r.vy * dt; r.vy += 420 * dt;
      cx.fillStyle = r.c; cx.beginPath(); cx.arc(r.x, r.y, 2.4, 0, 7); cx.fill();
      if (r.y <= r.ty || r.vy >= 0){burst(r); return false}
      return true;
    });
    parts = parts.filter(p => {
      p.vx *= .985; p.vy = p.vy * .985 + 110 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.life -= p.fade * dt;
      if (p.life <= 0) return false;
      cx.globalAlpha = p.life; cx.fillStyle = p.c; cx.beginPath(); cx.arc(p.x, p.y, 2, 0, 7); cx.fill();
      return true;
    });
    cx.globalAlpha = 1;
    if (running || rockets.length || parts.length) raf = requestAnimationFrame(frame);
  };

  const close = () => {cancelAnimationFrame(raf); clearTimeout(timer); removeEventListener('resize', size); box.remove(); stop = null};
  stop = close;
  box.addEventListener('click', close);
  if (!reduce) raf = requestAnimationFrame(frame);
  timer = setTimeout(() => {box.classList.add('out'); setTimeout(close, 600)}, reduce ? 4000 : 8000);
}
