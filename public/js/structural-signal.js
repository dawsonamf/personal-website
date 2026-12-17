(() => {
  const home = document.querySelector('.signal-home');
  const fine = matchMedia('(hover: hover) and (pointer: fine)');
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const wave = home.querySelector('.signal-wave');
  const canvas = wave.querySelector('canvas');
  const ctx = canvas.getContext('2d');
  const room = home.querySelector('.signal-room');
  const work = home.querySelector('.signal-work');
  const pin = work.querySelector('.signal-work-pin');
  const columns = [...work.querySelectorAll('.signal-wall-col')];
  const front = [...work.querySelectorAll('.signal-front svg')];
  const cards = [...work.querySelectorAll('.signal-project')];
  const playback = new IntersectionObserver(entries => {
    for (const entry of entries) entry.target.classList.toggle('playing', entry.isIntersecting);
  });
  work.querySelectorAll('.signal-project-cover').forEach(cover => playback.observe(cover));
  const panels = cards.map(card => card.querySelector('details'));
  const archive = home.querySelector('.signal-archive');
  const tunnel = archive.querySelector('.signal-tunnel');
  const prints = [...archive.querySelectorAll('.signal-print')];
  const legend = archive.querySelector('.signal-archive-legend');
  const upright = archive.querySelector('.signal-archive-wall .signal-archive-legend');
  const orbit = archive.querySelector('.signal-orbit svg');
  const sparks = [...archive.querySelectorAll('.signal-streak')];
  const visible = new Set();

  // Keep open disclosures with this history entry. Native scroll restoration
  // can then use the same layout even if the page did not survive in bfcache.
  const disclosures = [...home.querySelectorAll('details')];
  const key = 'theme.signal.panels';
  const saved = history.state?.[key];
  if (Array.isArray(saved)) {
    disclosures.forEach((panel, index) => {
      panel.open = saved[index] != null;
    });
  }
  function savePanels() {
    const panels = disclosures.map(panel =>
      panel.open ? panel.querySelector('.signal-project-panel')?.scrollTop ?? 0 : null);
    try { history.replaceState({ ...history.state, [key]: panels }, ''); }
    catch { /* The browser can still restore its own scroll position. */ }
  }
  home.addEventListener('toggle', savePanels, true);
  home.addEventListener('click', event => { if (event.target.closest('a')) savePanels(); });
  let frame = 0, lastPaint = 0, clock = 0, archiveClock = 0;
  let width = 0, height = 0, ink = '';
  let archivePointer = 0, steer = 0, hoveredPrint = null;

  // Integrate horizontal displacement separately for each point on the wires.
  // Rapid sweeps leave a travelling crease. A stationary pointer lets it unwind.
  const dot = wave.querySelector('.signal-dot');
  const role = home.querySelector('.signal-role');
  const phrases = [...role.children];
  const reels = phrases.map(phrase => [...phrase.querySelectorAll('.signal-letter')]);
  let active = 0, alternate = 1, phraseTime = 0, hold = 8 + Math.random() * 3;
  const stepX = 10, stepY = 30;
  let rows, columnsWide, offset, velocity;
  let pointer, dotX = 0, dotY = 0, nextRoll = 1.8;

  function sizeWave() {
    width = wave.clientWidth;
    height = wave.clientHeight;
    if (!ctx || !width || !height || motion.matches) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    rows = Math.ceil(height / stepY) + 2;
    columnsWide = Math.ceil(width / stepX) + 29;
    offset = new Float32Array(rows * columnsWide);
    velocity = new Float32Array(offset.length);
    readInk();
    paintWave(0);
  }
  function readInk() { ink = getComputedStyle(wave).color; requestPaint(); }

  function disturb(event) {
    if (motion.matches || !offset) return;
    const rect = wave.getBoundingClientRect();
    const x = event.clientX - rect.left, y = event.clientY - rect.top;
    if (!pointer) {
      dotX = x;
      dotY = y;
    }
    const dx = pointer ? x - pointer.x : 0;
    const dy = pointer ? y - pointer.y : 0;
    pointer = { x, y };
    dot.classList.add('active');
    // Subdivide sparse pointer events to keep the wake continuous at high speed.
    const count = Math.max(1, Math.ceil(Math.hypot(dx, dy) / 28));
    const kick = event.type === 'pointerdown' ? 1400 : 0;
    for (let i = 0; i < count; i++) {
      const mx = x - dx * i / count, my = y - dy * i / count;
      const col = Math.round(mx / stepX) + 14, row = Math.round(my / stepY);
      for (let c = Math.max(0, col - 18); c <= Math.min(columnsWide - 1, col + 18); c++) {
        for (let r = Math.max(0, row - 6); r <= Math.min(rows - 1, row + 6); r++) {
          const index = c * rows + r;
          const rx = ((c - 14) * stepX - mx) / 76;
          const ry = (r * stepY - my) / 76;
          const force = kick * rx + (dx * 13 + dy * rx * 10) / count;
          velocity[index] += force * Math.exp(-(rx * rx + ry * ry) * .85);
        }
      }
    }
    requestPaint();
  }
  function release() {
    pointer = null;
    dot.classList.remove('active');
  }
  wave.addEventListener('pointermove', disturb);
  wave.addEventListener('pointerdown', disturb);
  wave.addEventListener('pointerleave', release);
  wave.addEventListener('pointercancel', release);
  wave.addEventListener('pointerup', event => { if (event.pointerType !== 'mouse') release(); });

  function paintWave(dt) {
    if (!ctx || !offset) return;
    if (pointer) {
      const blend = 1 - Math.exp(-dt * 14);
      dotX += (pointer.x - dotX) * blend;
      dotY += (pointer.y - dotY) * blend;
      dot.style.transform = `translate(${dotX}px,${dotY}px)`;
    }
    const phase = clock * .105 + scrollY * .0013;
    // Analytic damped spring. Its period stays constant at different refresh rates.
    const decay = Math.exp(-6 * dt), sin = Math.sin(9 * dt), cos = Math.cos(9 * dt);
    ctx.clearRect(0, 0, width, height);
    ctx.strokeStyle = ink;
    ctx.beginPath();
    for (let c = 0; c < columnsWide; c++) {
      const x = (c - 14) * stepX;
      for (let r = 0; r < rows; r++) {
        const y = r * stepY;
        const i = c * rows + r;
        const a = offset[i], b = (velocity[i] + 6 * a) / 9;
        const d = decay * (a * cos + b * sin);
        offset[i] = d;
        velocity[i] = decay * 9 * (b * cos - a * sin) - 6 * d;
        const fold = 1.1 * Math.sin(x * .004 + y * .008 + phase)
          + .48 * Math.cos(x * .006 - y * .017 + phase * 1.4);
        const px = x + 41 * Math.sin(x * .013 + fold + phase)
          + 15 * Math.cos(x * .009 + y * .013 - phase) + 155 * Math.tanh(d / 155);
        if (!r) ctx.moveTo(px, y);
        else ctx.lineTo(px, y);
      }
    }
    ctx.stroke();
    wave.classList.add('is-live');
  }

  // Deal all four directions before reusing one. Only two copies are
  // needed. Park the spare just behind the entry edge of this letter.
  const directions = [];
  function roll(letter) {
    const rotor = letter.querySelector('g');
    if (motion.matches || rotor.getAnimations().length ||
        document.documentElement.hasAttribute('data-signal-arrive')) return;
    if (!directions.length) directions.push('left', 'right', 'up', 'down');
    const [direction] = directions.splice(Math.floor(Math.random() * directions.length), 1);
    const stride = letter.width.baseVal.value + 3;
    const x = direction === 'left' ? -stride : direction === 'right' ? stride : 0;
    const y = direction === 'up' ? -107 : direction === 'down' ? 107 : 0;
    rotor.lastElementChild.setAttribute('transform', `translate(${-x} ${-y})`);
    rotor.animate({ transform: ['translate(0,0)', `translate(${x}px,${y}px)`] },
      { duration: x ? 680 : 800, easing: 'cubic-bezier(.72,0,.2,1)' });
  }
  let lastEntry = -Infinity;
  for (const letter of reels.flat()) {
    letter.addEventListener('pointerenter', event => {
      if (event.timeStamp - lastEntry < 130 || !phrases[active].contains(letter)) return;
      lastEntry = event.timeStamp;
      roll(letter);
    });
  }
  let previousLetter, inPair = false;
  // Count only time spent looking at the masthead. Always return to the
  // primary role between the shorter variations, with a different dwell.
  function tickType(dt) {
    if (document.documentElement.hasAttribute('data-signal-arrive')) return;
    phraseTime += dt;
    if (phraseTime >= hold) {
      const outgoing = phrases[active];
      active = active ? 0 : alternate;
      if (active) alternate = active === 1 ? 2 : 1;
      const incoming = phrases[active];
      incoming.hidden = false;
      const timing = { duration: 490, easing: 'cubic-bezier(.68,.02,.17,1)' };
      outgoing.animate({ transform: ['translateY(0)', 'translateY(-102%)'] }, timing)
        .onfinish = () => { if (outgoing !== phrases[active]) outgoing.hidden = true; };
      incoming.animate({ transform: ['translateY(102%)', 'translateY(0)'] }, timing);
      phraseTime = 0;
      hold = active ? 4.5 + Math.random() * 2 : 10 + Math.random() * 6;
      nextRoll = 1.1;
      inPair = false;
    }
    if (phraseTime < nextRoll || hold - phraseTime < .8) return;
    const letters = reels[active].filter(letter => letter !== previousLetter);
    previousLetter = letters[Math.floor(Math.random() * letters.length)];
    roll(previousLetter);
    inPair = !inPair && Math.random() < .38;
    nextRoll = phraseTime + (inPair ? .38 + Math.random() * .22 : 1.3 + Math.random() * 1.2);
  }

  // All distances are in sticky viewport heights. Real fragment targets stay in
  // document flow coordinates even while the cards move sideways inside the pin.
  const spacing = .56;
  const speed = 1.35;
  const centerAt = index => 1.5 + index * spacing;
  const finish = centerAt(cards.length - 1) + 1.5;
  const clamp = x => Math.max(0, Math.min(x, 1));
  const smooth = x => x * x * (3 - 2 * x);
  const markers = cards.map((_, index) => {
    const marker = document.createElement('span');
    marker.className = 'signal-work-marker';
    marker.style.top = centerAt(index) * 100 + 'svh';
    work.append(marker);
    return marker;
  });
  work.style.setProperty('--signal-span', finish + 1);
  let travel;
  let lastView;
  let lastTop;

  function paintWork(dt = 0) {
    const view = pin.clientHeight, w = pin.clientWidth;
    if (!view || !w || motion.matches) return;
    let top = work.getBoundingClientRect().top;
    const origin = scrollY + top;
    if (lastView && travel >= 0 && travel <= finish && visible.has(work) &&
        (view !== lastView || Math.abs(origin - lastTop) > 1)) {
      // Preserve the active frame while the page above the pin reflows.
      window.scrollTo({ top: origin + travel * view, behavior: 'instant' });
      top = work.getBoundingClientRect().top;
    }
    const target = -top / view;
    // Follow small wheel steps with a damped response. Touch stays under the
    // finger. Skip interpolation for deep links, large jumps and tab restoration.
    if (!dt || wheelFrame || !fine.matches || Math.abs(target - travel) > 1 || !Number.isFinite(travel)) {
      travel = target;
    } else {
      travel += (target - travel) * (1 - Math.exp(-dt * 13));
      if (Math.abs(target - travel) < .0005) travel = target;
      else requestPaint();
    }
    lastView = view;
    lastTop = top + scrollY;
    const distance = Math.min(travel, finish - travel);
    // Zoom *through* the opening. The tips pass the viewport edges before
    // the sides do. On the way out all letters must meet on the same spine.
    const aperture = smooth(clamp((distance - .13) / .85));
    const spread = smooth(clamp((distance - .44) / .56));
    const startWidth = Math.min(w * .5, view * .22);
    const zoom = 1 + aperture * (w / startWidth - 1);
    pin.style.setProperty('--door-x', ((w - startWidth * zoom) / 2) + 'px');
    pin.style.setProperty('--door-y', (50 - 40 * zoom) + '%');
    pin.style.setProperty('--door-radius', startWidth * zoom / 2 + 'px');
    pin.style.setProperty('--mesh-zoom', zoom);

    const pitch = Math.max(w * .092, view * .116);
    const shift = Math.min(0, distance) * view * 1.11 * (travel < finish / 2 ? 1 : -1);
    // Freeze the index while copies overlap. A wrap at that point would
    // visibly jump the entire stack by one column on the return trip.
    const glide = Math.max(0, Math.min(travel, finish - 1) - 1) * .96;
    const amount = dt ? 1 - Math.exp(-dt * 9) : 1;
    lookX += (aimX - lookX) * amount;
    lookY += (aimY - lookY) * amount;
    const roll = glide + .34 + (.25 * lookX + .085 * Math.sin(clock * .92)) * spread;
    const pan = roll - Math.floor(roll);
    const lift = .011 * Math.cos(clock * 1.32) - lookY * .024;

    // Group transforms put the letters on a curved wall. Foreground type
    // uses the same projection but crosses in front of a cover at the edges.
    function pose(n) {
      const u = n * spread;
      const x = u * pitch;
      const edge = Math.min(1.3, Math.abs(x / w) * 2);
      const scale = (.72 + .195 * spread) * (1 + edge * edge * .29);
      const y = shift + view * (lift * spread - .012 * edge * edge);
      const stretch = .88 + .09 * spread;
      return `translate(-50%, -50%) translate(${x}px,${y}px) rotate(${-u * .78}deg) scale(${scale * stretch},${scale})`;
    }
    columns.forEach((col, index) => {
      const slot = index - (columns.length - 1) / 2;
      col.style.transform = pose(slot - pan);
      col.style.opacity = slot === 0 ? 1 : clamp(spread * 14);
    });

    const xAt = i => (.5 + (centerAt(i) - travel) * speed);
    front.forEach((letter, index) => {
      const upper = index < front.length / 2;
      const row = upper ? 1 : 0;
      const near = row + 2 * Math.round((travel - centerAt(row)) / (2 * spacing));
      const n = (index % 4) * 3 - (upper ? 3 : 4) - (roll - Math.floor(roll / 3) * 3);
      const edge = Math.abs(n * pitch / w + .5 - xAt(near));
      letter.style.transform = pose(n) + ` translateY(${upper ? -3.374 : 3.374}em)`;
      letter.style.opacity = smooth(clamp((edge - .14) / .045)) * clamp((spread - .99) * 100);
    });
    cards.forEach((card, index) => {
      const offset = travel - centerAt(index);
      const inFrame = Math.abs(offset) < .87;
      card.classList.toggle('in-frame', inFrame);
      if (!inFrame) return;
      const bend = offset * offset;
      const scale = 1 + .065 * Math.sin(index * 2.8) + .3 * bend;
      const y = view * bend * (index % 2 ? -.16 : .16);
      card.style.transform = `translate(${w * xAt(index)}px, ${y}px) translate(-50%, -50%) perspective(1200px) rotateY(${offset * 28}deg) rotate(${offset * -5}deg) scale(${scale})`;
    });
    if (spread > 0) requestPaint();
  }

  let aimX = 0, aimY = 0, lookX = 0, lookY = 0;
  pin.addEventListener('pointermove', event => {
    if (motion.matches || !fine.matches) return;
    aimX = event.clientX / innerWidth - .5;
    aimY = event.clientY / innerHeight - .5;
    const cover = event.target.closest('.signal-project-cover');
    if (cover) {
      const rect = cover.getBoundingClientRect();
      cover.classList.add('tracking');
      cover.style.setProperty('--aim-x', (event.clientX - rect.left) / rect.width * 100 + '%');
      cover.style.setProperty('--aim-y', (event.clientY - rect.top) / rect.height * 100 + '%');
    }
    requestPaint();
  });
  pin.addEventListener('pointerleave', () => { aimX = aimY = 0; });
  for (const cover of work.querySelectorAll('.signal-project-cover')) {
    cover.addEventListener('pointerleave', () => cover.classList.remove('tracking'));
  }

  function centerCard(card) {
    if (motion.matches) return;
    markers[cards.indexOf(card)].scrollIntoView({ behavior: 'instant' });
    paintWork();
  }
  work.addEventListener('focusin', event => {
    const card = event.target.closest('.signal-project');
    if (!card || motion.matches) return;
    const rect = card.getBoundingClientRect();
    if (!card.classList.contains('in-frame') || rect.right <= 0 || rect.left >= innerWidth ||
        rect.top < 0 || rect.bottom > innerHeight ||
        (event.target.matches(':focus-visible') && (rect.left < 0 || rect.right > innerWidth))) centerCard(card);
  });
  work.addEventListener('click', event => {
    const summary = event.target.closest('summary');
    if (!summary || summary.parentNode.open || motion.matches) return;
    const card = summary.closest('.signal-project');
    const rect = card.getBoundingClientRect();
    // A partially visible neighbour can be tapped. Bring it into reach
    // along the existing track. Fully visible previews stay exactly put.
    if (rect.left < 0 || rect.right > innerWidth) {
      markers[cards.indexOf(card)].scrollIntoView({ behavior: 'smooth' });
    }
  });
  work.addEventListener('toggle', event => {
    if (!event.target.open) {
      const details = event.target;
      setTimeout(() => {
        if (!details.open) details.querySelector('.signal-project-panel').scrollTop = 0;
      }, 400);
    }
  }, true);
  function followProject() {
    const index = cards.findIndex((card, i) => '#' + (card.id || markers[i].id) === location.hash);
    if (index < 0) return;
    panels[index].open = true;
    if (!motion.matches) centerCard(cards[index]);
  }
  work.addEventListener('keydown', event => {
    if (event.target.matches('summary') && ['ArrowLeft', 'ArrowRight'].includes(event.key)) {
      event.preventDefault();
      const index = cards.indexOf(event.target.closest('.signal-project'));
      const next = cards[index + (event.key === 'ArrowRight' ? 1 : -1)];
      if (next) {
        centerCard(next);
        next.querySelector('summary').focus({ preventScroll: !motion.matches });
      }
    }
    const details = event.target.closest('details');
    if (event.key === 'Escape' && details?.open) {
      details.open = false;
      details.querySelector('summary').focus({ preventScroll: true });
    }
  });

  // One inscription, viewed on two adjoining planes. Its two clipped copies
  // share an origin at the seam. A point on the upper plane at y < 0 scales
  // by 1 / (1 - y / depth) so the rays and letters meet at the same horizon.
  function foldType(h, top) {
    const depth = h * .645;
    const height = legend.lastElementChild.clientHeight;
    const progress = smooth(clamp((innerHeight - top - h * .76) / (h * .83)));
    const feed = height * (.22 + .89 * progress);
    legend.style.transform =
      `translateX(-50%) matrix3d(1,0,0,0, 0,1,0,${-1 / depth}, 0,0,1,0, 0,0,0,1) translateY(${feed}px)`;
    upright.style.transform = `translate(-50%, ${feed}px)`;
  }

  function paintArchive(dt) {
    const focused = archive.querySelector('.signal-print:focus-visible');
    const w = tunnel.clientWidth, h = tunnel.clientHeight;
    const top = tunnel.getBoundingClientRect().top;
    if (!w || !h) return;
    foldType(h, top);
    if (!focused && !hoveredPrint) archiveClock += dt;
    steer += (archivePointer - steer) * (1 - Math.exp(-dt * 6));
    const sway = Math.sin(archiveClock * .7) * .4;
    const advance = archiveClock * .72 + (innerHeight - top) / h * 1.8;
    orbit.style.transform = `rotate(${clock * 42 + advance * 18}deg)`;
    sparks.forEach((spark, i) => {
      const age = (advance * .52 + i * .31) % 1;
      const angle = i * 2.4 + sway * .28;
      const d = age ** 3;
      const x = Math.cos(angle) * w * d, y = Math.sin(angle) * h * d;
      spark.style.transform = `translate(-50%,-50%) translate(${x}px,${y}px) rotate(${angle}rad) scale(${2.8 * d},${d})`;
    });
    prints.forEach((print, index) => {
      const phase = ((advance - index) % prints.length + prints.length) % prints.length;
      const selected = focused === print;
      const inFrame = selected || (!focused && phase < 2.12);
      print.classList.toggle('in-frame', inFrame);
      if (!inFrame || (print === hoveredPrint && !focused)) return;
      const depth = Math.pow(phase / 1.82, 3.45);
      // Leave the floor clear. Alternate sides and send some prints up
      // through the ceiling instead of through the type at the bottom.
      const angle = (index % 2 ? 0 : Math.PI) + (index % 2 ? 1 : -1) *
        (.24 - (index % 3) * .7 + sway * .46 + steer * .45);
      const x = selected ? 0 : Math.cos(angle) * depth * w;
      const y = selected ? 0 : Math.sin(angle) * depth * h * .73;
      const zoom = selected ? 1.18 : .06 + depth * 3.3;
      // Ease back to a readable front face as the print approaches.
      const turn = selected ? 0 : 78 * Math.sin(phase * 5 + index * 1.7) * (1 - smooth(clamp((phase - .9) / .95)));
      const bank = selected ? 0 : 15 * Math.cos(angle + phase * 2);
      print.style.setProperty('--signal-transform',
        `translate(-50%,-50%) translate(${x}px,${y}px) perspective(700px) rotateZ(${bank}deg) rotateY(${turn}deg) scale(${zoom})`);
      print.style.zIndex = String(selected ? 20 : Math.round(depth * 10));
    });
  }
  archive.addEventListener('pointermove', event => {
    if (motion.matches || event.pointerType !== 'mouse') return;
    archivePointer = event.clientX / innerWidth - .5;
    hoveredPrint = event.target.closest('.signal-print');
    requestPaint();
  });
  archive.addEventListener('pointerleave', () => { hoveredPrint = null; archivePointer = 0; requestPaint(); });
  archive.addEventListener('focusin', event => {
    if (!motion.matches && event.target.matches('.signal-print:focus-visible')) {
      paintArchive(0);
      event.target.scrollIntoView({ block: 'center', behavior: 'instant' });
    }
  });
  archive.addEventListener('focusout', requestPaint);

  function paint(now) {
    frame = 0;
    if (motion.matches || document.hidden) return;
    const dt = Math.min(.06, (now - lastPaint) / 1000);
    lastPaint = now;
    clock += dt;
    if (visible.has(wave)) paintWave(dt);
    if (visible.has(role)) tickType(dt);
    if (visible.has(work)) paintWork(dt);
    if (visible.has(tunnel)) paintArchive(dt);
    else if (visible.has(archive)) foldType(tunnel.clientHeight, tunnel.getBoundingClientRect().top);
    if (visible.has(wave) || visible.has(role) || visible.has(tunnel)) requestPaint();
  }
  function requestPaint() {
    if (!frame && visible.size && !motion.matches && !document.hidden) frame = requestAnimationFrame(paint);
  }
  // Switching motion changes the gallery height by several screens. Anchor
  // the nearest card or the section being read before swapping the two layouts.
  function readingAnchor() {
    const center = innerHeight / 2;
    for (const section of [document.querySelector('.signal-footer'), archive.querySelector('.signal-journal'), archive]) {
      const top = section.getBoundingClientRect().top;
      if (top <= center) return { section, top };
    }
    const rect = work.getBoundingClientRect();
    if (rect.top > center || !cards.length) return null;
    const positions = motion.matches ? markers : cards;
    const nearest = positions.reduce((best, el, index) => {
      const box = el.getBoundingClientRect();
      const distance = Math.abs(box.top + box.height / 2 - (motion.matches ? 0 : center));
      return distance < best.distance ? { index, distance } : best;
    }, { distance: Infinity });
    return { section: motion.matches ? cards[nearest.index] : markers[nearest.index], top: 0 };
  }
  function setMotion(event) {
    const anchor = event && readingAnchor();
    lastView = undefined;
    work.classList.toggle('is-enhanced', !motion.matches);
    archive.classList.toggle('is-enhanced', !motion.matches);
    hoveredPrint = null;
    wave.classList.remove('is-live');
    cards.forEach((card, i) => {
      const marker = markers[i];
      if (motion.matches && marker.id) {
        card.id = marker.id;
        marker.removeAttribute('id');
      } else if (!motion.matches && card.id) {
        marker.id = card.id;
        card.removeAttribute('id');
      }
      if (motion.matches) card.style.removeProperty('transform');
    });
    if (anchor) {
      scrollBy({ top: anchor.section.getBoundingClientRect().top - anchor.top, behavior: 'instant' });
    }
    if (motion.matches) {
      release();
      active = phraseTime = 0;
      alternate = 1;
      inPair = false;
      hold = 10;
      nextRoll = 1.8;
      phrases.forEach((phrase, i) => {
        phrase.getAnimations({ subtree: true }).forEach(a => a.cancel());
        phrase.hidden = i !== 0;
      });
      cancelAnimationFrame(frame);
      frame = 0;
      columns.forEach(col => { col.style.removeProperty('opacity'); col.style.removeProperty('transform'); });
      upright.style.removeProperty('transform');
      orbit.style.removeProperty('transform');
      legend.style.removeProperty('transform');
    } else {
      sizeWave();
      paintWork();
      paintArchive(0);
      requestPaint();
    }
  }

  // Ease larger whole-pixel wheel steps on Home. Leave high-resolution
  // deltas, pinch, nested readers, touch, anchors and keyboard alone.
  let wheelFrame = 0, destination = 0, position = 0, at = 0;
  function stopWheel() {
    cancelAnimationFrame(wheelFrame);
    wheelFrame = 0;
  }
  function coast(now) {
    wheelFrame = 0;
    if (Math.abs(scrollY - position) > 1 || motion.matches || document.hidden) return;
    const elapsed = Math.min(50, Math.max(1, now - at));
    at = now;
    position += (destination - position) * (1 - Math.exp(-elapsed / 87));
    if (Math.abs(destination - position) < .6) position = destination;
    scrollTo({ top: position, behavior: 'instant' });
    if (position !== destination) wheelFrame = requestAnimationFrame(coast);
  }
  home.addEventListener('wheel', event => {
    if (motion.matches || !fine.matches || !event.cancelable || event.defaultPrevented ||
        event.ctrlKey || event.metaKey || event.shiftKey || event.altKey || event.deltaX ||
        event.target.closest('.signal-project-panel') || event.deltaMode === 2 ||
        (!event.deltaMode && (Math.abs(event.deltaY) < 64 || !Number.isInteger(event.deltaY)))) {
      stopWheel();
      return;
    }
    const delta = event.deltaY * (event.deltaMode === 1 ? 16 : 1);
    const max = document.documentElement.scrollHeight - innerHeight;
    if (!wheelFrame || (destination - scrollY) * delta < 0) destination = scrollY;
    destination = Math.max(0, Math.min(max, destination + delta));
    if (destination === scrollY) { stopWheel(); return; }
    event.preventDefault();
    if (!wheelFrame) {
      position = scrollY;
      at = performance.now();
      wheelFrame = requestAnimationFrame(coast);
    }
  }, { passive: false });
  for (const event of ['pointerdown', 'keydown', 'hashchange', 'resize', 'pagehide']) {
    window.addEventListener(event, stopWheel, { capture: true });
  }

  const observer = new IntersectionObserver(entries => {
    for (const {target, isIntersecting} of entries) {
      if (isIntersecting) visible.add(target);
      else visible.delete(target);
    }
    requestPaint();
  });
  for (const el of [wave, role, work, archive, tunnel]) observer.observe(el);
  new ResizeObserver(sizeWave).observe(wave);
  const resize = new ResizeObserver(() => paintWork());
  resize.observe(pin);
  resize.observe(room);
  window.addEventListener('pageshow', () => { paintWork(); requestPaint(); });
  window.addEventListener('hashchange', () => { followProject(); paintWork(); });
  new MutationObserver(readInk).observe(document.documentElement, { attributes: true, attributeFilter: ['data-signal-contrast'] });
  window.addEventListener('dawson:palette', readInk);
  window.addEventListener('scroll', requestPaint, { passive: true });
  window.addEventListener('resize', requestPaint);
  document.addEventListener('visibilitychange', requestPaint);
  motion.addEventListener('change', setMotion);
  setMotion();
  if (!Array.isArray(saved)) followProject();
  if (Array.isArray(saved)) {
    disclosures.forEach((panel, i) => {
      const content = panel.querySelector('.signal-project-panel');
      if (content && panel.open) content.scrollTop = saved[i];
    });
  }
})();
