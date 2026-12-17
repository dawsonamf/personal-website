// The far wall holds real flow content, so opening a job can change its height.
// Project the four returns from that rectangle, intersecting them at the same eye.
(() => {
  const room = document.querySelector('.signal-room');
  const wall = room.querySelector('.signal-room-inner');
  const grid = room.querySelector('.signal-rig path');
  const canvas = room.querySelector('.signal-burst');
  const ctx = canvas.getContext('2d');
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  let visible = false, frame = 0, dirty = true, last = 0;

  function project() {
    const rect = room.getBoundingClientRect();
    const w = room.clientWidth, h = room.clientHeight;
    const side = (w - wall.offsetWidth) / 2;
    const eye = innerHeight / 2 - rect.top;
    const shift = (Math.min(eye, 0) + Math.max(0, eye - h)) * .36;
    const y0 = wall.offsetTop + shift;
    const y1 = y0 + wall.offsetHeight;
    wall.style.transform = `translateY(${shift}px)`;
    const path = [];
    function line(x, y, u, v) {
      path.push(`M${x.toFixed(1)} ${y.toFixed(1)}L${u.toFixed(1)} ${v.toFixed(1)}`);
    }
    const depth = Math.max(.25, side / (w / 2 - side) * .54);
    function extend(y, t) {
      const end = y + (y - eye) * depth;
      if (y === y0) return y + (Math.min(end, 0) - y) * t;
      if (y === y1) return y + (Math.max(end, h) - y) * t;
      return y + (end - y) * t;
    }
    const count = Math.max(2, Math.round(side / 90));
    for (let col = 1; col < count; col++) {
      const t = Math.pow(col / count, 1.4);
      const x = side * (1 - t);
      line(x, extend(y0, t), x, extend(y1, t));
      line(w - x, extend(y0, t), w - x, extend(y1, t));
      line(x, extend(y0, t), w - x, extend(y0, t));
      line(x, extend(y1, t), w - x, extend(y1, t));
    }
    const rows = Math.max(1, Math.round((y1 - y0) / Math.min(215, innerHeight * .24)));
    for (let row = 0; row <= rows; row++) {
      const y = y0 + (y1 - y0) * row / rows;
      line(side, y, 0, extend(y, 1));
      line(w - side, y, w, extend(y, 1));
    }
    for (let col = 1; col < 8; col++) {
      const x = side + (w - side * 2) * col / 8;
      line(x, y0, w * col / 8, extend(y0, 1));
      line(x, y1, w * col / 8, extend(y1, 1));
    }
    grid.setAttribute('d', path.join(''));
    dirty = false;
  }

  // Reuse unit-sized silhouettes. Strokes and the cutouts rotate and scale
  // with each piece, even if a palette change lands in the middle of a throw.
  const motifs = [
    { // Smile
      body: new Path2D('M1 0 A1 1 0 1 1 -1 0 A1 1 0 1 1 1 0Z'),
      detail: new Path2D('M-.32 -.31V-.12 M.32 -.31V-.12'),
      line: new Path2D('M-.65 .09 C-.5 .81 .5 .81 .65 .09'),
    },
    { // The four-point star from the headline
      body: new Path2D('M0 -1.13 Q.12 -.12 1.13 0 Q.12 .12 0 1.13 Q-.12 .12 -1.13 0 Q-.12 -.12 0 -1.13Z'),
      detail: new Path2D('M0 -.13V.13 M-.13 0H.13'),
      dark: true,
    },
    { // Heart
      body: new Path2D('M0 .96 C-.18 .7 -1 .19 -1 -.36 C-1 -.96 -.33 -1.13 0 -.59 C.33 -1.13 1 -.96 1 -.36 C1 .19 .18 .7 0 .96Z'),
      detail: new Path2D('M-.73 -.34Q-.73 -.58 -.53 -.61'),
    },
    { // Bolt
      body: new Path2D('M.08 -1.12 H.75 L.18 -.25 H.81 L-.52 1.18 L-.23 .16 H-.82Z'),
      dark: true,
    },
    { // Ringed planet
      body: new Path2D('M.76 0 A.76 .76 0 1 1 -.76 0 A.76 .76 0 1 1 .76 0Z'),
      line: new Path2D('M-.76 -.05 C-2.57 1.05 2.46 -.15 .68 -.34 M-.46 -.26Q-.38 -.45 -.15 -.52'),
    },
  ];

  // Paint only during a throw. Keep momentum in viewport coordinates.
  const discs = [];
  function launch(event) {
    if (motion.matches || !ctx || event.pointerType === 'touch' && event.type === 'pointerenter') return;
    if (event.type === 'pointerdown' && event.pointerType === 'mouse') return;
    const scale = Math.min(1, Math.max(.62, innerWidth / 1250));
    const first = Math.floor(Math.random() * motifs.length);
    for (let i = 0; i < 10; i++) {
      discs.push({
        motif: motifs[(first + i) % motifs.length],
        x: event.clientX, y: event.clientY,
        vx: (Math.random() - .5) * 800 * scale,
        vy: -(220 + Math.random() * 560) * scale,
        angle: Math.random() * Math.PI, spin: Math.random() * 11 - 5.5,
        radius: (14 + Math.random() * 21) * scale, age: -i * .016,
      });
    }
    if (discs.length > 36) discs.splice(0, discs.length - 36);
    queue();
  }
  function throwDiscs(dt) {
    const dpr = Math.min(devicePixelRatio, 2);
    if (canvas.width !== Math.round(innerWidth * dpr) || canvas.height !== Math.round(innerHeight * dpr)) {
      canvas.width = Math.round(innerWidth * dpr);
      canvas.height = Math.round(innerHeight * dpr);
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, innerWidth, innerHeight);
    const { color, backgroundColor } = getComputedStyle(room);
    ctx.lineJoin = ctx.lineCap = 'round';
    for (let i = discs.length - 1; i >= 0; i--) {
      const d = discs[i];
      d.age += dt;
      if (d.age < 0) continue;
      d.vy += 1450 * dt;
      d.x += d.vx * dt;
      d.y += d.vy * dt;
      d.angle += dt * d.spin;
      if (d.y > innerHeight + 40 || d.age > 1.75) {
        discs.splice(i, 1);
        continue;
      }
      ctx.save();
      ctx.translate(d.x, d.y);
      ctx.rotate(d.angle);
      const radius = Math.max(.1, d.radius * Math.min(1, d.age * 10, (1.75 - d.age) * 5));
      ctx.scale(radius, radius);
      const { body, dark, line, detail } = d.motif;
      ctx.strokeStyle = dark ? backgroundColor : color;
      ctx.fillStyle = dark ? color : backgroundColor;
      ctx.lineWidth = .068;
      ctx.fill(body);
      ctx.stroke(body);
      if (line) ctx.stroke(line);
      if (detail) {
        ctx.lineWidth = .18;
        ctx.stroke(detail);
      }
      ctx.restore();
    }
    if (!discs.length) canvas.width = 0;
  }

  function paint(now) {
    frame = 0;
    if (dirty) project();
    if (discs.length) throwDiscs(Math.min(.04, (now - last) / 1000));
    last = now;
    if (discs.length) queue();
  }
  function queue() {
    if (visible && !motion.matches && !frame) frame = requestAnimationFrame(paint);
  }
  function reflow() { dirty = true; queue(); }
  function reset() {
    if (!visible || motion.matches) {
      cancelAnimationFrame(frame);
      frame = 0;
      discs.length = 0;
      canvas.width = 0;
      wall.style.removeProperty('transform');
    }
    reflow();
  }
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    reset();
  }, { rootMargin: '100px' }).observe(room);
  new ResizeObserver(reflow).observe(room);
  window.addEventListener('scroll', reflow, { passive: true });
  window.addEventListener('resize', reflow);
  motion.addEventListener('change', reset);

  // The masks retract once per approach from below. Skip them for restored
  // positions, deep links and keyboard focus, and rearm above the section.
  const reveal = new IntersectionObserver(entries => {
    for (const { target, isIntersecting, boundingClientRect } of entries) {
      if (isIntersecting && target.classList.contains('pending')) {
        target.classList.remove('pending');
        if (!motion.matches) target.classList.add('revealing');
      } else if (!isIntersecting && boundingClientRect.top > innerHeight) {
        target.classList.remove('revealing');
        target.classList.add('pending');
      }
    }
  }, { rootMargin: '0px 0px -6% 0px' });
  room.querySelectorAll('summary').forEach((tile, index) => {
    tile.style.setProperty('--side', index % 2 ? 'left' : 'right');
    tile.addEventListener('pointerenter', launch);
    tile.addEventListener('pointerdown', launch);
    tile.addEventListener('animationend', event => {
      if (event.animationName === 'signal-shutter') tile.classList.remove('revealing');
    });
    reveal.observe(tile);
  });
  room.classList.add('is-enhanced');
})();
