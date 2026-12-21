/**
 * Modern Admin Nav v1.4.0 — Client Controller (Vanilla ES2022, zero jQuery)
 *
 * Key fixes in v1.1.0:
 * - Writes cookie + localStorage + keepalive REST POST on every toggle so dark mode
 *   never resets when navigating rapidly between wp-admin pages or using bfcache.
 * - WP Dark Mode MutationObserver now tracks real transitions (lastWpdmDark) and only
 *   attaches when WP Dark Mode is actually detected, preventing accidental resets to light.
 * - Adds WordPress Media Library picker for custom admin bar logo on the settings page.
 */
(function () {
  'use strict';

  const cfg = window.manConfig || {};
  const bridge = cfg.bridge || {};
  const i18n = cfg.i18n || {};
  const root = document.documentElement;
  const SCROLL_KEY = 'man_sidebar_scroll_y';
  const STORAGE_KEY = 'man_theme_mode';
  const COOKIE_KEY = 'man_theme_mode';

  let syncingFromExternal = false;
  let lastWpdmDark = false;
  let lastUserToggleAt = 0;
  let lastWpdmUserClickAt = 0;
  let livePreviewEnabled = true;
  let toastTimer = null;
  let activeFlyout = null;
  let activeTrigger = null;
  let hideTimer = null;

  function resolveTheme(mode) {
    if (mode === 'system') {
      return window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches
        ? 'dark'
        : 'light';
    }
    return mode === 'dark' ? 'dark' : 'light';
  }

  function hasExplicitStoredMode() {
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY);
      if (saved === 'light' || saved === 'dark' || saved === 'system') return true;
    } catch (_err) {}
    return Boolean(document.cookie.match(/(?:^|; )man_theme_mode=(light|dark|system)/));
  }

  function readStoredMode() {
    const match = document.cookie.match(/(?:^|; )man_theme_mode=(light|dark|system)/);
    if (match) return match[1];
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY);
      if (saved === 'light' || saved === 'dark' || saved === 'system') return saved;
    } catch (_err) {}
    return cfg.initialPref === 'light' || cfg.initialPref === 'dark' || cfg.initialPref === 'system'
      ? cfg.initialPref
      : 'system';
  }

  function writeCookie(mode) {
    const secure = window.location.protocol === 'https:' ? '; Secure' : '';
    document.cookie = COOKIE_KEY + '=' + encodeURIComponent(mode) + '; path=/; max-age=31536000; SameSite=Lax' + secure;
  }

  const DEFAULT_WPDM_ATTRS = ['data-wp-dark-mode-active', 'data-wp-dark-mode', 'data-wp-dark-mode-admin-active'];
  const DEFAULT_WPDM_CLASSES = ['wp-dark-mode-active', 'wp-dark-mode-active-admin', 'wp-dark-mode-admin-active', 'wp-dark-mode-on', 'wp-dark-mode-dark'];
  const DEFAULT_WPDM_KEYS = ['wp_dark_mode_active', 'wp_dark_mode_admin_active', 'wp_dark_mode_backend_active', 'wp-dark-mode-active', 'wpdm_mode', 'wpdm_admin_mode', 'wpDarkMode'];
  const DEFAULT_WPDM_COOKIES = ['wp_dark_mode_active', 'wp_dark_mode_admin_active', 'wpdm_mode', 'wpdm_admin_mode'];

  function getWpdmAttrs() {
    return Array.isArray(bridge.attributes) && bridge.attributes.length ? bridge.attributes : DEFAULT_WPDM_ATTRS;
  }

  function getWpdmClasses() {
    return Array.isArray(bridge.classes) && bridge.classes.length ? bridge.classes : DEFAULT_WPDM_CLASSES;
  }

  function getWpdmStorageKeys() {
    return Array.isArray(bridge.storageKeys) && bridge.storageKeys.length ? bridge.storageKeys : DEFAULT_WPDM_KEYS;
  }

  function getWpdmCookies() {
    return Array.isArray(bridge.cookies) && bridge.cookies.length ? bridge.cookies : DEFAULT_WPDM_COOKIES;
  }

  function getWpdmApi() {
    if (window.WPDarkMode && typeof window.WPDarkMode === 'object') return window.WPDarkMode;
    if (window.wpDarkMode && typeof window.wpDarkMode === 'object') return window.wpDarkMode;
    if (window.WPDarkModeAdmin && typeof window.WPDarkModeAdmin === 'object') return window.WPDarkModeAdmin;
    if (window.wp_dark_mode && typeof window.wp_dark_mode === 'object') return window.wp_dark_mode;
    return null;
  }

  function isTruthyDarkAttr(val) {
    return val === 'true' || val === '' || val === '1' || val === 'dark' || val === 'on';
  }

  function findWpdmToggleElements() {
    const selectors = [
      '#wpadminbar #wp-admin-bar-wp-dark-mode-switch input[type="checkbox"]',
      '#wpadminbar #wp-admin-bar-wp-dark-mode input[type="checkbox"]',
      '#wpadminbar #wp-admin-bar-wp-dark-mode-admin-bar-switch input[type="checkbox"]',
      '#wpadminbar li[id*="wp-dark-mode"] input[type="checkbox"]',
      '.wp-dark-mode-admin-bar-switch input[type="checkbox"]',
      '.wp-dark-mode-switch input[type="checkbox"]',
      '.wp-dark-mode-switcher input[type="checkbox"]',
      '[data-wp-dark-mode-toggle] input[type="checkbox"]',
      '#wpadminbar #wp-admin-bar-wp-dark-mode-switch > a',
      '#wpadminbar #wp-admin-bar-wp-dark-mode > a',
      '#wpadminbar #wp-admin-bar-wp-dark-mode-admin-bar-switch > a',
      '#wpadminbar li[id*="wp-dark-mode"] [role="switch"]',
      '#wpadminbar li[id*="wp-dark-mode"] button',
      '#wpadminbar li[id*="wp-dark-mode"] > a',
      '.wp-dark-mode-admin-bar-switch',
      '.wp-dark-mode-switch',
      '.wp-dark-mode-switcher',
      '.wp-dark-mode-floating-switch',
      '[data-wp-dark-mode-toggle]',
    ];
    const results = [];
    const seen = new Set();
    for (const sel of selectors) {
      let nodes;
      try {
        nodes = document.querySelectorAll(sel);
      } catch (_err) {
        continue;
      }
      nodes.forEach((node) => {
        if (seen.has(node)) return;
        if (node.closest('#wp-admin-bar-man-theme-toggle, .man-adminbar-toggle, .man-conflict-notice, .man-conflict-box, .man-runtime-conflict-notice')) return;
        seen.add(node);
        results.push(node);
      });
    }
    return results;
  }

  function detectWpdmDark() {
    const attrs = getWpdmAttrs();
    const classes = getWpdmClasses();

    for (const attr of attrs) {
      if (isTruthyDarkAttr(root.getAttribute(attr))) return true;
      if (document.body && isTruthyDarkAttr(document.body.getAttribute(attr))) return true;
    }
    for (const cls of classes) {
      if (root.classList.contains(cls) || (document.body && document.body.classList.contains(cls))) {
        return true;
      }
    }
    const api = getWpdmApi();
    if (api) {
      try {
        if (typeof api.isActivated === 'function') return Boolean(api.isActivated());
        if (typeof api.isActive === 'function') return Boolean(api.isActive());
        if (typeof api.isDark === 'function') return Boolean(api.isDark());
        if (typeof api.isDarkMode === 'function') return Boolean(api.isDarkMode());
        if (typeof api.getState === 'function') {
          const st = api.getState();
          if (st === 'dark' || st === true || (st && st.isDark)) return true;
        }
        if (api.is_active === true || api.state === 'dark') return true;
      } catch (_err) {}
    }
    // Check WP Dark Mode's own admin switch UI state if rendered on screen.
    const switches = findWpdmToggleElements();
    for (const sw of switches) {
      if (sw.tagName === 'INPUT' && sw.type === 'checkbox' && sw.checked) return true;
      if (sw.getAttribute('aria-checked') === 'true' || sw.getAttribute('aria-pressed') === 'true') return true;
      if (sw.classList.contains('wp-dark-mode-active') || sw.classList.contains('active') || sw.classList.contains('is-active')) {
        return true;
      }
    }
    return false;
  }

  function hasWpdmBackendPresence() {
    if (bridge.backendActive === true) return true;
    if (detectWpdmDark()) return true;
    if (findWpdmToggleElements().length > 0) return true;
    if (getWpdmApi()) return true;
    return false;
  }

  function syncEditorIframe(resolved) {
    if (!cfg.syncEditor) return;
    const isDark = resolved === 'dark';

    // Gutenberg Block & Site Editor canvas iframe.
    const blockIframe = document.querySelector('iframe[name="editor-canvas"]');
    if (blockIframe && blockIframe.contentDocument) {
      try {
        const doc = blockIframe.contentDocument;
        doc.documentElement.setAttribute('data-man-theme', resolved);
        doc.documentElement.style.colorScheme = resolved;
        let styleEl = doc.getElementById('man-editor-inline-dark');
        if (isDark) {
          if (!styleEl && doc.head) {
            styleEl = doc.createElement('style');
            styleEl.id = 'man-editor-inline-dark';
            doc.head.appendChild(styleEl);
          }
          if (styleEl) {
            const rootCs = window.getComputedStyle(root);
            const bg = (rootCs.getPropertyValue('--man-dark-canvas') || '').trim() || cfg.darkCanvas || '#141517';
            const surface = (rootCs.getPropertyValue('--man-dark-surface') || '').trim() || cfg.darkSurface || '#1c1e22';
            const border = (rootCs.getPropertyValue('--man-dark-border') || '').trim() || cfg.darkBorder || '#2c3036';
            const fg = (rootCs.getPropertyValue('--man-dark-text') || '').trim() || cfg.darkText || '#eceef2';
            const muted = (rootCs.getPropertyValue('--man-dark-text-muted') || '').trim() || cfg.darkTextMuted || '#9ea6b2';
            const accent = (rootCs.getPropertyValue('--man-accent') || '').trim() || cfg.accentColor || '#4f6ef7';
            const link = (rootCs.getPropertyValue('--man-dark-link') || '').trim() || cfg.darkLink || '#8ab4f8';
            const css =
              'html,body,body.editor-styles-wrapper{background:' + bg + ' !important;color:' + fg + ' !important;filter:none !important;}' +
              '.wp-block-post-title,.editor-post-title__input,p,h1,h2,h3,h4,li{color:' + fg + ' !important;}' +
              'a{color:' + link + ' !important;}' +
              '.block-editor-default-block-appender__content,[data-rich-text-placeholder]::before,.block-editor-rich-text__editable[data-is-placeholder-visible="true"]::before,.wp-block-post-title::before,.editor-post-title__input::placeholder{color:' + muted + ' !important;opacity:0.9 !important;}' +
              '.components-placeholder,.block-library-classic__placeholder,.block-library-classic__toolbar,.wp-block-freeform,.block-editor-warning,.block-editor-media-placeholder,.wp-block-embed__placeholder,.wp-block-missing{background:' + surface + ' !important;background-color:' + surface + ' !important;color:' + fg + ' !important;border:1px solid ' + border + ' !important;border-radius:8px !important;box-shadow:none !important;filter:none !important;}' +
              '.components-placeholder__label,.components-placeholder__label>*,.block-editor-warning__message{color:' + fg + ' !important;}' +
              '.components-placeholder__label svg,.components-placeholder__label .dashicon{color:' + muted + ' !important;}' +
              '.components-placeholder__instructions,.components-placeholder__learn-more,.block-editor-warning__contents{color:' + muted + ' !important;}' +
              '.components-placeholder__fieldset,.components-placeholder__fieldset>div{background:transparent !important;color:' + fg + ' !important;}' +
              '.components-placeholder .components-button:not(.is-primary){background:transparent !important;color:' + fg + ' !important;border:1px solid ' + border + ' !important;box-shadow:none !important;}' +
              '.components-placeholder .components-button.is-primary{background:' + accent + ' !important;color:#ffffff !important;border:1px solid transparent !important;border-radius:6px !important;box-shadow:none !important;}' +
              '.block-editor-block-toolbar,.components-toolbar,.components-toolbar-group{background:' + surface + ' !important;color:' + fg + ' !important;border-color:' + border + ' !important;box-shadow:none !important;}' +
              '.block-editor-block-toolbar .components-button,.components-toolbar .components-button,.components-toolbar-group .components-button{background:transparent !important;color:' + fg + ' !important;box-shadow:none !important;}' +
              '.block-editor-block-list__block:focus,.is-selected{outline-color:' + link + ' !important;box-shadow:none !important;}';
            if (styleEl.textContent !== css) styleEl.textContent = css;
          }
        } else if (styleEl) {
          styleEl.remove();
        }
      } catch (_err) {}
    }

    // Classic Editor & Modern Classic Editor (wp-moderneditor / TinyMCE) iframe(s).
    document.querySelectorAll('.mce-edit-area iframe, iframe#content_ifr').forEach((mceFrame) => {
      try {
        const doc = mceFrame.contentDocument;
        if (!doc || !doc.body) return;
        doc.documentElement.style.colorScheme = resolved;
        if (isDark) {
          doc.body.style.backgroundColor = cfg.darkSurface || '#1c1e22';
          doc.body.style.color = cfg.darkText || '#eceef2';
        } else {
          doc.body.style.backgroundColor = '';
          doc.body.style.color = '';
        }
      } catch (_err) {}
    });
  }

  function updateToggleUI(mode, resolved) {
    const link = document.querySelector('#wp-admin-bar-man-theme-toggle > a');
    if (!link) return;
    link.setAttribute('aria-pressed', String(resolved === 'dark'));
    link.setAttribute('aria-label', i18n.cycleThemeLabel || 'Cycle theme mode');
    const label = link.querySelector('.man-toggle-label');
    if (label) {
      if (mode === 'system') {
        label.textContent = i18n.systemModeLabel || 'System Mode';
      } else if (mode === 'dark') {
        label.textContent = i18n.darkModeLabel || 'Dark Mode';
      } else {
        label.textContent = i18n.lightModeLabel || 'Light Mode';
      }
    }
  }

  function persistPreference(mode) {
    writeCookie(mode);
    try {
      window.localStorage.setItem(STORAGE_KEY, mode);
    } catch (_err) {}

    if (!cfg.restUrl || !cfg.nonce || typeof window.fetch !== 'function') return;
    window.fetch(cfg.restUrl, {
      method: 'POST',
      credentials: 'same-origin',
      keepalive: true,
      headers: {
        'Content-Type': 'application/json',
        'X-WP-Nonce': cfg.nonce,
      },
      body: JSON.stringify({ theme: mode }),
    }).catch(() => {});
  }

  function tryWpdmApiSwitch(isDark) {
    const api = getWpdmApi();
    if (!api) return false;
    let called = false;
    try {
      if (isDark) {
        if (typeof api.enable === 'function') { api.enable(); called = true; }
        else if (typeof api.turnOn === 'function') { api.turnOn(); called = true; }
        else if (typeof api.activate === 'function') { api.activate(); called = true; }
        else if (typeof api.setMode === 'function') { api.setMode('dark'); called = true; }
        else if (typeof api.setTheme === 'function') { api.setTheme('dark'); called = true; }
        else if (typeof api.switch === 'function') { api.switch('dark'); called = true; }
        else if (typeof api.toggle === 'function' && !detectWpdmDark()) { api.toggle(); called = true; }
      } else {
        if (typeof api.disable === 'function') { api.disable(); called = true; }
        else if (typeof api.turnOff === 'function') { api.turnOff(); called = true; }
        else if (typeof api.deactivate === 'function') { api.deactivate(); called = true; }
        else if (typeof api.setMode === 'function') { api.setMode('light'); called = true; }
        else if (typeof api.setTheme === 'function') { api.setTheme('light'); called = true; }
        else if (typeof api.switch === 'function') { api.switch('light'); called = true; }
        else if (typeof api.toggle === 'function' && detectWpdmDark()) { api.toggle(); called = true; }
      }
    } catch (_err) {}
    return called;
  }

  function clickWpdmToggleIfNeeded(isDark) {
    if (detectWpdmDark() === isDark) return false;
    const targets = findWpdmToggleElements();
    if (!targets.length) return false;
    // Prefer a real checkbox input first; otherwise click the first matching admin bar / switch control.
    const checkbox = targets.find((el) => el.tagName === 'INPUT' && el.type === 'checkbox');
    const target = checkbox || targets[0];
    try {
      if (checkbox) {
        if (checkbox.checked !== isDark) {
          checkbox.click();
          if (checkbox.checked !== isDark) {
            checkbox.checked = isDark;
            checkbox.dispatchEvent(new Event('input', { bubbles: true }));
            checkbox.dispatchEvent(new Event('change', { bubbles: true }));
          }
          return true;
        }
      } else if (typeof target.click === 'function') {
        target.click();
        return true;
      }
    } catch (_err) {}
    return false;
  }

  function dispatchWpdmEvents(isDark, resolved) {
    const detail = { isActive: isDark, isDark, active: isDark, mode: resolved, source: 'modern-admin-nav' };
    const names = ['wp_dark_mode', 'wpDarkModeToggled', isDark ? 'wp_dark_mode_enabled' : 'wp_dark_mode_disabled'];
    for (const evtName of names) {
      try {
        document.dispatchEvent(new CustomEvent(evtName, { detail, bubbles: true }));
      } catch (_err) {}
      try {
        window.dispatchEvent(new CustomEvent(evtName, { detail }));
      } catch (_err) {}
    }
  }

  function syncWpdmDomAndStorage(resolved) {
    const isDark = resolved === 'dark';
    const attrs = getWpdmAttrs();
    const classes = getWpdmClasses();
    const keys = getWpdmStorageKeys();
    const cookies = getWpdmCookies();

    for (const cls of classes) {
      root.classList.toggle(cls, isDark);
      if (document.body) {
        document.body.classList.toggle(cls, isDark);
      }
    }
    for (const attr of attrs) {
      if (isDark) {
        if (attr === 'data-wp-dark-mode-active' || attr === 'data-wp-dark-mode') {
          root.setAttribute(attr, 'true');
        }
      } else {
        const cur = root.getAttribute(attr);
        if (cur !== null && cur !== 'false' && cur !== '0' && cur !== 'light') {
          root.setAttribute(attr, 'false');
        }
        if (document.body) {
          const bCur = document.body.getAttribute(attr);
          if (bCur !== null && bCur !== 'false' && bCur !== '0' && bCur !== 'light') {
            document.body.setAttribute(attr, 'false');
          }
        }
      }
    }

    try {
      for (const k of keys) {
        if (k === 'wpDarkMode') {
          window.localStorage.setItem(k, isDark ? 'true' : 'false');
        } else if (k.includes('mode') && !k.includes('active')) {
          window.localStorage.setItem(k, isDark ? 'dark' : 'light');
        } else {
          window.localStorage.setItem(k, isDark ? '1' : '0');
        }
      }
      // Also clear any extra WP Dark Mode v4/v5 keys when switching to Light Mode so reload never restores dark mode.
      if (!isDark) {
        const toReset = [];
        for (let i = 0; i < window.localStorage.length; i += 1) {
          const lsKey = window.localStorage.key(i);
          if (lsKey && /^wp[-_]?dark[-_]?mode.*(active|mode|enabled|admin|backend)/i.test(lsKey)) {
            toReset.push(lsKey);
          }
        }
        for (const lsKey of toReset) {
          const curVal = window.localStorage.getItem(lsKey);
          if (curVal === 'dark') window.localStorage.setItem(lsKey, 'light');
          else if (curVal === 'true') window.localStorage.setItem(lsKey, 'false');
          else if (curVal === 'on') window.localStorage.setItem(lsKey, 'off');
          else if (curVal === '1') window.localStorage.setItem(lsKey, '0');
        }
      }
    } catch (_err) {}

    const secure = window.location.protocol === 'https:' ? '; Secure' : '';
    for (const cName of cookies) {
      const cVal = cName.includes('mode') && !cName.includes('active') ? (isDark ? 'dark' : 'light') : (isDark ? '1' : '0');
      document.cookie = cName + '=' + cVal + '; path=/; max-age=31536000; SameSite=Lax' + secure;
    }

    // Keep WP Dark Mode switch checkbox/visual indicators in sync.
    findWpdmToggleElements().forEach((el) => {
      if (el.tagName === 'INPUT' && el.type === 'checkbox') {
        if (el.checked !== isDark) el.checked = isDark;
      } else {
        el.classList.toggle('active', isDark);
        el.classList.toggle('is-active', isDark);
        el.classList.toggle('wp-dark-mode-active', isDark);
        if (el.hasAttribute('aria-pressed')) el.setAttribute('aria-pressed', String(isDark));
        if (el.hasAttribute('aria-checked')) el.setAttribute('aria-checked', String(isDark));
      }
    });

    dispatchWpdmEvents(isDark, resolved);
  }

  function syncWpdmState(resolved, _force = false) {
    if (!bridge.syncEnabled || syncingFromExternal) return;
    const isDark = resolved === 'dark';
    const wpdmPresent = hasWpdmBackendPresence();
    // Never write WP Dark Mode classes/cookies/localStorage when WP Dark Mode is frontend-only.
    if (!wpdmPresent) return;

    syncingFromExternal = true;
    try {
      tryWpdmApiSwitch(isDark);
      if (detectWpdmDark() !== isDark) {
        clickWpdmToggleIfNeeded(isDark);
      }
      syncWpdmDomAndStorage(resolved);
      lastWpdmDark = isDark;
    } catch (_err) {
    } finally {
      window.setTimeout(() => { syncingFromExternal = false; }, 450);
    }
  }

  function applyTheme(mode, opts = {}) {
    const validMode = mode === 'light' || mode === 'dark' || mode === 'system' ? mode : 'system';
    const resolved = resolveTheme(validMode);
    root.setAttribute('data-man-mode', validMode);
    root.setAttribute('data-man-theme', resolved);
    root.style.colorScheme = resolved;
    if (document.body) {
      document.body.classList.toggle('man-theme-dark', resolved === 'dark');
      document.body.classList.toggle('man-theme-light', resolved === 'light');
    }
    updateToggleUI(validMode, resolved);
    syncEditorIframe(resolved);

    if (opts.persist) {
      persistPreference(mode);
    }

    if (opts.notifyWpdm && bridge.syncEnabled && !syncingFromExternal) {
      syncWpdmState(resolved, Boolean(opts.forceWpdmSync));
    }
  }

  function initThemeSync() {
    lastWpdmDark = detectWpdmDark();
    const storedMode = readStoredMode();
    const explicit = hasExplicitStoredMode();

    // Keep localStorage synchronized with the winning cookie value so stale values never linger.
    const cookieMatch = document.cookie.match(/(?:^|; )man_theme_mode=(light|dark|system)/);
    if (cookieMatch) {
      try {
        if (window.localStorage.getItem(STORAGE_KEY) !== cookieMatch[1]) {
          window.localStorage.setItem(STORAGE_KEY, cookieMatch[1]);
        }
      } catch (_err) {}
    }

    const initialMode = explicit || storedMode === 'system' ? storedMode : (lastWpdmDark ? 'dark' : storedMode);
    const initialResolved = resolveTheme(initialMode);
    const wpdmBackendActive = hasWpdmBackendPresence();
    const needsWpdmAlign = bridge.syncEnabled && wpdmBackendActive && (lastWpdmDark !== (initialResolved === 'dark'));

    // Never let WP Dark Mode's saved dark state leave half the screen dark when the user selected Light Mode.
    applyTheme(initialMode, { persist: false, notifyWpdm: needsWpdmAlign, forceWpdmSync: needsWpdmAlign && initialResolved === 'light' });

    const bootStartedAt = Date.now();
    if (needsWpdmAlign && !getWpdmApi()) {
      let attempts = 0;
      const timer = window.setInterval(() => {
        attempts += 1;
        if (getWpdmApi() || findWpdmToggleElements().length > 0) {
          window.clearInterval(timer);
          const resolvedNow = resolveTheme(readStoredMode());
          syncWpdmState(resolvedNow, resolvedNow === 'light');
        } else if (attempts >= 20) {
          window.clearInterval(timer);
        }
      }, 200);
    }

    const toggle = document.querySelector('#wp-admin-bar-man-theme-toggle > a');
    if (toggle) {
      toggle.addEventListener('click', (event) => {
        event.preventDefault();
        lastUserToggleAt = Date.now();
        const cur = root.getAttribute('data-man-mode') || readStoredMode();
        const next = cur === 'system' ? 'light' : cur === 'light' ? 'dark' : 'system';
        applyTheme(next, { persist: true, notifyWpdm: true, forceWpdmSync: true });
      });
    }

    // Re-apply on bfcache restore (Back/Forward buttons).
    window.addEventListener('pageshow', () => {
      const stored = readStoredMode();
      const mode = hasExplicitStoredMode() || stored === 'system' ? stored : (detectWpdmDark() ? 'dark' : stored);
      applyTheme(mode, { persist: false, notifyWpdm: false });
    });

    // Cross-tab sync (both Modern Admin Nav and WP Dark Mode keys).
    window.addEventListener('storage', (event) => {
      if (event.key === STORAGE_KEY && (event.newValue === 'light' || event.newValue === 'dark' || event.newValue === 'system')) {
        applyTheme(event.newValue, { persist: false, notifyWpdm: false });
      }
      if (bridge.syncEnabled && hasWpdmBackendPresence() && getWpdmStorageKeys().includes(event.key)) {
        if (syncingFromExternal || Date.now() - lastUserToggleAt < 1000) return;
        const wpdmNow =
          event.newValue === '1' || event.newValue === 'true' || event.newValue === 'dark'
            ? true
            : event.newValue === '0' || event.newValue === 'false' || event.newValue === 'light'
              ? false
              : detectWpdmDark();
        if (wpdmNow !== lastWpdmDark) {
          lastWpdmDark = wpdmNow;
          applyTheme(wpdmNow ? 'dark' : 'light', { persist: false, notifyWpdm: false });
        }
      }
    });

    // True bidirectional sync with WP Dark Mode (only attaches when WP Dark Mode backend is active or detected at runtime).
    if (bridge.syncEnabled && (bridge.pluginDetected || hasWpdmBackendPresence())) {
      document.addEventListener('click', (event) => {
        if (syncingFromExternal) return;
        const target = event.target && event.target.closest
          ? event.target.closest(
              '[data-wp-dark-mode-toggle], .wp-dark-mode-switch, .wp-dark-mode-switch-styled, .wp-dark-mode-floating-switch, .wp-dark-mode-admin-bar-switch, .wp-dark-mode-switcher, #wp-admin-bar-wp-dark-mode, #wp-admin-bar-wp-dark-mode-switch, [id*="wp-dark-mode"], [class*="wp-dark-mode-switch"], .wpdm-toggle, .dark-mode-switch, .darkmode-toggle'
            )
          : null;
        if (target && !target.closest('#wp-admin-bar-man-theme-toggle, .man-adminbar-toggle')) {
          lastWpdmUserClickAt = Date.now();
        }
      }, true);

      const handleWpdmTransition = (event) => {
        if (syncingFromExternal || Date.now() - lastUserToggleAt < 1000) return;
        if (event && event.detail && event.detail.source === 'modern-admin-nav') return;

        let nowDark = detectWpdmDark();
        if (event && event.type === 'wp_dark_mode_enabled') nowDark = true;
        else if (event && event.type === 'wp_dark_mode_disabled') nowDark = false;
        else if (event && event.detail) {
          if (typeof event.detail.isDark === 'boolean') nowDark = event.detail.isDark;
          else if (typeof event.detail.isActive === 'boolean') nowDark = event.detail.isActive;
          else if (typeof event.detail.active === 'boolean') nowDark = event.detail.active;
        }

        if (nowDark === lastWpdmDark) return;

        const userClickedWpdm = (Date.now() - lastWpdmUserClickAt) < 2500;
        const isBootWindow = (Date.now() - bootStartedAt) < 1500;
        const currentMode = readStoredMode();
        const currentResolved = resolveTheme(currentMode);

        // Guard during the initial boot window when the user has not interacted with WPDM.
        if (isBootWindow && !userClickedWpdm && hasExplicitStoredMode()) {
          const expectedDark = currentResolved === 'dark';
          if (nowDark !== expectedDark) {
            syncWpdmState(expectedDark ? 'dark' : 'light', true);
            return;
          }
        }

        lastWpdmDark = nowDark;
        syncingFromExternal = true;
        try {
          applyTheme(nowDark ? 'dark' : 'light', { persist: true, notifyWpdm: false });
        } finally {
          window.setTimeout(() => { syncingFromExternal = false; }, 250);
        }
      };

      const events = Array.isArray(bridge.events)
        ? bridge.events
        : ['wp_dark_mode', 'wpDarkModeToggled', 'wp_dark_mode_enabled', 'wp_dark_mode_disabled'];
      for (const evtName of events) {
        document.addEventListener(evtName, handleWpdmTransition);
        window.addEventListener(evtName, handleWpdmTransition);
      }

      const observer = new MutationObserver(() => handleWpdmTransition(null));
      const obsFilter = Array.from(new Set(['class'].concat(getWpdmAttrs())));
      observer.observe(root, { attributes: true, attributeFilter: obsFilter });
      if (document.body) {
        observer.observe(document.body, { attributes: true, attributeFilter: obsFilter });
      }
    }

    if (window.matchMedia) {
      window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => {
        if (readStoredMode() === 'system') {
          applyTheme('system', { persist: false, notifyWpdm: true });
        }
      });
    }

    if (cfg.syncEditor && document.body) {
      const currentResolved = () => {
        const attr = root.getAttribute('data-man-theme');
        if (attr === 'dark' || attr === 'light') return attr;
        return resolveTheme(readStoredMode());
      };

      const bindIframes = () => {
        document.querySelectorAll('iframe[name="editor-canvas"], .mce-edit-area iframe, iframe#content_ifr').forEach((iframe) => {
          const resolved = currentResolved();
          if (!iframe.dataset.manBound) {
            iframe.dataset.manBound = '1';
            iframe.addEventListener('load', () => {
              syncEditorIframe(currentResolved());
            });
          }
          syncEditorIframe(resolved);
        });
      };
      bindIframes();
      const editorWatch = new MutationObserver(bindIframes);
      editorWatch.observe(document.body, { childList: true, subtree: true });
      const attrWatch = new MutationObserver(() => syncEditorIframe(currentResolved()));
      attrWatch.observe(root, { attributes: true, attributeFilter: ['data-man-theme', 'data-man-mode'] });
    }
  }

  function normalizeHex(raw) {
    if (typeof raw !== 'string') return '';
    let value = raw.trim().toLowerCase();
    if (!value) return '';
    if (!value.startsWith('#')) value = '#' + value;
    if (/^#[0-9a-f]{3}$/.test(value)) {
      value = '#' + value[1] + value[1] + value[2] + value[2] + value[3] + value[3];
    }
    return /^#[0-9a-f]{6}$/.test(value) ? value : '';
  }

  function darkenHex(hex, amount = 0.14) {
    const clean = (normalizeHex(hex) || '#4f6ef7').slice(1);
    const scale = Math.max(0, Math.min(1, 1 - amount));
    const r = Math.max(0, Math.min(255, Math.round(parseInt(clean.slice(0, 2), 16) * scale)));
    const g = Math.max(0, Math.min(255, Math.round(parseInt(clean.slice(2, 4), 16) * scale)));
    const b = Math.max(0, Math.min(255, Math.round(parseInt(clean.slice(4, 6), 16) * scale)));
    return '#' + [r, g, b].map((n) => n.toString(16).padStart(2, '0')).join('');
  }

  function getContrastForeground(hex) {
    const clean = (normalizeHex(hex) || '#4f6ef7').slice(1);
    const lin = (c) => (c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
    const r = parseInt(clean.slice(0, 2), 16) / 255;
    const g = parseInt(clean.slice(2, 4), 16) / 255;
    const b = parseInt(clean.slice(4, 6), 16) / 255;
    const lum = (0.2126 * lin(r)) + (0.7152 * lin(g)) + (0.0722 * lin(b));
    const vsWhite = 1.05 / (lum + 0.05);
    const vsSlate = (lum + 0.05) / 0.0588;
    return vsWhite >= vsSlate ? '#ffffff' : '#0f172a';
  }

  function getDensityVerticalPadding(density) {
    if (density === 'compact') return '5px';
    if (density === 'comfortable') return '10px';
    return '7px';
  }

  function showLiveToast(message) {
    const toast = document.getElementById('man-live-toast');
    if (!toast || !message) return;
    toast.textContent = message;
    toast.hidden = false;
    toast.classList.add('is-visible');
    if (toastTimer) window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => {
      toast.classList.remove('is-visible');
      window.setTimeout(() => {
        if (!toast.classList.contains('is-visible')) toast.hidden = true;
      }, 200);
    }, 2200);
  }

  function syncGutenbergWButton(opts) {
    const useLogo = Boolean(opts ? opts.enabled : cfg.customLogoActive);
    const logoUrl = opts ? (opts.url || '') : (cfg.customLogoUrl || '');
    const logoAlt = opts ? (opts.alt || cfg.siteName || 'Logo') : (cfg.customLogoAlt || cfg.siteName || 'Logo');
    const logoFrame = opts ? (opts.frame || 'none') : (cfg.customLogoFrame || 'none');
    const valid = useLogo && new RegExp('^https?://', 'i').test(logoUrl);

    const targets = document.querySelectorAll(
      'a.edit-post-fullscreen-mode-close, button.edit-post-fullscreen-mode-close, .editor-fullscreen-mode-close, .edit-site-layout__view-mode-toggle'
    );
    targets.forEach((btn) => {
      const existingImg = btn.querySelector('.man-gutenberg-custom-logo');
      if (!valid) {
        if (existingImg) existingImg.remove();
        btn.classList.remove('man-w-btn-replaced');
        return;
      }
      btn.classList.add('man-w-btn-replaced');
      if (existingImg) {
        existingImg.src = logoUrl;
        existingImg.alt = logoAlt;
        existingImg.className = 'man-gutenberg-custom-logo man-logo-frame-' + logoFrame;
      } else {
        const img = document.createElement('img');
        img.src = logoUrl;
        img.alt = logoAlt;
        img.draggable = false;
        img.decoding = 'async';
        img.className = 'man-gutenberg-custom-logo man-logo-frame-' + logoFrame;
        btn.appendChild(img);
      }
    });
  }

  function initGutenbergLogoWatcher() {
    if (!document.body) return;
    syncGutenbergWButton();
    if (!cfg.customLogoActive && !cfg.isSettingsPage) return;
    const watch = new MutationObserver(() => {
      if (document.querySelector('a.edit-post-fullscreen-mode-close:not(.man-w-btn-replaced), button.edit-post-fullscreen-mode-close:not(.man-w-btn-replaced), .editor-fullscreen-mode-close:not(.man-w-btn-replaced), .edit-site-layout__view-mode-toggle:not(.man-w-btn-replaced)')) {
        syncGutenbergWButton();
      }
    });
    watch.observe(document.body, { childList: true, subtree: true });
  }

  function applyAdminBarLogoVisual(opts) {
    const rootList = document.getElementById('wp-admin-bar-root-default');
    const secondaryList = document.getElementById('wp-admin-bar-top-secondary');
    const wpLogoNode = document.getElementById('wp-admin-bar-wp-logo');
    const siteNameNode = document.getElementById('wp-admin-bar-site-name');
    const existingNode = document.getElementById('wp-admin-bar-man-custom-logo');

    const url = (opts.url || '').trim();
    const isValidUrl = new RegExp('^https?://', 'i').test(url);
    const enabled = Boolean(opts.enabled) && isValidUrl;
    const position = opts.position === 'top-right' ? 'top-right' : 'top-left';
    const frame = opts.frame || 'none';
    const alt = (opts.alt || '').trim() || cfg.siteName || 'Logo';
    const rawLink = (opts.link || '').trim();
    const href = new RegExp('^https?://', 'i').test(rawLink) ? rawLink : (cfg.adminUrl || '#');
    const px = Math.max(16, Math.min(42, parseInt(opts.height, 10) || 22));

    root.style.setProperty('--man-logo-height', px + 'px');
    root.style.setProperty('--man-adminbar-h', (enabled && px > 22 ? Math.max(32, px + 12) : 32) + 'px');

    if (document.body) {
      document.body.classList.toggle('man-has-custom-logo', enabled);
      document.body.classList.toggle('man-custom-logo-left', enabled && position === 'top-left');
    }

    if (!enabled) {
      if (existingNode) existingNode.remove();
      wpLogoNode?.classList.remove('man-logo-hidden-native');
      siteNameNode?.classList.remove('man-logo-hidden-native');
      syncGutenbergWButton({ enabled: false, url: '', alt, frame });
      return;
    }

    let node = existingNode;
    if (!node) {
      node = document.createElement('li');
      node.id = 'wp-admin-bar-man-custom-logo';
      const anchor = document.createElement('a');
      anchor.className = 'ab-item';
      const img = document.createElement('img');
      img.decoding = 'async';
      anchor.appendChild(img);
      node.appendChild(anchor);
    }

    node.className = 'man-custom-logo-node man-preserve-color ' + (position === 'top-left' ? 'man-logo-left' : 'man-logo-right');
    const anchor = node.querySelector('a.ab-item');
    const img = node.querySelector('img');
    if (anchor) {
      anchor.href = href;
      anchor.title = alt;
    }
    if (img) {
      img.src = url;
      img.alt = alt;
      img.draggable = false;
      img.className = 'man-custom-logo-img man-logo-frame-' + frame;
    }

    // Always hide the native WordPress "W" logo whenever a custom logo is active.
    wpLogoNode?.classList.add('man-logo-hidden-native');

    if (position === 'top-left' && rootList) {
      siteNameNode?.classList.add('man-logo-hidden-native');
      if (node.parentElement !== rootList) rootList.prepend(node);
    } else if (secondaryList) {
      siteNameNode?.classList.remove('man-logo-hidden-native');
      if (node.parentElement !== secondaryList) secondaryList.appendChild(node);
    }

    syncGutenbergWButton({ enabled: true, url, alt, frame });
  }

  function updateLogoThumbnail() {
    const urlEl = document.getElementById('man-custom-logo-url');
    const wrap = document.getElementById('man-logo-thumb-wrap');
    const img = document.getElementById('man-logo-thumb-img');
    if (!urlEl || !wrap || !img) return;
    const url = urlEl.value.trim();
    const isValid = new RegExp('^https?://', 'i').test(url);
    if (isValid) {
      img.src = url;
      wrap.hidden = false;
    } else {
      img.removeAttribute('src');
      wrap.hidden = true;
    }
  }

  function readSettingsFormValues(form) {
    const out = {};
    if (!form) return out;
    form.querySelectorAll('[data-field]').forEach((el) => {
      const key = el.getAttribute('data-field');
      if (!key) return;
      if (el.type === 'checkbox') {
        out[key] = Boolean(el.checked);
      } else {
        out[key] = el.value;
      }
    });
    return out;
  }

  function applySettingsVisual(values, isLivePreview) {
    if (!values || !document.body) return;

    const width = Math.max(200, Math.min(320, parseInt(values.sidebar_width, 10) || 236));
    const fontSize = Math.max(12, Math.min(18, parseInt(values.menu_font_size, 10) || 14));
    const density = values.menu_density || 'standard';
    const scrollbar = values.scrollbar_style || 'thin';
    const accent = normalizeHex(values.accent_color) || '#4f6ef7';

    root.style.setProperty('--man-sidebar-width', width + 'px');
    root.style.setProperty('--man-menu-font-size', fontSize + 'px');
    root.style.setProperty('--man-density-py', getDensityVerticalPadding(density));
    root.style.setProperty('--man-accent', accent);
    root.style.setProperty('--man-accent-hover', darkenHex(accent, 0.14));
    root.style.setProperty('--man-accent-contrast', getContrastForeground(accent));

    const colorVarMap = {
      dark_canvas: '--man-dark-canvas',
      dark_surface: '--man-dark-surface',
      dark_surface_subtle: '--man-dark-surface-subtle',
      dark_sidebar: '--man-dark-sidebar',
      dark_menu_active_bg: '--man-dark-menu-active-bg',
      dark_submenu_bg: '--man-dark-submenu-bg',
      dark_border: '--man-dark-border',
      dark_text: '--man-dark-text',
      dark_text_muted: '--man-dark-text-muted',
      dark_link: '--man-dark-link',
      light_canvas: '--man-light-canvas',
      light_surface: '--man-light-surface',
      light_surface_subtle: '--man-light-surface-subtle',
      light_sidebar: '--man-light-sidebar',
      light_menu_active_bg: '--man-light-menu-active-bg',
      light_submenu_bg: '--man-light-submenu-bg',
      light_border: '--man-light-border',
      light_text: '--man-light-text',
      light_text_muted: '--man-light-text-muted',
      light_link: '--man-light-link',
    };
    Object.entries(colorVarMap).forEach(([field, cssVar]) => {
      const hex = normalizeHex(values[field]);
      if (hex) root.style.setProperty(cssVar, hex);
    });

    document.body.classList.remove('man-density-compact', 'man-density-standard', 'man-density-comfortable');
    document.body.classList.add('man-density-' + density);

    document.body.classList.remove('man-scrollbar-thin', 'man-scrollbar-auto', 'man-scrollbar-hidden');
    document.body.classList.add('man-scrollbar-' + scrollbar);

    document.body.classList.toggle('man-expand-active-submenu', Boolean(values.expand_active_submenu));
    document.body.classList.toggle('man-has-search', Boolean(values.enable_sidebar_search));

    const searchWrap = document.querySelector('.man-sidebar-search-wrap');
    if (searchWrap) {
      searchWrap.style.display = values.enable_sidebar_search ? '' : 'none';
    }
    const adminBarToggle = document.getElementById('wp-admin-bar-man-theme-toggle');
    if (adminBarToggle) {
      adminBarToggle.style.display = values.enable_admin_bar_toggle ? '' : 'none';
    }
    const footerInfo = document.querySelector('.man-footer-info');
    if (footerInfo) {
      footerInfo.style.display = values.show_footer_info ? '' : 'none';
    }

    if (isLivePreview && values.default_theme) {
      applyTheme(values.default_theme, { persist: false, notifyWpdm: false });
    } else {
      applyTheme(readStoredMode(), { persist: false, notifyWpdm: false });
    }

    applyAdminBarLogoVisual({
      enabled: Boolean(values.custom_logo_enabled),
      url: values.custom_logo_url || '',
      position: values.custom_logo_position || 'top-left',
      frame: values.custom_logo_frame || 'none',
      alt: values.custom_logo_alt || '',
      link: values.custom_logo_link || '',
      height: values.custom_logo_height || 22,
    });
  }

  function syncLiveAdminBarLogo() {
    const enabledEl = document.getElementById('man-custom-logo-enabled');
    const urlEl = document.getElementById('man-custom-logo-url');
    if (!enabledEl || !urlEl) return;
    updateLogoThumbnail();
    if (!livePreviewEnabled) return;

    const posEl = document.getElementById('man-custom-logo-position');
    const frameEl = document.getElementById('man-custom-logo-frame');
    const altEl = document.getElementById('man-custom-logo-alt');
    const linkEl = document.getElementById('man-custom-logo-link');
    const heightEl = document.getElementById('man-custom-logo-height');

    applyAdminBarLogoVisual({
      enabled: Boolean(enabledEl.checked),
      url: urlEl.value.trim(),
      position: posEl ? posEl.value : 'top-left',
      frame: frameEl ? frameEl.value : 'none',
      alt: altEl ? altEl.value.trim() : '',
      link: linkEl ? linkEl.value.trim() : '',
      height: heightEl ? heightEl.value : 22,
    });
  }

  function updateFieldResetStates(form) {
    if (!form) return;
    form.querySelectorAll('.man-field-reset-btn[data-reset-field]').forEach((btn) => {
      const field = btn.getAttribute('data-reset-field');
      const def = btn.getAttribute('data-default') ?? '';
      const input = field ? form.querySelector('[data-field="' + field + '"]') : null;
      if (!input) return;
      let isDefault = false;
      if (input.type === 'checkbox') {
        isDefault = (input.checked ? '1' : '0') === def;
      } else if (input.type === 'color') {
        isDefault = input.value.toLowerCase() === def.toLowerCase();
      } else {
        isDefault = String(input.value) === String(def);
      }
      btn.classList.toggle('is-default', isDefault);
    });
  }

  function updateActivePresetCard(form) {
    if (!form || !cfg.presets) return;
    const values = readSettingsFormValues(form);
    form.querySelectorAll('.man-preset-card[data-preset-id]').forEach((card) => {
      const id = card.getAttribute('data-preset-id');
      const preset = id ? cfg.presets[id] : null;
      if (!preset || !preset.colors) return;
      const matches = Object.entries(preset.colors).every(
        ([key, val]) => String(values[key] || '').toLowerCase() === String(val).toLowerCase()
      );
      card.classList.toggle('is-active', matches);
      card.setAttribute('aria-pressed', String(matches));
    });
  }

  function syncPreviewToggleButtons() {
    document.querySelectorAll('.man-preview-toggle-btn').forEach((btn) => {
      btn.classList.toggle('is-active', livePreviewEnabled);
      btn.setAttribute('aria-pressed', String(livePreviewEnabled));
      const label = btn.querySelector('.man-preview-toggle-label');
      if (label) {
        label.textContent = livePreviewEnabled
          ? (i18n.previewOn || 'Live preview ON')
          : (i18n.previewOff || 'Live preview OFF');
      }
    });
  }

  function refreshSettingsVisualState(form) {
    updateFieldResetStates(form);
    updateActivePresetCard(form);
    updateLogoThumbnail();
    if (livePreviewEnabled) {
      applySettingsVisual(readSettingsFormValues(form), true);
    } else if (cfg.savedSettings) {
      applySettingsVisual(cfg.savedSettings, false);
    }
  }

  function initUnsavedChangesGuard() {
    const form = document.querySelector('.man-settings-form');
    const saveBar = document.getElementById('man-floating-save-bar');
    if (!form || !saveBar) return;

    const trackedFields = () => Array.from(form.querySelectorAll('[data-field]'));
    const captureSnapshot = () => trackedFields().map((el) => {
      if (el.type === 'checkbox' || el.type === 'radio') return { el, value: el.checked };
      return { el, value: el.value };
    });

    const initial = captureSnapshot();
    let isDirty = false;
    let isSubmitting = false;

    const evaluateDirty = () => {
      isDirty = initial.some(({ el, value }) => (el.type === 'checkbox' || el.type === 'radio' ? el.checked !== value : el.value !== value));
      if (isDirty) {
        saveBar.hidden = false;
        window.requestAnimationFrame(() => saveBar.classList.add('is-visible'));
      } else {
        saveBar.classList.remove('is-visible');
        window.setTimeout(() => {
          if (!isDirty) saveBar.hidden = true;
        }, 180);
      }
      refreshSettingsVisualState(form);
    };

    form.addEventListener('input', evaluateDirty);
    form.addEventListener('change', evaluateDirty);

    form.addEventListener('submit', () => {
      isSubmitting = true;
      isDirty = false;
    });

    document.querySelectorAll('.man-reset-form').forEach((resetForm) => {
      resetForm.addEventListener('submit', () => {
        isSubmitting = true;
        isDirty = false;
      });
    });

    const discardBtn = saveBar.querySelector('.man-discard-btn');
    if (discardBtn) {
      discardBtn.addEventListener('click', () => {
        initial.forEach(({ el, value }) => {
          if (el.type === 'checkbox' || el.type === 'radio') {
            el.checked = Boolean(value);
          } else {
            el.value = String(value);
          }
          if (el.type === 'color') {
            const hexInput = el.parentElement?.querySelector('.man-color-hex-input');
            if (hexInput) hexInput.value = el.value.toLowerCase();
          }
          if (el.classList.contains('man-range-input')) {
            const out = el.parentElement?.querySelector('.man-range-value');
            if (out) out.textContent = el.value + 'px';
          }
        });
        if (cfg.savedSettings) {
          applySettingsVisual(cfg.savedSettings, false);
        }
        evaluateDirty();
      });
    }

    document.querySelectorAll('.man-preview-toggle-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        livePreviewEnabled = !livePreviewEnabled;
        syncPreviewToggleButtons();
        if (livePreviewEnabled) {
          applySettingsVisual(readSettingsFormValues(form), true);
        } else if (cfg.savedSettings) {
          applySettingsVisual(cfg.savedSettings, false);
        }
      });
    });

    // Color Kits / Presets (apply coordinated Light + Dark palette)
    form.querySelectorAll('.man-preset-card[data-preset-id]').forEach((card) => {
      card.addEventListener('click', () => {
        const id = card.getAttribute('data-preset-id');
        const preset = id && cfg.presets ? cfg.presets[id] : null;
        if (!preset || !preset.colors) return;

        Object.entries(preset.colors).forEach(([field, hex]) => {
          const input = form.querySelector('[data-field="' + field + '"]');
          if (!input) return;
          input.value = hex;
          const hexInput = input.parentElement?.querySelector('.man-color-hex-input');
          if (hexInput) hexInput.value = hex.toLowerCase();
        });

        evaluateDirty();
        const tpl = i18n.kitApplied || 'Applied kit: %s';
        showLiveToast(tpl.replace('%s', preset.label || id));
      });
    });

    const restoreSingleInput = (field, rawDefault) => {
      const input = form.querySelector('[data-field="' + field + '"]');
      if (!input) return;
      if (input.type === 'checkbox') {
        input.checked = rawDefault === '1' || rawDefault === true || rawDefault === 'true';
      } else {
        input.value = rawDefault === null || rawDefault === undefined ? '' : String(rawDefault);
      }
      if (input.type === 'color') {
        const hexInput = input.parentElement?.querySelector('.man-color-hex-input');
        if (hexInput) hexInput.value = input.value.toLowerCase();
      }
      if (input.classList.contains('man-range-input')) {
        const out = input.parentElement?.querySelector('.man-range-value');
        if (out) out.textContent = input.value + 'px';
      }
    };

    // Individual setting / color reset button
    form.querySelectorAll('.man-field-reset-btn[data-reset-field]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const field = btn.getAttribute('data-reset-field');
        const def = btn.getAttribute('data-default') ?? '';
        if (!field) return;
        restoreSingleInput(field, def);
        evaluateDirty();
        showLiveToast(i18n.fieldResetDone || 'Setting restored to default.');
      });
    });

    // Section reset button
    form.querySelectorAll('.man-section-reset-btn[data-reset-section]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const section = btn.getAttribute('data-reset-section');
        const keys = section && cfg.sections ? cfg.sections[section] : null;
        if (!Array.isArray(keys) || !cfg.defaults) return;
        keys.forEach((field) => {
          if (Object.prototype.hasOwnProperty.call(cfg.defaults, field)) {
            const val = cfg.defaults[field];
            restoreSingleInput(field, typeof val === 'boolean' ? (val ? '1' : '0') : val);
          }
        });
        evaluateDirty();
        showLiveToast(i18n.sectionResetDone || 'Section restored to defaults.');
      });
    });

    // Initial state sync
    updateFieldResetStates(form);
    updateActivePresetCard(form);
    updateLogoThumbnail();
    syncPreviewToggleButtons();

    window.addEventListener('beforeunload', (event) => {
      if (isDirty && !isSubmitting) {
        event.preventDefault();
        event.returnValue = i18n.unsavedWarning || 'You have unsaved changes. Leave without saving?';
      }
    });
  }

  function initLogoMediaPicker() {
    const enabledEl = document.getElementById('man-custom-logo-enabled');
    const urlEl = document.getElementById('man-custom-logo-url');

    const notifyLogoChanged = (sourceEl) => {
      if (sourceEl) {
        sourceEl.dispatchEvent(new Event('input', { bubbles: true }));
        sourceEl.dispatchEvent(new Event('change', { bubbles: true }));
      }
      syncLiveAdminBarLogo();
    };

    document.querySelectorAll('.man-pick-logo-btn').forEach((btn) => {
      btn.addEventListener('click', (event) => {
        event.preventDefault();
        if (!window.wp || !window.wp.media) return;
        const targetId = btn.getAttribute('data-target');
        const input = targetId ? document.getElementById(targetId) : null;
        if (!input) return;

        const frame = window.wp.media({
          title: i18n.mediaTitle || 'Select admin bar logo',
          button: { text: i18n.mediaButton || 'Use this logo' },
          library: { type: 'image' },
          multiple: false,
        });

        frame.on('select', () => {
          const attachment = frame.state().get('selection').first()?.toJSON();
          if (attachment && attachment.url) {
            input.value = attachment.url;
            // Automatically check "Show custom logo" and preview immediately without saving!
            if (enabledEl) enabledEl.checked = true;
            notifyLogoChanged(input);
          }
        });
        frame.open();
      });
    });

    document.querySelectorAll('.man-clear-logo-btn').forEach((btn) => {
      btn.addEventListener('click', (event) => {
        event.preventDefault();
        const targetId = btn.getAttribute('data-target');
        const input = targetId ? document.getElementById(targetId) : null;
        if (input) input.value = '';
        if (enabledEl) enabledEl.checked = false;
        notifyLogoChanged(input || enabledEl);
      });
    });

    if (urlEl) {
      urlEl.addEventListener('input', () => {
        if (new RegExp('^https?://', 'i').test(urlEl.value.trim()) && enabledEl && !enabledEl.checked) {
          enabledEl.checked = true;
        }
        syncLiveAdminBarLogo();
      });
    }

    ['man-custom-logo-enabled', 'man-custom-logo-position', 'man-custom-logo-frame', 'man-custom-logo-alt', 'man-custom-logo-link'].forEach((id) => {
      const el = document.getElementById(id);
      if (el) {
        el.addEventListener('input', syncLiveAdminBarLogo);
        el.addEventListener('change', syncLiveAdminBarLogo);
      }
    });

    document.querySelectorAll('.man-color-control input[type="color"]').forEach((picker) => {
      picker.addEventListener('input', () => {
        const hexInput = picker.parentElement?.querySelector('.man-color-hex-input');
        if (hexInput) hexInput.value = picker.value.toLowerCase();
      });
    });

    document.querySelectorAll('.man-color-hex-input').forEach((hexInput) => {
      hexInput.addEventListener('input', () => {
        const targetId = hexInput.getAttribute('data-color-target');
        const picker = targetId ? document.getElementById(targetId) : null;
        const normalized = normalizeHex(hexInput.value);
        if (picker && normalized) {
          picker.value = normalized;
          picker.dispatchEvent(new Event('input', { bubbles: true }));
        }
      });
      hexInput.addEventListener('blur', () => {
        const targetId = hexInput.getAttribute('data-color-target');
        const picker = targetId ? document.getElementById(targetId) : null;
        if (picker) {
          hexInput.value = picker.value.toLowerCase();
        }
      });
    });

    document.querySelectorAll('.man-range-input').forEach((slider) => {
      slider.addEventListener('input', () => {
        const minVal = parseInt(slider.min, 10);
        const maxVal = parseInt(slider.max, 10);
        const fallback = slider.id === 'man-menu-font-size' ? 14 : 22;
        const raw = parseInt(slider.value, 10) || fallback;
        const px = Math.max(Number.isNaN(minVal) ? 12 : minVal, Math.min(Number.isNaN(maxVal) ? 42 : maxVal, raw));
        const output = slider.parentElement?.querySelector('.man-range-value');
        if (output) output.textContent = px + 'px';
        if (slider.id === 'man-menu-font-size' && livePreviewEnabled) {
          root.style.setProperty('--man-menu-font-size', px + 'px');
        } else if (slider.id !== 'man-menu-font-size') {
          syncLiveAdminBarLogo();
        }
      });
    });

    document.querySelectorAll('.man-reset-btn').forEach((btn) => {
      btn.addEventListener('click', (event) => {
        const msg = btn.getAttribute('data-confirm');
        if (msg && !window.confirm(msg)) {
          event.preventDefault();
        }
      });
    });

    initUnsavedChangesGuard();
  }

  function initSidebarSearch() {
    if (!cfg.enableSearch) return;
    const wrap = document.getElementById('adminmenuwrap');
    const menu = document.getElementById('adminmenu');
    if (!wrap || !menu || wrap.querySelector('.man-sidebar-search-wrap')) return;

    const searchWrap = document.createElement('div');
    searchWrap.className = 'man-sidebar-search-wrap';

    const input = document.createElement('input');
    input.type = 'search';
    input.className = 'man-sidebar-search';
    input.placeholder = i18n.searchPlaceholder || 'Filter menu…';
    input.setAttribute('aria-label', i18n.searchLabel || 'Filter admin navigation menu');

    const emptyMsg = document.createElement('div');
    emptyMsg.className = 'man-no-results';
    emptyMsg.textContent = i18n.noResults || 'No matching items';

    searchWrap.appendChild(input);
    wrap.insertBefore(searchWrap, menu);
    menu.after(emptyMsg);

    const filterItems = () => {
      const query = input.value.trim().toLowerCase();
      const items = menu.querySelectorAll(':scope > li.menu-top');
      let visibleCount = 0;

      items.forEach((li) => {
        const labelText = (li.querySelector('.wp-menu-name')?.textContent || '').toLowerCase();
        const subLinks = Array.from(li.querySelectorAll('.wp-submenu a')).map((a) => (a.textContent || '').toLowerCase());
        const matched = !query || labelText.includes(query) || subLinks.some((txt) => txt.includes(query));
        li.style.display = matched ? '' : 'none';
        if (matched) visibleCount += 1;
      });

      menu.querySelectorAll(':scope > li.wp-menu-separator').forEach((sep) => {
        sep.style.display = query ? 'none' : '';
      });

      emptyMsg.style.display = query && visibleCount === 0 ? 'block' : 'none';
    };

    input.addEventListener('input', filterItems);
    input.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && input.value) {
        input.value = '';
        filterItems();
      }
    });
  }

  function initScrollRestoration() {
    if (!cfg.rememberScroll) return;
    const wrap = document.getElementById('adminmenuwrap');
    if (!wrap) return;

    try {
      const saved = window.sessionStorage.getItem(SCROLL_KEY);
      if (saved) wrap.scrollTop = Math.max(0, parseInt(saved, 10) || 0);
    } catch (_err) {}

    let timer = null;
    wrap.addEventListener('scroll', () => {
      if (timer) window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        try {
          window.sessionStorage.setItem(SCROLL_KEY, String(Math.round(wrap.scrollTop)));
        } catch (_err) {}
      }, 120);
    }, { passive: true });
  }

  function removeFlyout() {
    if (activeFlyout) {
      activeFlyout.remove();
      activeFlyout = null;
    }
    activeTrigger = null;
  }

  function scheduleHideFlyout() {
    if (hideTimer) window.clearTimeout(hideTimer);
    hideTimer = window.setTimeout(removeFlyout, 160);
  }

  function showFlyout(li) {
    if (window.innerWidth <= 782) return;
    const isFolded = document.body.classList.contains('folded');
    if (!isFolded && !cfg.hoverSubmenus) return;
    const isInlineOpen = !li.classList.contains('man-collapsed') && (li.classList.contains('man-expanded') || (cfg.expandActive && li.classList.contains('wp-has-current-submenu')));
    if (isInlineOpen && !isFolded) return;
    const source = li.querySelector(':scope > .wp-submenu');
    if (!source) return;

    if (hideTimer) window.clearTimeout(hideTimer);
    if (activeTrigger === li && activeFlyout) return;
    removeFlyout();

    const rect = li.getBoundingClientRect();
    const flyout = document.createElement('ul');
    flyout.className = 'man-floating-submenu';
    flyout.setAttribute('role', 'menu');

    const title = li.querySelector('.wp-menu-name')?.textContent?.trim();
    if (title) {
      const head = document.createElement('li');
      head.className = 'man-flyout-head';
      head.textContent = title;
      flyout.appendChild(head);
    }

    source.querySelectorAll('a').forEach((origLink) => {
      const item = document.createElement('li');
      item.setAttribute('role', 'none');
      const link = document.createElement('a');
      link.setAttribute('role', 'menuitem');
      link.href = origLink.getAttribute('href') || '#';
      const clone = origLink.cloneNode(true);
      clone.querySelectorAll('.count-0, .screen-reader-text').forEach((el) => el.remove());
      clone.querySelectorAll('.update-plugins, .awaiting-mod, .theme-count, .plugin-count, .menu-counter').forEach((el) => {
        if ((el.textContent || '').trim() === '0') el.remove();
      });
      link.textContent = (clone.textContent || '').replace(/\s+/g, ' ').trim();
      item.appendChild(link);
      flyout.appendChild(item);
    });

    flyout.style.left = (Math.round(rect.right) + 6) + 'px';
    flyout.style.top = Math.round(rect.top) + 'px';
    document.body.appendChild(flyout);

    const flyRect = flyout.getBoundingClientRect();
    const maxTop = window.innerHeight - flyRect.height - 12;
    if (flyRect.top > maxTop) {
      flyout.style.top = Math.max(40, Math.round(maxTop)) + 'px';
    }

    flyout.addEventListener('mouseenter', () => {
      if (hideTimer) window.clearTimeout(hideTimer);
    });
    flyout.addEventListener('mouseleave', scheduleHideFlyout);
    flyout.addEventListener('keydown', (event) => {
      if (event.key === 'Escape') {
        removeFlyout();
        li.querySelector('a.menu-top')?.focus();
      }
    });

    activeFlyout = flyout;
    activeTrigger = li;
  }

  function initFloatingSubmenus() {
    const menu = document.getElementById('adminmenu');
    const wrap = document.getElementById('adminmenuwrap');
    if (!menu || !wrap) return;

    menu.querySelectorAll(':scope > li.wp-has-submenu').forEach((li) => {
      // Remove WP's opensub class so its native blue submenu never overlaps our flyout.
      li.classList.remove('opensub');

      const isLiOpen = (node) => {
        if (node.classList.contains('man-collapsed')) return false;
        if (node.classList.contains('man-expanded')) return true;
        return Boolean(cfg.expandActive && node.classList.contains('wp-has-current-submenu'));
      };

      const setLiOpen = (node, open) => {
        node.classList.toggle('man-expanded', open);
        node.classList.toggle('man-collapsed', !open && Boolean(cfg.expandActive && node.classList.contains('wp-has-current-submenu')));
        node.querySelector(':scope > .man-submenu-toggle')?.setAttribute('aria-expanded', String(open));
        if (open) removeFlyout();
      };

      if (!li.querySelector(':scope > .man-submenu-toggle')) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'man-submenu-toggle';
        btn.setAttribute('aria-label', i18n.toggleSubmenu || 'Toggle submenu');
        btn.setAttribute('aria-expanded', String(isLiOpen(li)));
        btn.innerHTML = '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 18 6-6-6-6"/></svg>';
        btn.addEventListener('click', (event) => {
          event.preventDefault();
          event.stopPropagation();
          setLiOpen(li, !isLiOpen(li));
        });
        li.appendChild(btn);
      }

      const topLink = li.querySelector(':scope > a.menu-top');
      if (topLink) {
        topLink.addEventListener('click', (event) => {
          const isFolded = document.body.classList.contains('folded');
          const shouldToggleInline = window.innerWidth <= 960 || (!isFolded && !cfg.hoverSubmenus);
          if (shouldToggleInline) {
            event.preventDefault();
            const currentlyOpen = isLiOpen(li);
            if (!currentlyOpen && window.innerWidth <= 960) {
              menu.querySelectorAll(':scope > li.wp-has-submenu').forEach((other) => {
                if (other !== li && isLiOpen(other)) setLiOpen(other, false);
              });
            }
            setLiOpen(li, !currentlyOpen);
          }
        });
      }

      li.addEventListener('mouseenter', () => {
        if (window.innerWidth <= 782) return;
        li.classList.remove('opensub');
        showFlyout(li);
      });
      li.addEventListener('mouseleave', () => {
        if (window.innerWidth <= 782) return;
        li.classList.remove('opensub');
        scheduleHideFlyout();
      });
      li.addEventListener('focusin', () => {
        if (window.innerWidth <= 782) return;
        li.classList.remove('opensub');
        showFlyout(li);
      });
    });

    wrap.addEventListener('scroll', removeFlyout, { passive: true });
    window.addEventListener('resize', removeFlyout, { passive: true });

    // On mobile (<= 782px), make sure hamburger toggle always works & tapping outside/backdrop closes drawer.
    // Attach listener to #wpcontent (so it also catches taps on the dimmed backdrop ::after), guarding #wpadminbar.
    const wpWrap = document.getElementById('wpwrap');
    const wpContent = document.getElementById('wpcontent');
    const mobileToggle = document.querySelector('#wp-admin-bar-menu-toggle > a');

    if (mobileToggle && wpWrap) {
      mobileToggle.addEventListener('click', () => {
        const wasOpen = wpWrap.classList.contains('wp-responsive-open');
        window.requestAnimationFrame(() => {
          // Safety fallback if WordPress core common.js didn't toggle the drawer on this screen.
          if (wpWrap.classList.contains('wp-responsive-open') === wasOpen) {
            wpWrap.classList.toggle('wp-responsive-open', !wasOpen);
            mobileToggle.setAttribute('aria-expanded', String(!wasOpen));
          }
        });
      });
    }

    if (wpContent && wpWrap) {
      wpContent.addEventListener('click', (event) => {
        if (window.innerWidth <= 782 && wpWrap.classList.contains('wp-responsive-open')) {
          if (event.target && event.target.closest && event.target.closest('#wpadminbar, #adminmenuwrap, #adminmenumain')) return;
          wpWrap.classList.remove('wp-responsive-open');
          if (mobileToggle) mobileToggle.setAttribute('aria-expanded', 'false');
        }
      });
    }
  }

  function initResponsiveTableWrappers() {
    if (!document.body || (!document.body.classList.contains('edit-php') && !document.body.classList.contains('upload-php'))) return;
    document.querySelectorAll('table.wp-list-table').forEach((table) => {
      if (table.closest('.man-table-scroll')) return;
      const wrapper = document.createElement('div');
      wrapper.className = 'man-table-scroll';
      table.parentNode?.insertBefore(wrapper, table);
      wrapper.appendChild(table);
    });
  }

  function hideZeroMenuBadges() {
    const menu = document.getElementById('adminmenu');
    if (!menu) return;
    menu.querySelectorAll('.update-plugins, .awaiting-mod, .menu-counter, .theme-count, .plugin-count').forEach((el) => {
      if (el.classList.contains('count-0') || (el.textContent || '').trim() === '0') {
        el.style.setProperty('display', 'none', 'important');
        const parentBadge = el.closest('.update-plugins, .awaiting-mod, .menu-counter');
        if (parentBadge && (parentBadge.textContent || '').trim() === '0') {
          parentBadge.style.setProperty('display', 'none', 'important');
        }
      }
    });
  }

  function initCollapseButton() {
    const btn = document.getElementById('collapse-button');
    if (!btn || !document.body) return;

    const FOLD_KEY = 'man_sidebar_folded';
    const iconWrap = btn.querySelector('.collapse-button-icon');
    if (iconWrap && !iconWrap.querySelector('svg')) {
      iconWrap.innerHTML = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m11 17-5-5 5-5"/><path d="m18 17-5-5 5-5"/></svg>';
    }

    // Add title tooltips to top-level links so folded icon-rail stays readable on hover.
    document.querySelectorAll('#adminmenu > li.menu-top > a.menu-top').forEach((a) => {
      if (!a.getAttribute('title')) {
        const clone = a.querySelector('.wp-menu-name')?.cloneNode(true);
        if (clone) {
          clone.querySelectorAll('.count-0, .update-plugins, .awaiting-mod, .screen-reader-text').forEach((el) => el.remove());
          const label = (clone.textContent || '').replace(/\s+/g, ' ').trim();
          if (label) a.setAttribute('title', label);
        }
      }
    });

    const syncLabelTitle = () => {
      const isFolded = document.body.classList.contains('folded');
      btn.setAttribute('aria-expanded', String(!isFolded));
      const label = btn.querySelector('.collapse-button-label')?.textContent?.trim();
      if (label) btn.setAttribute('title', label);
    };

    try {
      const saved = window.localStorage.getItem(FOLD_KEY);
      if (window.innerWidth >= 783) {
        if (saved === '1') document.body.classList.add('folded');
        else if (saved === '0') document.body.classList.remove('folded');
      }
    } catch (_err) {}

    syncLabelTitle();

    btn.addEventListener('click', () => {
      if (window.innerWidth <= 782) return;
      const wasFolded = document.body.classList.contains('folded');
      window.requestAnimationFrame(() => {
        // Safety fallback if WordPress core common.js ignores collapse click (e.g. auto-fold viewports).
        if (document.body.classList.contains('folded') === wasFolded) {
          document.body.classList.toggle('folded', !wasFolded);
        }
        const nowFolded = document.body.classList.contains('folded');
        try {
          window.localStorage.setItem(FOLD_KEY, nowFolded ? '1' : '0');
        } catch (_err) {}
        removeFlyout();
        syncLabelTitle();
      });
    });
  }

  function initRuntimeDarkModeConflictCheck() {
    if (!document.body) return;

    const phpBanner = document.querySelector('[data-man-conflict-plugins]');
    const reportedByPhp = new Set(
      phpBanner
        ? (phpBanner.getAttribute('data-man-conflict-plugins') || '')
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean)
        : []
    );
    if (Array.isArray(bridge.conflicts)) {
      bridge.conflicts.forEach((item) => {
        if (item && typeof item.slug === 'string' && item.slug) {
          reportedByPhp.add(item.slug);
        }
      });
    }

    const probes = [
      {
        slug: 'wp-dark-mode',
        name: 'WP Dark Mode',
        check: () => {
          if (bridge.backendActive === false) return false;
          return (
            isTruthyDarkAttr(root.getAttribute('data-wp-dark-mode-active')) ||
            isTruthyDarkAttr(root.getAttribute('data-wp-dark-mode')) ||
            isTruthyDarkAttr(root.getAttribute('data-wp-dark-mode-admin-active')) ||
            root.classList.contains('wp-dark-mode-active') ||
            root.classList.contains('wp-dark-mode-active-admin') ||
            root.classList.contains('wp-dark-mode-admin-active') ||
            document.body.classList.contains('wp-dark-mode-active') ||
            document.body.classList.contains('wp-dark-mode-active-admin') ||
            document.body.classList.contains('wp-dark-mode-admin-active')
          );
        },
      },
      {
        slug: 'dracula-dark-mode',
        name: 'Dracula Dark Mode',
        check: () =>
          root.getAttribute('data-dracula-theme') === 'dark' ||
          root.classList.contains('dracula-dark-mode') ||
          document.body.classList.contains('dracula-dark-mode'),
      },
      {
        slug: 'darklup',
        name: 'Darklup',
        check: () =>
          root.getAttribute('data-darklup-mode') === 'dark' ||
          root.classList.contains('darklup-dark-mode-enabled') ||
          document.body.classList.contains('darklup-dark-mode-enabled'),
      },
      {
        slug: 'darkmysite',
        name: 'DarkMySite',
        check: () =>
          root.getAttribute('data-darkmysite-mode') === 'dark' ||
          root.classList.contains('darkmysite_dark_mode_enabled') ||
          document.body.classList.contains('darkmysite_dark_mode_enabled'),
      },
      {
        slug: 'dusky-dark-mode',
        name: 'Dusky Dark Mode',
        check: () =>
          root.getAttribute('data-dusky-theme') === 'dark' ||
          root.classList.contains('dusky-active') ||
          document.body.classList.contains('dusky-active'),
      },
      {
        slug: 'wp-night-mode',
        name: 'WP Night Mode',
        check: () => document.body.classList.contains('wp-night-mode-on'),
      },
      {
        slug: 'dark-reader',
        name: 'Dark Reader',
        check: () =>
          root.hasAttribute('data-darkreader-mode') ||
          root.hasAttribute('data-darkreader-scheme') ||
          Boolean(document.querySelector('style.darkreader')),
      },
    ];

    const checkAndWarn = () => {
      const found = [];
      for (const probe of probes) {
        if (probe.check()) {
          if (!reportedByPhp.has(probe.slug)) {
            found.push(probe);
          }
        }
      }
      if (!found.length) return;

      const sig = found.map((f) => f.slug).sort().join(',');
      const dismissKey = 'man_rt_conflict_dismissed_' + sig;
      try {
        if (window.sessionStorage.getItem(dismissKey) === '1') return;
      } catch (_err) {}

      const existing = document.getElementById('man-runtime-conflict-notice');
      if (existing && existing.dataset.sig === sig) return;
      if (existing) existing.remove();

      const targetWrap = document.querySelector('#wpbody-content .wrap');
      if (!targetWrap) return;

      const notice = document.createElement('div');
      notice.id = 'man-runtime-conflict-notice';
      notice.dataset.sig = sig;
      notice.className = 'notice notice-warning man-runtime-conflict-notice';
      notice.setAttribute('role', 'alert');

      const body = document.createElement('div');
      body.className = 'man-conflict-notice-body';

      const content = document.createElement('div');
      content.className = 'man-conflict-notice-content';

      const title = document.createElement('strong');
      title.className = 'man-conflict-title';
      const titleTpl = i18n.conflictTitle || 'Dark mode conflict detected: %s';
      title.textContent = titleTpl.replace('%s', found.map((f) => f.name).join(', '));

      const desc = document.createElement('p');
      desc.className = 'man-conflict-desc';
      desc.textContent =
        i18n.conflictBody ||
        'Another dark mode plugin or browser extension is active on this page. Having both enabled can prevent Light Mode from working correctly.';

      content.appendChild(title);
      content.appendChild(desc);

      const actions = document.createElement('div');
      actions.className = 'man-conflict-notice-actions';
      const dismissBtn = document.createElement('button');
      dismissBtn.type = 'button';
      dismissBtn.className = 'button button-secondary';
      dismissBtn.textContent = i18n.dismiss || 'Dismiss';
      dismissBtn.addEventListener('click', () => {
        notice.remove();
        try {
          window.sessionStorage.setItem(dismissKey, '1');
        } catch (_err) {}
      });
      actions.appendChild(dismissBtn);

      body.appendChild(content);
      body.appendChild(actions);
      notice.appendChild(body);

      const heading = targetWrap.querySelector(':scope > h1, :scope > .man-settings-header');
      if (heading && heading.nextSibling) {
        targetWrap.insertBefore(notice, heading.nextSibling);
      } else {
        targetWrap.prepend(notice);
      }
    };

    window.setTimeout(checkAndWarn, 100);
    window.setTimeout(checkAndWarn, 1200);
  }

  function initDashboardDarkModeFixer() {
    if (!document.body) return;
    const originals = new WeakMap();
    const fixedEls = new Set();
    let scanTimer = null;
    let isRunning = false;

    const SKIP_TAGS = new Set(['IMG', 'SVG', 'PATH', 'CIRCLE', 'RECT', 'LINE', 'POLYGON', 'CANVAS', 'VIDEO', 'AUDIO', 'IFRAME', 'INPUT', 'SELECT', 'TEXTAREA', 'OPTION', 'STYLE', 'SCRIPT', 'BR', 'HR']);
    const SKIP_SELECTOR = '.man-settings-wrap, .man-preserve-color, .wp-dark-mode-ignore, .wp-color-result, .man-swatch-preview, .man-preset-swatches, .dashicons, .ab-icon, .button-primary, .components-color-picker, [role="dialog"], [role="alertdialog"], dialog, [aria-modal="true"], [class*="inactivity"], [id*="inactivity"], [class*="overlay"], [id*="overlay"], [class*="backdrop"], [id*="backdrop"]';

    const parseRgba = (str) => {
      if (!str || str === 'transparent') return null;
      const m = str.match(/rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)(?:\s*,\s*([\d.]+))?\s*\)/i);
      if (!m) return null;
      return {
        r: Math.min(255, Math.max(0, parseFloat(m[1]))),
        g: Math.min(255, Math.max(0, parseFloat(m[2]))),
        b: Math.min(255, Math.max(0, parseFloat(m[3]))),
        a: m[4] === undefined ? 1 : Math.min(1, Math.max(0, parseFloat(m[4]))),
      };
    };

    const luminance = (c) => {
      const ch = (v) => {
        const s = v / 255;
        return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
      };
      return 0.2126 * ch(c.r) + 0.7152 * ch(c.g) + 0.0722 * ch(c.b);
    };

    const rgbToHsl = (r, g, b) => {
      const rn = r / 255;
      const gn = g / 255;
      const bn = b / 255;
      const max = Math.max(rn, gn, bn);
      const min = Math.min(rn, gn, bn);
      let h = 0;
      let s = 0;
      const l = (max + min) / 2;
      if (max !== min) {
        const d = max - min;
        s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
        if (max === rn) h = (gn - bn) / d + (gn < bn ? 6 : 0);
        else if (max === gn) h = (bn - rn) / d + 2;
        else h = (rn - gn) / d + 4;
        h /= 6;
      }
      return { h: Math.round(h * 360), s, l };
    };

    const saveOriginal = (el) => {
      if (originals.has(el)) return;
      originals.set(el, {
        bg: el.style.getPropertyValue('background-color'),
        bgPrio: el.style.getPropertyPriority('background-color'),
        bgImg: el.style.getPropertyValue('background-image'),
        bgImgPrio: el.style.getPropertyPriority('background-image'),
        color: el.style.getPropertyValue('color'),
        colorPrio: el.style.getPropertyPriority('color'),
        borderColor: el.style.getPropertyValue('border-color'),
        borderColorPrio: el.style.getPropertyPriority('border-color'),
      });
    };

    const restoreAll = () => {
      fixedEls.forEach((el) => {
        const orig = originals.get(el);
        if (orig) {
          if (orig.bg) el.style.setProperty('background-color', orig.bg, orig.bgPrio);
          else el.style.removeProperty('background-color');
          if (orig.bgImg) el.style.setProperty('background-image', orig.bgImg, orig.bgImgPrio);
          else el.style.removeProperty('background-image');
          if (orig.color) el.style.setProperty('color', orig.color, orig.colorPrio);
          else el.style.removeProperty('color');
          if (orig.borderColor) el.style.setProperty('border-color', orig.borderColor, orig.borderColorPrio);
          else el.style.removeProperty('border-color');
        }
        el.removeAttribute('data-man-dark-fix');
      });
      fixedEls.clear();
    };

    const applyFixToElement = (el, isInsideWidget) => {
      if (!el || el.nodeType !== 1 || SKIP_TAGS.has(el.tagName)) return;
      if (el.closest(SKIP_SELECTOR)) return;

      const cs = window.getComputedStyle(el);
      // Never flatten fullscreen fixed overlays or elements using frosted backdrop-filter.
      if (cs.position === 'fixed') return;
      const bg = parseRgba(cs.backgroundColor);
      const fg = parseRgba(cs.color);
      const hasBackdrop =
        (cs.backdropFilter && cs.backdropFilter !== 'none') ||
        (cs.webkitBackdropFilter && cs.webkitBackdropFilter !== 'none');
      const hasBorder =
        parseFloat(cs.borderTopWidth) > 0 ||
        parseFloat(cs.borderRightWidth) > 0 ||
        parseFloat(cs.borderBottomWidth) > 0 ||
        parseFloat(cs.borderLeftWidth) > 0;

      let bgDarkened = false;

      if (bg && bg.a >= 0.35) {
        const lum = luminance(bg);
        const spread = Math.max(bg.r, bg.g, bg.b) - Math.min(bg.r, bg.g, bg.b);
        const preserveAlpha = bg.a < 0.98 || hasBackdrop;

        if (lum >= 0.68 && spread <= 24) {
          // Neutral white / pale grey surface -> map to surface (postbox) or subtle (inner cards/badges/thead), preserving alpha if semi-transparent
          saveOriginal(el);
          const isContainer =
            el.classList.contains('postbox') ||
            el.classList.contains('card') ||
            el.tagName === 'TABLE' ||
            el.tagName === 'TBODY' ||
            el.tagName === 'TR' ||
            el.tagName === 'TD';
          const baseBg = isInsideWidget && !isContainer ? 'var(--man-surface-subtle)' : 'var(--man-surface)';
          const targetBg = preserveAlpha
            ? 'color-mix(in srgb, ' + baseBg + ' ' + Math.round(bg.a * 100) + '%, transparent)'
            : baseBg;
          el.style.setProperty('background-color', targetBg, 'important');
          if (cs.backgroundImage && cs.backgroundImage.includes('gradient')) {
            el.style.setProperty('background-image', 'none', 'important');
          }
          if (hasBorder) {
            el.style.setProperty('border-color', 'var(--man-border)', 'important');
          }
          el.setAttribute('data-man-dark-fix', 'surface');
          fixedEls.add(el);
          bgDarkened = true;
        } else if (lum >= 0.56 && spread > 24) {
          // Pastel tinted card (e.g. Video Scanner green/red/purple/amber boxes) -> deep semantic tint, preserving alpha if semi-transparent
          saveOriginal(el);
          const hsl = rgbToHsl(bg.r, bg.g, bg.b);
          const sat = Math.round(Math.max(0.32, Math.min(0.62, hsl.s)) * 100);
          const tintedBg = preserveAlpha
            ? 'hsla(' + hsl.h + ', ' + sat + '%, 17%, ' + bg.a.toFixed(3) + ')'
            : 'hsl(' + hsl.h + ', ' + sat + '%, 17%)';
          el.style.setProperty('background-color', tintedBg, 'important');
          if (hasBorder) {
            el.style.setProperty('border-color', 'hsla(' + hsl.h + ', ' + sat + '%, 52%, 0.42)', 'important');
          }
          if (fg && luminance(fg) < 0.35) {
            el.style.setProperty('color', 'hsl(' + hsl.h + ', ' + Math.min(85, sat + 18) + '%, 78%)', 'important');
          }
          el.setAttribute('data-man-dark-fix', 'tint');
          fixedEls.add(el);
          bgDarkened = true;
        }
      }

      if (fg && (bgDarkened || (isInsideWidget && !el.hasAttribute('data-man-dark-fix')))) {
        const textLum = luminance(fg);
        if (textLum < 0.16 && (bgDarkened || !bg || bg.a < 0.35)) {
          saveOriginal(el);
          el.style.setProperty('color', 'var(--man-text)', 'important');
          if (!el.hasAttribute('data-man-dark-fix')) {
            el.setAttribute('data-man-dark-fix', 'text');
          }
          fixedEls.add(el);
        }
      }
    };

    const scan = () => {
      if (isRunning) return;
      const isDark = root.getAttribute('data-man-theme') === 'dark';
      if (!isDark) {
        if (fixedEls.size) restoreAll();
        return;
      }

      isRunning = true;
      try {
        const roots = document.querySelectorAll('#dashboard-widgets, #wpbody-content .postbox, .wrap .card');
        const seen = new Set();
        roots.forEach((container) => {
          if (seen.has(container) || container.closest(SKIP_SELECTOR)) return;
          seen.add(container);
          if (container.matches('.postbox, .card')) {
            applyFixToElement(container, false);
          }
          const descendants = container.querySelectorAll(
            'div, span, p, li, a, section, article, aside, header, footer, table, thead, tbody, tfoot, tr, th, td, blockquote, fieldset, ul, ol, h2, h3, h4, strong, small, label'
          );
          descendants.forEach((el) => {
            if (!seen.has(el)) {
              seen.add(el);
              applyFixToElement(el, true);
            }
          });
        });
      } finally {
        isRunning = false;
      }
    };

    const scheduleScan = (delay = 60) => {
      if (scanTimer) window.clearTimeout(scanTimer);
      scanTimer = window.setTimeout(scan, delay);
    };

    const dash = document.getElementById('dashboard-widgets');
    if (dash) {
      const dashObserver = new MutationObserver(() => {
        if (!isRunning && root.getAttribute('data-man-theme') === 'dark') {
          scheduleScan(120);
        }
      });
      dashObserver.observe(dash, { childList: true, subtree: true });
    }

    const themeObserver = new MutationObserver(() => scheduleScan(20));
    themeObserver.observe(root, { attributes: true, attributeFilter: ['data-man-theme'] });

    scheduleScan(40);
    window.setTimeout(() => scheduleScan(40), 900);
  }

  function boot() {
    initThemeSync();
    initLogoMediaPicker();
    initGutenbergLogoWatcher();
    initSidebarSearch();
    initScrollRestoration();
    initFloatingSubmenus();
    hideZeroMenuBadges();
    initCollapseButton();
    initResponsiveTableWrappers();
    initRuntimeDarkModeConflictCheck();
    initDashboardDarkModeFixer();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
