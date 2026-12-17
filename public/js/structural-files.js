/* Files controller. Two view types on home (index stack ↔ one opened folder reader) plus
   in-place blog folder turns. All original code: the folder metaphor is adapted from the
   reference, none of its source is reused.

   Motion runs on GSAP timelines that mirror the reference choreography — folder-open (index
   leaves, folder flies out of its stack slot while the cover unhinges), page-turn (the cover
   shuts over the outgoing sheet and unhinges on the new one), folder-next (the next preview
   rises into view) and folder-close (the folder flies back into its slot over an
   empty frame, and only once it lands does the stack return around it). The reader pivots about
   its tabbed corner. Its card changes size while the paper and the rail turn at their real size.

   Fallbacks: no JS → the readable document (CSS base). JS loaded but readiness never confirmed
   → the head watchdog removes .files-js after 4s → same document. If the watchdog has already
   fired by the time we run (very late init), we stay native rather than half-enhance. No GSAP,
   or prefers-reduced-motion (initially or mid-flight), → every transition settles instantly with
   the same end state, focus, scroll and history result. */
(function () {
  'use strict';
  var root = document.documentElement;
  // Late/partial-init transactional guard: if the watchdog already reverted to the native
  // document, do not attach interception on top of the fallback markup (C06/BI-08).
  if (!root.classList.contains('files-js')) return;

  var reduce = matchMedia('(prefers-reduced-motion: reduce)');
  var narrow = matchMedia('(max-width: 720px)'); // the sheet's own mobile breakpoint
  var FOLD = { duration: 1.5, ease: 'power3.inOut' }; // source: folder-open/close defaults
  var LEAVE = .7;
  // Every element the motion layer writes to; cleared wholesale whenever a transition settles.
  var MOTION = '.files-group, .files-tab, .files-group-desc, .files-group-category, .files-hero h1,' +
    ' .files-hero-deck, .files-folder-bg, .files-cover, .files-cover-face, .files-paper-sheet,' +
    ' .files-cover-halo, .files-paper-title, .files-char, .files-rail, .files-rail-tab, .files-media--print, .files-sample,' +
    ' .files-next-folder, .files-next-arrow, .files-next-tab';

  function gs() { return window.gsap; }
  /** Animated path available? Otherwise every transition jumps to its end state. */
  function moving() { return !!window.gsap && !reduce.matches; }
  function pickerOpen() {
    var dock = document.getElementById('tc-dock');
    return !!(dock && dock.classList.contains('tc-mega-open'));
  }
  // Optional-API feature detection (C06): old Safari has addListener, not addEventListener.
  function onMedia(mql, fn) {
    if (mql.addEventListener) mql.addEventListener('change', fn);
    else if (mql.addListener) mql.addListener(fn);
  }
  function q(scope, sel) { return Array.prototype.slice.call((scope || document).querySelectorAll(sel)); }
  function cssEscape(v) { return (window.CSS && CSS.escape) ? CSS.escape(v) : v; }
  function focusEl(el) {
    // A resize can hover the FAB and open its dock while the index loses focus. Preserve focus
    // inside the picker, but still hand the departed tab's keyboard focus to the selected paper.
    if (!el || (pickerOpen() && document.activeElement?.closest('#tc-dock, .tc-nav-item'))) return;
    try { el.focus({ preventScroll: true }); } catch (e) { try { el.focus(); } catch (e2) {} }
  }
  /** Chrome will not focus a target whose last layout was display:none; give it one frame. */
  function focusNext(get) { requestAnimationFrame(function () { focusEl(get()); }); }
  function setScroll(y) { window.scrollTo(0, y); }
  /** Ease wheel input on the document scroller so the header, anchors and history use real scroll positions. */
  function initWheelScroll(folding) {
    var frame = null;
    var position, target, written, previousTime;

    function cancel() {
      if (frame !== null) cancelAnimationFrame(frame);
      frame = null;
    }
    function nativeTarget(event) {
      for (var el of event.composedPath()) {
        if (el === document.body || el === root) break;
        if (!(el instanceof Element)) continue;
        if (el.matches('#tc-dock, input, select, textarea, [contenteditable]')) return true;
        if (el.scrollHeight > el.clientHeight && /^(auto|scroll)$/.test(getComputedStyle(el).overflowY)) return true;
      }
      return false;
    }
    function advance(now) {
      if (!moving() || folding() || window.scrollY !== written) { cancel(); return; }
      // Follow the accumulated wheel target at 4.5 per second, independent of refresh rate.
      var elapsed = Math.max(0, now - previousTime) / 1000;
      position += (target - position) * (1 - Math.exp(-4.5 * elapsed));
      previousTime = now;
      var finished = Math.abs(target - position) < .5;
      setScroll(finished ? target : position);
      written = window.scrollY;
      frame = finished ? null : requestAnimationFrame(advance);
    }

    window.addEventListener('wheel', function (event) {
      var mode = event.deltaMode;
      if (!root.classList.contains('files-ready') || !moving() || !event.cancelable || event.defaultPrevented ||
          event.ctrlKey || event.metaKey || event.shiftKey || Math.abs(event.deltaX) >= Math.abs(event.deltaY) || nativeTarget(event)) {
        cancel();
        return;
      }
      if (folding()) { cancel(); event.preventDefault(); return; }
      if (frame !== null && window.scrollY !== written) cancel();
      if (frame === null) {
        position = target = written = window.scrollY;
        previousTime = performance.now();
      }
      var viewport = document.scrollingElement;
      var max = Math.max(0, viewport.scrollHeight - viewport.clientHeight);
      var unit = mode === 1 ? 100 / 6 : mode === 2 ? viewport.clientHeight : 1;
      target = Math.max(0, Math.min(max, target + event.deltaY * unit));
      if (frame === null && target === position) return;
      event.preventDefault();
      if (frame === null) frame = requestAnimationFrame(advance);
    }, { passive: false });
    ['pointerdown', 'touchstart', 'popstate', 'hashchange', 'resize', 'pagehide'].forEach(function (type) {
      window.addEventListener(type, cancel, { passive: true });
    });
    document.addEventListener('visibilitychange', function () { if (document.hidden) cancel(); });
    onMedia(reduce, cancel);
    return cancel;
  }
  /** Rect in document coordinates, so a measurement survives the scroll the timeline runs. */
  function docRect(el) {
    var r = el.getBoundingClientRect();
    return { top: r.top + window.scrollY, left: r.left + window.scrollX, width: r.width, height: r.height };
  }
  function clearMotion(scope) {
    var g = gs(); if (!g) return;
    q(scope, '.files-next-folder.is-lifting').forEach(function (link) { link.classList.remove('is-lifting'); });
    q(scope, '.files-cover.is-front').forEach(function (cover) { cover.classList.remove('is-front'); });
    // GSAP reparses transforms on clear. Only clear nodes the timeline actually styled, while
    // they are laid out, to avoid it temporarily reparenting hidden glyphs and losing word spaces.
    var els = q(scope, MOTION).filter(function (el) {
      if (!el.style.length) return false;
      if (el.getClientRects().length) return true;
      el.removeAttribute('style');
      return false;
    });
    if (!els.length) return;
    g.killTweensOf(els);
    g.set(els, { clearProps: 'all' });
    // A transitioning CSS translate can be folded back into an inline matrix by GSAP's reparse.
    // Drop that matrix so the stack's own hover translation takes over immediately.
    els.forEach(function (el) { el.style.removeProperty('transform'); });
  }
  /** Page scroll as a timeline track (the reference scrolls over each transition's duration). */
  function scrollTween(tl, to, dur, ease, at) {
    var from = window.scrollY || 0;
    if (Math.abs(from - to) < 1) return;
    var o = { y: from };
    tl.to(o, { y: to, duration: dur, ease: ease || 'power2.out', onUpdate: function () { setScroll(o.y); } }, at || 0);
  }
  function warm(paper) {
    q(paper, 'img[loading="lazy"]').forEach(function (img) { img.loading = 'eager'; });
  }
  /** The animated pieces of one reader, resolved against its active paper. */
  function parts(reader) {
    var paper = reader.querySelector('.files-paper.is-active') || reader;
    var cover = reader.querySelector('.files-cover');
    return {
      paper: paper,
      bg: reader.querySelector('.files-folder-bg'),
      cover: cover,
      shadow: cover && cover.querySelector('.files-cover-face'),
      halo: cover && cover.querySelector('.files-cover-halo'),
      sheet: paper.querySelector('.files-paper-sheet'),
      rail: reader.querySelector('.files-rail'),
      title: paper.querySelector('.files-paper-title'),
      chars: q(paper, '.files-paper-title .files-char'),
      tags: q(reader, '.files-rail-tab:not([aria-current="page"])'),
      media: q(paper, '.files-media--print, .files-sample')
    };
  }
  function folderOf(p) {
    return [p.bg, p.cover, p.sheet, p.rail].filter(Boolean);
  }
  // Both ends use the group's full card. Only visible stack tabs can travel with it.
  function stackSlot(group, tabs) {
    if (!group) return null;
    var places = {};
    var row = group.querySelector('.files-group-tabs');
    var left = docRect(row).left;
    var edge = left + row.clientWidth - parseFloat(getComputedStyle(row).paddingRight);
    tabs.forEach(function (tab) {
      if (!tab || !tab.matches('.files-tab')) return;
      var box = docRect(tab);
      if (box.left >= edge || box.left + box.width <= left) return;
      box.cutStart = Math.max(0, left - box.left);
      box.cutEnd = Math.max(0, box.left + box.width - edge);
      places[tab.dataset.target || tab.pathname] = box;
    });
    return { box: docRect(group), tabs: places, width: innerWidth, height: innerHeight };
  }
  function setFront(cover, angle) { cover.classList.toggle('is-front', angle > -90); }
  // The stack's top-left corner is the upright folder's top-right. Rotate the card and its
  // contents about that travelling corner, folding the cover around its own moving left edge.
  function fly(tl, p, slot, opening, at) {
    if (!p.bg || !p.cover) return;
    if (!slot) {
      hinge(tl, p.cover, opening ? 0 : -180, opening ? -180 : 0, at);
      return;
    }
    var card = docRect(p.bg), right = card.left + card.width;
    var start = slot.box;
    var sheet = p.sheet && docRect(p.sheet);
    var progress = { open: opening ? 0 : 1 };
    var riding = [];
    if (p.rail) {
      var railTabs = q(p.rail, '.files-rail-tab');
      railTabs.forEach(function (tag) {
        var key = tag.dataset.target || tag.pathname;
        var target = opening && slot.selected && key !== slot.selected ? null : slot.tabs[key];
        if (!target) {
          if (!opening) tl.to(tag, { opacity: 0, duration: .3 }, 0);
          return;
        }
        // The tab itself rides with the cover, from its horizontal slot to the
        // same fixed position on the folder edge regardless of the page scroll.
        var tagBox = docRect(tag);
        var x = start.top - (tagBox.left - right) - target.top - target.height;
        var y = target.left - start.left - (tagBox.top - card.top);
        var correction = { x: x, y: y, scaleX: target.height / tagBox.width, scaleY: target.width / tagBox.height, transformOrigin: '0 0' };
        // A clipped shoulder at the stack edge becomes the top or bottom of a rail tab.
        var upright = { x: 0, y: 0, scaleX: 1, scaleY: 1 };
        if (target.cutStart || target.cutEnd) {
          correction.clipPath = 'inset(' + target.cutStart + 'px 0px ' + target.cutEnd + 'px 0px)';
          upright.clipPath = 'inset(0px 0px 0px 0px)';
        }
        if (opening) {
          tl.fromTo(tag, correction, Object.assign(upright, FOLD), at);
        } else {
          if (upright.clipPath) gs().set(tag, { clipPath: upright.clipPath });
          tl.to(tag, Object.assign({}, correction, FOLD), at);
        }
        riding.push(tag);
      });
      if (opening) p.tags = railTabs.filter(function (tag) { return riding.indexOf(tag) < 0; });
    }
    p.bg.style.transformOrigin = '100% 0';
    p.cover.style.transformOrigin = '0 0';
    [p.sheet, p.rail].forEach(function (el) {
      if (!el) return;
      var box = el === p.sheet ? sheet : docRect(el);
      el.style.transformOrigin = (right - box.left) + 'px ' + (card.top - box.top) + 'px';
    });
    folderOf(p).forEach(function (el) { el.style.willChange = 'transform'; });
    function render() {
      var amount = progress.open, rest = 1 - amount;
      var turn = -90 * rest, hingeAngle = -180 * amount;
      var radians = turn * Math.PI / 180;
      var dx = (start.left - right) * rest, dy = (start.top - card.top) * rest;
      var width = card.width + (start.height - card.width) * rest;
      var height = card.height + (start.width - card.height) * rest;
      var rotate = ' rotate(' + turn + 'deg)';
      var move = 'translate(' + dx + 'px,' + dy + 'px)' + rotate;
      var size = ' scale(' + width / card.width + ',' + height / card.height + ')';
      p.bg.style.transform = move + size;
      var left = card.width + dx - width * Math.cos(radians);
      var top = dy - width * Math.sin(radians);
      p.cover.style.transform = 'translate(' + left + 'px,' + top + 'px)' + rotate + ' rotateY(' + hingeAngle + 'deg)' + size;
      setFront(p.cover, hingeAngle);
      if (p.sheet) {
        p.sheet.style.transform = move;
        var bottom = Math.max(0, sheet.top + sheet.height - card.top - height);
        var inset = Math.max(0, right - width - sheet.left);
        p.sheet.style.clipPath = bottom || inset ? 'inset(-12rem -12rem ' + bottom + 'px ' + inset + 'px)' : '';
      }
      if (p.rail) p.rail.style.transform = move;
    }
    render();
    tl.to(progress, { open: opening ? 1 : 0, duration: FOLD.duration, ease: FOLD.ease, onUpdate: render }, at);
  }
  function hinge(tl, cover, from, to, at, offset) {
    if (!cover) return;
    // Always set an explicit starting angle. A computed matrix at -180° can
    // decompose into a different set of axes after a previous flight.
    var pose = { angle: from, y: offset || 0 };
    function draw() {
      setFront(cover, pose.angle);
      cover.style.transform = 'translateY(' + pose.y + 'px) rotateY(' + pose.angle + 'deg)';
    }
    draw();
    tl.to(pose, { angle: to, onUpdate: draw }, at);
    if (offset) tl.to(pose, { y: 0, ease: 'power2.out', onUpdate: draw }, at);
  }
  // A sentence-length article title should take no longer than a folder name.
  function letterStep(p, step) { return Math.sign(step) * Math.min(Math.abs(step), .42 / p.chars.length); }
  /** The folder back sits above the tabs and masks their arrival. */
  function dealTags(tl, p, at, stagger) {
    if (!p.tags.length) return;
    tl.from(p.tags, { xPercent: -110, duration: .75, ease: 'power3.out', stagger: stagger || 0 }, at);
  }

  // ---- Reference timelines ---------------------------------------------------------
  /** folder-open, enter: the folder flies out of its slot as the cover unhinges to −180°. */
  function openEnter(reader, slot, done) {
    var g = gs(), p = parts(reader);
    var tl = g.timeline({ defaults: FOLD, onComplete: done });
    fly(tl, p, slot, true, 0);
    if (p.shadow) tl.fromTo(p.shadow, { opacity: 1 }, { opacity: 0, duration: .5 }, 0);
    if (p.halo) {
      tl.fromTo(p.halo, { opacity: 0 }, { opacity: 1, duration: .35 }, .25);
      tl.to(p.halo, { opacity: 0, duration: .3 }, .6);
    }
    if (p.chars.length) tl.from(p.chars, { xPercent: -150, opacity: 0, duration: .65, stagger: letterStep(p, .025), ease: 'power2.out' }, .65);
    // Longer rails can reach past the closed cover before it turns upright.
    if (p.tags.length) tl.from(p.tags, { opacity: 0, duration: .15 }, .85);
    dealTags(tl, p, .85);
    if (p.media.length) tl.from(p.media, { y: '50vh', opacity: 0, duration: .5, ease: 'power3.out' }, 1);
    return tl;
  }
  /** folder-open, leave: the stack departs around the folder that stays in its slot. */
  function indexLeave(index, group, keepTab, done) {
    var g = gs();
    var tl = g.timeline({ defaults: { duration: .75, ease: 'power2.out' }, onComplete: done });
    var others = q(index, '.files-group').filter(function (el) { return el !== group; });
    var deck = index.querySelector('.files-hero-deck'), title = index.querySelector('.files-hero h1');
    var face = group ? q(group, '.files-group-desc, .files-group-category') : [];
    var tabs = group ? q(group, '.files-tab').filter(function (t) { return t !== keepTab; }) : [];
    // Let the chosen folder settle. GSAP takes the others from their current
    // positions, even when the user picks a tab during the initial deal.
    if (root.classList.contains('files-fresh')) others.forEach(function (el) {
      var fan = el.getAnimations().find(function (a) { return a.animationName === 'files-fan'; });
      if (fan) {
        el.style.transform = getComputedStyle(el).transform;
        fan.cancel();
      }
    });
    scrollTween(tl, 0, LEAVE, 'power2.out', 0);
    if (deck) tl.to(deck, { y: '2rem', opacity: 0, duration: .45 }, .05);
    if (title) tl.to(title, { y: '2rem', opacity: 0, duration: .45 }, .15);
    if (others.length) tl.to(others, { yPercent: 120, duration: LEAVE - .14, stagger: .07 }, 0);
    if (face.length) tl.to(face, { opacity: 0, duration: .15 }, 0);
    if (tabs.length) tl.to(tabs, { yPercent: 110, duration: .4 }, 0);
    return tl;
  }
  /** page-turn, leave: the cover shuts over the outgoing sheet. */
  function turnLeave(reader, done) {
    var g = gs(), p = parts(reader);
    var tl = g.timeline({ defaults: { duration: .75, ease: 'power3.out' }, onComplete: done });
    scrollTween(tl, 0, .9, 'power3.out', 0);
    if (p.media.length) tl.to(p.media, { y: '50vh', duration: .25, ease: 'power2.in' }, 0);
    if (p.chars.length) tl.to(p.chars, { xPercent: 150, opacity: 0, duration: .5, stagger: letterStep(p, .02) }, .15);
    hinge(tl, p.cover, -180, 0, .15);
    if (p.shadow) tl.fromTo(p.shadow, { opacity: 0 }, { opacity: 1 }, .15);
    return tl;
  }
  /** page-turn, enter: the cover unhinges again over the new sheet. */
  function turnEnter(reader, previousTop, done, front) {
    var g = gs(), p = parts(reader);
    var tl = g.timeline({ defaults: { duration: .75, ease: 'power3.in' }, onComplete: done });
    if (front) p.cover.style.setProperty('--closed-stock', front);
    // A wrapped title changes the hinge's height. Move the newly laid-out folder from the old
    // hinge position while it opens, so swapping the paper under the cover has no visible jump.
    var hingeOffset = previousTop - p.bg.getBoundingClientRect().top;
    if (Math.abs(hingeOffset) > 1) tl.from([p.bg, p.sheet, p.rail], { y: hingeOffset, duration: .75, ease: 'power2.out' }, 0);
    if (p.chars.length) tl.from(p.chars, { xPercent: 150, opacity: 0, duration: .5, stagger: letterStep(p, -.025), ease: 'power2.out' }, .2);
    hinge(tl, p.cover, 0, -180, 0, hingeOffset);
    if (p.shadow) tl.fromTo(p.shadow, { opacity: 1 }, { opacity: 0 }, 0);
    if (p.media.length) tl.from(p.media, { y: '50vh', duration: .5, ease: 'power3.out' }, .55);
    return tl;
  }
  function previewOrigin(preview) {
    var label = preview.querySelector('.files-next-title');
    return { top: preview.getBoundingClientRect().top, label: label.getBoundingClientRect().toJSON(),
      fontSize: parseFloat(getComputedStyle(label).fontSize) };
  }
  /** Moving forward lifts the folder away, including its title above the sheet. */
  function upLeave(reader, done, preview) {
    var p = parts(reader), tl = gs().timeline({ onComplete: done });
    var bottom = p.bg.getBoundingClientRect().bottom;
    tl.to(folderOf(p).concat(p.title), { y: -Math.max(0, bottom), duration: .35, ease: 'power1.in' }, 0);
    if (preview) {
      preview.classList.add('is-lifting');
      var lift = Math.min(0, window.innerHeight * .6 - preview.getBoundingClientRect().top);
      tl.to(preview, { y: lift, duration: .35, ease: 'power2.in' }, 0);
      tl.to(q(preview, '.files-next-tab, .files-next-arrow'), { opacity: 0, duration: .2 }, 0);
    }
    return tl;
  }
  /** Pick up the next cover and its lettering where the preview left them. */
  function nextEnter(reader, done, origin) {
    var g = gs(), p = parts(reader), els = folderOf(p);
    var tl = g.timeline({ defaults: { ease: 'power3.out' }, onComplete: done });
    var top = p.bg ? p.bg.getBoundingClientRect().top : 0;
    var rise = origin.top - top;
    var base = els.filter(function (el) { return el !== p.sheet; });
    // The loose sheet trails the cover. Keep it below the moving title the whole way up.
    if (base.length) tl.from(base, { y: rise, duration: .6 }, 0);
    if (p.sheet) tl.from(p.sheet, { y: Math.max(window.innerHeight - top, rise + window.innerHeight * .5), duration: .6 }, 0);
    dealTags(tl, p, .6, -.05);
    if (p.title) {
      var titleBox = p.title.getBoundingClientRect();
      var first = p.title.querySelector('.files-word').getBoundingClientRect();
      tl.from(p.title, {
        x: origin.label.left - first.left,
        y: origin.label.top - first.top,
        scale: origin.fontSize / parseFloat(getComputedStyle(p.title).fontSize),
        transformOrigin: (first.left - titleBox.left) + 'px ' + (first.top - titleBox.top) + 'px',
        duration: .6, ease: 'power3.out'
      }, 0);
    }
    return tl;
  }
  /** Backward and direct arrivals bring an open folder up, with its loose sheet trailing. */
  function riseEnter(reader, done) {
    var p = parts(reader), tl = gs().timeline({ defaults: { duration: 1, ease: 'power3.out' }, onComplete: done });
    var rise = window.innerHeight - (p.bg ? p.bg.getBoundingClientRect().top : 0);
    tl.from(folderOf(p).filter(function (el) { return el !== p.sheet; }), { y: rise }, 0);
    if (p.sheet) {
      var rem = parseFloat(getComputedStyle(root).fontSize);
      tl.from(p.sheet, { y: rise + 10 * rem }, .1);
    }
    if (p.chars.length) tl.from(p.chars, { xPercent: -100, opacity: 0, duration: .65, stagger: letterStep(p, .025) }, 0);
    return tl;
  }
  /** folder-close, leave: the folder shuts and flies back to its stack slot. */
  function closeLeave(reader, slot, done) {
    var g = gs(), p = parts(reader);
    var tl = g.timeline({ defaults: FOLD, onComplete: done });
    var t0 = .2; // the scrapbook drops out of the way first
    if (p.media.length) tl.to(p.media, { y: '50vh', duration: .2, ease: 'power2.in' }, 0);
    fly(tl, p, slot, false, t0);
    if (p.chars.length) tl.to(p.chars, { xPercent: -150, opacity: 0, duration: 1.15, stagger: letterStep(p, .035), ease: 'power2.inOut' }, t0);
    if (p.shadow) {
      tl.to(p.shadow, { opacity: 1, duration: 1 }, t0);
      tl.to(p.shadow, { opacity: 0, duration: .4 }, t0 + 1);
    }
    return tl;
  }
  /** folder-close, enter: the stack returns AFTER the folder has landed (the reference plays the
      close as leave then enter). Built paused and ahead of the flight: creating it renders its own
      start values, which is exactly the departed stack, so playing it later cannot pop. */
  function stackReturn(index, group, done) {
    var g = gs();
    var tl = g.timeline({ defaults: { duration: .75, ease: 'power2.out' }, paused: true, onComplete: done });
    var others = q(index, '.files-group').filter(function (el) { return el !== group; });
    var deck = index.querySelector('.files-hero-deck'), title = index.querySelector('.files-hero h1');
    var descs = q(index, '.files-group-desc'), cats = group ? q(group, '.files-group-category') : [];
    var e = 'power2.out';
    if (others.length) tl.fromTo(others, { yPercent: 120 }, { yPercent: 0, duration: .9, stagger: .1, ease: 'power4.out' }, 0);
    if (title) tl.fromTo(title, { y: '2rem', opacity: 0 }, { y: 0, opacity: 1, duration: .9, ease: e }, 0);
    if (deck) tl.fromTo(deck, { y: '2rem', opacity: 0 }, { y: 0, opacity: 1, duration: .65, ease: e }, .4);
    if (descs.length) tl.from(descs, { opacity: 0, duration: .45, ease: e }, .9);
    if (cats.length) tl.from(cats, { opacity: 0, duration: .45, ease: e }, .4);
    return tl;
  }

  // A Files route owns only the main element and its listeners. Keep the document,
  // header, picker and wheel controller alive across paper changes.
  var arrival, home, blogReader, routeEvents, leavePage;
  var stackReturnState; // The main element is replaced on an in-place article visit.
  var homePath = document.querySelector('.files-brand').pathname;
  var blogPath = document.querySelector('[data-files-nav="blog"]').pathname;
  var activePath = location.pathname;
  var loading, departing = false, subsequent;
  var cancelWheelScroll = initWheelScroll(function () {
    return home?.hasAttribute('data-files-moving') || /^(opening|closing)$/.test(blogReader?.dataset.entrance);
  });
  function listen(target, type, fn, options) {
    target.addEventListener(type, fn, Object.assign({}, options === true ? { capture: true } : options, { signal: routeEvents.signal }));
  }
  function bindPage() {
    routeEvents = new AbortController();
    home = document.querySelector('[data-files-home]');
    blogReader = document.querySelector('[data-blog-entrance]');
    return home ? initHome(home) : initBlog(blogReader);
  }
  function cancelLoad() {
    if (loading) loading.abort();
    loading = null;
    root.classList.remove('files-loading');
  }
  async function changePage(url, traversal, source) {
    if (departing) {
      subsequent = function () { changePage(url, traversal, null); };
      return;
    }
    cancelLoad();
    if (url.pathname === activePath) return;
    var request = loading = new AbortController();
    root.classList.add('files-loading');
    var timeout = setTimeout(function () { request.abort(); }, 15000);
    var mount;
    try {
      var pages = await import('/js/structural-files-pages.js');
      mount = await pages.preparePage(url, request.signal);
    } catch (error) {
      if (loading === request) {
        cancelLoad();
        if (traversal) history.replaceState(null, '', activePath);
        console.warn('Keeping the current Files page', error);
      }
      return;
    } finally {
      clearTimeout(timeout);
    }
    if (loading !== request) return;
    root.classList.remove('files-loading');
    loading = null;
    departing = true;
    var targetScroll = traversal ? history.state?.files?.scroll || 0 : 0;
    leavePage(url, source, traversal, function (pose) {
      routeEvents.abort();
      if (!traversal) history.pushState({ files: { scroll: 0 } }, '', url);
      activePath = url.pathname;
      arrival = pose;
      mount();
      setScroll(0);
      var enterPage = bindPage();
      if (enterPage) enterPage();
      updateHeader();
      departing = false;
      if (targetScroll) setScroll(targetScroll);
      else if (url.hash && !home) document.getElementById(url.hash.slice(1))?.scrollIntoView();
      if (!targetScroll && blogReader) focusNext(function () { return blogReader?.querySelector('h1'); });
      var next = subsequent;
      subsequent = null;
      if (next) next();
    });
  }

  document.addEventListener('click', function (e) {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    var link = e.target.closest('a[href]');
    if (!link || (link.target && link.target !== '_self') || link.hasAttribute('download') || link.closest('#tc-dock')) return;
    var url = new URL(link.href);
    if (url.origin !== location.origin || (url.pathname !== homePath && !url.pathname.startsWith(blogPath))) return;
    if (url.pathname === activePath) {
      if (departing) { e.preventDefault(); return; }
      cancelLoad();
      if (!home && !url.hash && url.search === location.search) e.preventDefault();
      return;
    }
    e.preventDefault();
    changePage(url, false, link);
  });
  window.addEventListener('popstate', function () {
    cancelLoad();
    if (location.pathname !== activePath || departing) changePage(new URL(location.href), true, null);
  });
  if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
  var enter = bindPage();
  // The cold index starts in CSS at first paint, independent of font loading
  // and the reader queue. Retire its one-shot flag before a return or swap.
  if (root.classList.contains('files-fresh')) {
    var intro = home?.querySelector('.files-hero-deck p')?.getAnimations?.()[0];
    function endIntro() { root.classList.remove('files-fresh'); }
    if (!moving() || enter || !intro) endIntro();
    else {
      intro.finished.then(endIntro, endIntro);
      listen(window, 'pagehide', endIntro, { once: true });
      routeEvents.signal.addEventListener('abort', endIntro);
    }
  }
  function reveal() {
    if (!root.classList.contains('files-js')) return;
    if (enter) enter();
    root.classList.add('files-ready');
    root.classList.remove('files-pending');
  }
  if (enter && document.fonts && root.classList.contains('files-pending')) {
    // A cold sheet rises after its type is ready, including on a slow or unavailable font connection.
    Promise.race([document.fonts.ready, new Promise(function (done) {
      setTimeout(done, Math.max(0, 1000 - performance.now()));
    })]).then(reveal, reveal);
  } else reveal();

  // Once the large heading has passed the header, keep its name in the wordmark slot.
  var header = document.querySelector('[data-files-header]');
  var runningTitle = header && header.querySelector('.files-running-title');
  function updateHeader() {
    if (!runningTitle) return;
    var title = document.querySelector('.files-reader.is-active .files-paper.is-active .files-paper-title, [data-blog-entrance] .files-paper-title');
    var reading = title && !home?.hasAttribute('data-files-moving') && title.getBoundingClientRect().bottom < header.offsetHeight;
    if (reading) {
      var name = title.getAttribute('aria-label');
      if (runningTitle.textContent !== name) runningTitle.textContent = name;
    }
    header.classList.toggle('is-reading', !!reading);
  }
  window.addEventListener('scroll', updateHeader, { passive: true });
  window.addEventListener('resize', updateHeader);
  updateHeader();

  // ---- Home: index stack ↔ folder reader ------------------------------------------
  function initHome(home) {
    var index = home.querySelector('[data-files-index]');
    var readers = Array.prototype.slice.call(home.querySelectorAll('[data-files-reader]'));
    if (!index || !readers.length) return;

    // The contact imprint shares the front cover. Reserve its actual height, including
    // wrapped links, instead of letting it climb over the tabs on short screens.
    var imprint = document.querySelector('.files-footer');
    function fitImprint() {
      if (imprint && home.dataset.view !== 'reader') index.style.setProperty('--imprint-height', imprint.offsetHeight + 'px');
    }
    if (imprint && window.ResizeObserver) {
      var observer = new ResizeObserver(fitImprint);
      observer.observe(imprint);
      routeEvents.signal.addEventListener('abort', function () { observer.disconnect(); });
    }

    var routes = new Map(); // hash → { reader, paper }
    readers.forEach(function (reader) {
      Array.prototype.slice.call(reader.querySelectorAll('.files-paper')).forEach(function (paper) {
        var add = function (h) { if (h && !routes.has(h)) routes.set(h, { reader: reader, paper: paper }); };
        add(paper.dataset.paper);
        (paper.dataset.aliases || '').split(/\s+/).forEach(add);
        add(paper.dataset.sectionAlias);
      });
    });

    var state = { view: 'index', reader: null, paper: null };
    var gen = 0;
    var animating = false;
    var indexScroll = 0;
    var initiator = null;   // link that opened the current reader, for close-focus restore
    var tl = null;          // the running master timeline
    var pending = null;     // a built-but-paused follow-on timeline (the close's stack return)
    var queued = null;
    var restoreScroll = null;

    function currentHash() { try { return decodeURIComponent(location.hash.slice(1)); } catch (e) { return ''; } }
    function resolve(hash) { return routes.get(hash) || null; }
    function groupEl(g) { return home.querySelector('[data-files-group][data-group="' + cssEscape(g) + '"]'); }
    function busy(on) { index.classList.toggle('is-busy', !!on); }
    function setAnimating(on) {
      if (on) {
        clearTimeout(scrollSaveTimer);
        cancelWheelScroll();
      }
      animating = on;
      home.toggleAttribute('data-files-moving', on);
      updateHeader();
      if (!on) {
        if (state.view === 'index') fitTabRows();
        var next = queued;
        queued = null;
        if (next) requestAnimationFrame(next);
      }
    }
    // Retarget at a resting pose instead of clearing transforms halfway through a turn.
    function afterMotion(action) {
      if (!animating) { action(); return; }
      queued = action;
    }
    function restoreReadingPosition() {
      if (restoreScroll === null) return;
      if (moving() && animating) scrollTween(tl, restoreScroll, .8, 'power2.inOut', .5);
      else setScroll(restoreScroll);
      restoreScroll = null;
    }
    function stopTl() {
      if (tl) { tl.kill(); tl = null; }
      if (pending) { pending.kill(); pending = null; }
    }

    var headerLinks = q(document, '[data-files-nav]');
    function markSection(group) {
      headerLinks.forEach(function (link) {
        if (link.dataset.filesNav === group) link.setAttribute('aria-current', 'location');
        else link.removeAttribute('aria-current');
      });
    }
    function activate(reader, paper) {
      markSection(reader.dataset.group);
      Array.prototype.slice.call(reader.querySelectorAll('.files-paper')).forEach(function (p) {
        p.classList.toggle('is-active', p === paper);
      });
      reader.dataset.color = paper.dataset.color || reader.dataset.color;
      var target = paper.dataset.paper;
      Array.prototype.slice.call(reader.querySelectorAll('.files-rail-tab')).forEach(function (tab) {
        if (tab.dataset.target === target) tab.setAttribute('aria-current', 'page');
        else tab.removeAttribute('aria-current');
      });
    }
    function titleOf(reader) {
      return reader.querySelector('.files-paper.is-active .files-paper-title') || reader.querySelector('.files-paper-title');
    }
    // Keep keyboard focus on the selected rail link or heading without moving the reading position.
    function finalizeSelection(reader, keepEl) {
      focusNext(function () {
        var el = (keepEl && document.contains(keepEl) && keepEl.offsetParent !== null) ? keepEl : null;
        // A later tab can be below the fold after returning to the new title.
        return el && el.getBoundingClientRect().bottom <= innerHeight ? el : titleOf(reader);
      });
    }
    function fallbackTab(paper) {
      return home.querySelector('.files-tab[data-target="' + cssEscape(paper.dataset.paper) + '"]') || groupEl(paper.dataset.group);
    }
    function initiatorEl() {
      if (initiator && initiator.matches('a') && initiator.offsetParent !== null) return initiator;
      var group = initiator && initiator.closest('[data-files-group]');
      return (group && group.querySelector('.files-group-cover')) || document.querySelector('.files-brand');
    }
    /** popstate back to the index: the tab of the paper just left, its group's cover, else the brand. */
    function indexFocus(paper) {
      var group = paper && groupEl(paper.dataset.group);
      return (paper && home.querySelector('.files-tab[data-target="' + cssEscape(paper.dataset.paper) + '"]'))
        || (group && group.querySelector('.files-group-cover'))
        || document.querySelector('.files-brand');
    }

    // ---- History: reading scroll rides each entry; new selection pushes one, current paper
    //      pushes none, close pushes a hashless index entry, Back/Forward write nothing. ----
    function saveCurrentScroll() {
      var f = history.state && history.state.files;
      if (f) { f.scroll = window.scrollY; try { history.replaceState({ files: f }, ''); } catch (e) {} }
    }
    function rememberNativeAnchor(hash) {
      if ((history.state && history.state.files) || !document.getElementById(hash)) return;
      var f = { fragment: hash, scroll: window.scrollY };
      if (state.reader && state.paper) {
        f.rid = state.reader.id;
        f.pid = state.paper.dataset.paper;
      } else {
        f.index = true;
      }
      try { history.replaceState({ files: f }, ''); } catch (e) {}
    }
    function pushReader(reader, paper, push) {
      var st = { files: { rid: reader.id, pid: paper.dataset.paper, scroll: 0 } };
      var url = location.pathname + location.search + '#' + paper.dataset.paper; // query preserved (C02)
      try { push ? history.pushState(st, '', url) : history.replaceState(st, '', url); } catch (e) {}
    }
    function pushIndex(push) {
      var st = { files: { index: true, scroll: indexScroll } };
      var url = location.pathname + location.search; // drops only our owned hash; query preserved
      try { push ? history.pushState(st, '', url) : history.replaceState(st, '', url); } catch (e) {}
    }

    function showReaderInstant(reader, paper) {
      stopTl();
      clearMotion(home);
      readers.forEach(function (r) { r.classList.toggle('is-active', r === reader); });
      activate(reader, paper);
      home.dataset.view = 'reader';
      busy(false);
      state = { view: 'reader', reader: reader, paper: paper };
      setAnimating(false);
    }
    function showIndexInstant() {
      stopTl();
      markSection(null);
      clearMotion(home);
      readers.forEach(function (r) { r.classList.remove('is-active'); });
      home.dataset.view = 'index';
      busy(false);
      fitTabRows();
      state = { view: 'index', reader: null, paper: null };
      setAnimating(false);
    }

    // Open from index: the stack departs around the chosen folder, then the folder flies out of
    // its slot while its cover unhinges and the title, tags and media arrive.
    function openFromIndex(reader, paper, push, source) {
      var g = ++gen; setAnimating(true);
      indexScroll = window.scrollY;
      if (push !== null) { saveCurrentScroll(); pushReader(reader, paper, push); }
      initiator = source || fallbackTab(paper);
      state = { view: 'reader', reader: reader, paper: paper }; // commit synchronously (C03/INT-5)
      if (!moving()) { showReaderInstant(reader, paper); setScroll(0); restoreReadingPosition(); finalizeSelection(reader, null); return; }
      var group = groupEl(reader.dataset.group);
      var tab = (source && source.classList && source.classList.contains('files-tab')) ? source : fallbackTab(paper);
      revealTab(tab);
      busy(true);
      stopTl();
      reader.classList.add('is-active');
      activate(reader, paper);
      warm(paper);
      home.dataset.view = 'opening';
      tl = indexLeave(index, group, tab, function () {
        if (g !== gen) return;
        var slot = stackSlot(group, [tab]);
        clearMotion(index);
        home.dataset.view = 'reader';
        busy(false);
        setScroll(0);
        tl = openEnter(reader, slot, function () {
          if (g !== gen) return;
          clearMotion(reader);
          setAnimating(false);
        });
        restoreReadingPosition();
        focusNext(function () { return titleOf(reader); });
      });
    }

    // Close: the folder shuts and flies back into its slot over an empty frame; only once it has
    // landed does the stack return around it (the reference runs this leave, then enter).
    function closeReader(push, restoreFocus) {
      if (animating) { queued = function () { closeReader(push, restoreFocus); }; return; }
      if (!state.reader) return;
      var g = ++gen; setAnimating(true);
      var reader = state.reader;
      if (push !== null) { saveCurrentScroll(); pushIndex(push); }
      var land = indexScroll || 0;
      markSection(null);
      if (!reader || !moving()) {
        if (restoreFocus) focusNext(initiatorEl);
        showIndexInstant();
        revealTab(initiator);
        setScroll(land);
        return;
      }
      // Move focus out of the reader BEFORE any part of it is hidden (C05/INT-4).
      if (restoreFocus && reader.contains(document.activeElement)) focusEl(document.querySelector('.files-brand'));
      var group = groupEl(reader.dataset.group);
      state = { view: 'index', reader: null, paper: null }; // commit synchronously; the URL is already the index
      stopTl();
      busy(true);
      // The hidden index reserves the landing slot while the reader overlays it at the document top.
      home.dataset.view = 'closing';
      fitTabRows();
      revealTab(initiator);
      var slot = stackSlot(group, group ? q(group, '.files-tab') : []);
      // Built now, played on landing: its start values ARE the departed stack, so nothing pops.
      pending = stackReturn(index, group, function () {
        if (g !== gen) return;
        clearMotion(index);
        busy(false);
        setAnimating(false);
      });
      tl = closeLeave(reader, slot, function () {
        if (g !== gen) return;
        clearMotion(reader);
        readers.forEach(function (r) { r.classList.remove('is-active'); });
        home.dataset.view = 'index'; // the folder blanks out and the real group is already there
        setScroll(land);
        if (restoreFocus) focusNext(initiatorEl);
        tl = pending; pending = null;
        if (tl) tl.play();
        else { busy(false); clearMotion(index); setAnimating(false); }
      });
      scrollTween(tl, land, 1.7, 'power3.inOut', 0);
    }

    // Every direct selection uses the same hinge. Only the next-folder preview
    // already visible below the paper has a different starting pose.
    function turnTo(reader, paper, push, source) {
      var g = ++gen, outgoing = state.reader;
      var preview = source && source.closest('.files-next-folder');
      var keep = source && source.matches('.files-rail-tab') ? source : null;
      setAnimating(true);
      if (push !== null) { saveCurrentScroll(); pushReader(reader, paper, push); }
      if (reader !== outgoing) initiator = fallbackTab(paper);
      state = { view: 'reader', reader: reader, paper: paper };
      if (!moving()) {
        showReaderInstant(reader, paper);
        setScroll(0);
        restoreReadingPosition();
        finalizeSelection(reader, keep);
        return;
      }
      stopTl();
      warm(paper);
      function finish() {
        if (g !== gen) return;
        clearMotion(reader);
        setAnimating(false);
      }
      function swap() {
        if (g !== gen) return;
        var origin = preview && previewOrigin(preview);
        var previousTop = outgoing.querySelector('.files-folder-bg').getBoundingClientRect().top;
        var front = getComputedStyle(outgoing.querySelector('.files-cover')).backgroundColor;
        clearMotion(outgoing);
        outgoing.classList.remove('is-active');
        reader.classList.add('is-active');
        activate(reader, paper);
        setScroll(0);
        tl = preview ? nextEnter(reader, finish, origin) : turnEnter(reader, previousTop, finish, front).delay(.25);
        restoreReadingPosition();
        finalizeSelection(reader, keep);
      }
      tl = preview ? upLeave(outgoing, swap, preview) : turnLeave(outgoing, swap);
    }

    function select(target, push, source) {
      if (animating) { queued = function () { select(target, push, source); }; return; }
      if (state.view === 'reader' && state.reader === target.reader && state.paper === target.paper) {
        if (source && source.closest('.files-footer-nav')) {
          if (currentHash() !== state.paper.dataset.paper) pushReader(state.reader, state.paper, false);
          setScroll(0);
          saveCurrentScroll();
          finalizeSelection(state.reader, null);
        }
        return;
      }
      if (state.view !== 'reader') return openFromIndex(target.reader, target.paper, push, source);
      turnTo(target.reader, target.paper, push, source);
    }

    leavePage = function (url, link, traversal, swap) {
      afterMotion(function () { leaveForBlog(url, link, traversal, swap); });
    };
    function leaveForBlog(url, link, traversal, swap) {
      if (!traversal) saveCurrentScroll();
      var group = groupEl('blog');
      var selected = q(group, '.files-tab').find(function (tab) { return tab.pathname === url.pathname; });
      if (!state.reader) {
        revealTab(selected);
        stackReturnState = { offsets: rows.map(function (row) { return row.scrollLeft; }),
          path: selected?.pathname, scroll: window.scrollY };
      }
      if (!moving()) { swap(null); return; }
      setAnimating(true);
      if (state.reader) {
        var preview = link?.closest('.files-next-folder');
        if (preview) {
          tl = upLeave(state.reader, function () {
            swap({ kind: 'next', origin: previewOrigin(preview) });
          }, preview);
        } else {
          tl = turnLeave(state.reader, function () {
            var p = parts(state.reader);
            swap({ kind: 'turn', top: p.bg.getBoundingClientRect().top, front: getComputedStyle(p.cover).backgroundColor });
          });
        }
        return;
      }
      busy(true);
      tl = indexLeave(index, group, selected, function () {
        var slot = stackSlot(group, q(group, '.files-tab'));
        slot.selected = url.pathname;
        Object.values(slot.tabs).forEach(function (box) { box.top = slot.box.top - box.height + 1; });
        swap({ kind: 'open', slot: slot });
      });
    }

    // Delegated activation. Real links throughout; only owned same-document folder hashes and
    // the close affordance are intercepted. Modified/new-tab/download/native/external/unrelated pass through.
    listen(document, 'click', function (e) {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      var a = e.target.closest ? e.target.closest('a') : null;
      if (!a) return;
      if (a.target === '_blank' || a.hasAttribute('download')) return;
      if (a.matches('[data-files-close], .files-brand')) {
        e.preventDefault();
        if (state.view === 'reader') closeReader(true, true);
        else if (!animating) setScroll(0);
        return;
      }
      var url;
      try { url = new URL(a.href, location.href); } catch (err) { return; }
      if (url.origin !== location.origin || url.pathname !== location.pathname) return; // different document/site
      if (!url.hash) return;
      var target = resolve(decodeURIComponent(url.hash.slice(1)));
      if (!target) {
        if (animating) settleNow();
        saveCurrentScroll();
        return;
      }
      e.preventDefault();
      select(target, true, a);
    });

    // Owned in-page hash edits / programmatic location.hash sets (our push/replace don't fire this).
    listen(window, 'hashchange', function () {
      if (location.pathname !== activePath || departing) return;
      if (history.state?.files) return; // popstate already owns this traversal
      var h = currentHash();
      var t = h ? resolve(h) : null;
      if (t) { if (!(state.view === 'reader' && state.reader === t.reader && state.paper === t.paper)) select(t, false, null); }
      else if (h) rememberNativeAnchor(h);
      else if (state.view === 'reader') closeReader(false, false); // hash cleared → index, no dup entry
    });

    listen(window, 'popstate', function (e) {
      if (location.pathname !== activePath || departing) return;
      var f = e.state && e.state.files;
      // A new native anchor entry gets its originating layout in hashchange. On later visits,
      // restore that layout before putting the reader back at the saved scroll position.
      if (!f && currentHash()) return;
      clearTimeout(scrollSaveTimer);
      afterMotion(function () {
        var left = state.paper;
        var route = f && routes.get(f.pid);
        var y = f?.scroll || 0;
        if (!route) {
          if (state.reader && !f?.fragment) {
            indexScroll = y;
            initiator = indexFocus(left);
            closeReader(null, true);
          } else {
            showIndexInstant();
            setScroll(y);
          }
        } else if (f.fragment || state.paper === route.paper) {
          showReaderInstant(route.reader, route.paper);
          initiator = fallbackTab(route.paper);
          setScroll(y);
        } else {
          restoreScroll = y;
          select(route, null, null);
          initiator = fallbackTab(route.paper);
        }
      });
    });

    // Check ownership in capture, before the picker's document listener closes its dock.
    listen(document, 'keydown', function (e) {
      if (e.key !== 'Escape') return;
      if (pickerOpen() || departing) return;
      if (state.view === 'reader') closeReader(true, true);
    }, true);

    // Let the browser own momentum, snapping and vertical gestures. The buttons
    // and arrow keys step between the same starts, paging through very long titles.
    var rows = q(index, '.files-group-tabs');
    var steps = new Map();
    function fitTabRows() {
      if (!index.getClientRects().length) return;
      fitImprint();
      rows.forEach(function (row, i) {
        var label = rows[i - 1]?.parentElement.querySelector('.files-group-category');
        row.parentElement.style.setProperty('--tabs-right', (label?.offsetWidth || 0) + 'px');
        row.style.setProperty('--row-span', row.scrollWidth + 'px');
        var width = rowWidth(row);
        var end = row.scrollWidth - row.clientWidth;
        var stops = [];
        Array.from(row.children).forEach(function (slot, j) {
          var left = slot.offsetLeft - row.firstElementChild.offsetLeft;
          var last = left + slot.offsetWidth - width;
          // Overlap successive views of an oversized title so no words are lost.
          stops.push({ left: Math.min(left, end), index: j });
          while (last > left + 1 && width > 0) {
            left = Math.min(last, left + width * .78);
            stops.push({ left: left, index: j });
          }
        });
        steps.set(row, stops);
        updateArrows(row);
      });
      revealTab(index.querySelector('.files-tab:focus'));
    }
    function rowWidth(row) {
      return row.clientWidth - parseFloat(getComputedStyle(row).paddingRight) - (row.firstElementChild?.offsetLeft || 0);
    }
    function revealTab(tab) {
      if (!tab?.matches('.files-tab')) return;
      var slot = tab.parentElement, row = slot.parentElement;
      var left = slot.offsetLeft - row.firstElementChild.offsetLeft;
      var width = rowWidth(row);
      var start = row.scrollLeft;
      var right = left + slot.offsetWidth - width;
      // Keep an already visible tab in place, including a view inside a long title.
      if (start < Math.min(left, right) - 1 || start > Math.max(left, right) + 1) row.scrollLeft = left;
    }
    function stepTarget(row, direction) {
      var stops = steps.get(row), start = row.scrollLeft;
      return direction > 0 ? stops.find(function (stop) { return stop.left > start + 1; })
        : stops.findLast(function (stop) { return stop.left < start - 1; });
    }
    function updateArrows(row) {
      q(row.parentElement, '.files-tab-arrow').forEach(function (button) {
        var target = stepTarget(row, Number(button.dataset.step));
        button.hidden = !target;
        if (target) {
          var title = row.children[target.index].textContent.trim();
          button.setAttribute('aria-label', button.dataset.label.replace('{n}', target.index + 1) + ' · ' + title);
        }
      });
    }
    rows.forEach(function (row) {
      function step(direction, current) {
        var target = stepTarget(row, direction);
        if (current && (current.offsetWidth <= rowWidth(row) || !target || row.children[target.index] !== current)) {
          var adjacent = direction > 0 ? current.nextElementSibling : current.previousElementSibling;
          focusEl(adjacent?.firstElementChild);
          return;
        }
        if (target) row.scrollTo({ left: target.left, behavior: reduce.matches ? 'instant' : 'smooth' });
      }
      listen(row, 'scroll', function () { updateArrows(row); }, { passive: true });
      listen(row, 'focusin', function (event) {
        if (event.target.matches(':focus-visible')) revealTab(event.target);
      });
      listen(row, 'keydown', function (event) {
        if (event.altKey || event.metaKey || event.ctrlKey || !['ArrowLeft', 'ArrowRight'].includes(event.key)) return;
        event.preventDefault();
        step(event.key === 'ArrowRight' ? 1 : -1, event.target.parentElement);
      });
      q(row.parentElement, '.files-tab-arrow').forEach(function (button) {
        listen(button, 'click', function () { step(Number(button.dataset.step)); });
      });
    });
    fitTabRows();
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(fitTabRows).catch(function () {});

    // Save the reading position for open papers and native anchors.
    var scrollSaveTimer;
    listen(window, 'scroll', function () {
      if (animating || loading || departing || (state.view !== 'reader' && !history.state?.files?.fragment)) return;
      clearTimeout(scrollSaveTimer);
      scrollSaveTimer = setTimeout(saveCurrentScroll, 300);
    }, { passive: true });

    // Tearing down the page must never strand a timeline in the back-forward cache.
    function settleNow() {
      ++gen;
      if (state.view === 'reader' && state.reader) showReaderInstant(state.reader, state.paper);
      else showIndexInstant();
    }
    listen(reduce, 'change', function () {
      if (!reduce.matches || !animating) return;
      if (tl) tl.progress(1);
      if (animating && tl) tl.progress(1);
    });
    // Resizing (including mobile browser chrome) must not complete an unrelated
    // transition. The next measurement runs after landing if a fold is in progress.
    listen(window, 'resize', function () { if (!animating) fitTabRows(); });
    listen(window, 'pagehide', function () {
      queued = null;
      restoreScroll = null;
      if (animating) settleNow();
    });

    routeEvents.signal.addEventListener('abort', function () {
      clearTimeout(scrollSaveTimer);
      stopTl();
    });

    // Select a deep-linked paper before revealing the reader.
    var hash = currentHash();
    var saved = history.state && history.state.files;
    var anchor = saved && saved.fragment === hash ? saved : null;
    var initial = resolve(hash) || (anchor && routes.get(anchor.pid));
    if (initial) {
      if (!anchor && !saved?.pid) pushReader(initial.reader, initial.paper, false);
      initiator = fallbackTab(initial.paper);
      state = { view: 'reader', reader: initial.reader, paper: initial.paper };
      readers.forEach(function (r) { r.classList.toggle('is-active', r === initial.reader); });
      activate(initial.reader, initial.paper);
      warm(initial.paper);
      home.dataset.view = 'reader';
      return function () {
        if (gen) return;
        if (anchor) { setScroll(anchor.scroll || 0); return; }
        if (!moving()) { finalizeSelection(initial.reader, null); return; }
        var gi = ++gen; setAnimating(true);
        var done = function () {
          if (gi !== gen) return;
          clearMotion(initial.reader);
          setAnimating(false);
        };
        tl = arrival?.kind === 'turn' ? turnEnter(initial.reader, arrival.top, done, arrival.front) : riseEnter(initial.reader, done);
        focusNext(function () { return titleOf(initial.reader); });
      };
    } else if (!hash) {
      if (stackReturnState) {
        var back = stackReturnState;
        stackReturnState = null;
        rows.forEach(function (row, i) { row.scrollLeft = back.offsets[i]; updateArrows(row); });
        var origin = q(groupEl('blog'), '.files-tab').find(function (tab) { return tab.pathname === back.path; });
        revealTab(origin);
        indexScroll = back.scroll;
        setScroll(indexScroll);
        focusNext(function () { return origin; });
      }
      if (!saved?.index) pushIndex(false);
      if (arrival?.kind === 'stack') return function () {
        if (!moving() || gen) return;
        var group = groupEl('blog');
        busy(true);
        setAnimating(true);
        tl = stackReturn(index, group, function () {
          clearMotion(index);
          busy(false);
          setAnimating(false);
        });
        tl.play();
      };
    } else {
      rememberNativeAnchor(hash);
    }
  }

  // A direct post visit has no measured stack. Use the same responsive dimensions
  // as the last cover, including its first (listing) tab, for the return flight.
  function blogSlot(reader) {
    var slot = arrival?.slot;
    if (slot && slot.width === innerWidth && slot.height === innerHeight) return slot;
    var style = getComputedStyle(root);
    function size(name) { return parseFloat(style.getPropertyValue(name)); }
    var gutter = narrow.matches ? 0 : size('--container-offset');
    var width = innerWidth > 1024 ? (root.clientWidth - gutter * 2) * .9
      : root.clientWidth - size('--tab-arrow-width') - gutter;
    var hero = Math.max(innerHeight * size('--masthead-end') / 100,
      size('--header-h') + (narrow.matches ? 20 : 19) * parseFloat(style.fontSize));
    var top = hero + 3 * size('--group-offset') + size('--tag-height');
    var left = innerWidth > 1024 ? (root.clientWidth - width) / 2 : size('--tab-arrow-width');
    var tabs = {};
    var label = reader.querySelector('.files-rail-tab');
    tabs[label.pathname] = { left: left + (narrow.matches ? 0 : size('--stack-radius')), top: top - label.offsetWidth + 1,
      height: label.offsetWidth, width: label.offsetHeight };
    return { box: { left: left, top: top, width: width, height: innerHeight * .8 }, tabs: tabs };
  }

  function initFilters(reader) {
    var bar = reader.querySelector('.files-filters');
    if (!bar) return;
    var items = q(reader, '.files-listing-item').map(function (row) {
      return { row: row, tags: JSON.parse(row.dataset.tags) };
    });
    listen(bar, 'click', function (event) {
      var button = event.target.closest('button[data-tag]');
      if (!button) return;
      button.setAttribute('aria-pressed', button.getAttribute('aria-pressed') !== 'true');
      var active = q(bar, '[aria-pressed="true"]').map(function (filter) { return filter.dataset.tag; });
      items.forEach(function (item) {
        item.row.hidden = active.length > 0 && !item.tags.some(function (tag) { return active.includes(tag); });
      });
    });
    bar.hidden = false;
  }

  function initBlog(reader) {
    initFilters(reader);
    var tl, queued, saveTimer;
    function saveScroll() {
      if (location.pathname === activePath && !loading && !departing) {
        history.replaceState({ files: { scroll: scrollY } }, '');
      }
    }
    function settleOpen() {
      if (tl) { tl.kill(); tl = null; }
      clearMotion(reader);
      reader.dataset.entrance = 'open';
      var next = queued;
      queued = null;
      if (next) next();
    }
    function enter() {
      if (!moving()) { settleOpen(); return; }
      reader.dataset.entrance = 'opening';
      if (arrival?.kind === 'open') {
        tl = openEnter(reader, blogSlot(reader), settleOpen);
      } else if (arrival?.kind === 'turn') {
        tl = turnEnter(reader, arrival.top, settleOpen, arrival.front).delay(.2);
      } else if (arrival?.kind === 'next') {
        tl = nextEnter(reader, settleOpen, arrival.origin);
      } else {
        tl = riseEnter(reader, settleOpen);
      }
    }
    leavePage = function depart(url, source, traversal, swap) {
      if (reader.dataset.entrance === 'opening') {
        queued = function () { depart(url, source, traversal, swap); };
        return;
      }
      clearTimeout(saveTimer);
      if (!traversal) history.replaceState({ files: { scroll: scrollY } }, '');
      if (!moving()) { swap(null); return; }
      cancelWheelScroll();
      reader.dataset.entrance = 'closing';
      if (url.pathname === homePath && !url.hash) {
        tl = closeLeave(reader, blogSlot(reader), function () { swap({ kind: 'stack' }); });
        scrollTween(tl, stackReturnState?.scroll || 0, 1.7, 'power3.inOut', 0);
      } else {
        tl = turnLeave(reader, function () {
          var p = parts(reader);
          swap({ kind: 'turn', top: p.bg.getBoundingClientRect().top,
            front: getComputedStyle(p.cover).backgroundColor, slot: arrival?.slot });
        });
      }
    };
    listen(window, 'scroll', function () {
      if (reader.dataset.entrance !== 'open') return;
      clearTimeout(saveTimer);
      saveTimer = setTimeout(saveScroll, 150);
    }, { passive: true });
    listen(window, 'popstate', function (e) {
      if (location.pathname === activePath && !departing && e.state?.files) setScroll(e.state.files.scroll || 0);
    });
    listen(reduce, 'change', function () { if (reduce.matches && tl) tl.progress(1); });
    listen(document, 'keydown', function (e) {
      if (e.key === 'Escape' && !pickerOpen()) document.querySelector('[data-files-close]').click();
    }, true);
    routeEvents.signal.addEventListener('abort', function () {
      clearTimeout(saveTimer);
      if (tl) tl.kill();
    });
    return enter;
  }
})();
