/**
 * Zero-FOUC synchronous bootstrap (standalone mirror of Assets::print_early_theme_script).
 * Strictly checks data-wp-dark-mode-active === 'true' | '' so 'false' never triggers dark mode.
 */
(function (cfg) {
  'use strict';
  try {
    var root = document.documentElement;
    if (cfg.forceSystem) {
      try {
        window.localStorage.removeItem('man_theme_mode');
      } catch (err0) {}
      document.cookie = 'man_theme_mode=; path=/; max-age=0; SameSite=Lax' + (window.location.protocol === 'https:' ? '; Secure' : '');
    }
    var cookieMatch = cfg.forceSystem ? null : document.cookie.match(/(?:^|; )man_theme_mode=(light|dark|system)/);
    var saved = null;
    if (!cfg.forceSystem) {
      try {
        saved = window.localStorage.getItem('man_theme_mode');
      } catch (err) {}
    }
    var validSaved = saved === 'light' || saved === 'dark' || saved === 'system';
    var hasSaved = validSaved || !!cookieMatch;
    var mode = cfg.forceSystem
      ? 'system'
      : cookieMatch
        ? cookieMatch[1]
        : validSaved ? saved : (cfg.pref === 'light' || cfg.pref === 'dark' || cfg.pref === 'system' ? cfg.pref : 'system');
    var wpdmActive = false;

    if (!hasSaved && mode !== 'system' && cfg.syncWpdm && cfg.wpdmDetected) {
      for (var i = 0; i < cfg.attrs.length; i++) {
        var av = root.getAttribute(cfg.attrs[i]);
        if (av === 'true' || av === '') {
          wpdmActive = true;
        }
      }
      try {
        for (var j = 0; j < cfg.storageKeys.length; j++) {
          var sv = window.localStorage.getItem(cfg.storageKeys[j]);
          if (sv === 'true' || sv === 'dark' || sv === '1') {
            wpdmActive = true;
          }
        }
      } catch (err2) {}
    }

    var finalMode = wpdmActive ? 'dark' : mode;
    var prefersDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
    var resolved = finalMode === 'system' ? (prefersDark ? 'dark' : 'light') : finalMode;
    root.setAttribute('data-man-mode', finalMode);
    root.setAttribute('data-man-theme', resolved);
    root.style.colorScheme = resolved;
    var classes = cfg.classes || ['wp-dark-mode-active'];
    var hasDarkMarker = false;
    for (var dc = 0; dc < classes.length; dc++) {
      if (root.classList.contains(classes[dc])) {
        hasDarkMarker = true;
        break;
      }
    }
    if (!hasDarkMarker) {
      for (var da = 0; da < cfg.attrs.length; da++) {
        var dv = root.getAttribute(cfg.attrs[da]);
        if (dv === 'true' || dv === '' || dv === '1' || dv === 'dark') {
          hasDarkMarker = true;
          break;
        }
      }
    }

    if ((cfg.wpdmCleanupPending && cfg.syncWpdm) || (resolved === 'light' && cfg.syncWpdm && (cfg.wpdmDetected || (cfg.pluginDetected && hasDarkMarker)))) {
      for (var c = 0; c < classes.length; c++) {
        root.classList.remove(classes[c]);
      }
      for (var a = 0; a < cfg.attrs.length; a++) {
        var cur = root.getAttribute(cfg.attrs[a]);
        if (cur === 'true' || cur === '' || cur === '1' || cur === 'dark') {
          root.setAttribute(cfg.attrs[a], 'false');
        }
      }
      if (cfg.wpdmCleanupPending) {
        try {
          var keys = cfg.storageKeys || [];
          for (var sk = 0; sk < keys.length; sk++) {
            var lv = window.localStorage.getItem(keys[sk]);
            if (lv === 'dark') window.localStorage.setItem(keys[sk], 'light');
            else if (lv === 'true') window.localStorage.setItem(keys[sk], 'false');
            else if (lv === '1') window.localStorage.setItem(keys[sk], '0');
          }
        } catch (err3) {}
        var cks = cfg.cookies || [];
        var sec = window.location.protocol === 'https:' ? '; Secure' : '';
        for (var ck = 0; ck < cks.length; ck++) {
          var cVal = cks[ck].indexOf('mode') > -1 && cks[ck].indexOf('active') === -1 ? 'light' : '0';
          document.cookie = cks[ck] + '=' + cVal + '; path=/; max-age=31536000; SameSite=Lax' + sec;
        }
      }
    }
  } catch (e) {}
})(window.manEarlyConfig || { pref: 'system', syncWpdm: true, wpdmDetected: false, pluginDetected: false, wpdmCleanupPending: false, attrs: ['data-wp-dark-mode-active', 'data-wp-dark-mode', 'data-wp-dark-mode-admin-active'], classes: ['wp-dark-mode-active', 'wp-dark-mode-active-admin', 'wp-dark-mode-admin-active'], storageKeys: ['wp_dark_mode_active', 'wp_dark_mode_admin_active', 'wpdm_mode'], cookies: ['wp_dark_mode_active', 'wp_dark_mode_admin_active', 'wpdm_mode'] });
