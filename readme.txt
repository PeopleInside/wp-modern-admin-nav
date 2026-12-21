=== Modern Admin Nav ===
Contributors: peopleinside
Tags: admin, dark-mode, sidebar, wp-dark-mode, wordpress-7.2, custom-logo
Requires at least: 7.2
Tested up to: 7.2
Requires PHP: 8.3
Stable tag: 1.5.2
License: GPLv2 or later
License URI: https://www.gnu.org/licenses/gpl-2.0.html

Modern WordPress 7.2 admin interface with persistent dark mode, System Mode toggle, customizable palettes, custom top-left logo, WP Dark Mode bridge, and scrollable left navigation.

== Changelog ==

= 1.5.3 =
* Fix: Corretto il percorso del repository nelle costanti dell'updater ('PeopleInside/wp-modern-admin-nav') per garantire il corretto rilevamento degli aggiornamenti da GitHub.
* Improvement: Aggiunto un meccanismo di fallback automatico allo 'zipball_url' nativo di GitHub. L'aggiornamento ora funziona in modo affidabile anche se il file .zip compilato non viene caricato manualmente come allegato nella Release (allineando il comportamento a quello del plugin 'wp-moderneditor').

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
