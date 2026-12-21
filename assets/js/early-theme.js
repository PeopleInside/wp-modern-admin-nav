/**
 * Zero-FOUC synchronous bootstrap (standalone mirror of Assets::print_early_theme_script).
 * Strictly checks data-wp-dark-mode-active === 'true' | '' so 'false' never triggers dark mode.
 */
(function (cfg) {
  'use strict';
  try {
    var root = document.documentElement;
    var cookieMatch = document.cookie.match(/(?:^|; )man_theme_mode=(light|dark|system)/);
    var saved = null;
    try {
      saved = window.localStorage.getItem('man_theme_mode');
    } catch (err) {}
    var validSaved = saved === 'light' || saved === 'dark' || saved === 'system';
    var hasSaved = validSaved || !!cookieMatch;
    var mode = cookieMatch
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
    if (resolved === 'light' && cfg.syncWpdm && cfg.wpdmDetected) {
      var classes = cfg.classes || ['wp-dark-mode-active'];
      for (var c = 0; c < classes.length; c++) {
        root.classList.remove(classes[c]);
      }
      for (var a = 0; a < cfg.attrs.length; a++) {
        var cur = root.getAttribute(cfg.attrs[a]);
        if (cur === 'true' || cur === '' || cur === '1' || cur === 'dark') {
          root.setAttribute(cfg.attrs[a], 'false');
        }
      }
    }
  } catch (e) {}
})(window.manEarlyConfig || { pref: 'system', syncWpdm: true, wpdmDetected: false, attrs: ['data-wp-dark-mode-active', 'data-wp-dark-mode', 'data-wp-dark-mode-admin-active'], classes: ['wp-dark-mode-active', 'wp-dark-mode-active-admin', 'wp-dark-mode-admin-active'], storageKeys: ['wp_dark_mode_active', 'wp_dark_mode_admin_active', 'wpdm_mode'] });
