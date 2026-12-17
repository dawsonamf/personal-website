// Only Files imports this module. Each URL remains a complete, independently
// readable Astro page. The live shell, picker, palette and folder controller stay put.
const main = () => document.querySelector('main[data-files-path]');
const filesCSS = document.querySelector('link[href="/css/structural/files.css"]');
const metadata = [
  'meta[name="description"]', 'meta[name="robots"]', 'link[rel="canonical"]',
  'meta[property="og:title"]', 'meta[property="og:description"]',
  'meta[property="og:type"]', 'meta[property="og:url"]', 'script[type="application/ld+json"]'
].join(',');

function articleStyles(doc) {
  return [...doc.head.querySelectorAll('link[rel="stylesheet"]')].filter(link =>
    link.href.endsWith('/css/structural/post.css') || link.href.includes('/vendor/highlight.js/') ||
    link.href.includes('/blog/posts/assets/'));
}

function loadStyle(link, signal) {
  const pending = link.cloneNode();
  pending.media = 'not all';
  const ready = new Promise((resolve, reject) => {
    pending.onload = resolve;
    pending.onerror = () => reject(new Error('Could not load ' + link.href));
    signal.addEventListener('abort', () => reject(signal.reason), { once: true });
  });
  filesCSS.before(pending);
  return { pending, ready };
}

const scripts = new Map([...document.scripts].filter(s => s.src).map(s => [s.src, Promise.resolve()]));
function run(src, once) {
  if (once && scripts.has(src)) return scripts.get(src);
  const ready = new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = src;
    script.onload = () => { script.remove(); resolve(); };
    script.onerror = () => { script.remove(); scripts.delete(src); reject(new Error('Could not load ' + src)); };
    document.body.append(script);
  });
  if (once) scripts.set(src, ready);
  return ready;
}

// A chart's palette listener and the museum's in-flight requests belong to its
// original nodes. Keep one instance per scripted post, never a second set of
// listeners. Plain articles need no retained DOM.
const widgets = new Map();
let ownsWidget = document.querySelectorAll('[data-files-post-scripts] script[src]').length > 1;
function parkWidgets() {
  const content = document.getElementById('post-content');
  if (content && ownsWidget) {
    const holder = document.createElement('div');
    holder.hidden = true;
    content.removeAttribute('id');
    holder.append(content);
    document.body.append(holder);
    widgets.set(main().dataset.filesPath, { holder, content });
  }
  ownsWidget = false;
  document.querySelector('[data-files-post-scripts]')?.remove();
}

async function startPost(doc, page) {
  const marker = doc.querySelector('[data-files-post-scripts]');
  if (!marker) return;
  const sources = [...marker.querySelectorAll('script[src]')].map(s => s.src);
  // PostScripts emits the reading helper last. Never transplant executable
  // markup or rerun the page shell, theme picker or global event handlers.
  const helper = sources.pop();
  ownsWidget = sources.length > 0;
  const cached = widgets.get(page.dataset.filesPath);
  if (cached) {
    document.getElementById('post-content').replaceWith(cached.content);
    cached.content.id = 'post-content';
    cached.holder.remove();
    widgets.delete(page.dataset.filesPath);
    for (const chart of cached.content.querySelectorAll('.js-plotly-plot')) window.Plotly?.Plots.resize(chart);
  }
  const mermaid = doc.head.querySelector('script[src$="/mermaid.min.js"]');
  if (mermaid) await run(mermaid.src, true).catch(console.warn);
  try {
    for (const src of sources) {
      if (!page.isConnected) return;
      await run(src, true);
    }
  } catch (error) {
    console.warn('Unable to load post widget', error);
  }
  if (page.isConnected && !cached && helper) await run(helper, false);
}

function updateShell(doc) {
  document.title = doc.title;
  document.head.querySelectorAll(metadata).forEach(node => node.remove());
  document.head.append(...doc.head.querySelectorAll(metadata));
  const back = document.querySelector('[data-files-close]');
  const nextBack = doc.querySelector('[data-files-close]');
  back.href = nextBack.href;
  back.setAttribute('aria-label', nextBack.getAttribute('aria-label'));
  document.querySelectorAll('[data-files-nav]').forEach(a => {
    const current = doc.querySelector('[data-files-nav="' + a.dataset.filesNav + '"]').getAttribute('aria-current');
    if (current) a.setAttribute('aria-current', current);
    else a.removeAttribute('aria-current');
  });
  // Preserve the dock's live controls, including a shuffled palette.
  for (const row of doc.querySelectorAll('#tc-presets a[data-id]')) {
    const live = document.querySelector('#tc-presets a[data-id="' + row.dataset.id + '"]');
    if (live) live.href = row.href;
  }
}

export async function preparePage(url, signal) {
  const response = await fetch(url, { signal, redirect: 'error' });
  if (!response.ok) throw new Error('Files page unavailable: ' + response.status);
  const doc = new DOMParser().parseFromString(await response.text(), 'text/html');
  const next = doc.querySelector('main[data-files-path]');
  if (next?.dataset.filesPath !== url.pathname || !next.querySelector('[data-files-home], [data-blog-entrance]') ||
      !doc.querySelector('[data-files-close]') || !doc.querySelector('#tc-presets') ||
      ![...document.querySelectorAll('[data-files-nav]')].every(link =>
        doc.querySelector('[data-files-nav="' + link.dataset.filesNav + '"]'))) {
    throw new Error('Expected a Files page at ' + url.pathname);
  }

  // Stage only missing post styles and keep the outgoing sheet painted until
  // the new one is ready. Swap styles and markup in the same rendering frame.
  const previous = articleStyles(document);
  const wanted = articleStyles(doc);
  const added = wanted.filter(link => !previous.some(old => old.href === link.href))
    .map(link => loadStyle(link, signal));
  const discard = () => added.forEach(item => item.pending.remove());
  signal.addEventListener('abort', discard, { once: true });
  try {
    await Promise.all(added.map(item => item.ready));
  } catch (error) {
    discard();
    throw error;
  }
  return function mount() {
    signal.removeEventListener('abort', discard);
    parkWidgets();
    previous.filter(old => !wanted.some(link => link.href === old.href)).forEach(link => link.remove());
    added.forEach(item => item.pending.removeAttribute('media'));
    updateShell(doc);
    main().replaceWith(next);
    startPost(doc, next).catch(console.warn);
  };
}
