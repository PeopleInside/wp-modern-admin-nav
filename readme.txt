=== Modern Admin Nav ===
Contributors: peopleinside
Tags: admin, dark-mode, sidebar, wp-dark-mode, wordpress-7.2, custom-logo
Requires at least: 7.2
Tested up to: 7.2
Requires PHP: 8.3
Stable tag: 1.6.6
License: GPLv2 or later
License URI: https://www.gnu.org/licenses/gpl-2.0.html

Modern WordPress 7.2 admin interface with persistent dark mode, System Mode toggle, customizable palettes, custom top-left logo, WP Dark Mode bridge, and scrollable left navigation.

== Changelog ==

= 1.6.6 =
* Fix: Fixed the white left actions sidebar (`.media-frame-menu` / `.media-menu`, including the faint "Azioni" heading, menu links, active item, separator, and responsive menu toggle) and white attachment filename caption overlays (`.attachment .filename`) inside the WordPress Add Media / Media Library modal in Dark Mode, System Mode (when OS is dark), WP Dark Mode, and across all 6 Color Kits.
* Fix: Added complete Dark/Light theme coverage for remaining Add Media modal panels and states — including the selection bar (`.media-selection`), "Insert from URL" / embed settings, uploader dropzone and status/progress bars, error banners, gallery/playlist settings, inline image editor (`.imgedit-wrap`), filter/search inputs, buttons, and dark-mode non-image icon legibility.
* Fix: Extended the runtime Smart Contrast Auto-Fixer to scan `.media-modal` panels (including third-party tabs such as stock media libraries) and react when WordPress opens media modals (`body.modal-open`), while keeping thumbnail previews, checks, and unrelated `[role="dialog"]` popups untouched.
* Enhancement: Extended responsive horizontal scrolling to the **desktop** top admin bar (`>= 783px`) whenever items exceed the available viewport width — removing the `783px–1180px` clipping (`overflow: hidden`) and `#wp-admin-bar-root-default` shrink overlap, adding theme-aware edge fade masks, chevron scroll buttons, bottom scroll progress bar, mouse-wheel/RTL horizontal scroll, unclipped floating dropdown submenus (right-aligned for right-side menus), and non-clipped floating tooltips.
* Fix: Fixed desktop 3rd-level nested admin bar submenus (`.ab-submenu .ab-sub-wrapper`) inheriting `top: var(--man-adminbar-h)` / `left: 0` instead of opening cleanly beside their parent item.
* Enhancement: Set **"View site"** to default to **Submenu on logo hover** (`logo_submenu`, with a one-time upgrade migration from the previous default), added a descriptive **"View public site"** heading, updated action labels to **"Open site in same tab"** / **"Open site in a new tab"**, and standardized all View Site labels and descriptions to use **"tab"** / **"scheda"** consistently. When **"View site"** is active in **Submenu on logo hover** mode, the custom logo is non-clickable and includes a **"Go to Dashboard"** link (same-tab icon) inside its hover submenu; in other positions the logo stays directly clickable.

= 1.6.5 =
* Feature: Enabled **"View site"** by default (with one-time upgrade migration), added placement choices (**Left**, **Right**, or **Submenu on logo hover**), display choices (**Both options**, **Same window only**, or **New tab only**), and two symmetric icon buttons right after **"View site"** (browser window with inward arrow for same window, external arrow for new tab) with hover tooltips.
* Enhancement: Enlarged the top-right and dropdown account avatars, redesigned the account dropdown card with a CSS Grid header so **"Edit profile"** always wraps cleanly onto its own line underneath the user name, and added a subtle animated green online indicator dot at the bottom-right of the avatar.
* Fix: Replaced `<rect>` and `<circle>` elements in the System/Light/Dark mode admin bar toggle SVGs with pure `<path>` icons (plus a client-side fallback guard) and added descriptive hover tooltips so the System Mode monitor icon always renders completely.
* Enhancement: Displayed the explicit database engine and version in the admin footer (e.g. `MariaDB 10.11.6`, `MySQL 8.0.36`, `Percona`, or `SQLite`) and replaced the footer IPv6 native `title` attribute with an interactive popover showing selectable IPv6 text, a one-click Copy button, a close (`×`) button, and auto-close on mouse leave / Escape.
* Fix: Prevented UpdraftPlus fixed bottom save banners on `options-general.php?page=updraftplus` from sliding underneath the left admin sidebar via explicit CSS offsets and improved `initSidebarOverlapFix()` observation.
* Fix: Fixed clipped sidebar menu icons and stray fallback Dashicon gears appearing beside custom plugin icons (such as Activity Log, LoginPress, Content Views, and WP Dark Mode) by unifying `div.wp-menu-image` sizing to `24px × 24px` with `overflow: visible`, hiding stray `<br>` nodes, removing `!important` from `::before` display/size, preserving inline SVG fills, and hiding `::before` when a menu item renders its own SVG, `<img>`, or `url()` background image.

= 1.6.4 =
* Fix: Fixed third-party plugin settings boxes with inline light neutral backgrounds (such as `style="background:#fff"`, `style="background: #fff"`, `style="background:#f6f7f7"`, `#f0f0f1`, `white`, and `rgb(255, 255, 255)`) staying bright white in Dark Mode while WordPress `.description` text inside them was lightened — adding safe zero-FOUC CSS overrides (preserving tinted semantic notices, translucent `rgba(...)` boxes, left accent borders, editors, buttons, and 2FA QR code frames).
* Fix: Fixed `SKIP_SELECTOR` in the Smart Contrast Auto-Fixer excluding entire third-party plugin settings pages whose wrapper class or ID contains `overlay` (such as `hide-video-overlay`). Generic modal backdrop protection now runs per-element only on floating/transparent overlay layers.
* Fix: Improved Dark Mode readability for generic `<code>` and `<pre>` elements inside `#wpbody-content` (including inside darkened plugin info boxes) using a translucent surface and high-contrast foreground.

= 1.6.3 =
* Fix: Fixed the preloader / action loader getting stuck on plugin searches, SPA navigation, and AJAX/REST settings saves (such as Vigilant) by passively tracking `fetch`, `XMLHttpRequest`, `history.pushState`/`replaceState`, and jQuery AJAX completions (excluding WordPress Heartbeat), dismissing non-navigation loaders as soon as requests finish, and auto-clearing stuck early page-load loaders once the page is ready.
* Fix: Fixed the one-time upgrade migration bug that could save newly added default-ON options (`custom_logo_show_view_site`, `smart_dark_color_fix`) as disabled when upgrading directly from `<= 1.6.0`, and added a one-time v1.6.3 migration to enable the **"View site"** link and Smart dark mode color correction by default on upgraded sites (later manual changes are always respected).
* Enhancement: Changed the default **Show close button (×) after** delay from 3 minutes to **2 minutes** (`120` seconds), added shorter presets (`15 seconds`, `30 seconds`, `1 minute`), and added a **Custom interval** option (`5`–`3600` seconds).

= 1.6.2 =
* Feature: Added a **"View site"** link (`custom_logo_show_view_site`, enabled by default) next to the top-left custom admin bar logo so quick access to the public site is restored when the site name is replaced.
* Feature: Added an **Open "View site" in** option (`custom_logo_view_site_target`) to open the link in the **Same window** (default) or a **New tab** (`target="_blank" rel="noopener noreferrer"`), with live preview support in Settings -> Admin Moderno.
* Fix: Styled the Media Attachment Details modal (`.edit-attachment-frame` / `.attachment-info`) in Dark Mode across all color kits.
* Feature: Added **Smart dark mode color correction** (`smart_dark_color_fix`, enabled by default and toggleable) to soften overly bright/neon plugin colors (including readonly shortcode fields such as Content Views) and overly saturated neon text on dark backgrounds.
* Fix: Prevented expanded/folded left sidebar from overlapping plugin headers using hardcoded WordPress core offsets (e.g. WP-Optimize).
* Enhancement: Added safe Dark Mode styling for the **Brave Popup Builder** editor chrome (preserving popup preview WYSIWYG) and a floating theme toggle shown on fullscreen builders when `#wpadminbar` is hidden or covered.

= 1.6.1 =
* Feature: Enabled **Keep active parent menu open and highlight the current submenu item** (`expand_active_submenu`) by default (including a one-time upgrade migration from <= 1.6.0), so clicking a submenu item keeps its parent menu expanded after the page loads instead of collapsing it. Can still be turned off anytime in Settings -> Admin Moderno.
* Enhancement: Highlighted the active submenu item (`li.current > a`, `a.current`, `aria-current="page"`, and inside floating flyouts) with bold text, active background, and a left accent bar in both Dark Mode and Light Mode across all 6 color kits.
* Fix: Fixed the mobile sidebar CSS so an active parent submenu also stays expanded on screens `<= 782px` when the option is enabled.

= 1.6.0 =
* Enhancement: Added full Dark Mode compatibility for **GDPR-Compliant ReCaptcha for all forms** (`gdpr-compliant-recaptcha-for-all-forms`) — fixing unreadable light-gray message accordion rows, hover/expanded panels, tables, inputs, tabs, and pagination while preserving primary action buttons (`Apply`, `Delete all`).
* Enhancement: Upgraded the Smart Contrast Auto-Fixer to also scan and repair plain third-party `<button>` elements (such as collapsible accordion headers and log rows) with bright neutral backgrounds or low-contrast text, while leaving WordPress core buttons, Gutenberg `.components-button` controls, and intentionally colored buttons untouched.
* Fix: Optimized the Posts/Pages/CPT list table (`edit.php`) to fill `100%` width compactly without bloated gaps or unnecessary horizontal scrollbars (resetting WordPress core `.fixed` percentage widths, allowing headers to wrap cleanly, removing sortable link double padding, and pinning compact icon columns).

= 1.5.9 =
* Fix: Fixed dark/invisible headings, streamed progress lines, notices, links, and `button-link` ("Show details.") controls on WordPress core update screens (`update.php`, `update-core.php`, and the bulk upgrader iframe) in both Dark Mode and Light Mode across all color kits.
* Feature: Upgraded the runtime compatibility engine to a universal **Smart Contrast Auto-Fixer** that computes real WCAG contrast against alpha-composited ancestor backgrounds across `#wpbody-content`, `body.iframe`, `body.update-php`, streamed DOM updates, and same-origin admin iframes — improving readability not only in WordPress core but also in untested third-party plugins while preserving code editors, color swatches, buttons, and intentional dark/light banners.
* Fix: Adjusted the Amber Orange color kit's Light Mode link color (`#b85014` -> `#9e420e`) so all 6 color kits meet WCAG AA (>= 4.5:1) contrast across canvas, card, and subtle surfaces.

= 1.5.8 =
* Fix: Enforced **System Mode** as the clean default on fresh plugin activation (clearing any stale cookie, localStorage, or user preference override once via transient) so wp-admin immediately follows the operating system's light or dark theme from the first paint.
* Fix: Protected System Mode from being accidentally overwritten by automatic WP Dark Mode DOM/storage events and hardened real-time OS color-scheme switching (handles `prefers-color-scheme: dark` `change`, legacy `addListener`, `focus`, and `visibilitychange` events so switching the PC between Light and Dark updates the page live).
* Enhancement: Listed "Follow OS preference" first inside the Default theme mode and user profile theme dropdowns.
* Fix: Scoped early critical loader animation CSS to `.man-loader-overlay` and locked miniature preview dimensions inside `.man-loader-preview` so increasing the Loader size (up to 220%) no longer overflows or clips the Settings preview thumbnails.

= 1.5.7 =
* Enhancement: Added full Dark Mode compatibility for the Vigilant (vigilante) security plugin — covering dashboard cards, status/score circles and grades (A–E), security analyzer, sparklines, presets, modules grid, Under Attack mode card, search & shortcuts, secondary navigation, audit logs & popup modals, HTTP method badges, file integrity scan results, lockouts, sessions, DB prefix tools, self-protection cards, multisite scope badges, and 2FA/TOTP/password expiration screens (while preserving white QR code frames for reliable scanning).
* Enhancement: Expanded Dark Mode compatibility for similar WordPress security plugins: Wordfence, All-In-One Security (AIOS / AIOWPS), Really Simple Security (RSSSL), Solid Security / iThemes Security, Sucuri Security, WP Activity Log (WSAL), Patchstack, NinjaFirewall, and MalCare.
* Enhancement: Set the default loader and pre-loader animation size to the maximum (220%).
* Feature: Added the **Safe top bar (non-blocking)** loader style (now the **default** for all sites, and automatically enforced on WordPress Playground) — sleek top progress bar with zero screen overlay, deferred submit/click checks, instant Esc dismiss, safety auto-hide (8–15s), and cleanup on AJAX/promise errors.
* Feature: Added a **Top bar animation speed** slider (400ms–3000ms, default 1150ms) with live preview controlling the scroll speed of both top bar styles.
* Fix: Added dedicated WordPress Playground environment detection (`playground.wordpress.net`, `wpsandbox.wordpress.net`, `wasm.wordpress.net`, `/scope:...` paths, and PHP-WASM extensions).

= 1.5.6 =
* Enhancement: Upgraded the mobile top admin bar (<= 782px) with smooth horizontal scrolling so all core and third-party plugin items are visible and reachable instead of hidden or clipped.
* Enhancement: Kept the mobile drawer hamburger button pinned at the left edge while scrolling, added theme-aware edge fade masks, optional chevron scroll buttons, mouse-wheel horizontal scroll on narrow screens, and a subtle bottom scroll progress indicator.
* Enhancement: Added floating viewport-clamped mobile submenu dropdowns (.ab-sub-wrapper) that escape the horizontal scroll container cleanly and close on scroll, resize, Escape, or outside tap.
* Enhancement: Full Light Mode, Dark Mode, System Mode, Color Kit, and WP Dark Mode protection for all new mobile admin bar controls and fade indicators.

= 1.5.4 =
* Fix: Hardened Light Mode across Dashboard widgets, `#wpcontent`, `#wpbody`, `#screen-meta-links`, `.postbox`, inputs/selects, and `#wpadminbar` text/icons with explicit Light Mode variable re-assertion to prevent mixed dark/light screens when WP Dark Mode is installed.
* Fix: Corrected WordPress `.wp-core-ui` primary/secondary button selectors (`body.wp-admin.wp-core-ui.man-enabled`) so Save/Submit buttons follow the active kit accent instead of staying default WordPress blue.
* Fix: Added `!important` protection for the sidebar search input (`.man-sidebar-search`), sidebar menu labels/icons (`#adminmenu a.menu-top`, `div.wp-menu-image::before`), and dual-color kit swatches (`.man-preset-swatch-split`) so dark/unreadable elements no longer occur.
* Enhancement: Redesigned all 6 Color Kits (Indigo, Ocean Blue, Amber Orange, Minimal Gray, Emerald Green, Soft Violet) with relaxing low-saturation Dark Modes and bright, airy, kit-tinted Light Modes for navigation, hover states, submenus, links, and buttons.
* Feature: Added selectable Loading Animations (preloader & loader) in Settings -> Admin Moderno with 6 GPU-composited styles (Top progress bar, Circular spinner, Bouncing dots, Pulse ring, Equalizer bars, Floating card), 3 backdrop options (none, semi-transparent, semi-transparent with blur), live preview button, trigger controls for page navigation and button/plugin actions, AJAX completion handling, Escape/bfcache safety cleanup, and reduced-motion support.
* Enhancement: The selected loading animation now also runs immediately from `<head>` as a page loader while the new wp-admin page is still loading, preserving the contextual action label across page transitions and fading out smoothly once loaded.
* Enhancement: Increased the default loader & pre-loader size (140%) and added a Loader size slider (80%–220%) with individual reset button and live preview support.
* Feature: Added a configurable delayed close (×) button for the preloader and loader (default 3 minutes; selectable 3, 4, 5, 7, 10 minutes, or disabled) so long-running or stuck loading screens can be dismissed manually after the wait threshold.
* Enhancement: Expanded Dark Mode compatibility for WP File Manager (elFinder shell, toolbar, folder tree, icon/list views, dialogs, QuickLook, upload dropzone, and settings/logs/backup screens), WPCode / Insert Headers and Footers (headers, tabs, metaboxes, snippet tables, library cards, smart tags, conditional logic, modals, Choices.js, and CodeMirror 5/6 syntax highlighting), and WP Links / WP External Links (getwplinks.com settings screens, tabs, link rules, tables, popovers, icon pickers, and SweetAlert2 modals).
* Fix: Improved Light Mode conflict detection so lingering or external dark mode effects (including WP Dark Mode left active in the top admin bar after disabling admin dark mode from its left menu) are detected and warned about even in Light Mode.
* Fix: Automatically switches off WP Dark Mode's top admin bar toggle and clears its admin dark mode browser state when backend dark mode is disabled from WP Dark Mode settings (both during save and server-side on option update).
* Fix: Eliminated false-positive WP Dark Mode conflict warnings when WP Dark Mode is enabled only for the frontend (now prioritizes WP Dark Mode v5 standalone options, uses a missing-option sentinel for explicit false values, ignores frontend-only flags/cookies, and prevents the sync bridge from triggering self-warnings).
* Feature: Added a "Hidden warning notices" section in Settings -> Admin Moderno that appears whenever a conflict banner has been dismissed while the conflict persists, allowing administrators to restore it with one click (for both server-side and runtime session notices).
* Enhancement: Modernized the Users screen (users.php) and other WordPress admin list tables (edit-comments.php, edit-tags.php, upload.php list view, site-users.php, sites.php, and user profile forms) with segmented filter tabs, wrapping toolbars, horizontal scroll wrappers, circular avatars, and readable column widths that prevent vertical letter-by-letter wrapping.
* Fix: Fixed Color Kit presets (e.g. Emerald Green, Ocean Blue) not highlighting as selected or updating color pickers/hex inputs/live preview (removed duplicate `data-field` attribute from `.man-color-field` wrapper, scoped JS selectors strictly to real form controls, added `data-preset-colors` fallback, and preserved the active Light/Dark view mode while previewing palettes).
* Security / CodeQL: Added strict URL parsing/allowlisting (sanitizeHttpUrl) and frame-shape allowlisting (sanitizeLogoFrame) in assets/js/admin-modern.js to satisfy CodeQL js/xss-through-dom checks.

= 1.5.3 =
* Fix: Corrected the repository path in the updater constants ('PeopleInside/wp-modern-admin-nav') to ensure proper update detection from GitHub.
* Improvement: Added an automatic fallback mechanism to the native GitHub 'zipball_url'. Updates now work reliably even if the compiled .zip file is not manually uploaded as a release asset (aligning behavior with the 'wp-moderneditor' plugin).

= 1.5.2 =
* Fixed Light Mode persistence and full-page coverage across admin navigation, content shell, Gutenberg, Forminator, plugin cards, and tabs (including when WP Dark Mode is active).
* Added granular reset buttons for individual settings/colors and per-section resets (General & Navigation, Custom Logo, Dark Mode palette, Light Mode palette).
* Added activation redirect to Settings -> Admin Moderno plus a dismissible welcome banner for bulk activations or returning admins.
* Added a toggleable Live Preview mode (ON by default) in the Settings header and floating save bar, with editable hex color inputs and inline logo thumbnail preview.
* Hidden the native WordPress (W) logo in the admin bar and replaced the Gutenberg / Site Editor W button whenever a custom logo is active.
* Added 6 predefined dual-mode Color Kits (Indigo, Ocean Blue, Amber Orange, Minimal Gray, Emerald Green, Soft Violet) tailored for both Light and Dark mode.

= 1.5.1 =
* Fixed dark mode in the plugin details window.
* Fixed the theme chosen in the user profile being overridden by the one stored in the browser.
* Block editor: the dark style is rewritten only when it changes.

= 1.5.0 =
* Added updates from GitHub Releases through the native WordPress updater (auto-update supported).
* Editing another user's profile no longer changes your own theme cookie.
* Server IP lookup no longer relies on the Host request header.
* Hardened filter callbacks against fatal errors caused by third-party plugins.

= 1.4.0 =
* Requires PHP 8.3+, tested up to WordPress 7.2.
* Fixed System Mode persistence so selecting System Mode stays saved across reloads and syncs properly with WP Dark Mode instead of reverting to dark mode.
* Added configurable Menu font size setting (12px–18px, default 14px) with live preview in Settings -> Admin Moderno.
* Fixed mobile hamburger button accidentally showing on desktop and eliminated shifted admin bar / clipped content when mobile drawer opens (now uses a crisp overlay drawer with dimmed backdrop).
* Fixed submenu chevron positioning so the arrow stays anchored to the parent row when expanded, and enabled opening/closing any submenu on mobile and small screens by tapping either the chevron or the row itself.
* Fixed top admin bar right-side alignment so Dark Mode toggle and user profile stay on the same single line.
* Auto-enables "Show custom logo" and displays the logo live in the admin bar immediately upon upload or URL input without waiting to save.
* Added a floating "Unsaved changes" save bar (Save / Discard) and beforeunload navigation warning on Settings -> Admin Moderno.
* Modernized the Installed Plugins screen (plugins.php) with segmented filter tabs, clean toolbar, rounded card-table layout, subtle active indicator, and upgraded row actions.
* Fixed remaining Gutenberg dark mode issues: white List View / Outline left panel, white bottom breadcrumb bar, invisible center document title bar, low-contrast placeholders, Quick Block Inserter popover, WP Dark Mode button filter tints, and live inline canvas iframe styling.
* Added IPv4-priority server IP detection with informative IPv6 badge inside the admin footer diagnostics.

= 1.3.0 =
* Fixed top-left custom brand logo order so it renders strictly BEFORE Ctrl+K (Command Palette) in the WordPress admin bar.
* Added real-time live preview when dragging the logo size slider on Settings -> Admin Moderno.
* Added Reset all settings button (nonce & manage_options protected) and optional Delete all plugin data on uninstall toggle.
* Fixed dark mode inside Gutenberg Block/Site Editor (top toolbar, center document bar, right inspector sidebar, Page/Block tabs, featured image box, bottom breadcrumb footer, popovers & modals).
* Fixed dark mode inside Classic Editor & Modern Classic Editor / TinyMCE (#titlediv #title, Add Media tools strip, Publish action bar, word count statusbar, menus/dialogs, and live iframe body sync).
* Fixed dark mode visibility for WordPress .notice banners (e.g. Settings saved).
* Fixed white side caps and dropdown surface in the WordPress 7.2 Command Palette (Ctrl+K).
* Added dark mode compatibility for Forminator (WPMU DEV Shared UI: internal vertical menus, tabs, dropdowns, boxes, accordions, tables, modals, and Select2 fields).
* Added universal dark mode compatibility layer for third-party plugins (WooCommerce, Elementor, Yoast/Rank Math, AIOSEO, ACF, Contact Form 7, WPForms, Gravity Forms, Fluent Forms, Wordfence, Jetpack, UpdraftPlus, LiteSpeed, WP Rocket, Select2, jQuery UI, Thickbox, and generic nav-tabs/dialogs).

= 1.2.0 =
* Fixed white bottom row inside the WordPress 7.2 "Welcome to WordPress!" panel and tightened admin vertical spacing.
* Fixed bright white Media Library modal & uploader dialog (title, Upload files tab, drop zone, toolbar, sidebar, and disabled buttons).
* Added full dark coverage for Add Plugins (plugin-install.php) cards, metadata, compatibility labels, filter tabs, and Installed Plugins table.
* Modernized WordPress buttons globally (.button, .button-secondary, .button-primary, .page-title-action, .install-now).
* Collapsed sidebar submenus by default (no automatic expansion), eliminated WordPress bright blue submenu blocks and double flyout overlap, and added manual chevron toggles + customizable active/submenu background colors.
* Replaced WordPress site name ("My WordPress Website") when custom logo is set to top-left and upgraded logo height setting to a 16–42px range slider.
* Upgraded top-right admin bar toggle to a 3-state cycle: System Mode -> Light Mode -> Dark Mode (displaying System Mode explicitly when following OS).
* Fixed dark mode resetting on navigation by adding server-side cookie/user_meta rendering, keepalive REST persistence, bfcache pageshow sync, and transition-only WP Dark Mode MutationObserver.
* Complete WordPress 7.2 dark mode coverage for Dashboard Activity, Recent Comments, Quick Draft, Events & News, Screen Options, Help drawer, search box, all inputs/selects/textareas, Media Library, and readable high-contrast links.
* Added full Light/Dark color palette customization under Settings -> Admin Moderno.
* Added customizable admin bar logo (top-left by default replacing site name, or top-right) with Media Library picker and size slider.
* Refined default neutral Graphite dark palette and crisp Sun/Moon inline SVG toggle icons.

= 1.0.0 =
* Initial production release tested against WordPress 7.2 and PHP 8.3+.
