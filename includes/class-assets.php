<?php
/**
 * Script, style, zero-FOUC bootstrap, custom palette tokens, Block Editor iframe,
 * custom top-right/top-left admin bar logo, and crisp WP 7.2 SVG toggle loader.
 *
 * @package ModernAdminNav
 */

declare(strict_types=1);

namespace ModernAdminNav;

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

final class Assets {

	public function __construct(
		private readonly Settings $settings,
		private readonly Wp_Dark_Mode_Compat $wp_dark_mode
	) {}

	public function register_hooks(): void {
		add_action( 'admin_head', array( $this, 'print_early_theme_script' ), 1 );
		add_action( 'admin_enqueue_scripts', array( $this, 'enqueue_admin_assets' ), 20 );
		add_action( 'enqueue_block_assets', array( $this, 'enqueue_editor_iframe_assets' ) );
		add_action( 'admin_bar_menu', array( $this, 'register_admin_bar_nodes' ), 999 );
	}

	/**
	 * Runs at priority 1 in <head> before paint. Reads cookie, localStorage, and
	 * (only when active) WP Dark Mode attributes strictly checking for 'true' or ''.
	 */
	public function print_early_theme_script(): void {
		$opts      = $this->settings->get_all();
		$user_pref = $this->settings->get_user_theme( get_current_user_id() );
		$bridge    = $this->wp_dark_mode->get_bridge_config();

		$boot = array(
			'pref'         => $user_pref,
			'syncWpdm'     => (bool) $opts['wp_dark_mode_sync'],
			'wpdmDetected' => ( true === $bridge['backendActive'] ),
			'storageKeys'  => $bridge['storageKeys'],
			'attrs'        => $bridge['attributes'],
			'classes'      => $bridge['classes'],
		);

		$json = wp_json_encode(
			$boot,
			JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT
		);

		if ( false === $json ) {
			return;
		}

		$js = "(function(cfg){try{var d=document.documentElement;var m=document.cookie.match(/(?:^|; )man_theme_mode=(light|dark|system)/);var saved=null;try{saved=localStorage.getItem('man_theme_mode');}catch(err){}var validSaved=(saved==='light'||saved==='dark'||saved==='system');var hasSaved=validSaved||!!m;var mode=m?m[1]:(validSaved?saved:(cfg.pref==='light'||cfg.pref==='dark'||cfg.pref==='system'?cfg.pref:'system'));var wpdmActive=false;if(!hasSaved&&mode!=='system'&&cfg.syncWpdm&&cfg.wpdmDetected){for(var i=0;i<cfg.attrs.length;i++){var av=d.getAttribute(cfg.attrs[i]);if(av==='true'||av===''||av==='1'||av==='dark'){wpdmActive=true;}}try{for(var j=0;j<cfg.storageKeys.length;j++){var v=localStorage.getItem(cfg.storageKeys[j]);if(v==='true'||v==='dark'||v==='1'){wpdmActive=true;}}}catch(err2){}}var finalMode=wpdmActive?'dark':mode;var resolved=finalMode==='system'?(window.matchMedia&&window.matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light'):finalMode;d.setAttribute('data-man-mode',finalMode);d.setAttribute('data-man-theme',resolved);d.style.colorScheme=resolved;if(resolved==='light'&&cfg.syncWpdm&&cfg.wpdmDetected){var cls=cfg.classes||['wp-dark-mode-active'];for(var c=0;c<cls.length;c++){d.classList.remove(cls[c]);}for(var a=0;a<cfg.attrs.length;a++){var cur=d.getAttribute(cfg.attrs[a]);if(cur==='true'||cur===''||cur==='1'||cur==='dark'){d.setAttribute(cfg.attrs[a],'false');}}}}catch(e){}})({$json});";

		if ( function_exists( 'wp_print_inline_script_tag' ) ) {
			wp_print_inline_script_tag( $js, array( 'id' => 'man-early-theme-js' ) );
		} else {
			echo '<script id="man-early-theme-js">' . $js . '</script>' . "\n"; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped
		}
	}

	public function enqueue_admin_assets( mixed $hook_suffix = '' ): void {
		$opts             = $this->settings->get_all();
		$is_settings_page = ( 'settings_page_' . Admin_Page::MENU_SLUG === $hook_suffix );

		if ( $is_settings_page ) {
			wp_enqueue_media();
		}

		$css_path = MAN_PLUGIN_DIR . 'assets/css/admin-modern.css';
		$js_path  = MAN_PLUGIN_DIR . 'assets/js/admin-modern.js';
		$css_ver  = file_exists( $css_path ) ? (string) filemtime( $css_path ) : MAN_VERSION;
		$js_ver   = file_exists( $js_path ) ? (string) filemtime( $js_path ) : MAN_VERSION;

		wp_enqueue_style(
			'modern-admin-nav',
			MAN_PLUGIN_URL . 'assets/css/admin-modern.css',
			array(),
			$css_ver
		);

		$accent      = (string) $opts['accent_color'];
		$accent_hov  = $this->settings->darken_hex( $accent, 0.14 );
		$accent_text = $this->settings->get_contrast_foreground( $accent );
		$density_py  = $this->settings->get_density_vertical_padding( (string) $opts['menu_density'] );

		$logo_h     = (int) $opts['custom_logo_height'];
		$bar_h      = ( ! empty( $opts['custom_logo_enabled'] ) && ! empty( $opts['custom_logo_url'] ) && $logo_h > 22 ) ? max( 32, $logo_h + 12 ) : 32;
		$inline_vars = sprintf(
			':root{--man-adminbar-h:%dpx;--man-sidebar-width:%dpx;--man-menu-font-size:%dpx;--man-accent:%s;--man-accent-hover:%s;--man-accent-contrast:%s;--man-density-py:%s;--man-light-canvas:%s;--man-light-surface:%s;--man-light-surface-subtle:%s;--man-light-sidebar:%s;--man-light-menu-active-bg:%s;--man-light-submenu-bg:%s;--man-light-border:%s;--man-light-text:%s;--man-light-text-muted:%s;--man-light-link:%s;--man-dark-canvas:%s;--man-dark-surface:%s;--man-dark-surface-subtle:%s;--man-dark-sidebar:%s;--man-dark-menu-active-bg:%s;--man-dark-submenu-bg:%s;--man-dark-border:%s;--man-dark-text:%s;--man-dark-text-muted:%s;--man-dark-link:%s;--man-logo-height:%dpx;}',
			$bar_h,
			(int) $opts['sidebar_width'],
			(int) $opts['menu_font_size'],
			esc_attr( $accent ),
			esc_attr( $accent_hov ),
			esc_attr( $accent_text ),
			esc_attr( $density_py ),
			esc_attr( (string) $opts['light_canvas'] ),
			esc_attr( (string) $opts['light_surface'] ),
			esc_attr( (string) $opts['light_surface_subtle'] ),
			esc_attr( (string) $opts['light_sidebar'] ),
			esc_attr( (string) $opts['light_menu_active_bg'] ),
			esc_attr( (string) $opts['light_submenu_bg'] ),
			esc_attr( (string) $opts['light_border'] ),
			esc_attr( (string) $opts['light_text'] ),
			esc_attr( (string) $opts['light_text_muted'] ),
			esc_attr( (string) $opts['light_link'] ),
			esc_attr( (string) $opts['dark_canvas'] ),
			esc_attr( (string) $opts['dark_surface'] ),
			esc_attr( (string) $opts['dark_surface_subtle'] ),
			esc_attr( (string) $opts['dark_sidebar'] ),
			esc_attr( (string) $opts['dark_menu_active_bg'] ),
			esc_attr( (string) $opts['dark_submenu_bg'] ),
			esc_attr( (string) $opts['dark_border'] ),
			esc_attr( (string) $opts['dark_text'] ),
			esc_attr( (string) $opts['dark_text_muted'] ),
			esc_attr( (string) $opts['dark_link'] ),
			$logo_h
		);
		wp_add_inline_style( 'modern-admin-nav', $inline_vars );

		wp_enqueue_script(
			'modern-admin-nav',
			MAN_PLUGIN_URL . 'assets/js/admin-modern.js',
			array(),
			$js_ver,
			array(
				'in_footer' => true,
				'strategy'  => 'defer',
			)
		);

		$custom_logo_active = ! empty( $opts['custom_logo_enabled'] ) && ! empty( $opts['custom_logo_url'] );

		$payload = array(
			'restUrl'           => esc_url_raw( rest_url( Rest_Controller::NAMESPACE . '/preference' ) ),
			'nonce'             => wp_create_nonce( 'wp_rest' ),
			'initialPref'       => $this->settings->get_user_theme( get_current_user_id() ),
			'isSettingsPage'    => $is_settings_page,
			'enableSearch'      => (bool) $opts['enable_sidebar_search'],
			'rememberScroll'    => (bool) $opts['remember_scroll_position'],
			'expandActive'      => (bool) $opts['expand_active_submenu'],
			'hoverSubmenus'     => (bool) $opts['enable_hover_submenus'],
			'syncEditor'        => (bool) $opts['sync_editor_iframe'],
			'darkSurface'       => (string) $opts['dark_surface'],
			'darkCanvas'        => (string) $opts['dark_canvas'],
			'darkBorder'        => (string) $opts['dark_border'],
			'darkText'          => (string) $opts['dark_text'],
			'darkTextMuted'     => (string) $opts['dark_text_muted'],
			'accentColor'       => (string) $opts['accent_color'],
			'darkLink'          => (string) $opts['dark_link'],
			'adminUrl'          => esc_url_raw( admin_url() ),
			'siteName'          => (string) get_bloginfo( 'name' ),
			'customLogoActive'  => $custom_logo_active,
			'customLogoUrl'     => $custom_logo_active ? esc_url_raw( (string) $opts['custom_logo_url'] ) : '',
			'customLogoAlt'     => (string) ( $opts['custom_logo_alt'] ?: get_bloginfo( 'name' ) ),
			'customLogoFrame'   => (string) $opts['custom_logo_frame'],
			'bridge'            => $this->wp_dark_mode->get_bridge_config(),
			'i18n'              => array(
				'searchPlaceholder' => I18n::t( 'Filter menu…' ),
				'searchLabel'       => I18n::t( 'Filter admin navigation menu' ),
				'noResults'         => I18n::t( 'No matching items' ),
				'toggleSubmenu'     => I18n::t( 'Toggle submenu' ),
				'systemModeLabel'   => I18n::t( 'System Mode' ),
				'darkModeLabel'     => I18n::t( 'Dark Mode' ),
				'lightModeLabel'    => I18n::t( 'Light Mode' ),
				'cycleThemeLabel'   => I18n::t( 'Cycle theme mode' ),
				'mediaTitle'        => I18n::t( 'Select admin bar logo' ),
				'mediaButton'       => I18n::t( 'Use this logo' ),
				'unsavedWarning'    => I18n::t( 'You have unsaved changes. Leave without saving?' ),
				'previewOn'         => I18n::t( 'Live preview ON' ),
				'previewOff'        => I18n::t( 'Live preview OFF' ),
				'kitApplied'        => I18n::t( 'Applied kit: %s' ),
				'sectionResetDone'  => I18n::t( 'Section restored to defaults.' ),
				'fieldResetDone'    => I18n::t( 'Setting restored to default.' ),
				'conflictTitle'     => I18n::t( 'Dark mode conflict detected: %s' ),
				'conflictBody'      => I18n::t( 'Another dark mode plugin or browser extension is active on this page. Having both enabled can prevent Light Mode from working correctly.' ),
				'dismiss'           => I18n::t( 'Dismiss' ),
			),
		);

		if ( $is_settings_page ) {
			$payload['defaults']      = Settings::get_defaults();
			$payload['sections']      = Settings::get_sections();
			$payload['presets']       = Settings::get_color_presets();
			$payload['savedSettings'] = $opts;
		}

		wp_add_inline_script(
			'modern-admin-nav',
			'window.manConfig = ' . wp_json_encode( $payload, JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT ) . ';',
			'before'
		);
	}

	public function enqueue_editor_iframe_assets(): void {
		if ( ! is_admin() || ! $this->settings->get_all()['sync_editor_iframe'] ) {
			return;
		}

		$path = MAN_PLUGIN_DIR . 'assets/css/editor-dark.css';
		$ver  = file_exists( $path ) ? (string) filemtime( $path ) : MAN_VERSION;

		wp_enqueue_style(
			'modern-admin-nav-editor',
			MAN_PLUGIN_URL . 'assets/css/editor-dark.css',
			array(),
			$ver
		);
	}

	/**
	 * Register crisp inline-SVG 3-state theme toggle and optional custom brand logo
	 * in the WordPress 7.2 admin bar (top-left replaces WP logo & site name, ordered before Ctrl+K;
	 * top-right also hides the native WordPress "W" logo).
	 */
	public function register_admin_bar_nodes( \WP_Admin_Bar $wp_admin_bar ): void {
		if ( ! is_admin() || ! is_user_logged_in() ) {
			return;
		}

		$opts = $this->settings->get_all();

		if ( $opts['enable_admin_bar_toggle'] ) {
			$icon_svg = '<span class="man-toggle-icon" aria-hidden="true">'
				. '<svg class="man-icon-system" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">'
				. '<rect x="2" y="3" width="20" height="14" rx="2"/><path d="M8 21h8M12 17v4"/>'
				. '</svg>'
				. '<svg class="man-icon-moon" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">'
				. '<path d="M21 12.79A9 9 0 1 1 11.21 3a7 7 0 0 0 9.79 9.79z"/>'
				. '</svg>'
				. '<svg class="man-icon-sun" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">'
				. '<circle cx="12" cy="12" r="4"/>'
				. '<path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"/>'
				. '</svg></span>';

			$user_mode  = $this->settings->get_user_theme( get_current_user_id() );
			$mode_label = match ( $user_mode ) {
				'dark'  => I18n::t( 'Dark Mode' ),
				'light' => I18n::t( 'Light Mode' ),
				default => I18n::t( 'System Mode' ),
			};

			$wp_admin_bar->add_node(
				array(
					'id'     => 'man-theme-toggle',
					'parent' => 'top-secondary',
					'title'  => $icon_svg . '<span class="man-toggle-label">' . esc_html( $mode_label ) . '</span>',
					'href'   => '#man-toggle-theme',
					'meta'   => array(
						'class' => 'man-adminbar-toggle man-preserve-color',
						'title' => I18n::t( 'Cycle theme mode' ),
					),
				)
			);
		}

		if ( ! empty( $opts['custom_logo_enabled'] ) && ! empty( $opts['custom_logo_url'] ) ) {
			$logo_url  = (string) $opts['custom_logo_url'];
			$logo_alt  = (string) ( $opts['custom_logo_alt'] ?: get_bloginfo( 'name' ) );
			$logo_link = ! empty( $opts['custom_logo_link'] ) ? (string) $opts['custom_logo_link'] : admin_url();
			$position  = (string) $opts['custom_logo_position'];
			$frame     = sanitize_html_class( (string) $opts['custom_logo_frame'] );

			$img = sprintf(
				'<img src="%s" alt="%s" class="man-custom-logo-img man-logo-frame-%s" decoding="async" draggable="false" />',
				esc_url( $logo_url ),
				esc_attr( $logo_alt ),
				esc_attr( $frame )
			);

			// Always hide the native WordPress "W" logo whenever a custom logo is active.
			$wp_admin_bar->remove_node( 'wp-logo' );

			if ( 'top-left' === $position ) {
				$wp_admin_bar->remove_node( 'site-name' );
				$wp_admin_bar->add_node(
					array(
						'id'    => 'man-custom-logo',
						'title' => $img,
						'href'  => esc_url( $logo_link ),
						'meta'  => array(
							'class' => 'man-custom-logo-node man-logo-left man-preserve-color',
							'title' => $logo_alt,
						),
					)
				);
			} else {
				$wp_admin_bar->add_node(
					array(
						'id'     => 'man-custom-logo',
						'parent' => 'top-secondary',
						'title'  => $img,
						'href'   => esc_url( $logo_link ),
						'meta'   => array(
							'class' => 'man-custom-logo-node man-logo-right man-preserve-color',
							'title' => $logo_alt,
						),
					)
				);
			}
		}
	}
}
