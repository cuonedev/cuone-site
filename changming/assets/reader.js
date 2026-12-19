(function () {
  'use strict';

  var root = document.documentElement;
  var body = document.body;

  var KEY_THEME = 'changming.theme';
  var KEY_FONT = 'changming.font';
  var KEY_LEADING = 'changming.leading';
  var KEY_MODE = 'changming.mode';
  var KEY_PROGRESS = 'changming.progress.v1';
  var KEY_LAST = 'changming.last';
  var PENDING_END = 'changming.pendingEnd';

  var THEMES = ['paper', 'sepia', 'green', 'dark'];
  var MODES = ['paginate', 'scroll'];
  var FONT_LABELS = ['小', '较小', '标准', '较大', '大'];

  function clamp(n, min, max) { return Math.max(min, Math.min(max, n)); }

  function safeGet(key) {
    try { return window.localStorage.getItem(key); } catch (e) { return null; }
  }

  function safeSet(key, value) {
    try { window.localStorage.setItem(key, value); } catch (e) { /* private mode / quota */ }
  }

  function parseJSON(raw, fallback) {
    if (!raw) return fallback;
    try {
      var value = JSON.parse(raw);
      return value === null || value === undefined ? fallback : value;
    } catch (e) {
      return fallback;
    }
  }

  function isTheme(v) { return THEMES.indexOf(v) !== -1; }
  function isMode(v) { return MODES.indexOf(v) !== -1; }

  /* ---------- apply settings early (home + reader) ---------- */
  var savedTheme = safeGet(KEY_THEME);
  if (!isTheme(savedTheme)) savedTheme = 'paper';
  root.setAttribute('data-theme', savedTheme);

  var rawFont = safeGet(KEY_FONT);
  var savedFont = rawFont === null ? 2 : Number(rawFont);
  if (!(savedFont >= 0 && savedFont <= 4)) savedFont = 2;
  root.setAttribute('data-font', String(savedFont));

  var rawLeading = safeGet(KEY_LEADING);
  var savedLeading = rawLeading === null ? 1 : Number(rawLeading);
  if (!(savedLeading >= 0 && savedLeading <= 2)) savedLeading = 1;
  root.setAttribute('data-leading', String(savedLeading));

  function setTheme(theme, persist) {
    if (!isTheme(theme)) theme = 'paper';
    root.setAttribute('data-theme', theme);
    if (persist) safeSet(KEY_THEME, theme);
    updateThemeUI(theme);
  }

  function updateThemeUI(theme) {
    var choices = document.querySelectorAll('[data-theme-choice]');
    for (var i = 0; i < choices.length; i++) {
      choices[i].classList.toggle('active', choices[i].getAttribute('data-theme-choice') === theme);
    }
    var btn = document.querySelector('[data-action="theme"]');
    if (btn) {
      var dark = theme === 'dark';
      btn.textContent = dark ? '晨' : '夜';
      btn.setAttribute('aria-label', dark ? '切换到浅色' : '切换到深色');
      btn.title = dark ? '切换到浅色' : '切换到深色';
    }
  }

  function setFont(level, persist) {
    var n = clamp(Number(level) || 0, 0, 4);
    root.setAttribute('data-font', String(n));
    if (persist) safeSet(KEY_FONT, String(n));
    var label = document.getElementById('font-level');
    if (label) label.textContent = FONT_LABELS[n];
    return n;
  }

  function setLeading(level, persist) {
    var n = clamp(Number(level) || 0, 0, 2);
    root.setAttribute('data-leading', String(n));
    if (persist) safeSet(KEY_LEADING, String(n));
    var buttons = document.querySelectorAll('[data-leading-choice]');
    for (var i = 0; i < buttons.length; i++) {
      buttons[i].classList.toggle('active', buttons[i].getAttribute('data-leading-choice') === String(n));
    }
    return n;
  }

  function applyThemeButtonState(theme) {
    var btn = document.querySelector('[data-action="theme"]');
    if (!btn) return;
    var dark = theme === 'dark';
    btn.textContent = dark ? '晨' : '夜';
    btn.setAttribute('aria-label', dark ? '切换到浅色' : '切换到深色');
    btn.title = dark ? '切换到浅色' : '切换到深色';
  }

  setFont(savedFont, false);
  setLeading(savedLeading, false);
  applyThemeButtonState(savedTheme);

  var reader = document.getElementById('reader');
  if (!reader) {
    initHome();
    return;
  }
  initReader();

  /* ================= home / bookshelf ================= */
  function initHome() {
    updateThemeUI(root.getAttribute('data-theme') || 'paper');
    var themeBtn = document.querySelector('[data-action="theme"]');
    if (themeBtn) {
      themeBtn.addEventListener('click', function () {
        var current = root.getAttribute('data-theme') || 'paper';
        var next = current === 'dark' ? 'paper' : 'dark';
        setTheme(next, true);
      });
    }

    var last = parseJSON(safeGet(KEY_LAST), null);
    if (!last || typeof last.href !== 'string' || !/^chapters\/volume-\d+\/ch-\d+\.html$/.test(last.href)) {
      return;
    }
    var progress = parseJSON(safeGet(KEY_PROGRESS), {});
    var ratio = progress && typeof progress[last.href] === 'number' ? progress[last.href] : null;
    var startBtn = document.getElementById('start-btn');
    var note = document.getElementById('start-note');
    if (startBtn) {
      startBtn.setAttribute('href', last.href + '#resume');
      startBtn.textContent = '继续阅读';
    }
    if (note) {
      var text = '上次读到 · ' + (last.title || '');
      if (ratio !== null) text += ' · ' + Math.round(clamp(ratio, 0, 1) * 100) + '%';
      note.textContent = text;
    }
    var links = document.querySelectorAll('[data-chapter-link]');
    for (var i = 0; i < links.length; i++) {
      if (links[i].getAttribute('data-chapter-link') === last.href) {
        links[i].classList.add('current');
        links[i].setAttribute('aria-current', 'true');
      }
    }
  }

  /* ================= reader ================= */
  function initReader() {
    var stage = document.getElementById('stage');
    var flow = document.getElementById('page-flow');
    var content = document.getElementById('chapter-content');
    var progressText = document.getElementById('progress-text');
    var progressPercent = document.getElementById('progress-percent');
    var progressFill = document.getElementById('progress-fill');
    var mask = document.getElementById('overlay-mask');
    var drawer = document.getElementById('toc-drawer');
    var tocList = document.getElementById('toc-list');
    var sheet = document.getElementById('settings-sheet');
    var toastEl = document.getElementById('toast');

    var chapterHref = body.getAttribute('data-chapter') || '';
    var chaptersUrl = body.getAttribute('data-chapters') || '';
    var chapterNumber = Number(body.getAttribute('data-number')) || 1;
    var totalChapters = Number(body.getAttribute('data-total')) || 124;
    var rootPrefix = body.getAttribute('data-root') || '';

    var mode = safeGet(KEY_MODE);
    if (!isMode(mode)) mode = 'paginate';

    var pages = 1;
    var page = 0;
    var activePanel = null;
    var hideTimer = null;
    var toastTimer = null;
    var tocBuilt = false;
    var tocPromise = null;
    var suppressClickUntil = 0;
    var lastWheelAt = 0;
    var touchStart = null;

    /* ---------- storage ---------- */
    function getProgressMap() {
      var map = parseJSON(safeGet(KEY_PROGRESS), {});
      return (map && typeof map === 'object' && !Array.isArray(map)) ? map : {};
    }

    function getSavedRatio() {
      var map = getProgressMap();
      return typeof map[chapterHref] === 'number' ? map[chapterHref] : null;
    }

    function saveProgress() {
      var ratio;
      if (mode === 'paginate') {
        ratio = pages > 1 ? (page + 1) / pages : 1;
      } else {
        ratio = getScrollRatio();
      }
      ratio = clamp(ratio, 0, 1);
      var map = getProgressMap();
      map[chapterHref] = ratio;
      safeSet(KEY_PROGRESS, JSON.stringify(map));
      safeSet(KEY_LAST, JSON.stringify({
        href: chapterHref,
        title: body.getAttribute('data-title') || '',
        number: chapterNumber
      }));
    }

    /* ---------- progress ---------- */
    function getScrollRatio() {
      var doc = document.documentElement;
      var max = Math.max(0, doc.scrollHeight - window.innerHeight);
      if (max <= 0) return 1;
      return clamp((window.scrollY || doc.scrollTop || 0) / max, 0, 1);
    }

    function currentRatio() {
      if (mode === 'paginate') {
        return pages > 1 ? (page + 1) / pages : 1;
      }
      return getScrollRatio();
    }

    function updateProgressUI() {
      var ratio = currentRatio();
      var overall = ((chapterNumber - 1) + ratio) / totalChapters;
      overall = clamp(overall, 0, 1);
      if (mode === 'paginate') {
        progressText.textContent = '第 ' + (page + 1) + ' / ' + pages + ' 页';
        progressFill.style.width = ((page + 1) / pages * 100).toFixed(2) + '%';
      } else {
        progressText.textContent = '本章 ' + Math.round(ratio * 100) + '%';
        progressFill.style.width = (ratio * 100).toFixed(2) + '%';
      }
      progressPercent.textContent = '全书 ' + Math.round(overall * 100) + '%';
    }

    function updateModeButtons() {
      var buttons = document.querySelectorAll('[data-mode-choice]');
      for (var i = 0; i < buttons.length; i++) {
        buttons[i].classList.toggle('active', buttons[i].getAttribute('data-mode-choice') === mode);
      }
    }

    /* ---------- toast ---------- */
    function showToast(text) {
      if (!toastEl) return;
      toastEl.textContent = text;
      toastEl.hidden = false;
      if (toastTimer) window.clearTimeout(toastTimer);
      toastTimer = window.setTimeout(function () { toastEl.hidden = true; }, 1600);
    }

    /* ---------- pagination ---------- */
    function applyTransform(animate) {
      if (mode !== 'paginate') return;
      var W = content.clientWidth || stage.clientWidth || window.innerWidth;
      if (!animate) flow.classList.add('no-anim');
      flow.style.transform = 'translateX(' + (-page * W) + 'px)';
      if (!animate) {
        window.requestAnimationFrame(function () { flow.classList.remove('no-anim'); });
      }
    }

    function reflowPaginate(ratio, isInitial) {
      if (mode !== 'paginate') return;
      ratio = clamp(typeof ratio === 'number' ? ratio : currentRatio(), 0, 1);
      flow.classList.add('no-anim');
      flow.style.transform = 'translateX(0px)';
      /* force layout reset so scrollWidth reflects untransformed content */
      void content.offsetWidth;
      var W = content.clientWidth || stage.clientWidth || window.innerWidth;
      var P = parseFloat(window.getComputedStyle(content).paddingLeft) || 0;
      var scrollWidth = content.scrollWidth;
      var newPages = Math.max(1, Math.ceil((scrollWidth - P) / W - 1e-6));
      pages = newPages;
      var targetPage;
      if (ratio <= 0) targetPage = 0;
      else if (ratio >= 1) targetPage = pages - 1;
      else targetPage = Math.round(ratio * pages) - 1;
      page = clamp(targetPage, 0, pages - 1);
      flow.style.transform = 'translateX(' + (-page * W) + 'px)';
      updateProgressUI();
      window.requestAnimationFrame(function () { flow.classList.remove('no-anim'); });
      if (!isInitial) saveProgress();
    }

    function goToPage(target) {
      if (mode !== 'paginate') return false;
      target = clamp(target, 0, pages - 1);
      if (target === page) return false;
      page = target;
      applyTransform(true);
      updateProgressUI();
      saveProgress();
      return true;
    }

    function turnPage(dir) {
      if (mode !== 'paginate') return;
      if (dir > 0) {
        if (page < pages - 1) goToPage(page + 1);
        else goChapter('next', false);
      } else {
        if (page > 0) goToPage(page - 1);
        else goChapter('prev', true);
      }
    }

    function goChapter(dir, openAtEnd) {
      var link = document.querySelector('a[data-nav="' + dir + '"]');
      if (!link) {
        showToast(dir === 'next' ? '已是最后一章' : '已是第一章');
        return;
      }
      saveProgress();
      if (dir === 'prev' && openAtEnd) {
        try { window.sessionStorage.setItem(PENDING_END, '1'); } catch (e) { /* ignore */ }
      }
      window.location.href = link.getAttribute('href');
    }

    function setScrollTop(y) {
      var old = root.style.scrollBehavior;
      root.style.scrollBehavior = 'auto';
      window.scrollTo(0, y);
      root.style.scrollBehavior = old;
    }

    function setScrollRatio(ratio) {
      ratio = clamp(ratio, 0, 1);
      var doc = document.documentElement;
      var max = Math.max(0, doc.scrollHeight - window.innerHeight);
      setScrollTop(Math.round(ratio * max));
      updateProgressUI();
    }

    function applyMode(modeName) {
      mode = modeName;
      reader.classList.toggle('mode-paginate', mode === 'paginate');
      reader.classList.toggle('mode-scroll', mode === 'scroll');
      body.classList.toggle('mode-paginate', mode === 'paginate');
      body.classList.toggle('mode-scroll', mode === 'scroll');
      updateModeButtons();
    }

    function switchMode(nextMode) {
      if (!isMode(nextMode) || nextMode === mode) return;
      var ratio = currentRatio();
      safeSet(KEY_MODE, nextMode);
      applyMode(nextMode);
      flow.classList.add('no-anim');
      flow.style.transform = '';

      if (mode === 'paginate') {
        if (window.scrollY) setScrollTop(0);
        window.requestAnimationFrame(function () {
          reflowPaginate(ratio, false);
          flow.classList.remove('no-anim');
        });
        showToast('已切换为左右翻页');
      } else {
        setScrollTop(0);
        window.requestAnimationFrame(function () {
          setScrollRatio(ratio);
          saveProgress();
        });
        showToast('已切换为上下滚动');
      }
    }

    /* ---------- font / leading / theme ---------- */
    function changeFont(delta) {
      var current = Number(root.getAttribute('data-font')) || 0;
      var next = clamp(current + delta, 0, 4);
      if (next === current) {
        showToast(delta > 0 ? '已是最大字号' : '已是最小字号');
        return;
      }
      var ratio = currentRatio();
      setFont(next, true);
      if (mode === 'paginate') reflowPaginate(ratio, false);
      else { updateProgressUI(); saveProgress(); }
    }

    function changeLeading(level) {
      var current = Number(root.getAttribute('data-leading'));
      var next = clamp(level, 0, 2);
      if (next === current) return;
      var ratio = currentRatio();
      setLeading(next, true);
      if (mode === 'paginate') reflowPaginate(ratio, false);
      else { updateProgressUI(); saveProgress(); }
    }

    /* ---------- TOC drawer ---------- */
    function loadChapters() {
      if (!tocPromise) {
        tocPromise = fetch(chaptersUrl).then(function (res) {
          if (!res.ok) throw new Error('HTTP ' + res.status);
          return res.json();
        });
      }
      return tocPromise;
    }

    function buildToc(chapters) {
      if (tocBuilt || !Array.isArray(chapters)) return;
      var frag = document.createDocumentFragment();
      var lastVol = '';
      for (var i = 0; i < chapters.length; i++) {
        var c = chapters[i];
        if (c.vol !== lastVol) {
          var vol = document.createElement('div');
          vol.className = 'drawer-vol';
          vol.textContent = c.vol + ' · ' + c.volName;
          frag.appendChild(vol);
          lastVol = c.vol;
        }
        var a = document.createElement('a');
        a.className = 'drawer-item';
        a.href = rootPrefix + c.href;
        if (c.href === chapterHref) {
          a.classList.add('current');
          a.setAttribute('aria-current', 'page');
        }
        var num = document.createElement('span');
        num.className = 'drawer-num';
        num.textContent = String(c.n).padStart(3, '0');
        var title = document.createElement('span');
        title.className = 'drawer-title';
        title.textContent = c.label + ' ' + c.title;
        a.appendChild(num);
        a.appendChild(title);
        frag.appendChild(a);
      }
      tocList.textContent = '';
      tocList.appendChild(frag);
      tocBuilt = true;
    }

    function ensureToc() {
      if (tocBuilt) return Promise.resolve();
      tocList.textContent = '目录加载中…';
      return loadChapters().then(buildToc).catch(function () {
        tocList.textContent = '目录加载失败，请返回书架重试';
      });
    }

    function scrollCurrentTocIntoView() {
      var current = tocList.querySelector('.current');
      if (current && current.scrollIntoView) {
        current.scrollIntoView({ block: 'center' });
      }
    }

    /* ---------- overlays ---------- */
    function clearHideTimer() {
      if (hideTimer) { window.clearTimeout(hideTimer); hideTimer = null; }
    }

    function showMask() {
      clearHideTimer();
      mask.hidden = false;
      window.requestAnimationFrame(function () { mask.classList.add('show'); });
    }

    function openDrawer() {
      clearHideTimer();
      if (activePanel === 'settings') {
        sheet.classList.remove('open');
        sheet.hidden = true;
      }
      activePanel = 'drawer';
      showMask();
      drawer.hidden = false;
      window.requestAnimationFrame(function () { drawer.classList.add('open'); });
      ensureToc().then(function () {
        window.setTimeout(scrollCurrentTocIntoView, 60);
      });
    }

    function openSettings() {
      clearHideTimer();
      if (activePanel === 'drawer') {
        drawer.classList.remove('open');
        drawer.hidden = true;
      }
      activePanel = 'settings';
      showMask();
      sheet.hidden = false;
      window.requestAnimationFrame(function () { sheet.classList.add('open'); });
      updateModeButtons();
    }

    function closeOverlays() {
      if (!activePanel && mask.hidden) return;
      activePanel = null;
      drawer.classList.remove('open');
      sheet.classList.remove('open');
      mask.classList.remove('show');
      clearHideTimer();
      hideTimer = window.setTimeout(function () {
        if (activePanel === null) {
          drawer.hidden = true;
          sheet.hidden = true;
          mask.hidden = true;
        }
        hideTimer = null;
      }, 260);
    }

    function overlaysOpen() {
      return activePanel !== null;
    }

    function toggleHud() {
      if (overlaysOpen()) return;
      reader.classList.toggle('hud-hidden');
    }

    function showHud() {
      reader.classList.remove('hud-hidden');
    }

    /* ---------- input ---------- */
    function onStageClick(e) {
      if (Date.now() < suppressClickUntil) return;
      if (e.target && e.target.closest && e.target.closest('.hud, .drawer, .sheet, .overlay-mask, .toast, a, button, input, select, textarea')) return;
      if (window.getSelection && String(window.getSelection()).length > 0) return;
      if (mode !== 'paginate') {
        toggleHud();
        return;
      }
      var rect = stage.getBoundingClientRect();
      var W = rect.width || window.innerWidth;
      var x = e.clientX - rect.left;
      if (x < 0) turnPage(-1);
      else if (x > W) turnPage(1);
      else if (x < W * 0.28) turnPage(-1);
      else if (x > W * 0.72) turnPage(1);
      else toggleHud();
    }

    function onTouchStart(e) {
      if (e.touches.length !== 1) { touchStart = null; return; }
      touchStart = { x: e.touches[0].clientX, y: e.touches[0].clientY, t: Date.now() };
    }

    function onTouchEnd(e) {
      if (!touchStart) return;
      var t = e.changedTouches && e.changedTouches[0];
      var start = touchStart;
      touchStart = null;
      if (!t) return;
      var dx = t.clientX - start.x;
      var dy = t.clientY - start.y;
      var dt = Date.now() - start.t;
      if (dt > 800) return;
      if (Math.abs(dx) < 55 || Math.abs(dx) < Math.abs(dy) * 1.25) return;
      suppressClickUntil = Date.now() + 420;
      if (mode !== 'paginate') return;
      if (dx < 0) turnPage(1);
      else turnPage(-1);
    }

    function onWheel(e) {
      if (mode !== 'paginate' || overlaysOpen()) return;
      if (e.target && e.target.closest && e.target.closest('.hud, .drawer, .sheet, .overlay-mask')) return;
      var dy = e.deltaY;
      var dx = e.deltaX;
      if (Math.abs(dy) < 18 && Math.abs(dx) < 18) return;
      e.preventDefault();
      var now = Date.now();
      if (now - lastWheelAt < 420) return;
      lastWheelAt = now;
      var delta = Math.abs(dx) > Math.abs(dy) ? dx : dy;
      if (delta > 0) turnPage(1);
      else turnPage(-1);
    }

    function onKeyDown(e) {
      if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey) return;
      if (e.target && /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return;
      if (e.key === 'Escape') {
        if (overlaysOpen()) closeOverlays();
        return;
      }
      if (overlaysOpen()) return;
      if (mode !== 'paginate') return;
      if (e.key === 'ArrowRight' || e.key === 'PageDown') {
        e.preventDefault();
        turnPage(1);
      } else if (e.key === 'ArrowLeft' || e.key === 'PageUp') {
        e.preventDefault();
        turnPage(-1);
      } else if (e.key === ' ') {
        e.preventDefault();
        toggleHud();
      }
    }

    /* ---------- bind controls ---------- */
    var actions = document.querySelectorAll('[data-action]');
    for (var ai = 0; ai < actions.length; ai++) {
      (function (el) {
        var action = el.getAttribute('data-action');
        el.addEventListener('click', function (e) {
          if (action === 'open-toc') { e.preventDefault(); openDrawer(); }
          else if (action === 'close-toc') { closeOverlays(); }
          else if (action === 'open-settings') { openSettings(); }
          else if (action === 'close-settings') { closeOverlays(); }
          else if (action === 'font-minus') { changeFont(-1); }
          else if (action === 'font-plus') { changeFont(1); }
        });
      })(actions[ai]);
    }

    var leadingButtons = document.querySelectorAll('[data-leading-choice]');
    for (var li = 0; li < leadingButtons.length; li++) {
      (function (el) {
        el.addEventListener('click', function () {
          changeLeading(Number(el.getAttribute('data-leading-choice')));
        });
      })(leadingButtons[li]);
    }

    var themeButtons = document.querySelectorAll('[data-theme-choice]');
    for (var ti = 0; ti < themeButtons.length; ti++) {
      (function (el) {
        el.addEventListener('click', function () {
          setTheme(el.getAttribute('data-theme-choice'), true);
        });
      })(themeButtons[ti]);
    }

    var modeButtons = document.querySelectorAll('[data-mode-choice]');
    for (var mi = 0; mi < modeButtons.length; mi++) {
      (function (el) {
        el.addEventListener('click', function () {
          switchMode(el.getAttribute('data-mode-choice'));
        });
      })(modeButtons[mi]);
    }

    mask.addEventListener('click', closeOverlays);
    reader.addEventListener('click', onStageClick);
    stage.addEventListener('touchstart', onTouchStart, { passive: true });
    stage.addEventListener('touchend', onTouchEnd, { passive: true });
    stage.addEventListener('touchcancel', function () { touchStart = null; }, { passive: true });
    reader.addEventListener('wheel', onWheel, { passive: false });
    document.addEventListener('keydown', onKeyDown);

    /* ---------- scroll handling ---------- */
    var scrollRaf = false;
    var saveTimer = null;
    window.addEventListener('scroll', function () {
      if (mode !== 'scroll') return;
      if (scrollRaf) return;
      scrollRaf = true;
      window.requestAnimationFrame(function () {
        scrollRaf = false;
        updateProgressUI();
        if (saveTimer) window.clearTimeout(saveTimer);
        saveTimer = window.setTimeout(saveProgress, 180);
      });
    }, { passive: true });

    /* ---------- resize handling ---------- */
    var resizeTimer = null;
    window.addEventListener('resize', function () {
      if (resizeTimer) window.clearTimeout(resizeTimer);
      resizeTimer = window.setTimeout(function () {
        if (mode === 'paginate') {
          reflowPaginate(currentRatio(), false);
        } else {
          updateProgressUI();
        }
      }, 120);
    });

    window.addEventListener('pagehide', saveProgress);

    /* ---------- initial state ---------- */
    var pendingEnd = false;
    try {
      pendingEnd = window.sessionStorage.getItem(PENDING_END) === '1';
      if (pendingEnd) window.sessionStorage.removeItem(PENDING_END);
    } catch (e) { /* ignore */ }
    var resume = window.location.hash === '#resume';
    var saved = getSavedRatio();
    var initialRatio = pendingEnd ? 1 : (resume && saved !== null ? saved : 0);

    updateModeButtons();
    updateThemeUI(root.getAttribute('data-theme') || 'paper');
    var fontLabel = document.getElementById('font-level');
    if (fontLabel) fontLabel.textContent = FONT_LABELS[Number(root.getAttribute('data-font')) || 0];
    applyMode(mode);

    if (mode === 'paginate') {
      window.requestAnimationFrame(function () {
        reflowPaginate(initialRatio, true);
        saveProgress();
      });
    } else {
      setScrollTop(0);
      window.requestAnimationFrame(function () {
        setScrollRatio(initialRatio);
        saveProgress();
      });
    }

    /* prefetch TOC json */
    ensureToc();
  }
})();
