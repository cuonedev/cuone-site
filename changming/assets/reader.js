(function () {
  'use strict';

  var root = document.documentElement;
  var body = document.body;
  var THEME_KEY = 'changming.theme';
  var FONT_KEY = 'changming.font';
  var LAST_KEY = 'changming.last';

  function safeGet(key) {
    try { return window.localStorage.getItem(key); } catch (e) { return null; }
  }

  function safeSet(key, value) {
    try { window.localStorage.setItem(key, value); } catch (e) { /* private mode */ }
  }

  function applyTheme(value) {
    if (value === 'dark' || value === 'light') {
      root.setAttribute('data-theme', value);
    } else {
      root.removeAttribute('data-theme');
    }
    var btn = document.querySelector('[data-action="theme"]');
    if (btn) {
      var current = root.getAttribute('data-theme');
      var prefersDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
      var isDark = current === 'dark' || (!current && prefersDark);
      btn.textContent = isDark ? '晨' : '夜';
      btn.setAttribute('aria-label', isDark ? '切换到浅色' : '切换到深色');
      btn.title = isDark ? '切换到浅色' : '切换到深色';
    }
  }

  function initTheme() {
    applyTheme(safeGet(THEME_KEY));
    var btn = document.querySelector('[data-action="theme"]');
    if (!btn) return;
    btn.addEventListener('click', function () {
      var current = root.getAttribute('data-theme');
      var prefersDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
      var isDark = current === 'dark' || (!current && prefersDark);
      var next = isDark ? 'light' : 'dark';
      safeSet(THEME_KEY, next);
      applyTheme(next);
    });
  }

  function setFont(level) {
    var n = Math.max(0, Math.min(4, Number(level) || 0));
    root.setAttribute('data-font', String(n));
    safeSet(FONT_KEY, String(n));
  }

  function initFont() {
    var stored = safeGet(FONT_KEY);
    setFont(stored === null ? 2 : stored);
    var minus = document.querySelector('[data-action="font-minus"]');
    var plus = document.querySelector('[data-action="font-plus"]');
    if (minus) minus.addEventListener('click', function () {
      setFont(Number(root.getAttribute('data-font') || 2) - 1);
    });
    if (plus) plus.addEventListener('click', function () {
      setFont(Number(root.getAttribute('data-font') || 2) + 1);
    });
  }

  function initLastChapter() {
    var href = body.getAttribute('data-chapter');
    var title = body.getAttribute('data-title');
    if (href && /^chapters\/volume-\d+\/ch-\d+\.html$/.test(href)) {
      safeSet(LAST_KEY, JSON.stringify({ href: href, title: title || '' }));
    }
    var box = document.getElementById('continue-box');
    var link = document.getElementById('continue-link');
    if (!box || !link) return;
    var raw = safeGet(LAST_KEY);
    if (!raw) return;
    try {
      var data = JSON.parse(raw);
      if (data && typeof data.href === 'string' && /^chapters\/volume-\d+\/ch-\d+\.html$/.test(data.href)) {
        link.setAttribute('href', data.href);
        link.textContent = data.title ? '继续阅读 · ' + data.title : '继续阅读';
        box.hidden = false;
      }
    } catch (e) { /* ignore invalid storage */ }
  }

  function initProgress() {
    var bar = document.getElementById('progress-bar');
    if (!bar) return;
    function update() {
      var scrollTop = window.scrollY || document.documentElement.scrollTop;
      var height = document.documentElement.scrollHeight - window.innerHeight;
      var ratio = height > 0 ? Math.min(1, Math.max(0, scrollTop / height)) : 0;
      bar.style.width = (ratio * 100).toFixed(2) + '%';
    }
    var ticking = false;
    function schedule() {
      if (ticking) return;
      ticking = true;
      window.requestAnimationFrame(function () {
        ticking = false;
        update();
      });
    }
    window.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', schedule);
    update();
  }

  function initKeys() {
    var prev = document.getElementById('prev-link');
    var next = document.getElementById('next-link');
    if (!prev && !next) return;
    document.addEventListener('keydown', function (e) {
      if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey) return;
      if (e.target && /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return;
      if (e.key === 'ArrowLeft' && prev && prev.getAttribute('href')) {
        window.location.href = prev.getAttribute('href');
      } else if (e.key === 'ArrowRight' && next && next.getAttribute('href')) {
        window.location.href = next.getAttribute('href');
      }
    });
  }

  function init() {
    initTheme();
    initFont();
    initLastChapter();
    initProgress();
    initKeys();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
