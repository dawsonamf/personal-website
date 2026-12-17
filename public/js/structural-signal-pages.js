// Signal's blog is a set of complete static pages. Keep the live frame and its
// picker while reading. Posts with document-lifetime widgets own a fresh document.
(() => {
  'use strict';

  const mainSelector = 'main[data-signal-page]';
  const main = document.querySelector(mainSelector);
  if (!main || main.hasAttribute('data-signal-native')) return;
  const listing = main.classList.contains('signal-listing')
    ? main.dataset.signalPage : main.querySelector('.signal-return').pathname;
  const frameCSS = document.head.querySelector('link[href="/css/structural/signal-frame.css"]');
  const picker = [...document.querySelectorAll('#tc-presets a[data-id]')];
  const metadata = [
    'link[rel="canonical"]', 'meta[name="description"]', 'meta[name="robots"]',
    'meta[property^="og:"]', 'script[type="application/ld+json"]',
  ].join(',');

  function filter(index, selected) {
    const controls = index.querySelector('.signal-filters');
    if (!controls) return;
    for (const button of controls.querySelectorAll('button')) {
      button.setAttribute('aria-pressed', String(selected.includes(button.dataset.tag)));
    }
    const rows = index.querySelectorAll('#signal-posts > li');
    let count = 0;
    for (const row of rows) {
      const tags = JSON.parse(row.dataset.tags);
      row.hidden = selected.length > 0 && !tags.some(tag => selected.includes(tag));
      if (!row.hidden) count++;
    }
    index.querySelector('.signal-index-label output').textContent = count + ' / ' + rows.length;
    controls.hidden = false;
  }

  function selection(index) {
    return [...index.querySelectorAll('.signal-filters [aria-pressed="true"]')].map(b => b.dataset.tag);
  }

  // Cache the actual main nodes, including open details, rendered diagrams and
  // their copy listeners. Only the metadata and destination URLs travel with them.
  function readPage(doc) {
    const content = doc.querySelector(mainSelector);
    if (!content || content.hasAttribute('data-signal-native')) return null;
    const links = new Map([...doc.querySelectorAll('#tc-presets a[data-id]')]
      .map(a => [a.dataset.id, a.getAttribute('href')]));
    if (!picker.every(a => links.get(a.dataset.id))) return null;
    // PostHead's contiguous sheets precede the Signal frame in cascade order.
    const sheets = [];
    let sheet = doc.head.querySelector('link[href="/css/structural/post.css"]');
    while (sheet?.matches('link[rel="stylesheet"]') && sheet.getAttribute('href') !== frameCSS.getAttribute('href')) {
      sheets.push(sheet.getAttribute('href'));
      sheet = sheet.nextElementSibling;
    }
    return {
      content, links, sheets,
      path: content.dataset.signalPage,
      title: doc.title,
      head: [...doc.head.querySelectorAll(metadata)],
      mermaid: doc.head.querySelector('script[src$="/mermaid.min.js"]')?.getAttribute('src'),
      reader: doc.querySelector('script[src="/js/structural-post.js"]')?.getAttribute('src'),
      initialized: doc === document,
    };
  }

  let current = readPage(document);
  const pages = new Map([[current.path, current]]);
  const styles = new Map();
  for (const link of document.head.querySelectorAll('link[rel="stylesheet"]')) {
    const href = link.getAttribute('href');
    if (current.sheets.includes(href)) styles.set(href, { link, ready: Promise.resolve() });
  }

  // Keep the outgoing page fully styled until every incoming sheet is ready.
  // Nonmatching media keeps previously read articles warm without styling the index.
  function stageStyle(href) {
    if (styles.has(href)) return styles.get(href).ready;
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.media = 'not all';
    link.href = href;
    const ready = new Promise((resolve, reject) => {
      link.onload = resolve;
      link.onerror = () => {
        styles.delete(href);
        link.remove();
        reject(new Error(href));
      };
    });
    styles.set(href, { link, ready });
    frameCSS.before(link);
    return ready;
  }

  async function loadPage(url, signal) {
    if (pages.has(url.pathname)) return pages.get(url.pathname);
    const response = await fetch(url, { signal, redirect: 'error' });
    if (!response.ok) return null;
    const doc = new DOMParser().parseFromString(await response.text(), 'text/html');
    const page = readPage(doc);
    if (page?.path !== url.pathname) return null;
    await Promise.all(page.sheets.map(stageStyle));
    signal.throwIfAborted();
    pages.set(page.path, page);
    return page;
  }

  function runScript(src) {
    return new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = src;
      script.onload = () => { script.remove(); resolve(); };
      script.onerror = () => { script.remove(); reject(new Error(src)); };
      document.body.append(script);
    });
  }

  let diagrams;
  let binding;
  async function enhance(page) {
    if (!page.reader || page.initialized) return;
    if (!page.content.querySelector('.code-copy-btn, .mermaid')) return;
    if (page.mermaid && !window.mermaid) {
      diagrams ??= runScript(page.mermaid);
      await diagrams.catch(() => { diagrams = undefined; });
    }
    // The shared helper locates #post-content at execution time. Don't move
    // that target underneath it, or run it twice against a cached node.
    if (page !== current || page.initialized) return;
    page.initialized = true;
    binding = runScript(page.reader).catch(() => { page.initialized = false; });
    await binding;
    binding = undefined;
  }

  function swap(page) {
    for (const [href, { link }] of styles) {
      if (current.sheets.includes(href) !== page.sheets.includes(href)) {
        link.media = page.sheets.includes(href) ? 'all' : 'not all';
      }
    }
    document.title = page.title;
    current.head.forEach(node => node.remove());
    document.head.append(...page.head);
    for (const a of picker) a.setAttribute('href', page.links.get(a.dataset.id));
    for (const a of document.querySelectorAll('.signal-header a, .signal-footer-nav a')) {
      if (a.getAttribute('href') !== listing) continue;
      if (page.path === listing) a.setAttribute('aria-current', 'page');
      else a.removeAttribute('aria-current');
    }
    current.content.replaceWith(page.content);
    current = page;
    document.dispatchEvent(new Event('signal:page'));
    enhance(page);
  }

  // A single cached listing can have several history entries with different
  // filters, scroll positions and originating links.
  const visits = new Map();
  const visitKey = 'theme.signal.visit';
  let serial = Date.now();
  function visitId() {
    if (!history.state?.[visitKey]) {
      history.replaceState({ ...history.state, [visitKey]: ++serial }, '');
    }
    return history.state[visitKey];
  }
  let visit = visitId();
  function saveVisit(source) {
    visits.set(visit, { y: scrollY, focus: source || document.activeElement, tags: selection(current.content) });
  }

  function restore(url, saved) {
    const content = current.content;
    if (current.path === listing) filter(content, saved?.tags ?? selection(content));
    const fragment = url.hash && document.getElementById(url.hash.slice(1));
    const target = saved?.focus?.isConnected && saved.focus !== document.body ? saved.focus : fragment;
    if (target) target.focus({ preventScroll: true });
    if (!target || target !== document.activeElement) {
      content.querySelector('h1')?.focus({ preventScroll: true });
    }
    if (!saved && fragment) fragment.scrollIntoView();
    else window.scrollTo({ top: saved?.y ?? 0, behavior: 'instant' });
  }

  let pending;
  function cancelNavigation() {
    pending?.abort();
    pending = undefined;
  }

  async function navigate(url, source) {
    const request = new AbortController();
    pending = request;
    // Let the browser handle widgets, redirects and stalled fetches or sheets.
    // A history traversal must never insert another entry.
    function nativeNavigation() {
      if (pending !== request) return;
      cancelNavigation();
      if (source) location.assign(url.href);
      else location.replace(url.href);
    }
    const timeout = setTimeout(nativeNavigation, 12000);
    try {
      const page = await loadPage(url, request.signal);
      if (!page) return nativeNavigation();
      if (binding) await binding;
      if (pending !== request) return;
      if (source) {
        saveVisit(source);
        history.scrollRestoration = 'manual';
        history.pushState({ [visitKey]: ++serial }, '', url);
      }
      visit = visitId();
      if (page !== current) swap(page);
      restore(url, visits.get(visit));
    } catch {
      nativeNavigation();
    } finally {
      clearTimeout(timeout);
      if (pending === request) pending = undefined;
    }
  }

  filter(main, []);
  document.addEventListener('click', event => {
    if (!(event.target instanceof Element)) return;
    const button = event.target.closest('.signal-filters button');
    if (button) {
      cancelNavigation();
      const tags = new Set(selection(current.content));
      const tag = button.dataset.tag;
      if (tags.has(tag)) tags.delete(tag);
      else tags.add(tag);
      filter(current.content, [...tags]);
      return;
    }
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey ||
        event.altKey || event.shiftKey) return;
    const link = event.target.closest('.signal-site a[href]');
    if (!link || link.hasAttribute('download') || (link.target && link.target !== '_self')) return;
    cancelNavigation();
    const url = new URL(link.href);
    if (url.origin !== location.origin || !url.pathname.startsWith(listing)) return;
    const same = url.pathname === current.path && url.search === location.search;
    if (same && url.hash) return;
    event.preventDefault();
    if (same && !location.hash && location.pathname === current.path) return restore(url);
    navigate(url, link);
  });

  window.addEventListener('popstate', () => {
    cancelNavigation();
    saveVisit();
    if (location.pathname === current.path) {
      visit = visitId();
      if (visits.has(visit)) restore(new URL(location.href), visits.get(visit));
      return;
    }
    navigate(new URL(location.href));
  });
  window.addEventListener('pagehide', cancelNavigation);
})();
