/**
 * Modern Admin Nav v1.6.6 — Client Controller (Vanilla ES2022, zero jQuery)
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

  function detectWpdmAdminSpecificDark() {
    const adminAttrs = Array.isArray(bridge.adminAttributes) && bridge.adminAttributes.length
      ? bridge.adminAttributes
      : ['data-wp-dark-mode-admin-active'];
    const adminClasses = Array.isArray(bridge.adminClasses) && bridge.adminClasses.length
      ? bridge.adminClasses
      : ['wp-dark-mode-active-admin', 'wp-dark-mode-admin-active'];

    for (const attr of adminAttrs) {
      if (isTruthyDarkAttr(root.getAttribute(attr))) return true;
      if (document.body && isTruthyDarkAttr(document.body.getAttribute(attr))) return true;
    }
    for (const cls of adminClasses) {
      if (root.classList.contains(cls) || (document.body && document.body.classList.contains(cls))) {
        return true;
      }
    }
    return false;
  }

  function hasWpdmAdminSwitchControl() {
    const switches = findWpdmToggleElements();
    return switches.some((el) => (
      (el.tagName === 'INPUT' && el.type === 'checkbox') ||
      el.getAttribute('role') === 'switch' ||
      el.classList.contains('wp-dark-mode-admin-bar-switch')
    ));
  }

  function hasLingeringWpdmDomDark() {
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
    return false;
  }

  function hasActiveWpdmSwitchUI() {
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
    if (bridge.wpdmCleanupPending) return true;
    if (detectWpdmAdminSpecificDark()) return true;
    if (bridge.backendActive === false) {
      if (root.getAttribute('data-man-theme') === 'light' && bridge.pluginDetected && (hasLingeringWpdmDomDark() || hasActiveWpdmSwitchUI())) {
        return true;
      }
      return false;
    }
    if (root.dataset.manWpdmSynced === '1') return false;
    if (hasWpdmAdminSwitchControl()) return true;
    return false;
  }

  function parseAnyCssColorToRgb(str) {
    if (!str) return null;
    const raw = String(str).trim().toLowerCase();
    if (!raw || raw === 'transparent') return null;
    const rgba = raw.match(/rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)(?:\s*,\s*([\d.]+))?\s*\)/i);
    if (rgba) {
      return {
        r: Math.min(255, Math.max(0, parseFloat(rgba[1]))),
        g: Math.min(255, Math.max(0, parseFloat(rgba[2]))),
        b: Math.min(255, Math.max(0, parseFloat(rgba[3]))),
        a: rgba[4] === undefined ? 1 : Math.min(1, Math.max(0, parseFloat(rgba[4]))),
      };
    }
    const hex = normalizeHex(raw);
    if (hex) {
      return {
        r: parseInt(hex.slice(1, 3), 16),
        g: parseInt(hex.slice(3, 5), 16),
        b: parseInt(hex.slice(5, 7), 16),
        a: 1,
      };
    }
    return null;
  }

  function calcColorLuminance(c) {
    const ch = (v) => {
      const s = v / 255;
      return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
    };
    return 0.2126 * ch(c.r) + 0.7152 * ch(c.g) + 0.0722 * ch(c.b);
  }

  function hasActiveInvertFilter(el) {
    if (!el || el.nodeType !== 1) return false;
    try {
      const f = (window.getComputedStyle(el).filter || '').toLowerCase();
      if (!f || f === 'none') return false;
      const m = f.match(/invert\(\s*([\d.]+)(%?)\s*\)/);
      if (m) {
        const val = parseFloat(m[1]);
        return m[2] === '%' ? val >= 25 : val >= 0.25;
      }
    } catch (_err) {}
    return false;
  }

  function detectExternalDarkModeEffect() {
    if (root.getAttribute('data-man-theme') !== 'light') return false;
    const expectedCanvas = parseAnyCssColorToRgb(window.getComputedStyle(root).getPropertyValue('--man-light-canvas'));
    // Respect administrators who intentionally configured a dark "light palette".
    const expectedIsLight = !expectedCanvas || calcColorLuminance(expectedCanvas) >= 0.55;
    if (!expectedIsLight) return false;

    const targets = [root, document.body, document.getElementById('wpwrap'), document.getElementById('wpcontent')].filter(Boolean);
    for (const el of targets) {
      if (hasActiveInvertFilter(el)) return true;
      try {
        const bg = parseAnyCssColorToRgb(window.getComputedStyle(el).backgroundColor);
        if (bg && bg.a >= 0.65 && calcColorLuminance(bg) < 0.30) {
          return true;
        }
      } catch (_err) {}
    }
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
            const bg = (rootCs.getPropertyValue('--man-dark-canvas') || '').trim() || cfg.darkCanvas || '#16181d';
            const surface = (rootCs.getPropertyValue('--man-dark-surface') || '').trim() || cfg.darkSurface || '#1e2128';
            const border = (rootCs.getPropertyValue('--man-dark-border') || '').trim() || cfg.darkBorder || '#2e3340';
            const fg = (rootCs.getPropertyValue('--man-dark-text') || '').trim() || cfg.darkText || '#e6e9f0';
            const muted = (rootCs.getPropertyValue('--man-dark-text-muted') || '').trim() || cfg.darkTextMuted || '#9ba3b2';
            const accent = (rootCs.getPropertyValue('--man-accent') || '').trim() || cfg.accentColor || '#5b73e8';
            const link = (rootCs.getPropertyValue('--man-dark-link') || '').trim() || cfg.darkLink || '#93b4f8';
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
          doc.body.style.backgroundColor = cfg.darkSurface || '#1e2128';
          doc.body.style.color = cfg.darkText || '#e6e9f0';
        } else {
          doc.body.style.backgroundColor = '';
          doc.body.style.color = '';
        }
      } catch (_err) {}
    });
  }

  const THEME_ICONS_SVG = {
    system:
      '<svg class="man-icon-system" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
        '<path d="M4 3h16a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z"/>' +
        '<path d="M12 6a4 4 0 0 1 0 8V6z" fill="currentColor" stroke="none"/>' +
        '<path d="M8 21h8"/><path d="M12 17v4"/>' +
      '</svg>',
    moon:
      '<svg class="man-icon-moon" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
        '<path d="M21 12.79A9 9 0 1 1 11.21 3a7 7 0 0 0 9.79 9.79z"/>' +
      '</svg>',
    sun:
      '<svg class="man-icon-sun" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
        '<path d="M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8z"/>' +
        '<path d="M12 2v2"/><path d="M12 20v2"/><path d="M4.93 4.93l1.41 1.41"/><path d="M17.66 17.66l1.41 1.41"/><path d="M2 12h2"/><path d="M20 12h2"/><path d="M6.34 17.66l-1.41 1.41"/><path d="M19.07 4.93l-1.41 1.41"/>' +
      '</svg>',
  };

  function ensureAdminBarToggleIcons() {
    const iconWrap = document.querySelector('#wp-admin-bar-man-theme-toggle .man-toggle-icon');
    if (!iconWrap) return;
    const sysSvg = iconWrap.querySelector('.man-icon-system');
    const moonSvg = iconWrap.querySelector('.man-icon-moon');
    const sunSvg = iconWrap.querySelector('.man-icon-sun');
    const needsRebuild =
      !sysSvg ||
      !moonSvg ||
      !sunSvg ||
      sysSvg.querySelectorAll('path').length < 3 ||
      sunSvg.querySelectorAll('path').length < 5;
    if (needsRebuild) {
      iconWrap.innerHTML = THEME_ICONS_SVG.system + THEME_ICONS_SVG.moon + THEME_ICONS_SVG.sun;
    }
  }

  function updateToggleUI(mode, resolved) {
    ensureAdminBarToggleIcons();
    const labelText =
      mode === 'system'
        ? (i18n.systemModeLabel || 'System Mode')
        : mode === 'dark'
          ? (i18n.darkModeLabel || 'Dark Mode')
          : (i18n.lightModeLabel || 'Light Mode');
    const tooltipText =
      mode === 'system'
        ? (i18n.systemModeTooltip || 'System Mode (follows your device) — click for Light Mode')
        : mode === 'dark'
          ? (i18n.darkModeTooltip || 'Dark Mode — click for System Mode')
          : (i18n.lightModeTooltip || 'Light Mode — click for Dark Mode');
    const cycleLabel = i18n.cycleThemeLabel || 'Cycle theme mode';

    const link = document.querySelector('#wp-admin-bar-man-theme-toggle > a');
    if (link) {
      link.setAttribute('aria-pressed', String(resolved === 'dark'));
      link.setAttribute('aria-label', tooltipText);
      link.setAttribute('title', tooltipText);
      link.setAttribute('data-man-tooltip', tooltipText);
      const label = link.querySelector('.man-toggle-label');
      if (label) label.textContent = labelText;
    }

    const custBtn = document.querySelector('.man-customizer-theme-toggle');
    if (custBtn) {
      custBtn.setAttribute('aria-pressed', String(resolved === 'dark'));
      custBtn.setAttribute('aria-label', cycleLabel + ' (' + labelText + ')');
      custBtn.setAttribute('title', labelText);
    }

    const floatBtn = document.querySelector('.man-floating-theme-toggle');
    if (floatBtn) {
      floatBtn.setAttribute('aria-pressed', String(resolved === 'dark'));
      floatBtn.setAttribute('aria-label', cycleLabel + ' (' + labelText + ')');
      floatBtn.setAttribute('title', labelText + ' — ' + cycleLabel);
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

  function clearWpdmAdminClientState(clickSwitch = true) {
    try {
      tryWpdmApiSwitch(false);
    } catch (_err) {}

    if (clickSwitch) {
      try {
        const targets = findWpdmToggleElements();
        const checkbox = targets.find((el) => el.tagName === 'INPUT' && el.type === 'checkbox');
        if (checkbox && checkbox.checked) {
          checkbox.click();
          if (checkbox.checked) {
            checkbox.checked = false;
            checkbox.dispatchEvent(new Event('input', { bubbles: true }));
            checkbox.dispatchEvent(new Event('change', { bubbles: true }));
          }
        } else if (hasActiveWpdmSwitchUI() && targets[0] && typeof targets[0].click === 'function') {
          targets[0].click();
        }
      } catch (_err) {}
    }

    syncWpdmDomAndStorage('light');

    try {
      const sKeys = [];
      for (let i = 0; i < window.sessionStorage.length; i += 1) {
        const sk = window.sessionStorage.key(i);
        if (sk && /^wp[-_]?dark[-_]?mode|^wpdm_/i.test(sk)) {
          sKeys.push(sk);
        }
      }
      sKeys.forEach((sk) => window.sessionStorage.removeItem(sk));
    } catch (_err) {}

    lastWpdmDark = false;
  }

  function syncWpdmState(resolved, _force = false) {
    if (!bridge.syncEnabled || syncingFromExternal) return;
    const isDark = resolved === 'dark';
    const wpdmPresent = hasWpdmBackendPresence();
    // Never write WP Dark Mode classes/cookies/localStorage when WP Dark Mode is frontend-only.
    if (!wpdmPresent) return;

    syncingFromExternal = true;
    if (isDark) {
      root.dataset.manWpdmSynced = '1';
    }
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

  function initWpdmDeactivationInterceptor() {
    if (!bridge.pluginDetected || !bridge.syncEnabled) return;

    const DISABLE_KEYS = [
      'admin_enabled',
      'admin_enabled_dark_mode',
      'enable_backend',
      'backend_enabled',
      'backend_dark_mode',
      'backend_darkmode',
      'enable_backend_darkmode',
      'admin_dark_mode',
      'admin_darkmode',
      'enable_admin',
      'enable_admin_dark_mode',
      'is_admin_dark_mode',
    ];

    const isFalsyFlag = (v) => (
      v === false || v === 0 || v === '0' || v === 'off' || v === 'false' || v === 'no' || v === 'disabled' || v === ''
    );

    const payloadDisablesWpdmBackend = (rawBody) => {
      if (!rawBody) return false;
      try {
        if (typeof rawBody === 'string') {
          const trimmed = rawBody.trim();
          if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
            const scanObj = (obj, depth = 0) => {
              if (!obj || typeof obj !== 'object' || depth > 4) return false;
              for (const [k, v] of Object.entries(obj)) {
                if (DISABLE_KEYS.includes(k) && isFalsyFlag(v)) return true;
                if (v && typeof v === 'object' && scanObj(v, depth + 1)) return true;
              }
              return false;
            };
            return scanObj(JSON.parse(trimmed));
          }
          const params = new URLSearchParams(trimmed);
          for (const key of DISABLE_KEYS) {
            if (params.has(key) && isFalsyFlag(params.get(key))) return true;
          }
        } else if (typeof FormData !== 'undefined' && rawBody instanceof FormData) {
          for (const key of DISABLE_KEYS) {
            if (rawBody.has(key) && isFalsyFlag(rawBody.get(key))) return true;
          }
        }
      } catch (_err) {}
      return false;
    };

    const isWpdmSettingsUrl = (url) => {
      if (!url) return false;
      const u = String(url).toLowerCase();
      return u.includes('wp-dark-mode') || u.includes('wp_dark_mode') || u.includes('wpdm');
    };

    const triggerTopSwitchOffFirst = () => {
      if (syncingFromExternal) return;
      syncingFromExternal = true;
      try {
        clearWpdmAdminClientState(true);
      } finally {
        window.setTimeout(() => { syncingFromExternal = false; }, 500);
      }
    };

    // Passively watch WP Dark Mode REST/AJAX saves so if admin dark mode is being disabled,
    // we switch off WP Dark Mode's top admin bar toggle right away during save.
    if (typeof window.fetch === 'function' && !window.fetch.__manWpdmWrapped) {
      const origFetch = window.fetch;
      const wrappedFetch = function (input, init) {
        try {
          const url = typeof input === 'string' ? input : (input && input.url ? input.url : '');
          const method = String((init && init.method) || (input && input.method) || 'GET').toUpperCase();
          if (method !== 'GET' && method !== 'HEAD') {
            const body = init ? init.body : undefined;
            if (isWpdmSettingsUrl(url) && payloadDisablesWpdmBackend(body)) {
              triggerTopSwitchOffFirst();
            } else if (typeof body === 'string' && /wp[-_]?dark[-_]?mode/i.test(body) && payloadDisablesWpdmBackend(body)) {
              triggerTopSwitchOffFirst();
            }
          }
        } catch (_err) {}
        return origFetch.apply(this, arguments);
      };
      wrappedFetch.__manWpdmWrapped = true;
      window.fetch = wrappedFetch;
    }

    if (typeof window.XMLHttpRequest === 'function' && !window.XMLHttpRequest.prototype.__manWpdmWrapped) {
      const origOpen = window.XMLHttpRequest.prototype.open;
      const origSend = window.XMLHttpRequest.prototype.send;
      window.XMLHttpRequest.prototype.open = function (method, url) {
        this.__manWpdmUrl = url;
        this.__manWpdmMethod = String(method || 'GET').toUpperCase();
        return origOpen.apply(this, arguments);
      };
      window.XMLHttpRequest.prototype.send = function (body) {
        try {
          if (this.__manWpdmMethod && this.__manWpdmMethod !== 'GET' && this.__manWpdmMethod !== 'HEAD') {
            if (
              (isWpdmSettingsUrl(this.__manWpdmUrl) && payloadDisablesWpdmBackend(body)) ||
              (typeof body === 'string' && /wp[-_]?dark[-_]?mode/i.test(body) && payloadDisablesWpdmBackend(body))
            ) {
              triggerTopSwitchOffFirst();
            }
          }
        } catch (_err) {}
        return origSend.apply(this, arguments);
      };
      window.XMLHttpRequest.prototype.__manWpdmWrapped = true;
    }

    // Also handle classic form-based saves on WP Dark Mode settings screens.
    const isWpdmScreen = /page=wp-dark-mode/i.test(window.location.search || '');
    if (isWpdmScreen) {
      document.addEventListener('submit', (event) => {
        const form = event.target;
        if (!(form instanceof HTMLFormElement)) return;
        try {
          const fd = new FormData(form);
          let hasBackendField = false;
          let enabled = false;
          for (const key of DISABLE_KEYS) {
            if (fd.has(key)) {
              hasBackendField = true;
              if (!isFalsyFlag(fd.get(key))) enabled = true;
            }
          }
          if (hasBackendField && !enabled) {
            triggerTopSwitchOffFirst();
          } else if (!hasBackendField) {
            const adminChk = form.querySelector('input[type="checkbox"][name*="admin"], input[type="checkbox"][name*="backend"]');
            if (adminChk && !adminChk.checked) {
              triggerTopSwitchOffFirst();
            }
          }
        } catch (_err) {}
      }, true);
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
    if (cfg.freshSystemMode) {
      try {
        window.localStorage.removeItem(STORAGE_KEY);
      } catch (_err) {}
      const secure = window.location.protocol === 'https:' ? '; Secure' : '';
      document.cookie = COOKIE_KEY + '=; path=/; max-age=0; SameSite=Lax' + secure;
    }

    const storedMode = cfg.freshSystemMode ? 'system' : readStoredMode();
    const explicit = cfg.freshSystemMode ? false : hasExplicitStoredMode();

    // Keep localStorage synchronized with the winning cookie value so stale values never linger.
    const cookieMatch = cfg.freshSystemMode ? null : document.cookie.match(/(?:^|; )man_theme_mode=(light|dark|system)/);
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
    const wpdmCleanupNow = Boolean(bridge.syncEnabled && bridge.wpdmCleanupPending);
    const needsWpdmAlign = bridge.syncEnabled && wpdmBackendActive && (lastWpdmDark !== (initialResolved === 'dark'));

    // If WP Dark Mode backend dark mode was just disabled from settings, turn off its top switch & clear browser state immediately.
    if (wpdmCleanupNow) {
      syncingFromExternal = true;
      try {
        clearWpdmAdminClientState(true);
      } finally {
        window.setTimeout(() => { syncingFromExternal = false; }, 450);
      }
    }

    // Never let WP Dark Mode's saved dark state leave half the screen dark when the user selected Light Mode.
    applyTheme(initialMode, { persist: false, notifyWpdm: needsWpdmAlign && !wpdmCleanupNow, forceWpdmSync: needsWpdmAlign && initialResolved === 'light' });

    const bootStartedAt = Date.now();
    if (wpdmCleanupNow || (needsWpdmAlign && !getWpdmApi())) {
      let attempts = 0;
      const timer = window.setInterval(() => {
        attempts += 1;
        if (getWpdmApi() || findWpdmToggleElements().length > 0) {
          window.clearInterval(timer);
          if (wpdmCleanupNow) {
            clearWpdmAdminClientState(true);
          } else {
            const resolvedNow = resolveTheme(readStoredMode());
            syncWpdmState(resolvedNow, resolvedNow === 'light');
          }
        } else if (attempts >= 20) {
          window.clearInterval(timer);
        }
      }, 200);
    }

    initWpdmDeactivationInterceptor();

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
        // Never overwrite System Mode when another tab's WP Dark Mode key changes automatically.
        if ((root.getAttribute('data-man-mode') || readStoredMode()) === 'system') return;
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

    // True bidirectional sync with WP Dark Mode (only attaches when WP Dark Mode backend is confirmed active).
    if (bridge.syncEnabled && (bridge.backendActive === true || (bridge.backendActive !== false && hasWpdmBackendPresence()))) {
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

        // Keep System Mode locked unless the user explicitly clicked the WP Dark Mode toggle.
        if (currentMode === 'system' && !userClickedWpdm) {
          const expectedDark = currentResolved === 'dark';
          if (nowDark !== expectedDark) {
            syncWpdmState(expectedDark ? 'dark' : 'light', true);
          }
          return;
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
      const colorSchemeMql = window.matchMedia('(prefers-color-scheme: dark)');
      const syncFromOsIfSystem = (forceNotify) => {
        const modeNow = root.getAttribute('data-man-mode') || readStoredMode();
        if (modeNow !== 'system') return;
        const nextResolved = resolveTheme('system');
        const currentResolved = root.getAttribute('data-man-theme');
        if (!forceNotify && currentResolved === nextResolved) return;
        applyTheme('system', {
          persist: false,
          notifyWpdm: Boolean(bridge.syncEnabled && hasWpdmBackendPresence()),
        });
      };

      if (typeof colorSchemeMql.addEventListener === 'function') {
        colorSchemeMql.addEventListener('change', () => syncFromOsIfSystem(true));
      } else if (typeof colorSchemeMql.addListener === 'function') {
        colorSchemeMql.addListener(() => syncFromOsIfSystem(true));
      }

      window.addEventListener('focus', () => syncFromOsIfSystem(false));
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') {
          syncFromOsIfSystem(false);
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

  const ALLOWED_LOGO_FRAMES = new Set(['none', 'rounded', 'circle']);

  function sanitizeLogoFrame(raw) {
    const val = typeof raw === 'string' ? raw.trim().toLowerCase() : 'none';
    return ALLOWED_LOGO_FRAMES.has(val) ? val : 'none';
  }

  function sanitizeHttpUrl(raw) {
    if (typeof raw !== 'string') return '';
    const trimmed = raw.trim();
    if (!trimmed) return '';
    try {
      const parsed = new URL(trimmed);
      if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
        return '';
      }
      // Reconstruct from validated components and strip HTML meta-characters
      // so static analyzers (CodeQL js/xss-through-dom) see strict sanitization.
      const safePath = parsed.pathname.replace(/[<>"']/g, '');
      const safeSearch = parsed.search.replace(/[<>"']/g, '');
      const safeHash = parsed.hash.replace(/[<>"']/g, '');
      return parsed.origin + safePath + safeSearch + safeHash;
    } catch (_err) {
      return '';
    }
  }

  function syncGutenbergWButton(opts) {
    const useLogo = Boolean(opts ? opts.enabled : cfg.customLogoActive);
    const logoUrl = sanitizeHttpUrl(opts ? (opts.url || '') : (cfg.customLogoUrl || ''));
    const logoAlt = String(opts ? (opts.alt || cfg.siteName || 'Logo') : (cfg.customLogoAlt || cfg.siteName || 'Logo'));
    const logoFrame = sanitizeLogoFrame(opts ? opts.frame : cfg.customLogoFrame);
    const valid = useLogo && Boolean(logoUrl);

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
        existingImg.setAttribute('src', logoUrl);
        existingImg.setAttribute('alt', logoAlt);
        existingImg.className = 'man-gutenberg-custom-logo man-logo-frame-' + logoFrame;
      } else {
        const img = document.createElement('img');
        img.setAttribute('src', logoUrl);
        img.setAttribute('alt', logoAlt);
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

  function buildViewSiteIcon(isNewTab) {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('class', 'man-view-site-icon ' + (isNewTab ? 'man-vs-icon-new-tab' : 'man-vs-icon-same'));
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('width', '15');
    svg.setAttribute('height', '15');
    svg.setAttribute('fill', 'none');
    svg.setAttribute('stroke', 'currentColor');
    svg.setAttribute('stroke-width', '2');
    svg.setAttribute('stroke-linecap', 'round');
    svg.setAttribute('stroke-linejoin', 'round');
    svg.setAttribute('aria-hidden', 'true');
    const paths = isNewTab
      ? [
          'M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6',
          'M15 3h6v6',
          'M10 14L21 3',
        ]
      : [
          'M4 6a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2z',
          'M4 9h16',
          'M8.5 14.5h6.5',
          'M12.5 12L15 14.5 12.5 17',
        ];
    paths.forEach((d) => {
      const p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      p.setAttribute('d', d);
      svg.appendChild(p);
    });
    return svg;
  }

  function removeAllViewSiteNodes() {
    ['wp-admin-bar-man-logo-dashboard', 'wp-admin-bar-man-view-site', 'wp-admin-bar-man-view-site-heading', 'wp-admin-bar-man-view-site-same', 'wp-admin-bar-man-view-site-new-tab'].forEach((id) => {
      const el = document.getElementById(id);
      if (el) el.remove();
    });
    document.querySelectorAll('#wp-admin-bar-man-custom-logo .ab-sub-wrapper, #wp-admin-bar-man-view-site-default').forEach((wrap) => {
      if (wrap.id === 'wp-admin-bar-man-view-site-default') {
        wrap.remove();
      } else if (!wrap.querySelector('li')) {
        wrap.remove();
      }
    });
  }

  function ensureSubmenuList(parentLi) {
    if (!parentLi) return null;
    parentLi.classList.add('menupop');
    let subWrap = parentLi.querySelector(':scope > .ab-sub-wrapper');
    if (!subWrap) {
      subWrap = document.createElement('div');
      subWrap.className = 'ab-sub-wrapper';
      parentLi.appendChild(subWrap);
    }
    let subUl = subWrap.querySelector(':scope > .ab-submenu');
    if (!subUl) {
      subUl = document.createElement('ul');
      subUl.className = 'ab-submenu';
      subWrap.appendChild(subUl);
    }
    return subUl;
  }

  function syncAdminBarViewSiteNode(show, position, displayMode, rootList, secondaryList, hasCustomLogo, dashboardHref) {
    removeAllViewSiteNodes();
    const pos = position === 'left' || position === 'right' ? position : 'logo_submenu';
    const hideNativeViewSite = Boolean(show) && !hasCustomLogo && pos === 'logo_submenu';
    if (document.body) {
      document.body.classList.toggle('man-hide-native-view-site', hideNativeViewSite);
    }
    document.getElementById('wp-admin-bar-view-site')?.classList.toggle('man-logo-hidden-native', hideNativeViewSite);
    if (!show) return;

    const mode = displayMode === 'same' || displayMode === 'new_tab' ? displayMode : 'both';
    const showSame = mode === 'both' || mode === 'same';
    const showNewTab = mode === 'both' || mode === 'new_tab';

    const homeUrl = sanitizeHttpUrl(cfg.homeUrl || '') || sanitizeHttpUrl(cfg.adminUrl || '') || '#';
    const labelText = i18n.viewSiteLabel || 'View site';
    const sameTitle = i18n.viewSiteSameTitle || 'View public site (opens in the same tab)';
    const newTabTitle = i18n.viewSiteNewTabTitle || 'View public site (opens in a new tab)';
    const sameText = i18n.openInSameTab || 'Open public site in same tab';
    const newTabText = i18n.openInNewTab || 'Open public site in a new tab';
    const headingText = i18n.viewSiteSubmenuHeading || 'View public site';

    if (pos === 'logo_submenu') {
      const targetParent = hasCustomLogo
        ? document.getElementById('wp-admin-bar-man-custom-logo')
        : document.getElementById('wp-admin-bar-site-name');
      const subUl = ensureSubmenuList(targetParent);
      if (subUl) {
        const dashUrl = (hasCustomLogo ? sanitizeHttpUrl(dashboardHref || '') : '') || sanitizeHttpUrl(cfg.adminUrl || '') || '#';
        const dashText = i18n.goToDashboard || 'Go to Dashboard';
        const dashTitle = i18n.goToDashboardTitle || 'Go to Dashboard (opens in the same tab)';
        const liDash = document.createElement('li');
        liDash.id = 'wp-admin-bar-man-logo-dashboard';
        liDash.className = 'man-view-site-subnode man-logo-dashboard-node man-preserve-color';
        const aDash = document.createElement('a');
        aDash.className = 'ab-item';
        aDash.setAttribute('href', dashUrl);
        aDash.setAttribute('title', dashTitle);
        aDash.appendChild(buildViewSiteIcon(false));
        const dashSpan = document.createElement('span');
        dashSpan.className = 'man-view-site-label';
        dashSpan.textContent = dashText;
        aDash.appendChild(dashSpan);
        liDash.appendChild(aDash);
        subUl.appendChild(liDash);

        if (showSame || showNewTab) {
          const liHeading = document.createElement('li');
          liHeading.id = 'wp-admin-bar-man-view-site-heading';
          liHeading.className = 'man-view-site-heading man-preserve-color';
          const divHeading = document.createElement('div');
          divHeading.className = 'ab-item ab-empty-item';
          const headingSpan = document.createElement('span');
          headingSpan.className = 'man-view-site-heading-text';
          headingSpan.textContent = headingText;
          divHeading.appendChild(headingSpan);
          liHeading.appendChild(divHeading);
          subUl.appendChild(liHeading);
        }
        if (showSame) {
          const liSame = document.createElement('li');
          liSame.id = 'wp-admin-bar-man-view-site-same';
          liSame.className = 'man-view-site-subnode man-view-site-same-node man-preserve-color';
          const aSame = document.createElement('a');
          aSame.className = 'ab-item';
          aSame.setAttribute('href', homeUrl);
          aSame.setAttribute('title', sameTitle);
          aSame.appendChild(buildViewSiteIcon(false));
          const span = document.createElement('span');
          span.className = 'man-view-site-label';
          span.textContent = sameText;
          aSame.appendChild(span);
          liSame.appendChild(aSame);
          subUl.appendChild(liSame);
        }
        if (showNewTab) {
          const liNew = document.createElement('li');
          liNew.id = 'wp-admin-bar-man-view-site-new-tab';
          liNew.className = 'man-view-site-subnode man-view-site-newtab-node man-preserve-color';
          const aNew = document.createElement('a');
          aNew.className = 'ab-item';
          aNew.setAttribute('href', homeUrl);
          aNew.setAttribute('title', newTabTitle);
          aNew.setAttribute('target', '_blank');
          aNew.setAttribute('rel', 'noopener noreferrer');
          aNew.appendChild(buildViewSiteIcon(true));
          const span = document.createElement('span');
          span.className = 'man-view-site-label';
          span.textContent = newTabText;
          aNew.appendChild(span);
          liNew.appendChild(aNew);
          subUl.appendChild(liNew);
        }
        return;
      }
    }

    const isRight = pos === 'right';
    const targetList = isRight ? secondaryList : rootList;
    if (!targetList) return;
    const posClass = isRight ? 'man-view-site-right' : 'man-view-site-left';

    const nodesToAdd = [];
    if (showSame && showNewTab) {
      const liLabel = document.createElement('li');
      liLabel.id = 'wp-admin-bar-man-view-site';
      liLabel.className = 'man-view-site-node man-vs-group-label man-preserve-color ' + posClass;
      const divLabel = document.createElement('div');
      divLabel.className = 'ab-item ab-empty-item';
      const labelSpan = document.createElement('span');
      labelSpan.className = 'man-view-site-label';
      labelSpan.textContent = labelText;
      divLabel.appendChild(labelSpan);
      liLabel.appendChild(divLabel);
      nodesToAdd.push(liLabel);

      const liSame = document.createElement('li');
      liSame.id = 'wp-admin-bar-man-view-site-same';
      liSame.className = 'man-view-site-node man-view-site-same-node man-vs-group-btn man-vs-group-same man-preserve-color ' + posClass;
      const aSame = document.createElement('a');
      aSame.className = 'ab-item';
      aSame.setAttribute('href', homeUrl);
      aSame.setAttribute('title', sameTitle);
      aSame.setAttribute('data-man-tooltip', sameTitle);
      aSame.setAttribute('aria-label', sameTitle);
      aSame.appendChild(buildViewSiteIcon(false));
      const sameSr = document.createElement('span');
      sameSr.className = 'screen-reader-text';
      sameSr.textContent = sameText;
      aSame.appendChild(sameSr);
      liSame.appendChild(aSame);
      nodesToAdd.push(liSame);

      const liNew = document.createElement('li');
      liNew.id = 'wp-admin-bar-man-view-site-new-tab';
      liNew.className = 'man-view-site-node man-view-site-newtab-node man-vs-group-btn man-vs-group-newtab man-preserve-color ' + posClass;
      const aNew = document.createElement('a');
      aNew.className = 'ab-item';
      aNew.setAttribute('href', homeUrl);
      aNew.setAttribute('title', newTabTitle);
      aNew.setAttribute('data-man-tooltip', newTabTitle);
      aNew.setAttribute('aria-label', newTabTitle);
      aNew.setAttribute('target', '_blank');
      aNew.setAttribute('rel', 'noopener noreferrer');
      aNew.appendChild(buildViewSiteIcon(true));
      const newSr = document.createElement('span');
      newSr.className = 'screen-reader-text';
      newSr.textContent = newTabText;
      aNew.appendChild(newSr);
      liNew.appendChild(aNew);
      nodesToAdd.push(liNew);
    } else if (showSame) {
      const liSame = document.createElement('li');
      liSame.id = 'wp-admin-bar-man-view-site';
      liSame.className = 'man-view-site-node man-view-site-same-node man-vs-single man-preserve-color ' + posClass;
      const aSame = document.createElement('a');
      aSame.className = 'ab-item';
      aSame.setAttribute('href', homeUrl);
      aSame.setAttribute('title', sameTitle);
      aSame.setAttribute('data-man-tooltip', sameTitle);
      aSame.appendChild(buildViewSiteIcon(false));
      const span = document.createElement('span');
      span.className = 'man-view-site-label';
      span.textContent = labelText;
      aSame.appendChild(span);
      liSame.appendChild(aSame);
      nodesToAdd.push(liSame);
    } else if (showNewTab) {
      const liNew = document.createElement('li');
      liNew.id = 'wp-admin-bar-man-view-site';
      liNew.className = 'man-view-site-node man-view-site-newtab-node man-vs-single man-preserve-color ' + posClass;
      const aNew = document.createElement('a');
      aNew.className = 'ab-item';
      aNew.setAttribute('href', homeUrl);
      aNew.setAttribute('title', newTabTitle);
      aNew.setAttribute('data-man-tooltip', newTabTitle);
      aNew.setAttribute('target', '_blank');
      aNew.setAttribute('rel', 'noopener noreferrer');
      aNew.appendChild(buildViewSiteIcon(true));
      const span = document.createElement('span');
      span.className = 'man-view-site-label';
      span.textContent = labelText;
      aNew.appendChild(span);
      liNew.appendChild(aNew);
      nodesToAdd.push(liNew);
    }

    if (isRight) {
      const toggleEl = document.getElementById('wp-admin-bar-man-theme-toggle');
      const ref = toggleEl && toggleEl.parentElement === targetList ? toggleEl : targetList.firstChild;
      nodesToAdd.forEach((n) => targetList.insertBefore(n, ref));
    } else {
      const logoEl = document.getElementById('wp-admin-bar-man-custom-logo');
      let ref = logoEl && logoEl.parentElement === targetList ? logoEl.nextSibling : targetList.firstChild;
      nodesToAdd.forEach((n) => {
        targetList.insertBefore(n, ref);
        ref = n.nextSibling;
      });
    }
  }

  function applyAdminBarLogoVisual(opts) {
    const rootList = document.getElementById('wp-admin-bar-root-default');
    const secondaryList = document.getElementById('wp-admin-bar-top-secondary');
    const wpLogoNode = document.getElementById('wp-admin-bar-wp-logo');
    const siteNameNode = document.getElementById('wp-admin-bar-site-name');
    const existingNode = document.getElementById('wp-admin-bar-man-custom-logo');

    const url = sanitizeHttpUrl(opts.url || '');
    const enabled = Boolean(opts.enabled) && Boolean(url);
    const position = opts.position === 'top-right' ? 'top-right' : 'top-left';
    const frame = sanitizeLogoFrame(opts.frame);
    const alt = String((opts.alt || '').trim() || cfg.siteName || 'Logo');
    const safeLink = sanitizeHttpUrl(opts.link || '');
    const href = safeLink || sanitizeHttpUrl(cfg.adminUrl || '') || '#';
    const px = Math.max(16, Math.min(42, parseInt(opts.height, 10) || 22));
    const showViewSite = opts.showViewSite !== false;
    const viewSitePosition = opts.viewSitePosition || 'logo_submenu';
    const viewSiteDisplay = opts.viewSiteDisplay || 'both';

    const barH = (enabled && px > 22 ? Math.max(32, px + 12) : 32) + 'px';
    root.style.setProperty('--man-logo-height', px + 'px');
    root.style.setProperty('--man-adminbar-h', barH);
    root.style.setProperty('--wp-admin--admin-bar--height', barH);

    if (document.body) {
      document.body.classList.toggle('man-has-custom-logo', enabled);
      document.body.classList.toggle('man-custom-logo-left', enabled && position === 'top-left');
    }

    if (!enabled) {
      if (existingNode) existingNode.remove();
      wpLogoNode?.classList.remove('man-logo-hidden-native');
      siteNameNode?.classList.remove('man-logo-hidden-native');
      syncAdminBarViewSiteNode(showViewSite, viewSitePosition, viewSiteDisplay, rootList, secondaryList, false);
      syncGutenbergWButton({ enabled: false, url: '', alt, frame });
      return;
    }

    const logoUsesSubmenu = showViewSite && viewSitePosition === 'logo_submenu';
    let node = existingNode;
    if (!node) {
      node = document.createElement('li');
      node.id = 'wp-admin-bar-man-custom-logo';
      const trigger = document.createElement(logoUsesSubmenu ? 'div' : 'a');
      trigger.className = logoUsesSubmenu ? 'ab-item ab-empty-item' : 'ab-item';
      const img = document.createElement('img');
      img.decoding = 'async';
      trigger.appendChild(img);
      node.appendChild(trigger);
    }

    node.className =
      'man-custom-logo-node man-preserve-color ' +
      (position === 'top-left' ? 'man-logo-left' : 'man-logo-right') +
      (logoUsesSubmenu ? ' man-logo-submenu-mode' : '');
    let trigger = node.querySelector(':scope > .ab-item');
    if (trigger) {
      const tag = trigger.tagName.toLowerCase();
      if (logoUsesSubmenu && tag === 'a') {
        const divTrigger = document.createElement('div');
        divTrigger.className = 'ab-item ab-empty-item';
        while (trigger.firstChild) divTrigger.appendChild(trigger.firstChild);
        trigger.replaceWith(divTrigger);
        trigger = divTrigger;
      } else if (!logoUsesSubmenu && tag !== 'a') {
        const aTrigger = document.createElement('a');
        aTrigger.className = 'ab-item';
        while (trigger.firstChild) aTrigger.appendChild(trigger.firstChild);
        trigger.replaceWith(aTrigger);
        trigger = aTrigger;
      }
      if (logoUsesSubmenu) {
        trigger.removeAttribute('href');
      } else {
        trigger.setAttribute('href', href);
      }
      trigger.setAttribute('title', alt);
    }
    const img = node.querySelector('img');
    if (img) {
      img.setAttribute('src', url);
      img.setAttribute('alt', alt);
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

    syncAdminBarViewSiteNode(showViewSite, viewSitePosition, viewSiteDisplay, rootList, secondaryList, true, href);
    syncGutenbergWButton({ enabled: true, url, alt, frame });
  }

  function updateLogoThumbnail() {
    const urlEl = document.getElementById('man-custom-logo-url');
    const wrap = document.getElementById('man-logo-thumb-wrap');
    const img = document.getElementById('man-logo-thumb-img');
    if (!urlEl || !wrap || !img) return;
    const url = sanitizeHttpUrl(urlEl.value);
    if (url) {
      img.setAttribute('src', url);
      wrap.hidden = false;
    } else {
      img.removeAttribute('src');
      wrap.hidden = true;
    }
  }

  const FIELD_SELECTOR = 'input[data-field], select[data-field], textarea[data-field]';

  function getFieldControl(form, field) {
    if (!form || !field) return null;
    return form.querySelector(
      'input[data-field="' + field + '"], select[data-field="' + field + '"], textarea[data-field="' + field + '"]'
    );
  }

  function readSettingsFormValues(form) {
    const out = {};
    if (!form) return out;
    form.querySelectorAll(FIELD_SELECTOR).forEach((el) => {
      const key = el.getAttribute('data-field');
      if (!key) return;
      if (el.type === 'checkbox') {
        out[key] = Boolean(el.checked);
      } else if (el.type === 'radio') {
        if (el.checked) out[key] = el.value;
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
    const loaderSizePct = Math.max(80, Math.min(220, parseInt(values.loader_size, 10) || 220));
    const topbarSpeedMs = Math.max(400, Math.min(3000, parseInt(values.loader_topbar_speed, 10) || 1150));
    const density = values.menu_density || 'standard';
    const scrollbar = values.scrollbar_style || 'thin';
    const accent = normalizeHex(values.accent_color) || '#4f6ef7';

    root.style.setProperty('--man-sidebar-width', width + 'px');
    root.style.setProperty('--man-menu-font-size', fontSize + 'px');
    root.style.setProperty('--man-loader-scale', String(loaderSizePct / 100));
    root.style.setProperty('--man-topbar-duration', topbarSpeedMs + 'ms');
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

    if (isLivePreview && values.default_theme && values._applyThemeMode) {
      applyTheme(values.default_theme, { persist: false, notifyWpdm: false });
    } else if (!isLivePreview) {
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
      showViewSite: values.custom_logo_show_view_site !== undefined ? Boolean(values.custom_logo_show_view_site) : true,
      viewSitePosition: values.custom_logo_view_site_position || 'logo_submenu',
      viewSiteDisplay: values.custom_logo_view_site_display || 'both',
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
    const showViewSiteEl = document.getElementById('man-custom-logo-show-view-site');
    const viewSitePosEl = document.getElementById('man-custom-logo-view-site-position');
    const viewSiteDisplayEl = document.getElementById('man-custom-logo-view-site-display');

    applyAdminBarLogoVisual({
      enabled: Boolean(enabledEl.checked),
      url: urlEl.value.trim(),
      position: posEl ? posEl.value : 'top-left',
      frame: frameEl ? frameEl.value : 'none',
      alt: altEl ? altEl.value.trim() : '',
      link: linkEl ? linkEl.value.trim() : '',
      height: heightEl ? heightEl.value : 22,
      showViewSite: showViewSiteEl ? Boolean(showViewSiteEl.checked) : true,
      viewSitePosition: viewSitePosEl ? viewSitePosEl.value : 'logo_submenu',
      viewSiteDisplay: viewSiteDisplayEl ? viewSiteDisplayEl.value : 'both',
    });
  }

  function updateFieldResetStates(form) {
    if (!form) return;
    form.querySelectorAll('.man-field-reset-btn[data-reset-field]').forEach((btn) => {
      const field = btn.getAttribute('data-reset-field');
      const def = btn.getAttribute('data-default') ?? '';
      const input = getFieldControl(form, field);
      if (!input) return;
      let isDefault = false;
      if (input.type === 'checkbox') {
        isDefault = (input.checked ? '1' : '0') === def;
      } else if (input.type === 'radio') {
        const checked = form.querySelector('input[type="radio"][data-field="' + field + '"]:checked');
        isDefault = checked ? String(checked.value) === String(def) : false;
      } else if (input.type === 'color') {
        isDefault = input.value.toLowerCase() === def.toLowerCase();
      } else {
        isDefault = String(input.value) === String(def);
      }
      btn.classList.toggle('is-default', isDefault);
    });
  }

  function getPresetColorsFromCard(card) {
    const id = card.getAttribute('data-preset-id');
    const cfgPreset = id && cfg.presets ? cfg.presets[id] : null;
    if (cfgPreset && cfgPreset.colors && typeof cfgPreset.colors === 'object') {
      return { label: cfgPreset.label || id, colors: cfgPreset.colors };
    }
    const rawJson = card.getAttribute('data-preset-colors');
    if (rawJson) {
      try {
        const parsed = JSON.parse(rawJson);
        if (parsed && typeof parsed === 'object') {
          const title = card.querySelector('strong')?.textContent?.trim() || id || '';
          return { label: title, colors: parsed };
        }
      } catch (_err) {}
    }
    return null;
  }

  function updateActivePresetCard(form) {
    if (!form) return;
    const values = readSettingsFormValues(form);
    form.querySelectorAll('.man-preset-card[data-preset-id]').forEach((card) => {
      const preset = getPresetColorsFromCard(card);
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

  function syncLoaderStyleCards(form) {
    if (!form) return;
    const checked = form.querySelector('input[type="radio"][data-field="loader_style"]:checked');
    const activeStyle = checked ? checked.value : '';
    form.querySelectorAll('.man-loader-card[data-loader-style]').forEach((card) => {
      const match = card.getAttribute('data-loader-style') === activeStyle;
      card.classList.toggle('is-active', match);
    });
  }

  function refreshSettingsVisualState(form, applyThemeMode = false) {
    updateFieldResetStates(form);
    updateActivePresetCard(form);
    syncLoaderStyleCards(form);
    updateLogoThumbnail();
    if (livePreviewEnabled) {
      const values = readSettingsFormValues(form);
      values._applyThemeMode = applyThemeMode;
      applySettingsVisual(values, true);
    } else if (cfg.savedSettings) {
      applySettingsVisual(cfg.savedSettings, false);
    }
  }

  function initUnsavedChangesGuard() {
    const form = document.querySelector('.man-settings-form');
    const saveBar = document.getElementById('man-floating-save-bar');
    if (!form || !saveBar) return;

    const trackedFields = () => Array.from(form.querySelectorAll(FIELD_SELECTOR));
    const captureSnapshot = () => trackedFields().map((el) => {
      if (el.type === 'checkbox' || el.type === 'radio') return { el, value: el.checked };
      return { el, value: el.value };
    });

    const initial = captureSnapshot();
    const defaultThemeEl = getFieldControl(form, 'default_theme');
    let lastDefaultTheme = defaultThemeEl ? defaultThemeEl.value : '';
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
      const themeChanged = Boolean(defaultThemeEl && defaultThemeEl.value !== lastDefaultTheme);
      if (defaultThemeEl) lastDefaultTheme = defaultThemeEl.value;
      refreshSettingsVisualState(form, themeChanged);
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
            const hexInput = el.closest('.man-color-control')?.querySelector('.man-color-hex-input');
            if (hexInput) hexInput.value = el.value.toLowerCase();
          }
          if (el.classList.contains('man-range-input')) {
            const out = el.parentElement?.querySelector('.man-range-value');
            const unit = el.getAttribute('data-unit') || 'px';
            if (out) out.textContent = el.value + unit;
          }
        });
        if (cfg.savedSettings) {
          applySettingsVisual(cfg.savedSettings, false);
        }
        syncLoaderStyleCards(form);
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
        const preset = getPresetColorsFromCard(card);
        if (!preset || !preset.colors) return;

        Object.entries(preset.colors).forEach(([field, hex]) => {
          const input = getFieldControl(form, field);
          if (!input) return;
          const normalized = normalizeHex(hex) || String(hex).toLowerCase();
          input.value = normalized;
          const hexInput = input.closest('.man-color-control')?.querySelector('.man-color-hex-input');
          if (hexInput) hexInput.value = normalized.toLowerCase();
        });

        evaluateDirty();
        const tpl = i18n.kitApplied || 'Applied kit: %s';
        showLiveToast(tpl.replace('%s', preset.label || id || ''));
      });
    });

    const closeDelayPresetEl = document.getElementById('man-loader-close-delay-preset');
    const closeDelayInputEl = document.getElementById('man-loader-close-delay');
    const closeDelayCustomWrap = document.getElementById('man-loader-close-delay-custom-wrap');
    const CLOSE_DELAY_PRESETS = new Set(['15', '30', '60', '120', '180', '240', '300', '420', '600', '0']);

    const syncCloseDelayPresetUI = () => {
      if (!closeDelayPresetEl || !closeDelayInputEl || !closeDelayCustomWrap) return;
      const val = String(closeDelayInputEl.value || '').trim();
      if (CLOSE_DELAY_PRESETS.has(val)) {
        closeDelayPresetEl.value = val;
        closeDelayCustomWrap.hidden = true;
      } else {
        closeDelayPresetEl.value = 'custom';
        closeDelayCustomWrap.hidden = false;
      }
    };

    if (closeDelayPresetEl && closeDelayInputEl && closeDelayCustomWrap) {
      let lastCustomDelay = !CLOSE_DELAY_PRESETS.has(String(closeDelayInputEl.value)) && parseInt(closeDelayInputEl.value, 10) >= 5
        ? String(parseInt(closeDelayInputEl.value, 10))
        : '45';

      closeDelayPresetEl.addEventListener('change', () => {
        if (closeDelayPresetEl.value === 'custom') {
          closeDelayCustomWrap.hidden = false;
          const cur = parseInt(closeDelayInputEl.value, 10);
          if (!Number.isFinite(cur) || cur < 5 || CLOSE_DELAY_PRESETS.has(String(cur))) {
            closeDelayInputEl.value = lastCustomDelay;
          }
          closeDelayInputEl.focus();
        } else {
          closeDelayCustomWrap.hidden = true;
          closeDelayInputEl.value = closeDelayPresetEl.value;
        }
        closeDelayInputEl.dispatchEvent(new Event('input', { bubbles: true }));
        closeDelayInputEl.dispatchEvent(new Event('change', { bubbles: true }));
      });

      closeDelayInputEl.addEventListener('input', () => {
        const cur = parseInt(closeDelayInputEl.value, 10);
        if (Number.isFinite(cur) && cur >= 5 && cur <= 3600) {
          lastCustomDelay = String(cur);
        }
      });

      closeDelayInputEl.addEventListener('change', () => {
        if (closeDelayPresetEl.value === 'custom') {
          const cur = parseInt(closeDelayInputEl.value, 10);
          if (!Number.isFinite(cur) || cur < 5) {
            closeDelayInputEl.value = '5';
          } else if (cur > 3600) {
            closeDelayInputEl.value = '3600';
          }
          lastCustomDelay = String(closeDelayInputEl.value);
        }
      });

      syncCloseDelayPresetUI();
    }

    const restoreSingleInput = (field, rawDefault) => {
      const input = getFieldControl(form, field);
      if (!input) return;
      if (input.type === 'checkbox') {
        input.checked = rawDefault === '1' || rawDefault === true || rawDefault === 'true';
      } else if (input.type === 'radio') {
        const targetVal = rawDefault === null || rawDefault === undefined ? '' : String(rawDefault);
        form.querySelectorAll('input[type="radio"][data-field="' + field + '"]').forEach((r) => {
          r.checked = r.value === targetVal;
        });
      } else {
        input.value = rawDefault === null || rawDefault === undefined ? '' : String(rawDefault);
      }
      if (input.type === 'color') {
        const hexInput = input.closest('.man-color-control')?.querySelector('.man-color-hex-input');
        if (hexInput) hexInput.value = input.value.toLowerCase();
      }
      if (input.classList.contains('man-range-input')) {
        const out = input.parentElement?.querySelector('.man-range-value');
        const unit = input.getAttribute('data-unit') || 'px';
        if (out) out.textContent = input.value + unit;
      }
      if (field === 'loader_close_delay') {
        syncCloseDelayPresetUI();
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
    syncLoaderStyleCards(form);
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
        if (sanitizeHttpUrl(urlEl.value) && enabledEl && !enabledEl.checked) {
          enabledEl.checked = true;
        }
        syncLiveAdminBarLogo();
      });
    }

    ['man-custom-logo-enabled', 'man-custom-logo-position', 'man-custom-logo-frame', 'man-custom-logo-alt', 'man-custom-logo-link', 'man-custom-logo-show-view-site', 'man-custom-logo-view-site-position', 'man-custom-logo-view-site-display'].forEach((id) => {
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
        const unit = slider.getAttribute('data-unit') || 'px';
        const minVal = parseInt(slider.min, 10);
        const maxVal = parseInt(slider.max, 10);
        const fallback = slider.id === 'man-loader-size'
          ? 220
          : (slider.id === 'man-loader-topbar-speed' ? 1150 : (slider.id === 'man-menu-font-size' ? 14 : 22));
        const raw = parseInt(slider.value, 10) || fallback;
        const val = Math.max(Number.isNaN(minVal) ? 12 : minVal, Math.min(Number.isNaN(maxVal) ? 3000 : maxVal, raw));
        const output = slider.parentElement?.querySelector('.man-range-value');
        if (output) output.textContent = val + unit;
        if (slider.id === 'man-loader-size' && livePreviewEnabled) {
          root.style.setProperty('--man-loader-scale', String(val / 100));
        } else if (slider.id === 'man-loader-topbar-speed' && livePreviewEnabled) {
          root.style.setProperty('--man-topbar-duration', val + 'ms');
        } else if (slider.id === 'man-menu-font-size' && livePreviewEnabled) {
          root.style.setProperty('--man-menu-font-size', val + 'px');
        } else if (slider.id !== 'man-menu-font-size' && slider.id !== 'man-loader-size' && slider.id !== 'man-loader-topbar-speed') {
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
      if (
        origLink.classList.contains('current') ||
        origLink.getAttribute('aria-current') === 'page' ||
        origLink.parentElement?.classList.contains('current')
      ) {
        link.classList.add('current');
        link.setAttribute('aria-current', 'page');
      }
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

  function initMobileAdminBarScroll() {
    const adminBar = document.getElementById('wpadminbar');
    if (!adminBar) return;
    const quicklinks = adminBar.querySelector('.quicklinks');
    if (!quicklinks || adminBar.dataset.manScrollInit === '1') return;
    adminBar.dataset.manScrollInit = '1';

    const createHelper = (tag, className, attrs = {}) => {
      const el = document.createElement(tag);
      el.className = className + ' man-preserve-color wp-dark-mode-ignore';
      Object.entries(attrs).forEach(([k, v]) => el.setAttribute(k, v));
      return el;
    };

    const createChevronSvg = (direction) => {
      const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      svg.setAttribute('viewBox', '0 0 24 24');
      svg.setAttribute('width', '14');
      svg.setAttribute('height', '14');
      svg.setAttribute('aria-hidden', 'true');
      const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      path.setAttribute('d', direction === 'left' ? 'm15 18-6-6 6-6' : 'm9 18 6-6-6-6');
      svg.appendChild(path);
      return svg;
    };

    const fadeLeft = createHelper('div', 'man-adminbar-fade man-adminbar-fade-left', { 'aria-hidden': 'true' });
    const fadeRight = createHelper('div', 'man-adminbar-fade man-adminbar-fade-right', { 'aria-hidden': 'true' });

    const leftLabel = i18n.scrollBarLeft || 'Scroll admin bar left';
    const rightLabel = i18n.scrollBarRight || 'Scroll admin bar right';
    const prevBtn = createHelper('button', 'man-adminbar-scroll-btn man-adminbar-scroll-prev', {
      type: 'button',
      'aria-label': leftLabel,
      title: leftLabel,
    });
    prevBtn.appendChild(createChevronSvg('left'));

    const nextBtn = createHelper('button', 'man-adminbar-scroll-btn man-adminbar-scroll-next', {
      type: 'button',
      'aria-label': rightLabel,
      title: rightLabel,
    });
    nextBtn.appendChild(createChevronSvg('right'));

    const progressTrack = createHelper('div', 'man-adminbar-progress', { 'aria-hidden': 'true' });
    const progressThumb = createHelper('div', 'man-adminbar-progress-thumb', { 'aria-hidden': 'true' });
    progressTrack.appendChild(progressThumb);

    adminBar.appendChild(fadeLeft);
    adminBar.appendChild(fadeRight);
    adminBar.appendChild(prevBtn);
    adminBar.appendChild(nextBtn);
    adminBar.appendChild(progressTrack);

    const isMobile = () => window.innerWidth <= 782;
    const usesFloatingSubmenus = () => isMobile() || adminBar.classList.contains('is-overflowing');
    const rootList = document.getElementById('wp-admin-bar-root-default');
    const secList = document.getElementById('wp-admin-bar-top-secondary');
    let rafId = 0;

    // Floating tooltip element so [data-man-tooltip] labels never clip on overflowing desktop bars.
    const floatingTooltip = document.createElement('div');
    floatingTooltip.className = 'man-adminbar-floating-tooltip man-preserve-color wp-dark-mode-ignore';
    floatingTooltip.setAttribute('aria-hidden', 'true');
    document.body.appendChild(floatingTooltip);

    const hideFloatingTooltip = () => {
      floatingTooltip.classList.remove('is-visible');
    };

    const showFloatingTooltip = (el) => {
      if (isMobile() || !adminBar.classList.contains('is-overflowing')) {
        hideFloatingTooltip();
        return;
      }
      const text = el.getAttribute('data-man-tooltip');
      if (!text) return;
      floatingTooltip.textContent = text;
      floatingTooltip.style.left = '8px';
      floatingTooltip.style.top = (Math.round(adminBar.getBoundingClientRect().bottom) + 6) + 'px';
      floatingTooltip.classList.add('is-visible');
      const rect = el.getBoundingClientRect();
      const vw = window.innerWidth || document.documentElement.clientWidth || 1024;
      const ttW = floatingTooltip.offsetWidth || 160;
      const margin = 8;
      const idealLeft = rect.left + rect.width / 2 - ttW / 2;
      const clampedLeft = Math.max(margin, Math.min(vw - ttW - margin, Math.round(idealLeft)));
      floatingTooltip.style.left = clampedLeft + 'px';
    };

    const getScrollMetrics = () => {
      const mobile = isMobile();
      const rootW = rootList ? rootList.scrollWidth : 0;
      const secW = secList ? secList.scrollWidth : 0;
      const sumW = !mobile && (rootW + secW) > 0 ? (rootW + secW) : 0;
      const totalW = Math.max(quicklinks.scrollWidth, sumW);
      const clientW = quicklinks.clientWidth || adminBar.clientWidth || window.innerWidth;
      const maxScroll = Math.max(0, totalW - clientW);
      const isRtl = window.getComputedStyle(quicklinks).direction === 'rtl';
      const rawLeft = quicklinks.scrollLeft;
      const offset = isRtl ? Math.min(maxScroll, Math.abs(rawLeft)) : Math.max(0, Math.min(maxScroll, rawLeft));
      return { maxScroll, totalW, clientW, offset, isRtl };
    };

    const updateScrollState = () => {
      rafId = 0;
      const { maxScroll, totalW, clientW, offset } = getScrollMetrics();
      const overflowing = maxScroll > 2;
      const canScrollLeft = overflowing && offset > 2;
      const canScrollRight = overflowing && offset < maxScroll - 2;

      const wasOverflowing = adminBar.classList.contains('is-overflowing');
      adminBar.classList.toggle('is-overflowing', overflowing);
      adminBar.classList.toggle('is-scrolled-left', canScrollLeft);
      fadeLeft.classList.toggle('is-visible', canScrollLeft);
      prevBtn.classList.toggle('is-visible', canScrollLeft);
      fadeRight.classList.toggle('is-visible', canScrollRight);
      nextBtn.classList.toggle('is-visible', canScrollRight);

      if (!overflowing) {
        if (quicklinks.scrollLeft !== 0) {
          quicklinks.scrollLeft = 0;
        }
        hideFloatingTooltip();
        if (wasOverflowing && !isMobile()) {
          syncOpenSubmenus();
        }
        return;
      }

      const padLeft = isMobile() ? 46 : 0;
      const trackW = progressTrack.clientWidth || Math.max(1, clientW - padLeft);
      const visibleRatio = Math.max(0.16, Math.min(1, clientW / Math.max(1, totalW)));
      const thumbW = Math.round(trackW * visibleRatio);
      const ratio = maxScroll > 0 ? offset / maxScroll : 0;
      const maxShift = Math.max(0, trackW - thumbW);
      progressThumb.style.width = thumbW + 'px';
      progressThumb.style.transform = 'translateX(' + Math.round(ratio * maxShift) + 'px)';
    };

    const scheduleUpdate = () => {
      if (!rafId) rafId = window.requestAnimationFrame(updateScrollState);
    };

    const scrollByStep = (direction) => {
      const step = Math.max(140, Math.round(quicklinks.clientWidth * 0.65));
      const { isRtl } = getScrollMetrics();
      const delta = direction === 'left' ? -step : step;
      quicklinks.scrollBy({
        left: isRtl ? -delta : delta,
        behavior: 'smooth',
      });
    };

    prevBtn.addEventListener('click', (event) => {
      event.preventDefault();
      event.stopPropagation();
      closeMobileSubmenus();
      hideFloatingTooltip();
      scrollByStep('left');
    });

    nextBtn.addEventListener('click', (event) => {
      event.preventDefault();
      event.stopPropagation();
      closeMobileSubmenus();
      hideFloatingTooltip();
      scrollByStep('right');
    });

    // Convert vertical mouse wheel to smooth horizontal scroll whenever the admin bar overflows.
    adminBar.addEventListener('wheel', (event) => {
      if (event.target && event.target.closest && event.target.closest('.ab-sub-wrapper')) return;
      const { maxScroll, isRtl } = getScrollMetrics();
      if (maxScroll <= 2) return;
      if (Math.abs(event.deltaY) > Math.abs(event.deltaX)) {
        event.preventDefault();
        closeMobileSubmenus();
        hideFloatingTooltip();
        const delta = isRtl ? -event.deltaY : event.deltaY;
        if (typeof quicklinks.scrollBy === 'function') {
          quicklinks.scrollBy({ left: delta, behavior: 'auto' });
        } else {
          quicklinks.scrollLeft += delta;
        }
      }
    }, { passive: false });

    // Floating submenu positioning so dropdowns escape horizontal overflow-x clipping on mobile and desktop.
    const topLevelSelector = '#wp-admin-bar-root-default > li.menupop, #wp-admin-bar-top-secondary > li.menupop';

    const resetSubmenuPosition = (sub) => {
      if (!sub) return;
      sub.style.removeProperty('left');
      sub.style.removeProperty('right');
      sub.style.removeProperty('top');
    };

    const closeMobileSubmenus = (exceptLi = null) => {
      adminBar.querySelectorAll(topLevelSelector).forEach((item) => {
        if (item === exceptLi) return;
        item.classList.remove('hover');
        resetSubmenuPosition(item.querySelector(':scope > .ab-sub-wrapper'));
      });
    };

    const positionSubmenu = (li, forceOpen = false) => {
      if (!li || !usesFloatingSubmenus()) return;
      const sub = li.querySelector(':scope > .ab-sub-wrapper');
      if (!sub) return;
      if (!forceOpen && !li.classList.contains('hover') && !li.matches(':hover')) {
        resetSubmenuPosition(sub);
        return;
      }
      const rect = li.getBoundingClientRect();
      const barBottom = Math.max(0, Math.round(adminBar.getBoundingClientRect().bottom)) || (isMobile() ? 46 : 32);
      const vw = window.innerWidth || document.documentElement.clientWidth || 360;
      const margin = 8;
      // Temporarily align left to measure rendered width accurately.
      sub.style.top = barBottom + 'px';
      sub.style.right = 'auto';
      sub.style.left = margin + 'px';
      const subW = Math.min(sub.offsetWidth || 220, vw - (margin * 2));
      const isRightGroup = Boolean(li.closest('#wp-admin-bar-top-secondary'));
      const idealLeft = isRightGroup ? Math.round(rect.right - subW) : Math.round(rect.left);
      const clampedLeft = Math.max(margin, Math.min(vw - subW - margin, idealLeft));
      sub.style.left = clampedLeft + 'px';
    };

    const syncOpenSubmenus = () => {
      if (!usesFloatingSubmenus()) {
        adminBar.querySelectorAll(topLevelSelector).forEach((item) => {
          resetSubmenuPosition(item.querySelector(':scope > .ab-sub-wrapper'));
        });
        return;
      }
      const openItems = adminBar.querySelectorAll('#wp-admin-bar-root-default > li.menupop.hover, #wp-admin-bar-top-secondary > li.menupop.hover, #wp-admin-bar-root-default > li.menupop:hover, #wp-admin-bar-top-secondary > li.menupop:hover');
      openItems.forEach((item) => positionSubmenu(item));
    };

    // Watch .hover class toggles produced by WordPress core admin-bar.js on tap/hover.
    const hoverObserver = new MutationObserver((mutations) => {
      if (!usesFloatingSubmenus()) return;
      for (const m of mutations) {
        if (m.type === 'attributes' && m.attributeName === 'class' && m.target instanceof HTMLElement) {
          if (m.target.matches(topLevelSelector)) {
            if (m.target.classList.contains('hover')) {
              closeMobileSubmenus(m.target);
              positionSubmenu(m.target, true);
            } else if (!m.target.matches(':hover')) {
              resetSubmenuPosition(m.target.querySelector(':scope > .ab-sub-wrapper'));
            }
          }
        }
      }
    });

    const bindDesktopHover = (li) => {
      if (li.dataset.manDesktopHover === '1') return;
      li.dataset.manDesktopHover = '1';
      li.addEventListener('mouseenter', () => {
        if (!isMobile() && adminBar.classList.contains('is-overflowing')) {
          positionSubmenu(li, true);
        }
      });
      li.addEventListener('focusin', () => {
        if (!isMobile() && adminBar.classList.contains('is-overflowing')) {
          positionSubmenu(li, true);
        }
      });
      li.addEventListener('mouseleave', () => {
        if (!isMobile() && !li.classList.contains('hover')) {
          resetSubmenuPosition(li.querySelector(':scope > .ab-sub-wrapper'));
        }
      });
    };

    const bindTooltipItems = () => {
      adminBar.querySelectorAll('.ab-item[data-man-tooltip]').forEach((item) => {
        if (item.dataset.manTooltipBound === '1') return;
        item.dataset.manTooltipBound = '1';
        item.addEventListener('mouseenter', () => showFloatingTooltip(item));
        item.addEventListener('focusin', () => showFloatingTooltip(item));
        item.addEventListener('mouseleave', hideFloatingTooltip);
        item.addEventListener('focusout', hideFloatingTooltip);
        item.addEventListener('click', hideFloatingTooltip);
      });
    };

    const observeMenuItems = () => {
      adminBar.querySelectorAll(topLevelSelector).forEach((li) => {
        if (li.dataset.manHoverObs !== '1') {
          li.dataset.manHoverObs = '1';
          hoverObserver.observe(li, { attributes: true, attributeFilter: ['class'] });
        }
        bindDesktopHover(li);
      });
      bindTooltipItems();
    };
    observeMenuItems();

    // Ensure taps/clicks reliably open/position submenus even when parent scrolls slightly.
    quicklinks.addEventListener('click', (event) => {
      if (!usesFloatingSubmenus()) return;
      const target = event.target instanceof Element ? event.target : null;
      if (!target) return;
      if (target.closest('.ab-sub-wrapper')) return;
      const li = target.closest(topLevelSelector);
      if (!li) return;
      window.requestAnimationFrame(() => {
        if (li.classList.contains('hover')) {
          closeMobileSubmenus(li);
          positionSubmenu(li, true);
        }
      });
    });

    const menuToggleLink = adminBar.querySelector('#wp-admin-bar-menu-toggle > a');
    if (menuToggleLink) {
      menuToggleLink.addEventListener('click', () => {
        if (usesFloatingSubmenus()) closeMobileSubmenus();
        hideFloatingTooltip();
      });
    }

    document.addEventListener('click', (event) => {
      if (!usesFloatingSubmenus()) return;
      if (event.target instanceof Element && event.target.closest('#wpadminbar')) return;
      closeMobileSubmenus();
      hideFloatingTooltip();
    });

    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape') {
        hideFloatingTooltip();
        if (usesFloatingSubmenus()) {
          closeMobileSubmenus();
        }
      }
    });

    quicklinks.addEventListener('scroll', () => {
      scheduleUpdate();
      hideFloatingTooltip();
      if (usesFloatingSubmenus()) {
        closeMobileSubmenus();
      }
    }, { passive: true });

    window.addEventListener('resize', () => {
      scheduleUpdate();
      hideFloatingTooltip();
      if (usesFloatingSubmenus()) {
        syncOpenSubmenus();
      } else {
        closeMobileSubmenus();
        syncOpenSubmenus();
      }
    }, { passive: true });

    if (typeof ResizeObserver === 'function') {
      const ro = new ResizeObserver(scheduleUpdate);
      ro.observe(adminBar);
      ro.observe(quicklinks);
      if (rootList) ro.observe(rootList);
      if (secList) ro.observe(secList);
    }

    // Recalculate if third-party plugins inject admin bar nodes asynchronously.
    const nodeObserver = new MutationObserver(() => {
      observeMenuItems();
      scheduleUpdate();
    });
    if (rootList) nodeObserver.observe(rootList, { childList: true });
    if (secList) nodeObserver.observe(secList, { childList: true });

    if (document.fonts && typeof document.fonts.ready?.then === 'function') {
      document.fonts.ready.then(scheduleUpdate).catch(() => {});
    }

    window.addEventListener('load', scheduleUpdate, { once: true });
    scheduleUpdate();
  }

  function initResponsiveTableWrappers() {
    if (!document.body) return;
    const supportedScreens = [
      'edit-php',
      'upload-php',
      'users-php',
      'edit-comments-php',
      'edit-tags-php',
      'site-users-php',
      'sites-php',
    ];
    if (!supportedScreens.some((cls) => document.body.classList.contains(cls))) return;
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
          const isLight = root.getAttribute('data-man-theme') === 'light';
          if (detectWpdmAdminSpecificDark()) return true;
          const hasGenericMarker = hasLingeringWpdmDomDark();
          const hasSwitchOn = hasActiveWpdmSwitchUI();

          if (bridge.backendActive === true) {
            return hasGenericMarker || hasSwitchOn;
          }

          // In Light Mode, detect lingering WP Dark Mode interference EVEN when backendActive === false
          // (e.g. admin dark mode was turned off from the left menu without flipping the top switch off first).
          if (isLight && (hasGenericMarker || hasSwitchOn)) {
            return true;
          }

          if (isLight && bridge.pluginDetected && detectExternalDarkModeEffect()) {
            return true;
          }

          return false;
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

    const syncDismissedRuntimeBox = () => {
      const box = document.getElementById('man-dismissed-runtime-notices');
      if (!box) return;
      let hasDismissed = false;
      try {
        for (let i = 0; i < window.sessionStorage.length; i += 1) {
          const k = window.sessionStorage.key(i);
          if (k && k.startsWith('man_rt_conflict_dismissed_') && window.sessionStorage.getItem(k) === '1') {
            hasDismissed = true;
            break;
          }
        }
      } catch (_err) {}
      box.hidden = !hasDismissed;
    };

    const restoreBtn = document.getElementById('man-restore-runtime-notices-btn');
    if (restoreBtn) {
      restoreBtn.addEventListener('click', () => {
        try {
          const keysToRemove = [];
          for (let i = 0; i < window.sessionStorage.length; i += 1) {
            const k = window.sessionStorage.key(i);
            if (k && k.startsWith('man_rt_conflict_dismissed_')) {
              keysToRemove.push(k);
            }
          }
          keysToRemove.forEach((k) => window.sessionStorage.removeItem(k));
        } catch (_err) {}
        syncDismissedRuntimeBox();
        showLiveToast(i18n.noticesRestored || 'Conflict warning banner restored.');
        checkAndWarn();
      });
    }

    let checkTimer = null;
    const scheduleCheck = (delay = 140) => {
      if (checkTimer) window.clearTimeout(checkTimer);
      checkTimer = window.setTimeout(checkAndWarn, delay);
    };

    const checkAndWarn = () => {
      syncDismissedRuntimeBox();
      const found = [];
      for (const probe of probes) {
        if (probe.check()) {
          if (!reportedByPhp.has(probe.slug)) {
            found.push(probe);
          }
        }
      }

      // Generic fallback: detect any unknown plugin/extension visibly darkening wp-admin in Light Mode.
      if (!found.length && !reportedByPhp.size && detectExternalDarkModeEffect()) {
        found.push({
          slug: 'external-dark-mode',
          name: i18n.externalDarkMode || 'External dark mode',
        });
      }

      const existing = document.getElementById('man-runtime-conflict-notice');
      if (!found.length) {
        if (existing) existing.remove();
        return;
      }

      const sig = found.map((f) => f.slug).sort().join(',');
      const dismissKey = 'man_rt_conflict_dismissed_' + sig;
      try {
        if (window.sessionStorage.getItem(dismissKey) === '1') return;
      } catch (_err) {}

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
      const isStaleWpdm =
        root.getAttribute('data-man-theme') === 'light' &&
        bridge.backendActive === false &&
        found.some((f) => f.slug === 'wp-dark-mode');
      desc.textContent = isStaleWpdm
        ? (i18n.conflictWpdmStaleBody ||
          'WP Dark Mode appears disabled in settings, but its admin bar switch or browser dark state is still active on this page. Turn off the WP Dark Mode switch in the top admin bar or reload after clearing browser state so Light Mode works correctly.')
        : (i18n.conflictBody ||
          'Another dark mode plugin or browser extension is active on this page. Having both enabled can prevent Light Mode from working correctly.');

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
        syncDismissedRuntimeBox();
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

    const conflictObs = new MutationObserver(() => scheduleCheck(180));
    const conflictFilter = Array.from(new Set(['data-man-theme', 'class', 'style'].concat(getWpdmAttrs())));
    conflictObs.observe(root, { attributes: true, attributeFilter: conflictFilter });
    if (document.body) {
      conflictObs.observe(document.body, { attributes: true, attributeFilter: conflictFilter });
    }

    syncDismissedRuntimeBox();
    window.setTimeout(checkAndWarn, 100);
    window.setTimeout(checkAndWarn, 1200);
    window.setTimeout(checkAndWarn, 2600);
  }

  function initDashboardDarkModeFixer() {
    if (!document.body) return;
    if (isBraveEditorPage()) return;
    const originals = new WeakMap();
    const fixedEls = new Set();
    const boundIframes = new WeakSet();
    let scanTimer = null;
    let isRunning = false;
    let lastTheme = null;

    const smartColorFix = cfg.smartDarkColorFix !== false;
    const SKIP_TAGS = new Set([
      'IMG', 'SVG', 'PATH', 'CIRCLE', 'RECT', 'LINE', 'POLYGON', 'POLYLINE',
      'CANVAS', 'VIDEO', 'AUDIO', 'IFRAME', 'SELECT', 'TEXTAREA',
      'OPTION', 'STYLE', 'SCRIPT', 'NOSCRIPT', 'BR', 'HR', 'OBJECT', 'EMBED',
    ]);
    const SKIP_SELECTOR = [
      '.man-settings-wrap',
      '.man-preserve-color',
      '.wp-dark-mode-ignore',
      '.wp-color-result',
      '.wp-picker-container',
      '.man-swatch-preview',
      '.man-preset-swatches',
      '.man-loader-overlay',
      '.man-loader-topbar',
      '.man-loader-close',
      '.dashicons',
      '.ab-icon',
      '.button-primary',
      '.button-link-delete',
      '.components-color-picker',
      '.CodeMirror',
      '.cm-editor',
      '.ace_editor',
      '.mce-content-body',
      '[contenteditable="true"]',
      '.block-editor-writing-flow',
      '#customize-preview',
      '.man-customizer-theme-toggle',
      '.man-floating-theme-toggle',
      '.customize-controls-close',
      '.devices',
      '#adminmenumain',
      '#wpadminbar',
      '#wpfooter',
      '[role="dialog"]:not(.media-modal)',
      '[role="alertdialog"]',
      'dialog',
      '[aria-modal="true"]:not(.media-modal)',
      '.media-modal .attachment .attachment-preview',
      '.media-modal .attachment .check',
      '.media-modal .attachment .filename',
      '.media-modal .edit-attachment-frame .attachment-media-view .thumbnail',
      '.media-modal-close',
      '[class*="inactivity"]',
      '[id*="inactivity"]',
      // Note: Do not match generic [class*="overlay"] / [id*="overlay"] ancestors in SKIP_SELECTOR,
      // because plugins whose slug/wrapper contains "overlay" (e.g. hide-video-overlay) would otherwise
      // skip dark-mode inline background and contrast fixes for their entire settings page.
      // Real modal/fullscreen overlay backdrops are skipped per-element inside applyFixToElement().
      '[class*="backdrop"]',
      '[id*="backdrop"]',
    ].join(', ');
    const PORTAL_SELECTOR = [
      '.components-popover__content',
      '.components-dropdown__content',
      '.components-dropdown-menu__menu',
      '.editor-preview-dropdown__menu',
      '.components-modal__frame',
      '.media-modal .media-frame-menu',
      '.media-modal .media-menu',
      '.media-modal .media-frame-content',
      '.media-modal .media-frame-toolbar',
      '.media-modal .media-sidebar',
      '[data-wp-component="Popover"]',
      '[data-wp-component="Menu"]',
      '[data-wp-component="DropdownMenu"]',
      '[role="menu"]:not(#adminmenu):not(.wp-submenu):not(.ab-submenu)',
      '[role="listbox"]',
      '[data-floating-ui-portal]',
      '.select2-dropdown',
      '.ui-autocomplete',
      '.tippy-box',
    ].join(', ');
    const SCAN_SELECTOR = [
      'h1', 'h2', 'h3', 'h4', 'h5', 'h6',
      'button', '.js-update-details-toggle', 'a',
      'p', 'li', 'span', 'div', 'section', 'article', 'aside', 'header', 'footer',
      'table', 'thead', 'tbody', 'tfoot', 'tr', 'th', 'td',
      'blockquote', 'fieldset', 'ul', 'ol', 'strong', 'small', 'label',
      'code', 'pre', 'dt', 'dd', 'em', 'b', 'i', 'caption', 'legend',
      'summary', 'details', 'output', 'time', 'mark',
    ].concat(
      smartColorFix
        ? ['input[type="text"]', 'input:not([type])', 'input[type="search"]', 'input[type="url"]', 'input[type="email"]', 'input[type="number"]']
        : []
    ).join(', ');
    const SYNC_VAR_NAMES = [
      '--man-canvas', '--man-surface', '--man-surface-subtle',
      '--man-border', '--man-text', '--man-text-muted',
      '--man-link', '--man-link-hover', '--man-accent', '--man-accent-hover',
    ];

    const getActiveTheme = () => {
      const attr = root.getAttribute('data-man-theme');
      if (attr === 'dark' || attr === 'light') return attr;
      if (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches) {
        return 'dark';
      }
      return 'light';
    };

    const parseRgba = (str) => {
      if (!str || str === 'transparent') return null;
      const comma = str.match(/rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)(?:\s*,\s*([\d.]+))?\s*\)/i);
      const space = !comma
        ? str.match(/rgba?\(\s*([\d.]+)\s+([\d.]+)\s+([\d.]+)(?:\s*\/\s*([\d.]+%?))?\s*\)/i)
        : null;
      const m = comma || space;
      if (!m) return null;
      let alpha = 1;
      if (m[4] !== undefined) {
        alpha = m[4].endsWith('%') ? parseFloat(m[4]) / 100 : parseFloat(m[4]);
      }
      return {
        r: Math.min(255, Math.max(0, parseFloat(m[1]))),
        g: Math.min(255, Math.max(0, parseFloat(m[2]))),
        b: Math.min(255, Math.max(0, parseFloat(m[3]))),
        a: Math.min(1, Math.max(0, Number.isFinite(alpha) ? alpha : 1)),
      };
    };

    const luminance = (c) => {
      const ch = (v) => {
        const s = v / 255;
        return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
      };
      return 0.2126 * ch(c.r) + 0.7152 * ch(c.g) + 0.0722 * ch(c.b);
    };

    const contrastRatio = (c1, c2) => {
      const l1 = luminance(c1);
      const l2 = luminance(c2);
      return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
    };

    const alphaBlend = (fg, bg) => {
      const a = fg.a;
      if (a >= 0.999) return { r: fg.r, g: fg.g, b: fg.b, a: 1 };
      const outA = a + bg.a * (1 - a);
      if (outA <= 0) return { r: bg.r, g: bg.g, b: bg.b, a: 0 };
      return {
        r: (fg.r * a + bg.r * bg.a * (1 - a)) / outA,
        g: (fg.g * a + bg.g * bg.a * (1 - a)) / outA,
        b: (fg.b * a + bg.b * bg.a * (1 - a)) / outA,
        a: outA,
      };
    };

    const getFallbackBg = (theme) => {
      const bodyBg = parseRgba(window.getComputedStyle(document.body).backgroundColor);
      if (bodyBg && bodyBg.a >= 0.9) return bodyBg;
      const htmlBg = parseRgba(window.getComputedStyle(root).backgroundColor);
      if (htmlBg && htmlBg.a >= 0.9) return htmlBg;
      return theme === 'dark'
        ? { r: 22, g: 24, b: 29, a: 1 }
        : { r: 243, g: 245, b: 250, a: 1 };
    };

    const getEffectiveBg = (el, fallbackBg) => {
      const layers = [];
      let cur = el;
      let steps = 0;
      while (cur && cur.nodeType === 1 && steps < 20) {
        const bg = parseRgba(window.getComputedStyle(cur).backgroundColor);
        if (bg && bg.a > 0.02) {
          layers.push(bg);
          if (bg.a >= 0.99) break;
        }
        cur = cur.parentElement;
        steps += 1;
      }
      let out = fallbackBg;
      for (let i = layers.length - 1; i >= 0; i -= 1) {
        out = alphaBlend(layers[i], out);
      }
      return out;
    };

    const hasDirectText = (el) => {
      for (let n = el.firstChild; n; n = n.nextSibling) {
        if (n.nodeType === 3 && n.nodeValue && n.nodeValue.trim().length > 0) {
          return true;
        }
      }
      return false;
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
        btColor: el.style.getPropertyValue('border-top-color'),
        btColorPrio: el.style.getPropertyPriority('border-top-color'),
        brColor: el.style.getPropertyValue('border-right-color'),
        brColorPrio: el.style.getPropertyPriority('border-right-color'),
        bbColor: el.style.getPropertyValue('border-bottom-color'),
        bbColorPrio: el.style.getPropertyPriority('border-bottom-color'),
        blColor: el.style.getPropertyValue('border-left-color'),
        blColorPrio: el.style.getPropertyPriority('border-left-color'),
      });
    };

    const restoreAll = () => {
      fixedEls.forEach((el) => {
        const orig = originals.get(el);
        if (orig) {
          const restoreProp = (prop, val, prio) => {
            if (val) el.style.setProperty(prop, val, prio);
            else el.style.removeProperty(prop);
          };
          restoreProp('background-color', orig.bg, orig.bgPrio);
          restoreProp('background-image', orig.bgImg, orig.bgImgPrio);
          restoreProp('color', orig.color, orig.colorPrio);
          restoreProp('border-color', orig.borderColor, orig.borderColorPrio);
          restoreProp('border-top-color', orig.btColor, orig.btColorPrio);
          restoreProp('border-right-color', orig.brColor, orig.brColorPrio);
          restoreProp('border-bottom-color', orig.bbColor, orig.bbColorPrio);
          restoreProp('border-left-color', orig.blColor, orig.blColorPrio);
        }
        el.removeAttribute('data-man-dark-fix');
        el.removeAttribute('data-man-contrast-fix');
      });
      fixedEls.clear();
    };

    const isLightGradient = (bgImg) => {
      if (!bgImg || !bgImg.includes('gradient')) return false;
      const matches = bgImg.match(/rgba?\([^)]+\)/gi);
      if (!matches || matches.length < 2) return false;
      let checked = 0;
      for (let i = 0; i < matches.length; i += 1) {
        const c = parseRgba(matches[i]);
        if (!c || c.a < 0.35) continue;
        checked += 1;
        const spread = Math.max(c.r, c.g, c.b) - Math.min(c.r, c.g, c.b);
        if (luminance(c) < 0.65 || spread > 28) return false;
      }
      return checked >= 2;
    };

    const darkenNeutralBorders = (el, cs) => {
      const sides = [
        ['border-top-color', cs.borderTopWidth, cs.borderTopColor],
        ['border-right-color', cs.borderRightWidth, cs.borderRightColor],
        ['border-bottom-color', cs.borderBottomWidth, cs.borderBottomColor],
        ['border-left-color', cs.borderLeftWidth, cs.borderLeftColor],
      ];
      sides.forEach(([prop, widthStr, colorStr]) => {
        if ((parseFloat(widthStr) || 0) <= 0) return;
        const c = parseRgba(colorStr);
        if (!c || c.a <= 0.05) return;
        const spread = Math.max(c.r, c.g, c.b) - Math.min(c.r, c.g, c.b);
        // Preserve vivid colored accent borders (e.g. KPI card left stripe in Video Scanner Fix).
        if (spread > 28) return;
        el.style.setProperty(prop, 'var(--man-border)', 'important');
      });
    };

    const isLinkLike = (el) => {
      if (el.tagName === 'A') {
        if (el.classList.contains('button') || el.classList.contains('button-primary') ||
            el.classList.contains('button-secondary') || el.classList.contains('page-title-action') ||
            el.classList.contains('nav-tab')) {
          return false;
        }
        return true;
      }
      return el.classList.contains('button-link') || el.classList.contains('js-update-details-toggle');
    };

    const applyFixToElement = (el, theme, fallbackBg, allowFixed = false) => {
      if (!el || el.nodeType !== 1 || SKIP_TAGS.has(el.tagName)) return;
      if (el.closest(SKIP_SELECTOR)) return;

      const isCoreOrEditorButton =
        el.tagName === 'BUTTON' &&
        !isLinkLike(el) &&
        (el.classList.contains('components-button') ||
          el.classList.contains('button') ||
          el.classList.contains('button-primary') ||
          el.classList.contains('button-secondary') ||
          el.classList.contains('button-hero') ||
          el.classList.contains('button-link-delete'));
      if (isCoreOrEditorButton) return;

      const isTextInput = el.tagName === 'INPUT';
      if (isTextInput) {
        if (!smartColorFix) return;
        const inputType = (el.getAttribute('type') || 'text').toLowerCase();
        if (!['text', 'search', 'url', 'email', 'number'].includes(inputType)) return;
      }

      const cs = window.getComputedStyle(el);
      if (cs.display === 'none' || cs.visibility === 'hidden') return;
      // Skip fullscreen fixed overlays unless explicitly scanning a floating portal popover/menu.
      if (cs.position === 'fixed' && !allowFixed) return;
      // Skip genuine floating/modal overlay backdrops without blocking normal plugin pages
      // whose class or id happens to contain "overlay" (e.g. hide-video-overlay settings).
      if (!allowFixed && cs.position === 'absolute') {
        const selfIdClass = ((el.id || '') + ' ' + (typeof el.className === 'string' ? el.className : '')).toLowerCase();
        if (selfIdClass.includes('overlay')) {
          const overlayBg = parseRgba(cs.backgroundColor);
          const overlayAlpha = overlayBg ? overlayBg.a : 0;
          const isTransparentBackdrop = overlayAlpha < 0.35 || cs.pointerEvents === 'none';
          if (isTransparentBackdrop) return;
        }
      }

      const bg = parseRgba(cs.backgroundColor);
      const fg = parseRgba(cs.color);
      const hasBackdrop =
        (cs.backdropFilter && cs.backdropFilter !== 'none') ||
        (cs.webkitBackdropFilter && cs.webkitBackdropFilter !== 'none');

      let bgDarkened = false;
      let tintedTextApplied = false;

      if (theme === 'dark') {
        const bgIsOpaque = bg && bg.a >= 0.35;
        const lum = bgIsOpaque ? luminance(bg) : 0;
        const spread = bgIsOpaque ? (Math.max(bg.r, bg.g, bg.b) - Math.min(bg.r, bg.g, bg.b)) : 0;
        const preserveAlpha = bgIsOpaque && (bg.a < 0.98 || hasBackdrop);
        const lightGrad = isLightGradient(cs.backgroundImage);

        if ((bgIsOpaque && lum >= 0.65 && spread <= 26) || lightGrad) {
          saveOriginal(el);
          const isContainer =
            allowFixed ||
            el.classList.contains('postbox') ||
            el.classList.contains('card') ||
            el.classList.contains('notice') ||
            el.classList.contains('updated') ||
            el.classList.contains('error') ||
            el.tagName === 'TABLE' ||
            el.tagName === 'TBODY' ||
            el.tagName === 'TR' ||
            el.tagName === 'TD';
          const baseBg = isContainer ? 'var(--man-surface)' : 'var(--man-surface-subtle)';
          const targetBg = preserveAlpha
            ? 'color-mix(in srgb, ' + baseBg + ' ' + Math.round(bg.a * 100) + '%, transparent)'
            : baseBg;
          el.style.setProperty('background-color', targetBg, 'important');
          if (cs.backgroundImage && cs.backgroundImage.includes('gradient')) {
            el.style.setProperty('background-image', 'none', 'important');
          }
          darkenNeutralBorders(el, cs);
          el.setAttribute('data-man-dark-fix', 'surface');
          fixedEls.add(el);
          bgDarkened = true;
        } else if (smartColorFix && bgIsOpaque && lum >= 0.50 && spread > 26 && el.tagName !== 'BUTTON') {
          saveOriginal(el);
          const hsl = rgbToHsl(bg.r, bg.g, bg.b);
          const sat = Math.round(Math.max(0.28, Math.min(0.40, hsl.s)) * 100);
          const borderSat = Math.max(20, sat - 6);
          const tintedBg = preserveAlpha
            ? 'hsla(' + hsl.h + ', ' + sat + '%, 17%, ' + bg.a.toFixed(3) + ')'
            : 'hsl(' + hsl.h + ', ' + sat + '%, 17%)';
          el.style.setProperty('background-color', tintedBg, 'important');
          el.style.setProperty('border-color', 'hsl(' + hsl.h + ', ' + borderSat + '%, 28%)', 'important');
          if (cs.backgroundImage && cs.backgroundImage.includes('gradient')) {
            el.style.setProperty('background-image', 'none', 'important');
          }
          const fgSat = Math.min(68, sat + 24);
          if (isTextInput || !fg || luminance(fg) < 0.45 || contrastRatio(fg, { r: 30, g: 42, b: 36, a: 1 }) < 4.5) {
            el.style.setProperty('color', 'hsl(' + hsl.h + ', ' + fgSat + '%, 82%)', 'important');
            tintedTextApplied = true;
          }
          el.setAttribute('data-man-dark-fix', 'tint');
          fixedEls.add(el);
          bgDarkened = true;
        }
      }

      if (isTextInput) return;
      if (tintedTextApplied || !fg || !hasDirectText(el)) return;

      const effectiveBg = bgDarkened
        ? parseRgba(window.getComputedStyle(el).backgroundColor) || getEffectiveBg(el.parentElement, fallbackBg)
        : getEffectiveBg(el, fallbackBg);
      const effectiveFg = alphaBlend(fg, effectiveBg);
      const bgLum = luminance(effectiveBg);
      const fgLum = luminance(effectiveFg);
      const ratio = contrastRatio(effectiveFg, effectiveBg);
      const fontSize = parseFloat(cs.fontSize) || 14;
      const fontWeight = parseInt(cs.fontWeight, 10) || 400;
      const isLarge = fontSize >= 24 || (fontSize >= 18.66 && fontWeight >= 700);
      const minRatio = isLarge ? 3.5 : 4.2;

      if (theme === 'dark') {
        if (bgLum < 0.25 && ratio < minRatio) {
          saveOriginal(el);
          const targetColor = isLinkLike(el) ? 'var(--man-link)' : 'var(--man-text)';
          el.style.setProperty('color', targetColor, 'important');
          el.setAttribute('data-man-contrast-fix', isLinkLike(el) ? 'link-dark' : 'text-dark');
          fixedEls.add(el);
        } else if (smartColorFix && bgLum < 0.25 && fgLum >= 0.25) {
          const fgSpread = Math.max(effectiveFg.r, effectiveFg.g, effectiveFg.b) - Math.min(effectiveFg.r, effectiveFg.g, effectiveFg.b);
          if (fgSpread > 140) {
            const fgHsl = rgbToHsl(effectiveFg.r, effectiveFg.g, effectiveFg.b);
            if (fgHsl.s > 0.72) {
              saveOriginal(el);
              el.style.setProperty('color', 'hsl(' + fgHsl.h + ', 60%, 74%)', 'important');
              el.setAttribute('data-man-contrast-fix', 'soft-neon-text');
              fixedEls.add(el);
            }
          }
        } else if (bgLum > 0.65 && fgLum > 0.65 && ratio < 3.5) {
          saveOriginal(el);
          el.style.setProperty('color', '#1e2128', 'important');
          el.setAttribute('data-man-contrast-fix', 'light-on-light');
          fixedEls.add(el);
        }
      } else {
        if (fgLum > 0.55 && bgLum > 0.55 && ratio < 3.8) {
          saveOriginal(el);
          el.style.setProperty('color', isLinkLike(el) ? 'var(--man-link)' : 'var(--man-text)', 'important');
          el.setAttribute('data-man-contrast-fix', 'light-on-light');
          fixedEls.add(el);
        } else if (isLinkLike(el) && bgLum > 0.45 && ratio < 4.3) {
          saveOriginal(el);
          el.style.setProperty('color', 'var(--man-link)', 'important');
          el.setAttribute('data-man-contrast-fix', 'link-light');
          fixedEls.add(el);
        } else if (fgLum < 0.30 && bgLum < 0.24 && ratio < 3.8) {
          saveOriginal(el);
          el.style.setProperty('color', '#f1f5f9', 'important');
          el.setAttribute('data-man-contrast-fix', 'dark-on-dark');
          fixedEls.add(el);
        }
      }
    };

    const syncSingleIframe = (iframe, theme) => {
      try {
        const doc = iframe.contentDocument || (iframe.contentWindow && iframe.contentWindow.document);
        if (!doc || !doc.documentElement) return;
        const iRoot = doc.documentElement;
        const mode = root.getAttribute('data-man-mode');
        if (mode) iRoot.setAttribute('data-man-mode', mode);
        iRoot.setAttribute('data-man-theme', theme);
        iRoot.style.colorScheme = theme;

        const csRoot = window.getComputedStyle(root);
        SYNC_VAR_NAMES.forEach((name) => {
          const val = csRoot.getPropertyValue(name).trim();
          if (val) iRoot.style.setProperty(name, val);
        });

        if (doc.head && !doc.getElementById('man-iframe-contrast-css')) {
          const style = doc.createElement('style');
          style.id = 'man-iframe-contrast-css';
          style.textContent = [
            'html, body, #wpbody-content { background-color: var(--man-canvas) !important; color: var(--man-text) !important; }',
            'h1, h2, h3, h4, h5, h6, p, li, strong, small, label, th, td, dt, dd, summary, details, blockquote { color: var(--man-text) !important; }',
            '.update-messages :is(h1, h2, h3, h4, h5, h6, p, li, span, div, strong, em, b, small, code, pre) { color: var(--man-text) !important; }',
            '.notice, .updated, .error, .update-message, .update-nag { background-color: var(--man-surface) !important; color: var(--man-text) !important; border-color: var(--man-border) !important; }',
            '.notice-success, .updated { border-left-color: #22c55e !important; }',
            'html[data-man-theme="light"] .notice-success, html[data-man-theme="light"] .updated { border-left-color: #16a34a !important; }',
            '.notice-error, .error { border-left-color: #ef4444 !important; }',
            'html[data-man-theme="light"] .notice-error, html[data-man-theme="light"] .error { border-left-color: #dc2626 !important; }',
            '.notice-warning, .update-nag { border-left-color: #f59e0b !important; }',
            'html[data-man-theme="light"] .notice-warning, html[data-man-theme="light"] .update-nag { border-left-color: #d97706 !important; }',
            'a:not(.button):not(.button-primary):not(.button-secondary), button.button-link:not(.button-link-delete), .js-update-details-toggle { color: var(--man-link) !important; }',
            'a:not(.button):not(.button-primary):not(.button-secondary):is(:hover,:focus-visible), button.button-link:not(.button-link-delete):is(:hover,:focus-visible), .js-update-details-toggle:is(:hover,:focus-visible) { color: var(--man-link-hover) !important; }',
            'button.button-link .dashicons, .js-update-details-toggle .dashicons { color: currentColor !important; }',
            'pre, code { background-color: var(--man-surface-subtle) !important; color: var(--man-text) !important; border-color: var(--man-border) !important; }',
          ].join('\n');
          doc.head.appendChild(style);
        }
      } catch (_) {
        // Cross-origin iframe — safely ignore.
      }
    };

    const syncUpdaterIframes = (theme) => {
      const iframes = document.querySelectorAll('iframe[src*="update.php"], iframe[name="upgrader"]');
      iframes.forEach((iframe) => {
        if (!boundIframes.has(iframe)) {
          boundIframes.add(iframe);
          iframe.addEventListener('load', () => syncSingleIframe(iframe, getActiveTheme()));
        }
        syncSingleIframe(iframe, theme);
      });
    };

    const scan = () => {
      if (isRunning) return;
      const theme = getActiveTheme();
      if (lastTheme !== null && lastTheme !== theme) {
        restoreAll();
      }
      lastTheme = theme;

      isRunning = true;
      try {
        syncUpdaterIframes(theme);
        const fallbackBg = getFallbackBg(theme);
        const primaryRoot =
          document.getElementById('wpbody-content') ||
          document.getElementById('customize-controls') ||
          document.body;
        if (!primaryRoot) return;

        const seen = new Set();

        // Scan floating portal popovers, dropdown menus, and dialogs FIRST with allowFixed=true
        // so fixed popovers nested inside #wpbody-content are never skipped by the main pass.
        const portals = document.querySelectorAll(PORTAL_SELECTOR);
        portals.forEach((portal) => {
          if (!seen.has(portal)) {
            seen.add(portal);
            applyFixToElement(portal, theme, fallbackBg, true);
          }
          portal.querySelectorAll(SCAN_SELECTOR).forEach((el) => {
            if (!seen.has(el)) {
              seen.add(el);
              applyFixToElement(el, theme, fallbackBg, true);
            }
          });
        });

        const nodes = primaryRoot.querySelectorAll(SCAN_SELECTOR);
        nodes.forEach((el) => {
          if (!seen.has(el)) {
            seen.add(el);
            applyFixToElement(el, theme, fallbackBg, false);
          }
        });
      } finally {
        isRunning = false;
      }
    };

    const scheduleScan = (delay = 60) => {
      if (scanTimer) window.clearTimeout(scanTimer);
      scanTimer = window.setTimeout(scan, delay);
    };

    const observeTarget =
      document.getElementById('wpbody-content') ||
      document.getElementById('customize-controls') ||
      document.body;
    const handleMutations = (mutations) => {
      if (isRunning) return;
      for (let i = 0; i < mutations.length; i += 1) {
        const added = mutations[i].addedNodes;
        for (let j = 0; j < added.length; j += 1) {
          if (added[j].nodeType === 1) {
            scheduleScan(90);
            return;
          }
        }
      }
    };
    const contentObserver = new MutationObserver(handleMutations);
    contentObserver.observe(observeTarget, { childList: true, subtree: true });

    // Catch newly mounted floating popovers / portals attached directly to <body> (e.g. Gutenberg preview menu, Add Media modal).
    if (observeTarget !== document.body && document.body) {
      const portalObserver = new MutationObserver(handleMutations);
      portalObserver.observe(document.body, { childList: true });
      const modalStateObserver = new MutationObserver(() => {
        if (document.body.classList.contains('modal-open')) {
          scheduleScan(90);
        }
      });
      modalStateObserver.observe(document.body, { attributes: true, attributeFilter: ['class'] });
    }

    const themeObserver = new MutationObserver(() => scheduleScan(20));
    themeObserver.observe(root, { attributes: true, attributeFilter: ['data-man-theme'] });

    scheduleScan(40);
    window.setTimeout(() => scheduleScan(40), 750);
    window.setTimeout(() => scheduleScan(40), 2000);
  }

  function isWordPressPlayground() {
    if (cfg.isPlayground) return true;
    const host = (window.location.hostname || '').toLowerCase();
    if (
      host === 'playground.wordpress.net' ||
      host.endsWith('.playground.wordpress.net') ||
      host === 'wasm.wordpress.net' ||
      host === 'wpsandbox.wordpress.net' ||
      host.endsWith('.wpsandbox.wordpress.net')
    ) {
      return true;
    }
    if (/^\/scope:[0-9a-z._-]+(?:\/|$)/i.test(window.location.pathname || '')) {
      return true;
    }
    return false;
  }

  function initActionLoader() {
    if (!document.body) return;
    if (cfg.isCustomizer || document.body.classList.contains('wp-customizer')) return;
    const ALLOWED_STYLES = new Set(['topbar_safe', 'topbar', 'spinner', 'dots', 'pulse', 'wave', 'card']);
    const ALLOWED_BACKDROPS = new Set(['none', 'translucent', 'blur']);
    const PENDING_LABEL_KEY = 'man_pending_loader_label';

    const normalizeStyle = (val) => (ALLOWED_STYLES.has(val) ? val : 'topbar_safe');
    const normalizeBackdrop = (val) => (ALLOWED_BACKDROPS.has(val) ? val : 'translucent');
    const isPlayground = isWordPressPlayground();
    const safeMode = isPlayground || normalizeStyle(cfg.loaderStyle) === 'topbar_safe';
    if (isPlayground) {
      root.classList.add('man-playground-env', 'man-loader-safe-mode');
      document.body.classList.add('man-playground-env', 'man-loader-safe-mode');
    } else if (safeMode) {
      root.classList.add('man-loader-safe-mode');
      document.body.classList.add('man-loader-safe-mode');
    }
    document.body.classList.toggle('man-reduced-motion', Boolean(cfg.reducedMotion));

    const applyLoaderScalePct = (rawPct) => {
      const pct = Math.max(80, Math.min(220, parseInt(rawPct, 10) || parseInt(cfg.loaderSize, 10) || 220));
      root.style.setProperty('--man-loader-scale', String(pct / 100));
    };
    const applyTopbarSpeedMs = (rawMs) => {
      const ms = Math.max(400, Math.min(3000, parseInt(rawMs, 10) || parseInt(cfg.loaderTopbarSpeed, 10) || 1150));
      root.style.setProperty('--man-topbar-duration', ms + 'ms');
    };

    // Reuse early page-load loader nodes created in <head> when present so transitions stay seamless.
    let topbar = document.getElementById('man-loader-topbar');
    if (!topbar) {
      topbar = document.createElement('div');
      topbar.id = 'man-loader-topbar';
      topbar.className = 'man-loader-topbar man-preserve-color wp-dark-mode-ignore';
      topbar.setAttribute('aria-hidden', 'true');
      const topbarFill = document.createElement('div');
      topbarFill.className = 'man-loader-topbar-fill';
      topbar.appendChild(topbarFill);
      document.body.appendChild(topbar);
    }

    let overlay = document.getElementById('man-loader-overlay');
    let shell;
    let animWrap;
    let labelEl;

    if (overlay) {
      shell = overlay.querySelector('.man-loader-shell');
      animWrap = overlay.querySelector('.man-loader-anim');
      labelEl = overlay.querySelector('.man-loader-label');
    }

    if (!overlay || !shell || !animWrap || !labelEl) {
      if (overlay) overlay.remove();
      overlay = document.createElement('div');
      overlay.id = 'man-loader-overlay';
      overlay.className = 'man-loader-overlay man-preserve-color wp-dark-mode-ignore';
      overlay.setAttribute('role', 'status');
      overlay.setAttribute('aria-live', 'polite');
      overlay.setAttribute('aria-hidden', 'true');

      shell = document.createElement('div');
      shell.className = 'man-loader-shell';
      animWrap = document.createElement('div');
      animWrap.className = 'man-loader-anim';
      animWrap.setAttribute('aria-hidden', 'true');
      labelEl = document.createElement('span');
      labelEl.className = 'man-loader-label';
      shell.appendChild(animWrap);
      shell.appendChild(labelEl);
      overlay.appendChild(shell);
      document.body.appendChild(overlay);
    }

    const earlyState = window.__manPageLoader;
    let closeBtn = document.getElementById('man-loader-close');
    if (!closeBtn) {
      const closeLabel = i18n.closeLoader || 'Close loader';
      closeBtn = document.createElement('button');
      closeBtn.type = 'button';
      closeBtn.id = 'man-loader-close';
      closeBtn.className = 'man-loader-close man-preserve-color wp-dark-mode-ignore';
      closeBtn.hidden = true;
      closeBtn.setAttribute('aria-label', closeLabel);
      closeBtn.setAttribute('title', closeLabel);
      const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      svg.setAttribute('viewBox', '0 0 24 24');
      svg.setAttribute('width', '18');
      svg.setAttribute('height', '18');
      svg.setAttribute('fill', 'none');
      svg.setAttribute('stroke', 'currentColor');
      svg.setAttribute('stroke-width', '2.2');
      svg.setAttribute('stroke-linecap', 'round');
      svg.setAttribute('aria-hidden', 'true');
      const p1 = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      p1.setAttribute('d', 'M18 6L6 18');
      const p2 = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      p2.setAttribute('d', 'M6 6l12 12');
      svg.appendChild(p1);
      svg.appendChild(p2);
      closeBtn.appendChild(svg);
      document.body.appendChild(closeBtn);
    }

    let currentStyle = overlay.getAttribute('data-style') || '';
    let hideTimer = null;
    let closeTimer = null;
    let closeUnlocked = Boolean(earlyState && earlyState.active && earlyState.closeUnlocked);
    let activeSource = earlyState && earlyState.active ? 'pageload' : '';

    const getConfiguredCloseDelaySec = () => {
      const raw = cfg.loaderCloseDelay;
      if (raw === 0 || raw === '0') return 0;
      const parsed = parseInt(raw, 10);
      return Number.isFinite(parsed) && parsed >= 0 ? parsed : 120;
    };

    const resetCloseButton = () => {
      if (closeTimer) {
        window.clearTimeout(closeTimer);
        closeTimer = null;
      }
      if (earlyState && typeof earlyState.resetClose === 'function') {
        earlyState.resetClose();
      }
      closeUnlocked = false;
      closeBtn.classList.remove('is-visible');
      closeBtn.hidden = true;
    };

    const unlockCloseButton = () => {
      if (!overlay.classList.contains('is-visible') && !topbar.classList.contains('is-visible')) {
        return;
      }
      closeUnlocked = true;
      if (earlyState) {
        earlyState.closeUnlocked = true;
      }
      closeBtn.hidden = false;
      closeBtn.classList.add('is-visible');
    };

    const scheduleCloseButton = (delaySec) => {
      resetCloseButton();
      if (delaySec > 0) {
        closeTimer = window.setTimeout(unlockCloseButton, delaySec * 1000);
      }
    };

    const clearPendingLabel = () => {
      try {
        window.sessionStorage.removeItem(PENDING_LABEL_KEY);
      } catch (_err) {}
    };

    const savePendingLabel = (label) => {
      if (!label) return;
      try {
        window.sessionStorage.setItem(PENDING_LABEL_KEY, JSON.stringify({ label: String(label), ts: Date.now() }));
      } catch (_err) {}
    };

    const renderAnimNode = (style) => {
      if (currentStyle === style && animWrap.childNodes.length > 0) return;
      currentStyle = style;
      while (animWrap.firstChild) {
        animWrap.removeChild(animWrap.firstChild);
      }
      if (style === 'topbar') return;

      if (style === 'dots') {
        const dots = document.createElement('span');
        dots.className = 'man-anim-dots';
        for (let i = 0; i < 3; i += 1) {
          dots.appendChild(document.createElement('span'));
        }
        animWrap.appendChild(dots);
      } else if (style === 'pulse') {
        const pulse = document.createElement('span');
        pulse.className = 'man-anim-pulse';
        animWrap.appendChild(pulse);
      } else if (style === 'wave') {
        const wave = document.createElement('span');
        wave.className = 'man-anim-wave';
        for (let i = 0; i < 4; i += 1) {
          wave.appendChild(document.createElement('span'));
        }
        animWrap.appendChild(wave);
      } else if (style === 'card') {
        const spinner = document.createElement('span');
        spinner.className = 'man-anim-spinner man-anim-spinner-sm';
        animWrap.appendChild(spinner);
      } else {
        const spinner = document.createElement('span');
        spinner.className = 'man-anim-spinner';
        animWrap.appendChild(spinner);
      }
    };

    const hide = (clearLabel = false) => {
      if (hideTimer) {
        window.clearTimeout(hideTimer);
        hideTimer = null;
      }
      resetCloseButton();
      if (clearLabel) {
        clearPendingLabel();
      }
      activeSource = '';
      if (window.__manPageLoader) {
        window.__manPageLoader.active = false;
      }
      topbar.classList.remove('is-visible');
      overlay.classList.remove('is-visible');
      overlay.removeAttribute('data-source');
      overlay.setAttribute('aria-hidden', 'true');
    };

    closeBtn.addEventListener('click', (event) => {
      event.preventDefault();
      event.stopPropagation();
      if (closeUnlocked || (earlyState && earlyState.closeUnlocked)) {
        hide(true);
      }
    });

    const show = (label, styleOverride, backdropOverride, showLabelOverride, timeoutMs, source, sizePctOverride, topbarSpeedOverride) => {
      if (hideTimer) {
        window.clearTimeout(hideTimer);
        hideTimer = null;
      }
      activeSource = source || 'action';
      const requestedStyle = isPlayground && activeSource !== 'preview'
        ? 'topbar_safe'
        : normalizeStyle(styleOverride || cfg.loaderStyle);
      const useSafeTopbar = requestedStyle === 'topbar_safe';
      const style = useSafeTopbar ? 'topbar' : requestedStyle;
      const backdrop = useSafeTopbar ? 'none' : normalizeBackdrop(backdropOverride || cfg.loaderBackdrop);
      const showLabel = showLabelOverride === undefined ? Boolean(cfg.loaderShowLabel) : Boolean(showLabelOverride);
      const closeDelaySec = getConfiguredCloseDelaySec();

      overlay.setAttribute('data-source', activeSource);

      if (sizePctOverride !== undefined && sizePctOverride !== null) {
        applyLoaderScalePct(sizePctOverride);
      } else {
        applyLoaderScalePct(cfg.loaderSize);
      }
      if (topbarSpeedOverride !== undefined && topbarSpeedOverride !== null) {
        applyTopbarSpeedMs(topbarSpeedOverride);
      } else {
        applyTopbarSpeedMs(cfg.loaderTopbarSpeed);
      }

      if (!useSafeTopbar && (activeSource === 'nav' || activeSource === 'form')) {
        savePendingLabel(label || i18n.loading || 'Loading…');
      }

      if (style === 'topbar') {
        overlay.classList.remove('is-visible');
        overlay.setAttribute('aria-hidden', 'true');
        topbar.classList.add('is-visible');
      } else {
        topbar.classList.remove('is-visible');
        renderAnimNode(style);
        overlay.setAttribute('data-style', style);
        overlay.setAttribute('data-backdrop', backdrop);
        const text = showLabel && label ? String(label) : '';
        labelEl.textContent = text;
        labelEl.hidden = !text;
        overlay.setAttribute('aria-hidden', 'false');
        overlay.classList.add('is-visible');
      }

      if (activeSource === 'preview') {
        resetCloseButton();
        if (timeoutMs && timeoutMs > 0) {
          hideTimer = window.setTimeout(() => hide(false), timeoutMs);
        }
      } else if (useSafeTopbar) {
        // Non-blocking safe top bar: always auto-hide so actions never stall.
        resetCloseButton();
        const safeTimeout =
          activeSource === 'ajax' ? 15000 : activeSource === 'form' ? 12000 : 8000;
        hideTimer = window.setTimeout(() => hide(true), Math.min(timeoutMs || safeTimeout, safeTimeout));
      } else if (closeDelaySec > 0) {
        // Keep loader active while genuinely waiting, and reveal × strictly after the configured delay.
        scheduleCloseButton(closeDelaySec);
        if (activeSource === 'ajax' && timeoutMs && timeoutMs > 0 && timeoutMs <= 15000) {
          hideTimer = window.setTimeout(() => hide(true), timeoutMs);
        }
      } else {
        // If close button is disabled ("Never"), retain the safety timeout so users can never get locked out.
        resetCloseButton();
        if (timeoutMs && timeoutMs > 0) {
          hideTimer = window.setTimeout(() => hide(false), timeoutMs);
        }
      }
    };

    // Coordinate early page-load loader handoff so a new click/submit won't get cut short by window.load.
    if (earlyState && typeof earlyState.hide === 'function') {
      const origHide = earlyState.hide;
      earlyState.hide = () => {
        if (activeSource && activeSource !== 'pageload') return;
        if (closeTimer) {
          window.clearTimeout(closeTimer);
          closeTimer = null;
        }
        closeUnlocked = false;
        origHide();
        activeSource = '';
      };
    }

    // Live preview button on Settings page (works even before saving).
    const previewBtn = document.getElementById('man-preview-loader-btn');
    if (previewBtn) {
      previewBtn.addEventListener('click', (event) => {
        event.preventDefault();
        const form = document.querySelector('.man-settings-form');
        const checkedStyle = form ? form.querySelector('input[type="radio"][data-field="loader_style"]:checked') : null;
        const backdropEl = document.getElementById('man-loader-backdrop');
        const sizeEl = document.getElementById('man-loader-size');
        const speedEl = document.getElementById('man-loader-topbar-speed');
        const labelCheck = form ? form.querySelector('input[type="checkbox"][data-field="loader_show_label"]') : null;
        show(
          i18n.loading || 'Loading…',
          checkedStyle ? checkedStyle.value : cfg.loaderStyle,
          backdropEl ? backdropEl.value : cfg.loaderBackdrop,
          labelCheck ? labelCheck.checked : cfg.loaderShowLabel,
          2400,
          'preview',
          sizeEl ? sizeEl.value : cfg.loaderSize,
          speedEl ? speedEl.value : cfg.loaderTopbarSpeed
        );
      });
    }

    // Track real page unloads and async/SPA completions so plugin searches and AJAX/REST saves never leave the loader stuck.
    let isUnloading = false;
    let inFlightFetch = 0;
    let inFlightXhr = 0;
    let sawAsyncAfterShow = false;
    let asyncDismissTimer = null;

    const clearAsyncDismiss = () => {
      if (asyncDismissTimer) {
        window.clearTimeout(asyncDismissTimer);
        asyncDismissTimer = null;
      }
    };

    const isLoaderVisible = () =>
      overlay.classList.contains('is-visible') || topbar.classList.contains('is-visible');

    const scheduleAsyncDismiss = (delayMs = 260) => {
      if (isUnloading) return;
      if (!activeSource || activeSource === 'preview' || activeSource === 'pageload') return;
      if (!isLoaderVisible()) return;
      clearAsyncDismiss();
      asyncDismissTimer = window.setTimeout(() => {
        asyncDismissTimer = null;
        if (isUnloading) return;
        if (!activeSource || activeSource === 'preview' || activeSource === 'pageload') return;
        if (inFlightFetch > 0 || inFlightXhr > 0) return;
        hide(true);
      }, delayMs);
    };

    const isHeartbeatRequest = (urlStr, bodyVal) => {
      try {
        const u = String(urlStr || '').toLowerCase();
        if (u.includes('action=heartbeat')) return true;
        if (typeof bodyVal === 'string' && bodyVal.toLowerCase().includes('action=heartbeat')) return true;
        if (bodyVal && typeof URLSearchParams !== 'undefined' && bodyVal instanceof URLSearchParams) {
          if (bodyVal.get('action') === 'heartbeat') return true;
        }
        if (bodyVal && typeof FormData !== 'undefined' && bodyVal instanceof FormData) {
          if (bodyVal.get('action') === 'heartbeat') return true;
        }
      } catch (_err) {}
      return false;
    };

    const onAsyncStart = () => {
      clearAsyncDismiss();
      if (activeSource === 'ajax' || activeSource === 'form' || activeSource === 'nav') {
        sawAsyncAfterShow = true;
      }
    };

    const onAsyncEnd = () => {
      if (sawAsyncAfterShow && inFlightFetch <= 0 && inFlightXhr <= 0) {
        scheduleAsyncDismiss(260);
      }
    };

    window.addEventListener('beforeunload', () => {
      isUnloading = true;
      clearAsyncDismiss();
    });
    window.addEventListener('pagehide', () => {
      isUnloading = true;
      clearAsyncDismiss();
    });
    window.addEventListener('pageshow', (ev) => {
      isUnloading = false;
      clearAsyncDismiss();
      if (ev && ev.persisted) hide(true);
      else if (activeSource !== 'pageload') hide(true);
    });

    // If the early <head> loader was still active after the page finished loading (e.g. deferred JS ran post-load), clear it now.
    if (activeSource === 'pageload') {
      if (document.readyState === 'complete') {
        window.setTimeout(() => {
          if (activeSource === 'pageload') hide(true);
        }, 80);
      } else {
        window.setTimeout(() => {
          if (activeSource === 'pageload' && !isUnloading) hide(true);
        }, 8000);
      }
    }

    if (!window.__manNetTrackerInstalled) {
      window.__manNetTrackerInstalled = true;
      const tracker = {
        onStart: () => {},
        onEnd: () => {},
        onRouteChange: () => {},
      };
      window.__manNetTracker = tracker;

      if (typeof window.fetch === 'function') {
        const origFetch = window.fetch;
        window.fetch = function (input, init) {
          const reqUrl = typeof input === 'string' ? input : (input && input.url ? input.url : '');
          const reqBody = init && init.body !== undefined ? init.body : null;
          const track = !isHeartbeatRequest(reqUrl, reqBody);
          if (track) {
            inFlightFetch += 1;
            tracker.onStart();
          }
          let result;
          try {
            result = origFetch.apply(this, arguments);
          } catch (err) {
            if (track) {
              inFlightFetch = Math.max(0, inFlightFetch - 1);
              tracker.onEnd();
            }
            throw err;
          }
          if (track && result && typeof result.finally === 'function') {
            result.finally(() => {
              inFlightFetch = Math.max(0, inFlightFetch - 1);
              tracker.onEnd();
            });
          } else if (track && result && typeof result.then === 'function') {
            result.then(
              () => {
                inFlightFetch = Math.max(0, inFlightFetch - 1);
                tracker.onEnd();
              },
              () => {
                inFlightFetch = Math.max(0, inFlightFetch - 1);
                tracker.onEnd();
              }
            );
          } else if (track) {
            inFlightFetch = Math.max(0, inFlightFetch - 1);
            tracker.onEnd();
          }
          return result;
        };
      }

      if (typeof window.XMLHttpRequest === 'function' && window.XMLHttpRequest.prototype) {
        const xhrMeta = new WeakMap();
        const origOpen = window.XMLHttpRequest.prototype.open;
        const origSend = window.XMLHttpRequest.prototype.send;
        window.XMLHttpRequest.prototype.open = function (_method, url) {
          xhrMeta.set(this, String(url || ''));
          return origOpen.apply(this, arguments);
        };
        window.XMLHttpRequest.prototype.send = function (body) {
          const url = xhrMeta.get(this) || '';
          const track = !isHeartbeatRequest(url, body);
          if (track) {
            let ended = false;
            const finish = () => {
              if (ended) return;
              ended = true;
              inFlightXhr = Math.max(0, inFlightXhr - 1);
              tracker.onEnd();
            };
            inFlightXhr += 1;
            tracker.onStart();
            this.addEventListener('loadend', finish, { once: true });
            try {
              return origSend.apply(this, arguments);
            } catch (err) {
              finish();
              throw err;
            }
          }
          return origSend.apply(this, arguments);
        };
      }

      if (window.history && typeof window.history.pushState === 'function') {
        const origPush = window.history.pushState;
        window.history.pushState = function () {
          const ret = origPush.apply(this, arguments);
          tracker.onRouteChange();
          return ret;
        };
      }
      if (window.history && typeof window.history.replaceState === 'function') {
        const origReplace = window.history.replaceState;
        window.history.replaceState = function () {
          const ret = origReplace.apply(this, arguments);
          tracker.onRouteChange();
          return ret;
        };
      }
      window.addEventListener('popstate', () => tracker.onRouteChange());
    }

    if (window.__manNetTracker) {
      window.__manNetTracker.onStart = onAsyncStart;
      window.__manNetTracker.onEnd = onAsyncEnd;
      window.__manNetTracker.onRouteChange = () => {
        if (inFlightFetch <= 0 && inFlightXhr <= 0) {
          scheduleAsyncDismiss(300);
        }
      };
    }

    document.addEventListener('keydown', (event) => {
      if (event.key !== 'Escape') return;
      if (!isLoaderVisible()) return;
      if (safeMode || activeSource === 'preview' || closeUnlocked || (earlyState && earlyState.closeUnlocked)) {
        hide(true);
      }
    });

    if (!cfg.loaderEnabled) return;

    const getActionLabelFromHrefOrClass = (el, href) => {
      const h = (href || '').toLowerCase();
      if (el.matches('.activate-now') || h.includes('action=activate')) {
        return i18n.activatingPlugin || 'Activating plugin…';
      }
      if (el.matches('.deactivate') || h.includes('action=deactivate')) {
        return i18n.deactivatingPlugin || 'Deactivating plugin…';
      }
      if (el.matches('.update-now') || h.includes('action=upgrade') || h.includes('action=update')) {
        return i18n.updating || 'Updating…';
      }
      if (el.matches('.install-now') || h.includes('action=install')) {
        return i18n.installing || 'Installing…';
      }
      if (el.matches('.delete, .submitdelete') || h.includes('action=delete')) {
        return i18n.deleting || 'Deleting…';
      }
      return i18n.loading || 'Loading…';
    };

    const SKIP_UI_SELECTOR = [
      '.man-field-reset-btn',
      '.man-section-reset-btn',
      '.man-preset-card',
      '.man-preview-toggle-btn',
      '.man-discard-btn',
      '#man-preview-loader-btn',
      '.man-pick-logo-btn',
      '.man-clear-logo-btn',
      '#man-restore-runtime-notices-btn',
      '#wp-admin-bar-man-theme-toggle',
      '.man-submenu-toggle',
      '.notice-dismiss',
      '#collapse-button',
      '.open-plugin-details-modal',
      '.thickbox',
      '.contextual-help-tabs',
      '[role="tab"]',
      '[data-man-no-loader]',
    ].join(', ');

    const startLoaderDeferred = (label, timeoutMs, source, checkCancelled) => {
      sawAsyncAfterShow = false;
      clearAsyncDismiss();
      window.setTimeout(() => {
        if (checkCancelled && checkCancelled()) return;
        show(label, null, null, null, timeoutMs, source);
      }, 0);
    };

    if (cfg.loaderOnActions) {
      document.addEventListener('submit', (event) => {
        const form = event.target;
        if (!(form instanceof HTMLFormElement) || event.defaultPrevented) return;
        if (form.target === '_blank' || form.hasAttribute('data-man-no-loader')) return;
        const submitter = event.submitter || null;
        if (submitter && submitter.hasAttribute && submitter.hasAttribute('data-man-no-loader')) return;

        const method = (form.getAttribute('method') || 'get').toLowerCase();
        const formAction = (form.getAttribute('action') || '').toLowerCase();
        const isSearchForm =
          method === 'get' &&
          (form.matches('.search-form, #search-plugins-form, .search-plugins') ||
            Boolean(form.querySelector('input[type="search"], input[name="s"]')));

        let label = i18n.loading || 'Loading…';
        if (form.classList.contains('man-settings-form') || method === 'post') {
          if (formAction.includes('delete') || (submitter && /delete|trash|elimina/i.test(submitter.name + ' ' + submitter.value))) {
            label = i18n.deleting || 'Deleting…';
          } else if (formAction.includes('update') || formAction.includes('upgrade') || (submitter && /update|upgrade|aggiorna/i.test(submitter.name + ' ' + submitter.value))) {
            label = i18n.updating || 'Updating…';
          } else if (formAction.includes('install') || (submitter && /install|installa/i.test(submitter.name + ' ' + submitter.value))) {
            label = i18n.installing || 'Installing…';
          } else {
            label = i18n.saving || 'Saving…';
          }
        }

        const source = isSearchForm ? 'ajax' : 'form';
        const timeoutMs = isSearchForm ? 10000 : (safeMode ? 12000 : 45000);
        startLoaderDeferred(
          label,
          timeoutMs,
          source,
          () => event.defaultPrevented || form.hasAttribute('data-man-no-loader')
        );
      });
    }

    document.addEventListener('click', (event) => {
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) {
        return;
      }
      const target = event.target;
      if (!(target instanceof Element)) return;
      if (target.closest(SKIP_UI_SELECTOR)) return;

      const actionEl = target.closest('a, button');
      if (!actionEl) return;
      if (actionEl.getAttribute('aria-disabled') === 'true' || actionEl.hasAttribute('disabled')) return;
      if (actionEl.tagName === 'BUTTON' && (actionEl.getAttribute('type') || 'submit').toLowerCase() === 'submit') {
        return; // Let submit event handle form submissions cleanly.
      }

      const rawHref = actionEl.tagName === 'A' ? (actionEl.getAttribute('href') || '').trim() : '';
      const isActionMatch =
        cfg.loaderOnActions &&
        actionEl.matches('.activate-now, .deactivate, .update-now, .install-now, .submitdelete, a[href*="action=activate"], a[href*="action=deactivate"], a[href*="action=delete"], a[href*="action=upgrade"], a[href*="action=install"]');

      if (isActionMatch) {
        if (actionEl.tagName === 'A' && (actionEl.getAttribute('target') === '_blank' || actionEl.hasAttribute('download'))) {
          return;
        }
        const isAjax = actionEl.matches('.update-now, .install-now, .activate-now') && actionEl.getAttribute('data-slug');
        const label = getActionLabelFromHrefOrClass(actionEl, rawHref);
        const timeoutMs = isAjax ? (safeMode ? 15000 : 45000) : (safeMode ? 8000 : 12000);
        startLoaderDeferred(label, timeoutMs, isAjax ? 'ajax' : 'nav', () => event.defaultPrevented);
        return;
      }

      if (!cfg.loaderOnNav || actionEl.tagName !== 'A') return;
      if (!rawHref || rawHref.startsWith('#') || actionEl.getAttribute('target') === '_blank' || actionEl.hasAttribute('download')) {
        return;
      }
      if (/^(mailto:|tel:|javascript:)/i.test(rawHref)) return;

      let parsed;
      try {
        parsed = new URL(rawHref, window.location.href);
      } catch (_err) {
        return;
      }
      if (parsed.origin !== window.location.origin) return;
      if (!parsed.pathname.includes('/wp-admin/')) return;
      if (parsed.pathname === window.location.pathname && parsed.search === window.location.search) {
        return; // Same-page anchor jump.
      }
      if (/export|download|man_export/i.test(parsed.search)) return;

      startLoaderDeferred(
        i18n.loading || 'Loading…',
        safeMode ? 8000 : 12000,
        'nav',
        () => event.defaultPrevented
      );
    });

    // Show/dismiss loader cleanly around WordPress AJAX plugin/theme updates and generic jQuery AJAX actions.
    if (window.jQuery && typeof window.jQuery === 'function') {
      const $doc = window.jQuery(document);
      if (cfg.loaderOnActions) {
        $doc.on('wp-plugin-updating wp-theme-updating', () => {
          sawAsyncAfterShow = true;
          clearAsyncDismiss();
          show(i18n.updating || 'Updating…', null, null, null, 45000, 'ajax');
        });
        $doc.on('wp-plugin-installing wp-theme-installing', () => {
          sawAsyncAfterShow = true;
          clearAsyncDismiss();
          show(i18n.installing || 'Installing…', null, null, null, 45000, 'ajax');
        });
      }
      const wpAjaxEvents = [
        'wp-plugin-update-success',
        'wp-plugin-update-error',
        'wp-plugin-install-success',
        'wp-plugin-install-error',
        'wp-plugin-activate-success',
        'wp-plugin-activate-error',
        'wp-theme-update-success',
        'wp-theme-update-error',
        'wp-theme-install-success',
        'wp-theme-install-error',
      ].join(' ');

      $doc.on(wpAjaxEvents, () => {
        window.setTimeout(() => hide(true), 220);
      });
      $doc.on('ajaxStop', () => {
        if (activeSource === 'ajax' || activeSource === 'form' || activeSource === 'nav') {
          scheduleAsyncDismiss(220);
        }
      });
      $doc.on('ajaxComplete ajaxError', (_ev, _xhr, settings) => {
        const reqUrl = settings && settings.url ? settings.url : '';
        const reqData = settings && settings.data ? settings.data : '';
        if (isHeartbeatRequest(reqUrl, reqData)) return;
        if (activeSource === 'ajax' || activeSource === 'form' || activeSource === 'nav') {
          scheduleAsyncDismiss(260);
        }
      });
    }

    const dismissStuckAjax = () => {
      if (activeSource === 'ajax' || (activeSource === 'form' && sawAsyncAfterShow)) {
        scheduleAsyncDismiss(240);
      }
    };
    window.addEventListener('error', dismissStuckAjax);
    window.addEventListener('unhandledrejection', dismissStuckAjax);
  }

  function initCustomizerThemeToggle() {
    if (!document.body || (!cfg.isCustomizer && !document.body.classList.contains('wp-customizer'))) return;
    if (cfg.enableAdminBarToggle === false) return;
    const header = document.getElementById('customize-header-actions');
    if (!header || header.querySelector('.man-customizer-theme-toggle')) return;

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'man-customizer-theme-toggle man-preserve-color';
    btn.innerHTML = THEME_ICONS_SVG.system + THEME_ICONS_SVG.moon + THEME_ICONS_SVG.sun;

    btn.addEventListener('click', (event) => {
      event.preventDefault();
      lastUserToggleAt = Date.now();
      const cur = root.getAttribute('data-man-mode') || readStoredMode();
      const next = cur === 'system' ? 'light' : cur === 'light' ? 'dark' : 'system';
      applyTheme(next, { persist: true, notifyWpdm: true, forceWpdmSync: true });
    });

    header.appendChild(btn);
    const curMode = root.getAttribute('data-man-mode') || readStoredMode();
    updateToggleUI(curMode, resolveTheme(curMode));
  }

  function initGutenbergTopOffset() {
    if (!document.body) return;
    const isEditor =
      document.body.classList.contains('block-editor-page') ||
      document.body.classList.contains('edit-post-php') ||
      document.body.classList.contains('site-editor-php');
    if (!isEditor) return;

    const update = () => {
      const bar = document.getElementById('wpadminbar');
      if (!bar) {
        root.style.setProperty('--man-gutenberg-top', '0px');
        return;
      }
      const cs = window.getComputedStyle(bar);
      if (cs.display === 'none' || cs.visibility === 'hidden') {
        root.style.setProperty('--man-gutenberg-top', '0px');
        return;
      }
      const rect = bar.getBoundingClientRect();
      const topOffset = Math.max(0, Math.round(rect.height));
      root.style.setProperty('--man-gutenberg-top', topOffset + 'px');
    };

    update();
    window.addEventListener('resize', update);
    window.addEventListener('load', update, { once: true });

    const bar = document.getElementById('wpadminbar');
    if (bar && typeof window.ResizeObserver === 'function') {
      new window.ResizeObserver(update).observe(bar);
    }
    const bodyObs = new MutationObserver(update);
    bodyObs.observe(document.body, { attributes: true, attributeFilter: ['class'] });
  }

  function initSidebarOverlapFix() {
    if (!document.body) return;
    if (
      document.body.classList.contains('block-editor-page') ||
      document.body.classList.contains('site-editor-php') ||
      document.body.classList.contains('wp-customizer') ||
      isBraveEditorPage()
    ) {
      return;
    }

    const menuWrap = document.getElementById('adminmenuwrap');
    if (!menuWrap) return;

    const originals = new WeakMap();
    const adjusted = new Set();
    let timer = null;

    const save = (el) => {
      if (originals.has(el)) return;
      originals.set(el, {
        left: el.style.getPropertyValue('left'),
        leftPrio: el.style.getPropertyPriority('left'),
        width: el.style.getPropertyValue('width'),
        widthPrio: el.style.getPropertyPriority('width'),
        maxWidth: el.style.getPropertyValue('max-width'),
        maxWidthPrio: el.style.getPropertyPriority('max-width'),
        marginLeft: el.style.getPropertyValue('margin-left'),
        marginLeftPrio: el.style.getPropertyPriority('margin-left'),
      });
    };

    const restoreAll = () => {
      adjusted.forEach((el) => {
        const orig = originals.get(el);
        if (orig) {
          const restore = (prop, val, prio) => {
            if (val) el.style.setProperty(prop, val, prio);
            else el.style.removeProperty(prop);
          };
          restore('left', orig.left, orig.leftPrio);
          restore('width', orig.width, orig.widthPrio);
          restore('max-width', orig.maxWidth, orig.maxWidthPrio);
          restore('margin-left', orig.marginLeft, orig.marginLeftPrio);
        }
        el.removeAttribute('data-man-sidebar-offset');
      });
      adjusted.clear();
    };

    const SKIP_OVERLAP = [
      '#adminmenumain', '#adminmenuback', '#adminmenuwrap', '#adminmenu',
      '#wpadminbar', '#wpfooter', '.man-floating-submenu',
      '.man-floating-theme-toggle', '.man-ipv6-popover',
      '.man-loader-overlay', '.man-loader-topbar', '.man-settings-wrap',
      '.media-modal', '.media-modal-backdrop', '.components-modal__frame',
      '.components-popover', '#TB_window', '.ui-dialog',
      '[role="dialog"]', '[aria-modal="true"]', 'dialog',
      '[class*="overlay"]', '[class*="backdrop"]', '[class*="modal"]',
    ].join(', ');

    const isUpdraftPage = () => {
      try {
        if (document.body.classList.contains('settings_page_updraftplus')) return true;
        return /[?&]page=updraftplus(?:&|$)/i.test(window.location.search || '');
      } catch (_err) {
        return false;
      }
    };

    let isApplying = false;

    const run = () => {
      if (isApplying) return;
      isApplying = true;
      try {
        restoreAll();
        if (window.innerWidth < 783) return;
        const menuCs = window.getComputedStyle(menuWrap);
        if (menuCs.display === 'none' || menuCs.visibility === 'hidden') return;
        const menuRect = menuWrap.getBoundingClientRect();
        if (menuRect.width < 20 || menuRect.right <= 20 || menuRect.left > 10) return;

        const sidebarRight = Math.round(menuRect.right);
        const isFolded = document.body.classList.contains('folded');
        const offsetVar = isFolded ? 'var(--man-sidebar-folded)' : 'var(--man-sidebar-width)';
        const updraft = isUpdraftPage();

        const wpContent = document.getElementById('wpcontent');
        const candidates = new Set();
        if (wpContent) {
          wpContent
            .querySelectorAll('header, [class*="header"], [class*="banner"], [class*="topbar"], [class*="navbar"], [id*="header"], [class*="snackbar"], [class*="toast"], [class*="save-bar"], [class*="bottom_bar"], [class*="bottom-bar"], [style*="fixed"]')
            .forEach((el) => candidates.add(el));
          wpContent.querySelectorAll('#wpbody-content > *, #wpbody-content > * > *').forEach((el) => candidates.add(el));
          if (updraft) {
            wpContent.querySelectorAll('div, section, aside, footer, p').forEach((el) => {
              const p = window.getComputedStyle(el).position;
              if (p === 'fixed' || p === 'sticky') candidates.add(el);
            });
          }
        }
        document.querySelectorAll('#wpwrap > *, body > div, body > section, body > aside, body > footer').forEach((el) => {
          if (window.getComputedStyle(el).position === 'fixed') candidates.add(el);
        });

        candidates.forEach((el) => {
          if (!el || el.nodeType !== 1) return;
          if (el.closest(SKIP_OVERLAP)) return;
          const cs = window.getComputedStyle(el);
          if (cs.display === 'none' || cs.visibility === 'hidden' || parseFloat(cs.opacity) === 0) return;
          const rect = el.getBoundingClientRect();
          if (rect.width < 180 || rect.height < 18 || rect.height > window.innerHeight * 0.45) return;
          if (rect.left >= sidebarRight - 1 || rect.right <= 0) return;

          if (cs.position === 'fixed' || cs.position === 'absolute') {
            if (rect.left < 0) return;
            const op = el.offsetParent;
            const isViewportAnchored =
              cs.position === 'fixed' ||
              !op ||
              op === document.body ||
              op === document.documentElement ||
              op.id === 'wpwrap';
            // Shift hardcoded WP-core sidebar offsets or full-width fixed top/bottom banners to the real sidebar edge.
            if (isViewportAnchored && (cs.position === 'fixed' || (rect.left >= 0 && rect.left <= 180))) {
              save(el);
              el.style.setProperty('left', offsetVar, 'important');
              if (cs.right === 'auto' || cs.width.includes('calc') || rect.right > window.innerWidth - 2) {
                el.style.setProperty('width', 'calc(100% - ' + offsetVar + ')', 'important');
              }
              el.style.setProperty('max-width', 'calc(100% - ' + offsetVar + ')', 'important');
              el.setAttribute('data-man-sidebar-offset', 'fixed');
              adjusted.add(el);
            }
          } else {
            const ml = parseFloat(cs.marginLeft) || 0;
            if (ml < -2 && rect.left >= sidebarRight - 120) {
              save(el);
              el.style.setProperty('margin-left', '0px', 'important');
              el.setAttribute('data-man-sidebar-offset', 'margin');
              adjusted.add(el);
            }
          }
        });
      } finally {
        isApplying = false;
      }
    };

    const schedule = (delay = 80) => {
      if (timer) window.clearTimeout(timer);
      timer = window.setTimeout(run, delay);
    };

    run();
    window.addEventListener('load', () => schedule(50), { once: true });
    window.addEventListener('resize', () => schedule(80), { passive: true });
    const bodyObs = new MutationObserver(() => schedule(60));
    bodyObs.observe(document.body, { attributes: true, attributeFilter: ['class'] });
    const rootObs = new MutationObserver(() => schedule(80));
    rootObs.observe(root, { attributes: true, attributeFilter: ['style'] });
    const contentObs = new MutationObserver((mutations) => {
      if (isApplying) return;
      for (let i = 0; i < mutations.length; i += 1) {
        const m = mutations[i];
        if (m.type === 'childList' && m.addedNodes.length > 0) {
          schedule(100);
          return;
        }
        if (m.type === 'attributes' && m.target && m.target.nodeType === 1 && !m.target.hasAttribute('data-man-sidebar-offset')) {
          const pos = window.getComputedStyle(m.target).position;
          if (pos === 'fixed' || pos === 'sticky') {
            schedule(80);
            return;
          }
        }
      }
    });
    const obsOpts = isUpdraftPage()
      ? { childList: true, subtree: true, attributes: true, attributeFilter: ['style', 'class'] }
      : { childList: true, subtree: true };
    contentObs.observe(document.body, obsOpts);
  }

  function isBravePopupPage() {
    try {
      const params = new URLSearchParams(window.location.search || '');
      const page = (params.get('page') || '').toLowerCase();
      if (page.startsWith('bravepop')) return true;
    } catch (_err) {}
    return Boolean(
      document.querySelector('[id*="bravepop"], [id*="brave_editor"], [class*="bravepop"], [class*="brave_editor"]')
    );
  }

  function isBraveEditorPage() {
    if (!isBravePopupPage()) return false;
    try {
      const params = new URLSearchParams(window.location.search || '');
      if (params.has('id') || params.has('popup') || params.has('template')) return true;
    } catch (_err) {}
    if (document.querySelector('#bravepop_editor, .bravepopup_editor, .brave_editor, [id*="bravepop"][id*="editor"]')) {
      return true;
    }
    const bar = document.getElementById('wpadminbar');
    if (!bar) return true;
    const cs = window.getComputedStyle(bar);
    if (cs.display === 'none' || cs.visibility === 'hidden' || bar.getBoundingClientRect().height < 10) {
      return true;
    }
    return false;
  }

  function initBraveDarkModeFix() {
    if (!document.body || !isBravePopupPage()) return;

    const originals = new WeakMap();
    const fixedEls = new Set();
    let timer = null;
    let isRunning = false;
    let lastTheme = null;

    const SKIP_TAGS = new Set([
      'IMG', 'SVG', 'PATH', 'CIRCLE', 'RECT', 'LINE', 'POLYGON', 'POLYLINE',
      'CANVAS', 'VIDEO', 'AUDIO', 'IFRAME', 'STYLE', 'SCRIPT', 'NOSCRIPT',
      'BR', 'HR', 'OBJECT', 'EMBED', 'OPTION',
    ]);
    const SKIP_SELECTOR = [
      '.man-floating-theme-toggle',
      '.man-preserve-color',
      '.man-loader-overlay',
      '.man-loader-topbar',
      '.man-loader-close',
      '.wp-dark-mode-ignore',
      '.wp-color-result',
      '.wp-picker-container',
      '.components-color-picker',
      '.sketch-picker',
      '.chrome-picker',
      '.twitter-picker',
      '.hue-horizontal',
      '.saturation-white',
      '.CodeMirror',
      '.cm-editor',
      '.ace_editor',
      '[class*="brave_popup"]',
      '[id^="brave_popup"]',
      '[class*="brave_element"]',
      '[id^="brave_element"]',
      '[class*="popup_inner"]',
      '[class*="popup__inner"]',
      '[class*="popup_preview"]',
      '[class*="step__popup"]',
      '[data-element]',
      '[data-element-id]',
    ].join(', ');

    const parseRgba = (str) => {
      if (!str || str === 'transparent') return null;
      const comma = str.match(/rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)(?:\s*,\s*([\d.]+))?\s*\)/i);
      const space = !comma
        ? str.match(/rgba?\(\s*([\d.]+)\s+([\d.]+)\s+([\d.]+)(?:\s*\/\s*([\d.]+%?))?\s*\)/i)
        : null;
      const m = comma || space;
      if (!m) return null;
      let a = 1;
      if (m[4] !== undefined) {
        a = m[4].endsWith('%') ? parseFloat(m[4]) / 100 : parseFloat(m[4]);
      }
      return {
        r: Math.min(255, Math.max(0, parseFloat(m[1]))),
        g: Math.min(255, Math.max(0, parseFloat(m[2]))),
        b: Math.min(255, Math.max(0, parseFloat(m[3]))),
        a: Math.min(1, Math.max(0, Number.isFinite(a) ? a : 1)),
      };
    };

    const luminance = (c) => {
      const ch = (v) => {
        const s = v / 255;
        return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
      };
      return 0.2126 * ch(c.r) + 0.7152 * ch(c.g) + 0.0722 * ch(c.b);
    };

    const spreadOf = (c) => Math.max(c.r, c.g, c.b) - Math.min(c.r, c.g, c.b);

    const hasDirectText = (el) => {
      for (let n = el.firstChild; n; n = n.nextSibling) {
        if (n.nodeType === 3 && n.nodeValue && n.nodeValue.trim().length > 0) return true;
      }
      return false;
    };

    const isToggleKnob = (el, cs, rect) => {
      if (rect.width > 28 || rect.height > 28 || rect.width < 6 || rect.height < 6) return false;
      const rad = parseFloat(cs.borderTopLeftRadius) || 0;
      const bg = parseRgba(cs.backgroundColor);
      return rad >= Math.min(rect.width, rect.height) * 0.4 && bg && bg.a >= 0.8 && luminance(bg) >= 0.8 && spreadOf(bg) <= 20;
    };

    const save = (el) => {
      if (originals.has(el)) return;
      originals.set(el, {
        bg: el.style.getPropertyValue('background-color'),
        bgPrio: el.style.getPropertyPriority('background-color'),
        color: el.style.getPropertyValue('color'),
        colorPrio: el.style.getPropertyPriority('color'),
        bt: el.style.getPropertyValue('border-top-color'),
        btPrio: el.style.getPropertyPriority('border-top-color'),
        br: el.style.getPropertyValue('border-right-color'),
        brPrio: el.style.getPropertyPriority('border-right-color'),
        bb: el.style.getPropertyValue('border-bottom-color'),
        bbPrio: el.style.getPropertyPriority('border-bottom-color'),
        bl: el.style.getPropertyValue('border-left-color'),
        blPrio: el.style.getPropertyPriority('border-left-color'),
      });
    };

    const restoreAll = () => {
      fixedEls.forEach((el) => {
        const orig = originals.get(el);
        if (orig) {
          const set = (p, v, pr) => {
            if (v) el.style.setProperty(p, v, pr);
            else el.style.removeProperty(p);
          };
          set('background-color', orig.bg, orig.bgPrio);
          set('color', orig.color, orig.colorPrio);
          set('border-top-color', orig.bt, orig.btPrio);
          set('border-right-color', orig.br, orig.brPrio);
          set('border-bottom-color', orig.bb, orig.bbPrio);
          set('border-left-color', orig.bl, orig.blPrio);
        }
        el.removeAttribute('data-man-brave-fix');
      });
      fixedEls.clear();
    };

    const darkenBorders = (el, cs) => {
      const sides = [
        ['border-top-color', cs.borderTopWidth, cs.borderTopColor],
        ['border-right-color', cs.borderRightWidth, cs.borderRightColor],
        ['border-bottom-color', cs.borderBottomWidth, cs.borderBottomColor],
        ['border-left-color', cs.borderLeftWidth, cs.borderLeftColor],
      ];
      sides.forEach(([prop, wStr, cStr]) => {
        if ((parseFloat(wStr) || 0) <= 0) return;
        const c = parseRgba(cStr);
        if (!c || c.a <= 0.05 || spreadOf(c) > 26) return;
        if (luminance(c) >= 0.35) {
          save(el);
          el.style.setProperty(prop, 'var(--man-border)', 'important');
          fixedEls.add(el);
        }
      });
    };

    const styleChromeElement = (el, isSurfaceContainer) => {
      if (!el || el.nodeType !== 1 || SKIP_TAGS.has(el.tagName)) return;
      if (el.closest(SKIP_SELECTOR)) return;
      const cs = window.getComputedStyle(el);
      if (cs.display === 'none' || cs.visibility === 'hidden') return;
      const rect = el.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return;
      if (isToggleKnob(el, cs, rect)) return;

      const bg = parseRgba(cs.backgroundColor);
      const isInput = el.tagName === 'INPUT' || el.tagName === 'SELECT' || el.tagName === 'TEXTAREA';
      if (bg && bg.a >= 0.45) {
        const lum = luminance(bg);
        const spread = spreadOf(bg);
        if (lum >= 0.65 && spread <= 24) {
          save(el);
          el.style.setProperty(
            'background-color',
            isInput ? 'var(--man-surface-subtle)' : (isSurfaceContainer ? 'var(--man-surface)' : 'var(--man-surface-subtle)'),
            'important'
          );
          el.setAttribute('data-man-brave-fix', isInput ? 'input' : 'surface');
          fixedEls.add(el);
        } else if (spread > 26) {
          // Keep vivid buttons/badges (e.g. SAVE button) and their text intact.
          return;
        }
      }

      darkenBorders(el, cs);

      if (isInput || hasDirectText(el)) {
        const fg = parseRgba(cs.color);
        if (fg && fg.a >= 0.35) {
          const fgLum = luminance(fg);
          const fgSpread = spreadOf(fg);
          // Only lift dark neutral text on darkened chrome — preserve accent/vivid text like Upgrade links.
          if (fgLum < 0.42 && fgSpread <= 26) {
            save(el);
            el.style.setProperty('color', fgLum > 0.16 ? 'var(--man-text-muted)' : 'var(--man-text)', 'important');
            el.setAttribute('data-man-brave-fix', el.getAttribute('data-man-brave-fix') || 'text');
            fixedEls.add(el);
          }
        }
      }
    };

    const getTheme = () => {
      const attr = root.getAttribute('data-man-theme');
      if (attr === 'dark' || attr === 'light') return attr;
      return window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
    };

    const scan = () => {
      if (isRunning) return;
      const active = isBraveEditorPage();
      document.body.classList.toggle('man-brave-editor', active);
      const theme = getTheme();

      if (!active || theme !== 'dark') {
        if (lastTheme === 'dark' || !active) restoreAll();
        lastTheme = theme;
        return;
      }

      if (lastTheme !== 'dark') restoreAll();
      lastTheme = theme;
      isRunning = true;

      try {
        const vw = window.innerWidth;
        const vh = window.innerHeight;
        const all = document.body.querySelectorAll('div, section, header, aside, nav, main');
        const chromeRoots = new Set();

        all.forEach((el) => {
          if (el.nodeType !== 1 || el.closest(SKIP_SELECTOR)) return;
          const cs = window.getComputedStyle(el);
          if (cs.display === 'none' || cs.visibility === 'hidden') return;
          const rect = el.getBoundingClientRect();
          if (rect.width < 36 || rect.height < 28) return;

          // 1. Top editor header bar
          const isTopBar = rect.top <= 10 && rect.height >= 36 && rect.height <= 96 && rect.width >= vw * 0.65;
          // 2. Right settings inspector panel
          const isRightPanel = rect.right >= vw - 12 && rect.width >= 180 && rect.width <= 480 && rect.height >= vh * 0.45 && rect.left >= vw * 0.5;
          // 3. Left vertical toolbar
          const isLeftBar = rect.left <= 12 && rect.width >= 36 && rect.width <= 260 && rect.height >= vh * 0.45;
          // 4. Outer workspace backdrop / blank desktop stage box (do NOT recurse into inner popup widgets!)
          const isLargeStage = rect.width >= vw * 0.42 && rect.height >= vh * 0.45;

          if (isTopBar || isRightPanel || isLeftBar) {
            chromeRoots.add(el);
            styleChromeElement(el, true);
          } else if (isLargeStage) {
            const bg = parseRgba(cs.backgroundColor);
            const hasBgImg = cs.backgroundImage && cs.backgroundImage !== 'none';
            if (bg && bg.a >= 0.45 && !hasBgImg && luminance(bg) >= 0.72 && spreadOf(bg) <= 22) {
              save(el);
              const isFullBackdrop = rect.width >= vw * 0.78 && rect.height >= vh * 0.72;
              el.style.setProperty('background-color', isFullBackdrop ? 'var(--man-canvas)' : 'var(--man-surface-subtle)', 'important');
              el.setAttribute('data-man-brave-fix', 'canvas');
              fixedEls.add(el);
            }
            darkenBorders(el, cs);
          }
        });

        chromeRoots.forEach((panel) => {
          panel.querySelectorAll('div, section, header, nav, ul, li, span, p, label, button, a, input, select, textarea, h1, h2, h3, h4, strong, small').forEach((child) => {
            styleChromeElement(child, false);
          });
        });
      } finally {
        isRunning = false;
      }
    };

    const schedule = (delay = 90) => {
      if (timer) window.clearTimeout(timer);
      timer = window.setTimeout(scan, delay);
    };

    scan();
    window.addEventListener('load', () => schedule(60), { once: true });
    window.addEventListener('resize', () => schedule(100), { passive: true });
    const themeObs = new MutationObserver(() => schedule(20));
    themeObs.observe(root, { attributes: true, attributeFilter: ['data-man-theme'] });
    const domObs = new MutationObserver((mutations) => {
      if (isRunning) return;
      for (let i = 0; i < mutations.length; i += 1) {
        if (mutations[i].addedNodes.length > 0) {
          schedule(140);
          return;
        }
      }
    });
    domObs.observe(document.body, { childList: true, subtree: true });
    window.setTimeout(() => schedule(50), 900);
    window.setTimeout(() => schedule(50), 2200);
  }

  function initFloatingThemeToggle() {
    if (!document.body || cfg.enableAdminBarToggle === false) return;
    if (window.self !== window.top) return;
    if (
      cfg.isCustomizer ||
      document.body.classList.contains('wp-customizer') ||
      document.body.classList.contains('block-editor-page') ||
      document.body.classList.contains('site-editor-php')
    ) {
      return;
    }
    if (document.querySelector('.man-floating-theme-toggle')) return;

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.hidden = true;
    btn.className = 'man-floating-theme-toggle man-preserve-color wp-dark-mode-ignore';
    btn.innerHTML = THEME_ICONS_SVG.system + THEME_ICONS_SVG.moon + THEME_ICONS_SVG.sun;

    btn.addEventListener('click', (event) => {
      event.preventDefault();
      event.stopPropagation();
      lastUserToggleAt = Date.now();
      const cur = root.getAttribute('data-man-mode') || readStoredMode();
      const next = cur === 'system' ? 'light' : cur === 'light' ? 'dark' : 'system';
      applyTheme(next, { persist: true, notifyWpdm: true, forceWpdmSync: true });
    });

    document.body.appendChild(btn);

    let timer = null;
    const isAdminBarVisible = () => {
      const bar = document.getElementById('wpadminbar');
      if (!bar) return false;
      const cs = window.getComputedStyle(bar);
      if (cs.display === 'none' || cs.visibility === 'hidden' || parseFloat(cs.opacity) === 0) return false;
      const rect = bar.getBoundingClientRect();
      if (rect.height < 12 || rect.bottom <= 0) return false;
      if (typeof document.elementFromPoint === 'function') {
        const hit = document.elementFromPoint(Math.min(window.innerWidth - 20, Math.round(window.innerWidth / 2)), Math.max(4, Math.round(rect.top + rect.height / 2)));
        if (hit && !bar.contains(hit)) {
          if (hit.closest('.man-loader-overlay, .media-modal, .media-modal-backdrop, .components-modal__screen-overlay, [role="dialog"], [aria-modal="true"]')) {
            return true;
          }
          return false;
        }
      }
      return true;
    };

    const sync = () => {
      const show = isBraveEditorPage() || !isAdminBarVisible();
      btn.hidden = !show;
      if (!show) return;

      const vh = window.innerHeight;
      let leftOffset = 16;
      const sideCandidates = document.body.querySelectorAll('div, aside, nav, section');
      for (let i = 0; i < sideCandidates.length; i += 1) {
        const el = sideCandidates[i];
        if (el === btn || el.id === 'adminmenuwrap' || el.closest('#adminmenumain')) continue;
        const r = el.getBoundingClientRect();
        if (r.left <= 10 && r.width >= 32 && r.width <= 96 && r.height >= vh * 0.5 && r.top <= 120) {
          leftOffset = Math.max(leftOffset, Math.round(r.right) + 12);
        }
      }
      btn.style.setProperty('--man-float-toggle-left', leftOffset + 'px');

      const curMode = root.getAttribute('data-man-mode') || readStoredMode();
      updateToggleUI(curMode, resolveTheme(curMode));
    };

    const schedule = (delay = 100) => {
      if (timer) window.clearTimeout(timer);
      timer = window.setTimeout(sync, delay);
    };

    sync();
    window.addEventListener('load', () => schedule(80), { once: true });
    window.addEventListener('resize', () => schedule(100), { passive: true });
    const domObs = new MutationObserver(() => schedule(180));
    domObs.observe(document.body, { childList: true, attributes: true, attributeFilter: ['class'] });
    window.setTimeout(() => schedule(80), 900);
    window.setTimeout(() => schedule(80), 2200);
  }

  function initAccountAvatarEnhancer() {
    const account = document.getElementById('wp-admin-bar-my-account');
    if (!account) return;

    const wrapAvatar = (img) => {
      if (!img || !img.parentElement || img.parentElement.classList.contains('man-avatar-wrap')) return;
      const wrap = document.createElement('span');
      wrap.className = 'man-avatar-wrap';
      img.parentElement.insertBefore(wrap, img);
      wrap.appendChild(img);
      const dot = document.createElement('span');
      dot.className = 'man-online-dot';
      dot.setAttribute('aria-hidden', 'true');
      wrap.appendChild(dot);
    };

    const enhance = () => {
      account.querySelectorAll(':scope > a.ab-item img.avatar, #wp-admin-bar-user-info img.avatar').forEach(wrapAvatar);
    };

    enhance();
    const obs = new MutationObserver(enhance);
    obs.observe(account, { childList: true, subtree: true });
  }

  function initFooterIpv6Popover() {
    const badges = document.querySelectorAll('.man-ipv6-badge[data-ipv6]');
    if (!badges.length) return;

    const popover = document.createElement('div');
    popover.className = 'man-ipv6-popover man-preserve-color wp-dark-mode-ignore';
    popover.setAttribute('role', 'dialog');
    popover.setAttribute('aria-label', 'IPv6');
    popover.hidden = true;

    const head = document.createElement('div');
    head.className = 'man-ipv6-popover-head';
    const titleEl = document.createElement('span');
    titleEl.className = 'man-ipv6-popover-title';
    titleEl.textContent = 'IPv6';
    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'man-ipv6-close';
    closeBtn.setAttribute('aria-label', i18n.closeLabel || 'Close');
    closeBtn.setAttribute('title', i18n.closeLabel || 'Close');
    closeBtn.textContent = '×';
    head.appendChild(titleEl);
    head.appendChild(closeBtn);

    const row = document.createElement('div');
    row.className = 'man-ipv6-popover-row';
    const valueEl = document.createElement('code');
    valueEl.className = 'man-ipv6-value';
    const copyBtn = document.createElement('button');
    copyBtn.type = 'button';
    copyBtn.className = 'man-ipv6-copy-btn';
    copyBtn.textContent = i18n.copyLabel || 'Copy';
    row.appendChild(valueEl);
    row.appendChild(copyBtn);

    const noteEl = document.createElement('p');
    noteEl.className = 'man-ipv6-popover-note';
    noteEl.hidden = true;

    popover.appendChild(head);
    popover.appendChild(row);
    popover.appendChild(noteEl);
    document.body.appendChild(popover);

    let activeBadge = null;
    let hideTimerIpv6 = null;
    let copyTimer = null;
    let suppressUntil = 0;

    const cancelHide = () => {
      if (hideTimerIpv6) {
        window.clearTimeout(hideTimerIpv6);
        hideTimerIpv6 = null;
      }
    };

    const closePopover = (suppressMs = 0) => {
      cancelHide();
      if (suppressMs > 0) suppressUntil = Date.now() + suppressMs;
      popover.hidden = true;
      if (activeBadge) {
        activeBadge.setAttribute('aria-expanded', 'false');
        activeBadge = null;
      }
    };

    const scheduleHide = () => {
      cancelHide();
      hideTimerIpv6 = window.setTimeout(() => closePopover(0), 220);
    };

    const positionPopover = (badge) => {
      const rect = badge.getBoundingClientRect();
      popover.style.left = '8px';
      popover.style.top = '8px';
      popover.hidden = false;
      const popRect = popover.getBoundingClientRect();
      let left = rect.left + (rect.width / 2) - (popRect.width / 2);
      left = Math.max(12, Math.min(window.innerWidth - popRect.width - 12, left));
      let top = rect.top - popRect.height - 8;
      if (top < 12) {
        top = Math.min(window.innerHeight - popRect.height - 12, rect.bottom + 8);
      }
      popover.style.left = Math.round(left) + 'px';
      popover.style.top = Math.round(top) + 'px';
    };

    const openPopover = (badge, force = false) => {
      if (!force && Date.now() < suppressUntil) return;
      cancelHide();
      const ipv6 = badge.getAttribute('data-ipv6') || '';
      const label = badge.getAttribute('data-ipv6-label') || '';
      if (!ipv6) return;
      if (activeBadge && activeBadge !== badge) {
        activeBadge.setAttribute('aria-expanded', 'false');
      }
      activeBadge = badge;
      activeBadge.setAttribute('aria-expanded', 'true');
      valueEl.textContent = ipv6;
      const showNote = label && label !== 'IPv6: ' + ipv6;
      noteEl.textContent = showNote ? label : '';
      noteEl.hidden = !showNote;
      copyBtn.textContent = i18n.copyLabel || 'Copy';
      copyBtn.classList.remove('is-copied');
      positionPopover(badge);
    };

    const fallbackCopy = (text) => {
      try {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.setAttribute('readonly', '');
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        ta.remove();
        return true;
      } catch (_err) {
        return false;
      }
    };

    copyBtn.addEventListener('click', (event) => {
      event.preventDefault();
      event.stopPropagation();
      const text = valueEl.textContent || '';
      if (!text) return;
      const onDone = () => {
        copyBtn.textContent = i18n.copiedLabel || 'Copied!';
        copyBtn.classList.add('is-copied');
        if (copyTimer) window.clearTimeout(copyTimer);
        copyTimer = window.setTimeout(() => {
          copyBtn.textContent = i18n.copyLabel || 'Copy';
          copyBtn.classList.remove('is-copied');
        }, 1800);
      };
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        navigator.clipboard.writeText(text).then(onDone).catch(() => {
          if (fallbackCopy(text)) onDone();
        });
      } else if (fallbackCopy(text)) {
        onDone();
      }
    });

    closeBtn.addEventListener('click', (event) => {
      event.preventDefault();
      event.stopPropagation();
      closePopover(600);
    });

    popover.addEventListener('mouseenter', cancelHide);
    popover.addEventListener('mouseleave', scheduleHide);

    badges.forEach((badge) => {
      badge.addEventListener('mouseenter', () => openPopover(badge, false));
      badge.addEventListener('mouseleave', scheduleHide);
      badge.addEventListener('focus', () => openPopover(badge, false));
      badge.addEventListener('click', (event) => {
        event.preventDefault();
        event.stopPropagation();
        if (activeBadge === badge && !popover.hidden) {
          closePopover(300);
        } else {
          openPopover(badge, true);
        }
      });
    });

    document.addEventListener('click', (event) => {
      if (popover.hidden) return;
      if (popover.contains(event.target)) return;
      if (activeBadge && activeBadge.contains(event.target)) return;
      closePopover(0);
    });

    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && !popover.hidden) {
        closePopover(300);
      }
    });

    window.addEventListener('resize', () => {
      if (activeBadge && !popover.hidden) positionPopover(activeBadge);
    }, { passive: true });
    window.addEventListener('scroll', () => {
      if (activeBadge && !popover.hidden) positionPopover(activeBadge);
    }, { passive: true });
  }

  function initMenuIconCleanup() {
    const menu = document.getElementById('adminmenu');
    if (!menu) return;

    const markCustomIcons = () => {
      menu.querySelectorAll('div.wp-menu-image').forEach((el) => {
        if (el.classList.contains('svg') || el.querySelector('img, svg')) {
          el.classList.add('man-has-custom-icon');
          return;
        }
        const styleAttr = el.getAttribute('style') || '';
        if (/background-image\s*:/i.test(styleAttr) && /url\(/i.test(styleAttr)) {
          el.classList.add('man-has-custom-icon');
          return;
        }
        const bg = window.getComputedStyle(el).backgroundImage || '';
        if (bg && bg !== 'none' && /url\(/i.test(bg)) {
          el.classList.add('man-has-custom-icon');
        }
      });
    };

    markCustomIcons();
    window.setTimeout(markCustomIcons, 400);
    window.setTimeout(markCustomIcons, 1200);
  }

  function initViewSiteTooltips() {
    document.querySelectorAll('#wpadminbar .man-view-site-node > a.ab-item').forEach((a) => {
      const title = a.getAttribute('title');
      if (title && !a.getAttribute('data-man-tooltip')) {
        a.setAttribute('data-man-tooltip', title);
      }
      if (title && !a.getAttribute('aria-label')) {
        a.setAttribute('aria-label', title);
      }
    });
  }

  function boot() {
    initThemeSync();
    ensureAdminBarToggleIcons();
    initViewSiteTooltips();
    initAccountAvatarEnhancer();
    initFooterIpv6Popover();
    initCustomizerThemeToggle();
    initGutenbergTopOffset();
    initSidebarOverlapFix();
    initLogoMediaPicker();
    initGutenbergLogoWatcher();
    initSidebarSearch();
    initMenuIconCleanup();
    initScrollRestoration();
    initFloatingSubmenus();
    initMobileAdminBarScroll();
    hideZeroMenuBadges();
    initCollapseButton();
    initResponsiveTableWrappers();
    initRuntimeDarkModeConflictCheck();
    initBraveDarkModeFix();
    initDashboardDarkModeFixer();
    initFloatingThemeToggle();
    initActionLoader();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
