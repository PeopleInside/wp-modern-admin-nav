/**
 * Zero-FOUC synchronous bootstrap (standalone mirror of Assets::print_early_theme_script).
 * Strictly checks data-wp-dark-mode-active === 'true' | '' so 'false' never triggers dark mode.
 */
(function (cfg) {
  'use strict';
  try {
    var root = document.documentElement;
    var cookieMatch = document.cookie.match(/(?:^|; )man_theme_mode=(light|dark|system)/);
    var saved = window.localStorage.getItem('man_theme_mode');
    var hasSaved = saved === 'light' || saved === 'dark' || saved === 'system' || !!cookieMatch;
    var mode = saved === 'light' || saved === 'dark' || saved === 'system'
      ? saved
      : cookieMatch ? cookieMatch[1] : (cfg.pref === 'light' || cfg.pref === 'dark' || cfg.pref === 'system' ? cfg.pref : 'system');
    var wpdmActive = false;

    if (!hasSaved && mode !== 'system' && cfg.syncWpdm && cfg.wpdmDetected) {
      for (var i = 0; i < cfg.attrs.length; i++) {
        var av = root.getAttribute(cfg.attrs[i]);
        if (av === 'true' || av === '') {
          wpdmActive = true;
        }
      }
      for (var j = 0; j < cfg.storageKeys.length; j++) {
        var sv = window.localStorage.getItem(cfg.storageKeys[j]);
        if (sv === 'true' || sv === 'dark' || sv === '1') {
          wpdmActive = true;
        }
      }
    }

    var finalMode = wpdmActive ? 'dark' : mode;
    var prefersDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
    var resolved = finalMode === 'system' ? (prefersDark ? 'dark' : 'light') : finalMode;
    root.setAttribute('data-man-mode', finalMode);
    root.setAttribute('data-man-theme', resolved);
    root.style.colorScheme = resolved;
  } catch (e) {}
})(window.manEarlyConfig || { pref: 'system', syncWpdm: true, wpdmDetected: false, attrs: ['data-wp-dark-mode-active'], storageKeys: ['wp_dark_mode_active', 'wpdm_mode'] });
