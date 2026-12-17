(() => {
  const key = 'theme.signal.contrast';
  const root = document.documentElement;
  function restoreContrast() {
    try {
      root.toggleAttribute('data-signal-contrast', sessionStorage.getItem(key) === 'true');
    } catch {
      // The contrast switch still works when storage is disabled.
    }
  }
  restoreContrast();

  // Every normal visit has the same entrance. Deep links and history
  // restoration must show the destination immediately, even on a cold load.
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  if (document.currentScript.hasAttribute('data-home') && !location.hash && !motion.matches &&
      performance.getEntriesByType('navigation')[0]?.type === 'navigate') {
    root.setAttribute('data-signal-arrive', '');
    // Listen from the head, even while the rest of the document is loading.
    // No scroll lock. The entrance is entirely disposable on first input.
    const entrance = new AbortController();
    const options = { signal: entrance.signal, passive: true, capture: true };
    function finish() {
      root.removeAttribute('data-signal-arrive');
      entrance.abort();
      clearTimeout(timeout);
    }
    let timeout;
    document.addEventListener('DOMContentLoaded', () => {
      timeout = setTimeout(finish, 5000);
    }, options);
    for (const type of ['pointerdown', 'keydown', 'wheel', 'scroll', 'hashchange', 'pagehide']) {
      window.addEventListener(type, finish, options);
    }
    motion.addEventListener('change', finish, options);
    document.addEventListener('visibilitychange', finish, options);
    document.addEventListener('pointermove', event => {
      if (event.target.closest('.signal-header')) finish();
    }, options);
    document.addEventListener('animationend', event => {
      if (event.animationName === 'signal-curtain') finish();
    }, options);
  }

  document.addEventListener('DOMContentLoaded', () => {
    const button = document.querySelector('.signal-contrast');
    function syncContrast() {
      button.setAttribute('aria-pressed', String(root.hasAttribute('data-signal-contrast')));
    }
    syncContrast();
    const menu = document.querySelector('.signal-menu');
    document.addEventListener('click', event => {
      if (menu.open && (!menu.contains(event.target) || event.target.closest('a'))) menu.open = false;
    });
    document.addEventListener('focusin', event => {
      if (!menu.contains(event.target)) menu.open = false;
    });
    menu.addEventListener('keydown', event => {
      if (event.key !== 'Escape') return;
      menu.open = false;
      menu.querySelector('summary').focus();
    });
    matchMedia('(max-width: 987px)').addEventListener('change', () => { menu.open = false; });

    // Sweep between two complete renders so the canvas, icons and paper switch
    // at the same edge. A browser without snapshots still switches immediately.
    function changeContrast() {
      const active = root.toggleAttribute('data-signal-contrast');
      syncContrast();
      try { sessionStorage.setItem(key, String(active)); } catch { /* Storage is optional. */ }
    }
    button.addEventListener('click', () => {
      if (motion.matches || !document.startViewTransition) changeContrast();
      else document.startViewTransition(changeContrast);
    });
    window.addEventListener('pageshow', () => { restoreContrast(); syncContrast(); });

    // Reuse the page's binary rules in the two columns of the shared dock.
    const rule = document.querySelector('.signal-footer .signal-bits');
    for (const column of document.querySelectorAll('#tc-dock .tc-mega-styles, #tc-dock .tc-mega-side')) {
      const strip = rule.cloneNode(true);
      const count = column.classList.contains('tc-mega-side') ? 1 : 2;
      while (strip.children.length > count) strip.lastElementChild.remove();
      column.prepend(strip);
    }
    const bands = new Set();
    const feed = document.querySelector('.signal-feed');
    const lines = [...feed.children];
    const bandObserver = new IntersectionObserver(entries => {
      for (const entry of entries) {
        if (entry.isIntersecting) bands.add(entry.target);
        else bands.delete(entry.target);
      }
      updateClock();
    });
    let timer, ticks = 0, typed = 0;
    function tick() {
      for (const band of bands) {
        if (band === feed) continue;
        for (const cell of band.children) {
          const bits = cell.textContent;
          const n = Math.floor(Math.random() * bits.length);
          cell.textContent = bits.slice(0, n) + (bits[n] === '0' ? '1' : '0') + bits.slice(n + 1);
        }
      }
      if (!bands.has(feed) || !lines.length || root.hasAttribute('data-signal-arrive')) return;
      // Three typewritten lines in a rolling buffer. The full name stays put.
      if (ticks === 0) {
        const next = lines[typed % lines.length];
        if (typed >= 3) lines[(typed - 3) % lines.length].hidden = true;
        feed.append(next);
        next.hidden = false;
        next.animate([{ clipPath: 'inset(0 100% 0 0)' }, { clipPath: 'inset(0)' }],
          { duration: 750, easing: 'steps(' + next.textContent.length + ')' });
        typed++;
      }
      ticks = (ticks + 1) % 16;
    }
    function updateClock() {
      clearInterval(timer);
      if (!motion.matches && !document.hidden && bands.size) timer = setInterval(tick, 100);
      if (motion.matches) {
        for (const line of lines) line.getAnimations().forEach(a => a.cancel());
      }
    }
    for (const line of lines) line.hidden = true;
    feed.classList.add('ready');
    function watchBands() {
      bandObserver.disconnect();
      bands.clear();
      document.querySelectorAll('.signal-bits, .signal-feed').forEach(el => bandObserver.observe(el));
      updateClock();
    }
    watchBands();
    document.addEventListener('signal:page', watchBands);
    document.addEventListener('visibilitychange', updateClock);
    motion.addEventListener('change', updateClock);

    for (const link of document.querySelectorAll('.signal-nav a')) {
      const label = link.querySelector('.signal-nav-label');
      const roll = () => {
        if (!motion.matches) label.animate(
          [{ transform: 'translateY(0)' }, { transform: 'translateY(-100%)' }],
          { duration: 370, easing: 'cubic-bezier(.25,.8,.25,1)' });
      };
      link.addEventListener('pointerenter', roll);
      link.addEventListener('focus', roll);
    }

    const orb = document.querySelector('.signal-contact-orb');
    const summary = orb.querySelector('summary');
    const mesh = document.querySelector('.signal-contact-mesh');
    const path = mesh.querySelector('path');

    const slogans = [...orb.querySelectorAll('.signal-slogan')];
    let sloganTimer, current = 0;
    function cycle() {
      const last = slogans[current];
      last.classList.add('leaving');
      current = (current + 1) % slogans.length;
      slogans[current].hidden = false;
      sloganTimer = setTimeout(() => {
        last.hidden = true;
        last.classList.remove('leaving');
        sloganTimer = setTimeout(cycle, 3400 + Math.random() * 1100);
      }, 500);
    }
    function resetSlogans() {
      clearTimeout(sloganTimer);
      // Keep the current word under the shrinking mask until it has closed.
      if (!orb.open && !motion.matches) return;
      current = 0;
      slogans.forEach((slogan, i) => {
        slogan.hidden = i !== 0;
        slogan.classList.remove('leaving');
      });
      if (orb.open && inView && !motion.matches && !document.hidden) sloganTimer = setTimeout(cycle, 4400);
    }

    let hoverOpened = false;
    let contactTimer;
    let awaitingContact = false;
    function followContact() {
      awaitingContact = location.hash === '#contact';
      clearTimeout(contactTimer);
      if (!awaitingContact) return;
      const rect = orb.getBoundingClientRect();
      if (rect.top >= innerHeight || rect.bottom <= 0) return;
      awaitingContact = false;
      contactTimer = setTimeout(() => {
        if (orb.getBoundingClientRect().top >= innerHeight) return;
        hoverOpened = false;
        orb.open = true;
      }, motion.matches ? 0 : 260);
    }
    // Only animate intentional in-page navigation. Direct URLs, history,
    // keyboard focusing and project centering need immediate scroll positions.
    document.querySelectorAll('.signal-site a[href^="#"]').forEach(link => {
      link.addEventListener('click', event => {
        if (event.ctrlKey || event.shiftKey || event.metaKey || event.altKey) return;
        root.setAttribute('data-signal-jump', '');
        requestAnimationFrame(() => root.removeAttribute('data-signal-jump'));
        if (link.hash === '#contact') requestAnimationFrame(followContact);
      });
    });
    window.addEventListener('hashchange', followContact);
    window.addEventListener('pageshow', followContact);
    // Arrival may follow a long native smooth scroll from the header.
    const contactArrival = new IntersectionObserver(entries => {
      if (awaitingContact && entries.some(entry => entry.isIntersecting)) followContact();
    }, { threshold: .55 });
    contactArrival.observe(orb);
    let frame = 0, inView = false, pulseStart = 0, wake;
    let warp = 0;
    let x = 0, y = 0, aimX = 0, aimY = 0, last = 0;
    const grid = mesh.parentElement;
    grid.addEventListener('pointermove', event => {
      if (motion.matches || event.pointerType !== 'mouse') return;
      const rect = grid.getBoundingClientRect();
      aimX = event.clientX - rect.left - width / 2;
      aimY = event.clientY - rect.top - height / 2;
      queueMesh();
    });
    grid.addEventListener('pointerleave', () => { aimX = aimY = 0; queueMesh(); });
    let width = 0, height = 0, radius = 0;

    // Go moves to the rim on open. Crossing between it and the expanding
    // content is still one hover, including when Go returns under the mouse.
    orb.addEventListener('pointerenter', event => {
      if (orb.contains(event.relatedTarget) || orb.open) return;
      if (event.pointerType === 'mouse' && !motion.matches && matchMedia('(hover: hover)').matches) {
        hoverOpened = true;
        orb.open = true;
      }
    });
    orb.addEventListener('pointerleave', event => {
      if (orb.contains(event.relatedTarget)) return;
      if (hoverOpened && !orb.querySelector('a:focus')) orb.open = false;
      hoverOpened = false;
    });
    // A pending #contact arrival must not undo a manual toggle or dismissal.
    function releaseContact() {
      awaitingContact = false;
      clearTimeout(contactTimer);
      hoverOpened = false;
    }
    document.addEventListener('click', event => {
      if (orb.contains(event.target) && event.target.closest('a')) return;
      releaseContact();
      // Let the native summary toggle for mouse, keyboard and touch.
      if (orb.open && !summary.contains(event.target)) orb.open = false;
    });
    orb.addEventListener('focusout', event => {
      if (event.relatedTarget && !orb.contains(event.relatedTarget)) {
        releaseContact();
        orb.open = false;
      }
    });
    document.addEventListener('keydown', event => {
      if (event.key === 'Escape' && orb.open && (hoverOpened || orb.contains(event.target) || (inView && event.target === document.body))) {
        releaseContact();
        orb.open = false;
        summary.focus();
      }
    });

    function drawMesh(now) {
      frame = 0;
      const target = orb.open ? 1 : 0;
      const dt = Math.min(50, now - last);
      last = now;
      if (motion.matches) aimX = aimY = 0;
      const blend = motion.matches ? 1 : 1 - Math.exp(-dt / 85);
      warp += (target - warp) * blend;
      x += (aimX - x) * blend;
      y += (aimY - y) * blend;
      orb.style.setProperty('--signal-dx', (x * .038 * warp) + 'px');
      orb.style.setProperty('--signal-dy', (y * .04 * warp) + 'px');
      if (Math.abs(target - warp) < .006) warp = target;
      const columns = width < 700 ? 8 : 12;
      const rows = 8;
      // A short travelling radial displacement bends successive intersections,
      // leaving several beats of absolutely still grid before the next pulse.
      const phase = (now - pulseStart) % 3550;
      const pulse = !motion.matches && !orb.open && phase < 1150;
      const reach = Math.hypot(width, height) * .55;
      const ring = phase * reach / 970;
      const amplitude = pulse ? Math.sin(Math.PI * phase / 1150) * Math.min(width / columns, height / rows) * .33 : 0;
      const points = [];
      const cx = width / 2 + x * .09, cy = height / 2 + y * .09;
      function point(x, y, first) {
        const dx = x - cx, dy = y - cy;
        const d = Math.hypot(dx, dy);
        const lens = .76 * warp * Math.exp(-(d * d) / (radius * radius * 1.45))
          + amplitude * Math.exp(-(((d - ring) / (reach * .16)) ** 2)) / Math.max(1, d);
        points.push((first ? 'M' : 'L') + (x + dx * lens).toFixed(1) + ' ' + (y + dy * lens).toFixed(1));
      }
      for (let col = 0; col <= columns; col++) {
        for (let row = -1; row <= rows + 1; row++) point(width * col / columns, height * row / rows, row === -1);
      }
      for (let row = 0; row <= rows; row++) {
        for (let col = -1; col <= columns + 1; col++) point(width * col / columns, height * row / rows, col === -1);
      }
      path.setAttribute('d', points.join(''));
      mesh.classList.add('is-live');
      if (pulse || warp !== target || Math.abs(aimX - x) + Math.abs(aimY - y) > .4) queueMesh();
      else if (!motion.matches && !orb.open && inView) wake = setTimeout(queueMesh, 3550 - phase);
    }
    function queueMesh() {
      clearTimeout(wake);
      if (!frame && inView && width && height && !document.hidden) frame = requestAnimationFrame(drawMesh);
    }
    new ResizeObserver(() => {
      width = mesh.clientWidth;
      height = mesh.clientHeight;
      radius = Math.max(1, orb.clientWidth / 2);
      queueMesh();
    }).observe(mesh);
    function refreshContact() {
      pulseStart = performance.now();
      resetSlogans();
      queueMesh();
    }
    new IntersectionObserver(([entry]) => {
      inView = entry.isIntersecting;
      orb.classList.toggle('in-view', inView);
      refreshContact();
    }).observe(grid);
    orb.addEventListener('toggle', refreshContact);
    motion.addEventListener('change', refreshContact);
    document.addEventListener('visibilitychange', refreshContact);
  });
})();
