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

  function detectWpdmDark() {
    if (!bridge.syncEnabled) return false;
    const attrs = Array.isArray(bridge.attributes) ? bridge.attributes : ['data-wp-dark-mode-active'];
    const classes = Array.isArray(bridge.classes) ? bridge.classes : ['wp-dark-mode-active'];

    for (const attr of attrs) {
      const val = root.getAttribute(attr);
      if (val === 'true' || val === '') return true;
    }
    for (const cls of classes) {
      if (root.classList.contains(cls) || (document.body && document.body.classList.contains(cls))) {
        return true;
      }
    }
    if (window.WPDarkMode && typeof window.WPDarkMode.isActivated === 'function') {
      try {
        return Boolean(window.WPDarkMode.isActivated());
      } catch (_err) {
        return false;
      }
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
            const bg = cfg.darkCanvas || '#141517';
            const surface = cfg.darkSurface || '#1c1e22';
            const border = cfg.darkBorder || '#2c3036';
            const fg = cfg.darkText || '#eceef2';
            const muted = cfg.darkTextMuted || '#9ea6b2';
            const accent = cfg.accentColor || '#4f6ef7';
            const link = cfg.darkLink || '#8ab4f8';
            const css =
              'html,body,body.editor-styles-wrapper{background:' + bg + ' !important;color:' + fg + ' !important;filter:none !important;}' +
              '.wp-block-post-title,.editor-post-title__input,p,h1,h2,h3,h4,li{color:' + fg + ' !important;}' +
              'a{color:' + link + ' !important;}' +
              '.block-editor-default-block-appender__content,[data-rich-text-placeholder]::before,.block-editor-rich-text__editable[data-is-placeholder-visible="true"]::before,.wp-block-post-title::before,.editor-post-title__input::placeholder{color:' + muted + ' !important;opacity:0.9 !important;}' +
              '.components-placeholder,.block-library-classic__placeholder,.block-library-classic__toolbar,.wp-block-freeform,.block-editor-warning,.block-editor-media-placeholder,.wp-block-embed__placeholder,.wp-block-missing{background:' + surface + ' !important;background-color:' + surface + ' !important;color:' + fg + ' !important;border:1px solid ' + border + ' !important;border-radius:8px !important;box-shadow:none !important;filter:none !important;}' +
              '.components-placeholder__label,.components-placeholder__label>*,.block-editor-warning__message{color:' + fg + ' !important;}' +
              '.components-placeholder__label svg,.components-placeholder__label .dashicon{color:' + muted + ' !important;fill:currentColor !important;}' +
              '.components-placeholder__instructions,.components-placeholder__learn-more,.block-editor-warning__contents{color:' + muted + ' !important;}' +
              '.components-placeholder__fieldset,.components-placeholder__fieldset>div{background:transparent !important;color:' + fg + ' !important;}' +
              '.components-placeholder .components-button:not(.is-primary){background:transparent !important;color:' + fg + ' !important;border:1px solid ' + border + ' !important;box-shadow:none !important;}' +
              '.components-placeholder .components-button.is-primary{background:' + accent + ' !important;color:#ffffff !important;border:1px solid transparent !important;border-radius:6px !important;box-shadow:none !important;}' +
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

    if (opts.notifyWpdm && bridge.syncEnabled && bridge.pluginDetected && !syncingFromExternal && window.WPDarkMode) {
      syncingFromExternal = true;
      try {
        if (resolved === 'dark' && typeof window.WPDarkMode.enable === 'function') {
          window.WPDarkMode.enable();
        } else if (resolved === 'light' && typeof window.WPDarkMode.disable === 'function') {
          window.WPDarkMode.disable();
        }
        lastWpdmDark = resolved === 'dark';
      } catch (_err) {
      } finally {
        window.setTimeout(() => { syncingFromExternal = false; }, 250);
      }
    }
  }

  function initThemeSync() {
    lastWpdmDark = detectWpdmDark();
    const storedMode = readStoredMode();
    const explicit = hasExplicitStoredMode();
    const initialMode = explicit || storedMode === 'system' ? storedMode : (lastWpdmDark ? 'dark' : storedMode);
    applyTheme(initialMode, { persist: false, notifyWpdm: initialMode === 'system' && lastWpdmDark !== (resolveTheme('system') === 'dark') });

    const toggle = document.querySelector('#wp-admin-bar-man-theme-toggle > a');
    if (toggle) {
      toggle.addEventListener('click', (event) => {
        event.preventDefault();
        lastUserToggleAt = Date.now();
        const cur = root.getAttribute('data-man-mode') || readStoredMode();
        const next = cur === 'system' ? 'light' : cur === 'light' ? 'dark' : 'system';
        applyTheme(next, { persist: true, notifyWpdm: true });
      });
    }

    // Re-apply on bfcache restore (Back/Forward buttons).
    window.addEventListener('pageshow', () => {
      const stored = readStoredMode();
      const mode = hasExplicitStoredMode() || stored === 'system' ? stored : (detectWpdmDark() ? 'dark' : stored);
      applyTheme(mode, { persist: false, notifyWpdm: false });
    });

    // Cross-tab sync.
    window.addEventListener('storage', (event) => {
      if (event.key === STORAGE_KEY && (event.newValue === 'light' || event.newValue === 'dark' || event.newValue === 'system')) {
        applyTheme(event.newValue, { persist: false, notifyWpdm: false });
      }
      if (bridge.syncEnabled && bridge.pluginDetected && Array.isArray(bridge.storageKeys) && bridge.storageKeys.includes(event.key)) {
        if (Date.now() - lastUserToggleAt < 800 || readStoredMode() === 'system') return;
        const wpdmNow = detectWpdmDark();
        if (wpdmNow !== lastWpdmDark) {
          lastWpdmDark = wpdmNow;
          applyTheme(wpdmNow ? 'dark' : 'light', { persist: false, notifyWpdm: false });
        }
      }
    });

    // Attach WP Dark Mode observer ONLY when plugin is present, and NEVER overwrite explicit System Mode!
    if (bridge.syncEnabled && bridge.pluginDetected) {
      const handleWpdmTransition = () => {
        if (syncingFromExternal || Date.now() - lastUserToggleAt < 800) return;
        const nowDark = detectWpdmDark();
        if (nowDark !== lastWpdmDark) {
          lastWpdmDark = nowDark;
          // In System Mode, never let WP Dark Mode disabling/enabling itself inside Gutenberg/Classic overwrite the user's preference.
          if (readStoredMode() === 'system') {
            return;
          }
          applyTheme(nowDark ? 'dark' : 'light', { persist: true, notifyWpdm: false });
        }
      };

      const events = Array.isArray(bridge.events) ? bridge.events : ['wp_dark_mode'];
      for (const evtName of events) {
        document.addEventListener(evtName, handleWpdmTransition);
      }

      const observer = new MutationObserver(handleWpdmTransition);

      observer.observe(root, { attributes: true, attributeFilter: ['class', 'data-wp-dark-mode-active'] });
      if (document.body) {
        observer.observe(document.body, { attributes: true, attributeFilter: ['class'] });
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

  function syncLiveAdminBarLogo() {
    const enabledEl = document.getElementById('man-custom-logo-enabled');
    const urlEl = document.getElementById('man-custom-logo-url');
    const posEl = document.getElementById('man-custom-logo-position');
    const frameEl = document.getElementById('man-custom-logo-frame');
    const altEl = document.getElementById('man-custom-logo-alt');
    const linkEl = document.getElementById('man-custom-logo-link');
    const heightEl = document.getElementById('man-custom-logo-height');
    if (!enabledEl || !urlEl) return;

    const rootList = document.getElementById('wp-admin-bar-root-default');
    const secondaryList = document.getElementById('wp-admin-bar-top-secondary');
    const wpLogoNode = document.getElementById('wp-admin-bar-wp-logo');
    const siteNameNode = document.getElementById('wp-admin-bar-site-name');
    const existingNode = document.getElementById('wp-admin-bar-man-custom-logo');

    const url = urlEl.value.trim();
    const isValidUrl = new RegExp('^https?://', 'i').test(url);
    const enabled = Boolean(enabledEl.checked) && isValidUrl;
    const position = posEl ? posEl.value : 'top-left';
    const frame = frameEl ? frameEl.value : 'none';
    const alt = (altEl && altEl.value.trim()) || cfg.siteName || 'Logo';
    const rawLink = linkEl ? linkEl.value.trim() : '';
    const href = new RegExp('^https?://', 'i').test(rawLink) ? rawLink : (cfg.adminUrl || '#');
    const px = heightEl ? Math.max(16, Math.min(42, parseInt(heightEl.value, 10) || 22)) : 22;

    root.style.setProperty('--man-logo-height', px + 'px');
    root.style.setProperty('--man-adminbar-h', (enabled && px > 22 ? Math.max(32, px + 12) : 32) + 'px');

    if (!enabled) {
      if (existingNode) existingNode.remove();
      wpLogoNode?.classList.remove('man-logo-hidden-native');
      siteNameNode?.classList.remove('man-logo-hidden-native');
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

    if (position === 'top-left' && rootList) {
      wpLogoNode?.classList.add('man-logo-hidden-native');
      siteNameNode?.classList.add('man-logo-hidden-native');
      if (node.parentElement !== rootList) rootList.prepend(node);
    } else if (secondaryList) {
      wpLogoNode?.classList.remove('man-logo-hidden-native');
      siteNameNode?.classList.remove('man-logo-hidden-native');
      if (node.parentElement !== secondaryList) secondaryList.appendChild(node);
    }
  }

  function initUnsavedChangesGuard() {
    const form = document.querySelector('.man-settings-form');
    const saveBar = document.getElementById('man-floating-save-bar');
    if (!form || !saveBar) return;

    const trackedFields = () => Array.from(form.querySelectorAll('input, select, textarea')).filter((el) => el.name && el.type !== 'hidden');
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
            const hex = el.parentElement?.querySelector('.man-color-hex');
            if (hex) hex.textContent = el.value;
          }
          if (el.classList.contains('man-range-input')) {
            const out = el.parentElement?.querySelector('.man-range-value');
            if (out) out.textContent = el.value + 'px';
            if (el.id === 'man-menu-font-size') {
              root.style.setProperty('--man-menu-font-size', el.value + 'px');
            }
          }
        });
        syncLiveAdminBarLogo();
        evaluateDirty();
      });
    }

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
        const hex = picker.parentElement?.querySelector('.man-color-hex');
        if (hex) hex.textContent = picker.value;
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
        if (slider.id === 'man-menu-font-size') {
          root.style.setProperty('--man-menu-font-size', px + 'px');
        } else {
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

  function boot() {
    initThemeSync();
    initLogoMediaPicker();
    initSidebarSearch();
    initScrollRestoration();
    initFloatingSubmenus();
    hideZeroMenuBadges();
    initCollapseButton();
    initResponsiveTableWrappers();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
