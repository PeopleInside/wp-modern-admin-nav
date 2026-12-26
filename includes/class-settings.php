<?php
/**
 * Typed settings storage, strict sanitization, server-side cookie/meta resolution,
 * customizable light/dark palettes, admin bar logo options, and WCAG contrast helpers.
 *
 * @package ModernAdminNav
 */

declare(strict_types=1);

namespace ModernAdminNav;

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

final class Settings {

	public const OPTION_KEY    = 'man_settings';
	public const USER_META_KEY = 'man_theme_preference';
	public const COOKIE_KEY    = 'man_theme_mode';

	private const ALLOWED_THEMES     = array( 'light', 'dark', 'system' );
	private const ALLOWED_DENSITIES  = array( 'compact', 'standard', 'comfortable' );
	private const ALLOWED_SCROLLBARS = array( 'thin', 'auto', 'hidden' );
	private const ALLOWED_LOGO_POS         = array( 'top-left', 'top-right' );
	private const ALLOWED_LOGO_FRAME          = array( 'none', 'rounded', 'circle' );
	private const ALLOWED_VIEW_SITE_TARGETS   = array( 'same', 'new_tab' );
	private const ALLOWED_VIEW_SITE_POSITIONS = array( 'left', 'right', 'logo_submenu' );
	private const ALLOWED_VIEW_SITE_DISPLAYS  = array( 'both', 'same', 'new_tab' );
	private const ALLOWED_LOADER_STYLES       = array( 'topbar_safe', 'topbar', 'spinner', 'dots', 'pulse', 'wave', 'card' );
	private const ALLOWED_LOADER_BACKDROPS    = array( 'none', 'translucent', 'blur' );

	public function register_hooks(): void {
		add_action( 'admin_init', array( $this, 'register_setting' ) );
		add_action( 'update_option_' . self::OPTION_KEY, array( $this, 'maybe_sync_default_theme_change' ), 10, 2 );
	}

	/**
	 * When an administrator explicitly changes the global default_theme in Settings,
	 * update their own preference and cookie so the change takes effect immediately.
	 */
	public function maybe_sync_default_theme_change( mixed $old_value, mixed $new_value ): void {
		if ( ! is_array( $new_value ) || ! isset( $new_value['default_theme'] ) ) {
			return;
		}
		$old_theme = is_array( $old_value ) && isset( $old_value['default_theme'] ) ? (string) $old_value['default_theme'] : '';
		$new_theme = (string) $new_value['default_theme'];
		if ( $old_theme !== $new_theme && in_array( $new_theme, self::ALLOWED_THEMES, true ) ) {
			$user_id = get_current_user_id();
			if ( $user_id > 0 && current_user_can( 'manage_options' ) ) {
				$this->set_user_theme( $user_id, $new_theme );
			}
		}
	}

	public function register_setting(): void {
		register_setting(
			'man_settings_group',
			self::OPTION_KEY,
			array(
				'type'              => 'array',
				'default'           => self::get_defaults(),
				'sanitize_callback' => array( $this, 'sanitize' ),
				'show_in_rest'      => false,
			)
		);
	}

	/**
	 * Default production settings (generated from your workbench configuration).
	 *
	 * @return array<string, mixed>
	 */
	public static function get_defaults(): array {
		return array(
			'default_theme'            => 'system',
			'sidebar_width'            => 236,
			'menu_font_size'           => 14,
			'menu_density'             => 'standard',
			'scrollbar_style'          => 'thin',
			'enable_sidebar_search'    => true,
			'remember_scroll_position' => true,
			'expand_active_submenu'    => true,
			'enable_hover_submenus'    => false,
			'wp_dark_mode_sync'        => true,
			'preserve_accent_contrast' => true,
			'smart_dark_color_fix'     => true,
			'sync_editor_iframe'       => true,
			'reduced_motion_respect'   => true,
			'enable_admin_bar_toggle'  => true,
			'show_footer_info'         => true,
			'delete_data_on_uninstall' => false,
			// Color tokens (Indigo default: relaxing charcoal dark + bright indigo-tinted light).
			'accent_color'             => '#5b73e8',
			'dark_canvas'              => '#16181d',
			'dark_surface'             => '#1e2128',
			'dark_surface_subtle'      => '#262a33',
			'dark_sidebar'             => '#191c22',
			'dark_menu_active_bg'      => '#252c3d',
			'dark_submenu_bg'          => '#13151a',
			'dark_border'              => '#2e3340',
			'dark_text'                => '#e6e9f0',
			'dark_text_muted'          => '#9ba3b2',
			'dark_link'                => '#93b4f8',
			'light_canvas'             => '#f3f5fa',
			'light_surface'            => '#ffffff',
			'light_surface_subtle'     => '#e7ecf6',
			'light_sidebar'            => '#f8fafe',
			'light_menu_active_bg'     => '#dde5fa',
			'light_submenu_bg'         => '#edf1fa',
			'light_border'             => '#d4dced',
			'light_text'               => '#1a2030',
			'light_text_muted'         => '#525e75',
			'light_link'               => '#374fc7',
			// Custom admin bar logo.
			'custom_logo_enabled'      => false,
			'custom_logo_url'          => '',
			'custom_logo_alt'          => (string) get_bloginfo( 'name' ),
			'custom_logo_height'       => 22,
			'custom_logo_position'     => 'top-left',
			'custom_logo_frame'        => 'none',
			'custom_logo_link'             => '',
			'custom_logo_show_view_site'     => true,
			'custom_logo_view_site_position' => 'logo_submenu',
			'custom_logo_view_site_display'  => 'both',
			'custom_logo_view_site_target'   => 'same',
			// Loading animations & transition preloader.
			'loader_enabled'           => true,
			'loader_style'             => 'topbar_safe',
			'loader_size'              => 220,
			'loader_topbar_speed'      => 1150,
			'loader_backdrop'          => 'translucent',
			'loader_on_navigation'     => true,
			'loader_on_actions'        => true,
			'loader_show_label'        => true,
			'loader_close_delay'       => 120,
		);
	}

	/**
	 * Logical settings sections used for granular section resets.
	 *
	 * @return array<string, array<int, string>>
	 */
	public static function get_sections(): array {
		return array(
			'general'       => array(
				'default_theme',
				'sidebar_width',
				'menu_font_size',
				'menu_density',
				'scrollbar_style',
				'enable_sidebar_search',
				'remember_scroll_position',
				'expand_active_submenu',
				'enable_hover_submenus',
				'enable_admin_bar_toggle',
				'show_footer_info',
				'wp_dark_mode_sync',
				'preserve_accent_contrast',
				'smart_dark_color_fix',
				'sync_editor_iframe',
				'delete_data_on_uninstall',
			),
			'logo'          => array(
				'custom_logo_enabled',
				'custom_logo_url',
				'custom_logo_alt',
				'custom_logo_height',
				'custom_logo_position',
				'custom_logo_frame',
				'custom_logo_link',
				'custom_logo_show_view_site',
				'custom_logo_view_site_position',
				'custom_logo_view_site_display',
				'custom_logo_view_site_target',
			),
			'dark_palette'  => array(
				'accent_color',
				'dark_canvas',
				'dark_surface',
				'dark_surface_subtle',
				'dark_sidebar',
				'dark_menu_active_bg',
				'dark_submenu_bg',
				'dark_border',
				'dark_text',
				'dark_text_muted',
				'dark_link',
			),
			'light_palette' => array(
				'light_canvas',
				'light_surface',
				'light_surface_subtle',
				'light_sidebar',
				'light_menu_active_bg',
				'light_submenu_bg',
				'light_border',
				'light_text',
				'light_text_muted',
				'light_link',
			),
			'loader'        => array(
				'loader_enabled',
				'loader_style',
				'loader_size',
				'loader_topbar_speed',
				'loader_backdrop',
				'loader_on_navigation',
				'loader_on_actions',
				'loader_show_label',
				'loader_close_delay',
			),
		);
	}

	/**
	 * Selectable loading animation styles displayed in Settings.
	 *
	 * @return array<string, array{label: string, description: string}>
	 */
	public static function get_loader_styles(): array {
		return array(
			'topbar_safe' => array(
				'label'       => I18n::t( 'Safe top bar (non-blocking)' ),
				'description' => I18n::t( 'Smooth top line, never blocks clicks, auto-hides safely' ),
			),
			'topbar'      => array(
				'label'       => I18n::t( 'Top progress bar' ),
				'description' => I18n::t( 'Minimal animated line across the top' ),
			),
			'spinner' => array(
				'label'       => I18n::t( 'Circular spinner' ),
				'description' => I18n::t( 'Clean rotating ring' ),
			),
			'dots'    => array(
				'label'       => I18n::t( 'Bouncing dots' ),
				'description' => I18n::t( 'Three soft pulsing dots' ),
			),
			'pulse'   => array(
				'label'       => I18n::t( 'Pulse ring' ),
				'description' => I18n::t( 'Expanding calm concentric wave' ),
			),
			'wave'    => array(
				'label'       => I18n::t( 'Equalizer bars' ),
				'description' => I18n::t( 'Smooth vertical motion bars' ),
			),
			'card'    => array(
				'label'       => I18n::t( 'Floating card' ),
				'description' => I18n::t( 'Compact pill with spinner and label' ),
			),
		);
	}

	/**
	 * Curated dual-mode (Light + Dark) color presets.
	 *
	 * @return array<string, array{label: string, description: string, colors: array<string, string>}>
	 */
	public static function get_color_presets(): array {
		return array(
			'default' => array(
				'label'       => I18n::t( 'Indigo (Default)' ),
				'description' => I18n::t( 'Soft charcoal & crisp indigo' ),
				'colors'      => array(
					'accent_color'         => '#5b73e8',
					'dark_canvas'          => '#16181d',
					'dark_surface'         => '#1e2128',
					'dark_surface_subtle'  => '#262a33',
					'dark_sidebar'         => '#191c22',
					'dark_menu_active_bg'  => '#252c3d',
					'dark_submenu_bg'      => '#13151a',
					'dark_border'          => '#2e3340',
					'dark_text'            => '#e6e9f0',
					'dark_text_muted'      => '#9ba3b2',
					'dark_link'            => '#93b4f8',
					'light_canvas'         => '#f3f5fa',
					'light_surface'        => '#ffffff',
					'light_surface_subtle' => '#e7ecf6',
					'light_sidebar'        => '#f8fafe',
					'light_menu_active_bg' => '#dde5fa',
					'light_submenu_bg'     => '#edf1fa',
					'light_border'         => '#d4dced',
					'light_text'           => '#1a2030',
					'light_text_muted'     => '#525e75',
					'light_link'           => '#374fc7',
				),
			),
			'blue'    => array(
				'label'       => I18n::t( 'Ocean Blue' ),
				'description' => I18n::t( 'Calm slate & airy sky blue' ),
				'colors'      => array(
					'accent_color'         => '#0284c7',
					'dark_canvas'          => '#15181d',
					'dark_surface'         => '#1c2128',
					'dark_surface_subtle'  => '#242a33',
					'dark_sidebar'         => '#181c22',
					'dark_menu_active_bg'  => '#1f3040',
					'dark_submenu_bg'      => '#13161b',
					'dark_border'          => '#2b3440',
					'dark_text'            => '#e5ebf2',
					'dark_text_muted'      => '#95a3b5',
					'dark_link'            => '#7cc4fa',
					'light_canvas'         => '#f0f6fc',
					'light_surface'        => '#ffffff',
					'light_surface_subtle' => '#e1eef9',
					'light_sidebar'        => '#f6fafe',
					'light_menu_active_bg' => '#d4eafc',
					'light_submenu_bg'     => '#e9f3fc',
					'light_border'         => '#c8ddef',
					'light_text'           => '#142233',
					'light_text_muted'     => '#4b6178',
					'light_link'           => '#0369a1',
				),
			),
			'orange'  => array(
				'label'       => I18n::t( 'Amber Orange' ),
				'description' => I18n::t( 'Warm charcoal & soft apricot' ),
				'colors'      => array(
					'accent_color'         => '#d96b27',
					'dark_canvas'          => '#181716',
					'dark_surface'         => '#201e1d',
					'dark_surface_subtle'  => '#292624',
					'dark_sidebar'         => '#1b1918',
					'dark_menu_active_bg'  => '#342921',
					'dark_submenu_bg'      => '#151413',
					'dark_border'          => '#36312d',
					'dark_text'            => '#ece8e4',
					'dark_text_muted'      => '#a89f96',
					'dark_link'            => '#f4b183',
					'light_canvas'         => '#fbf6f1',
					'light_surface'        => '#ffffff',
					'light_surface_subtle' => '#f3e7dc',
					'light_sidebar'        => '#fefaf6',
					'light_menu_active_bg' => '#fde4cc',
					'light_submenu_bg'     => '#f8eee4',
					'light_border'         => '#e8d4c2',
					'light_text'           => '#291f18',
					'light_text_muted'     => '#6c584a',
					'light_link'           => '#9e420e',
				),
			),
			'gray'    => array(
				'label'       => I18n::t( 'Minimal Gray' ),
				'description' => I18n::t( 'Matte graphite & clean paper' ),
				'colors'      => array(
					'accent_color'         => '#4b5563',
					'dark_canvas'          => '#171719',
					'dark_surface'         => '#1f1f22',
					'dark_surface_subtle'  => '#28282c',
					'dark_sidebar'         => '#1a1a1d',
					'dark_menu_active_bg'  => '#2c2c31',
					'dark_submenu_bg'      => '#141416',
					'dark_border'          => '#333338',
					'dark_text'            => '#e9e9ec',
					'dark_text_muted'      => '#9e9ea7',
					'dark_link'            => '#c9cad1',
					'light_canvas'         => '#f4f4f6',
					'light_surface'        => '#ffffff',
					'light_surface_subtle' => '#e7e7ec',
					'light_sidebar'        => '#fafafa',
					'light_menu_active_bg' => '#e1e2e8',
					'light_submenu_bg'     => '#efeff2',
					'light_border'         => '#d4d5dc',
					'light_text'           => '#1c1c20',
					'light_text_muted'     => '#55555f',
					'light_link'           => '#374151',
				),
			),
			'green'   => array(
				'label'       => I18n::t( 'Emerald Green' ),
				'description' => I18n::t( 'Relaxing sage & fresh mint' ),
				'colors'      => array(
					'accent_color'         => '#1f9d73',
					'dark_canvas'          => '#161918',
					'dark_surface'         => '#1d2120',
					'dark_surface_subtle'  => '#252a29',
					'dark_sidebar'         => '#191c1b',
					'dark_menu_active_bg'  => '#22302b',
					'dark_submenu_bg'      => '#131615',
					'dark_border'          => '#2d3532',
					'dark_text'            => '#e5ece9',
					'dark_text_muted'      => '#96a6a0',
					'dark_link'            => '#7fd1b4',
					'light_canvas'         => '#f2f8f5',
					'light_surface'        => '#ffffff',
					'light_surface_subtle' => '#e1f0e9',
					'light_sidebar'        => '#f7fbf9',
					'light_menu_active_bg' => '#d2efe2',
					'light_submenu_bg'     => '#eaf5ef',
					'light_border'         => '#c6e0d4',
					'light_text'           => '#142620',
					'light_text_muted'     => '#476359',
					'light_link'           => '#0f7a58',
				),
			),
			'violet'  => array(
				'label'       => I18n::t( 'Soft Violet' ),
				'description' => I18n::t( 'Muted plum & airy lavender' ),
				'colors'      => array(
					'accent_color'         => '#7c5cd6',
					'dark_canvas'          => '#17161b',
					'dark_surface'         => '#1f1e25',
					'dark_surface_subtle'  => '#27252e',
					'dark_sidebar'         => '#1a1920',
					'dark_menu_active_bg'  => '#2b2638',
					'dark_submenu_bg'      => '#141318',
					'dark_border'          => '#322f3c',
					'dark_text'            => '#e9e7f0',
					'dark_text_muted'      => '#9f9aae',
					'dark_link'            => '#b9a8f0',
					'light_canvas'         => '#f6f4fb',
					'light_surface'        => '#ffffff',
					'light_surface_subtle' => '#ebe6f7',
					'light_sidebar'        => '#faf8fe',
					'light_menu_active_bg' => '#e2d9fa',
					'light_submenu_bg'     => '#f1ecfa',
					'light_border'         => '#d7ceec',
					'light_text'           => '#211933',
					'light_text_muted'     => '#5d5175',
					'light_link'           => '#6240ba',
				),
			),
		);
	}

	/**
	 * Reset a single settings section back to defaults while preserving other sections.
	 */
	public function reset_section( string $section ): bool {
		$sections = self::get_sections();
		if ( ! isset( $sections[ $section ] ) ) {
			return false;
		}
		$current  = $this->get_all();
		$defaults = self::get_defaults();
		foreach ( $sections[ $section ] as $field_key ) {
			if ( array_key_exists( $field_key, $defaults ) ) {
				$current[ $field_key ] = $defaults[ $field_key ];
			}
		}
		update_option( self::OPTION_KEY, $this->sanitize( $current ), false );
		if ( 'general' === $section ) {
			$this->set_user_theme( get_current_user_id(), (string) $defaults['default_theme'] );
		}
		return true;
	}

	/**
	 * Reset a single setting key back to its default value.
	 */
	public function reset_field( string $field ): bool {
		$defaults = self::get_defaults();
		if ( ! array_key_exists( $field, $defaults ) ) {
			return false;
		}
		$current           = $this->get_all();
		$current[ $field ] = $defaults[ $field ];
		update_option( self::OPTION_KEY, $this->sanitize( $current ), false );
		if ( 'default_theme' === $field ) {
			$this->set_user_theme( get_current_user_id(), (string) $defaults['default_theme'] );
		}
		return true;
	}

	/**
	 * Retrieve merged settings guaranteed to match strict types and allowlists.
	 *
	 * @return array<string, mixed>
	 */
	public function get_all(): array {
		$stored = get_option( self::OPTION_KEY, array() );
		if ( ! is_array( $stored ) ) {
			$stored = array();
		}
		return $this->sanitize( array_merge( self::get_defaults(), $stored ) );
	}

	private function clean_hex( mixed $value, string $fallback ): string {
		$sanitized = sanitize_hex_color( (string) $value );
		return $sanitized ? $sanitized : $fallback;
	}

	private function clean_logo_url( mixed $value ): string {
		$url = esc_url_raw( trim( (string) $value ), array( 'http', 'https' ) );
		if ( '' === $url ) {
			return '';
		}
		return $url;
	}

	/**
	 * Strict sanitization callback for the WordPress Settings API.
	 *
	 * @param mixed $input Raw untrusted input.
	 * @return array<string, mixed>
	 */
	public function sanitize( mixed $input ): array {
		$defaults = self::get_defaults();
		if ( ! is_array( $input ) ) {
			return $defaults;
		}

		$theme = isset( $input['default_theme'] ) ? sanitize_key( (string) $input['default_theme'] ) : (string) $defaults['default_theme'];
		if ( ! in_array( $theme, self::ALLOWED_THEMES, true ) ) {
			$theme = (string) $defaults['default_theme'];
		}

		$density = isset( $input['menu_density'] ) ? sanitize_key( (string) $input['menu_density'] ) : (string) $defaults['menu_density'];
		if ( ! in_array( $density, self::ALLOWED_DENSITIES, true ) ) {
			$density = (string) $defaults['menu_density'];
		}

		$scrollbar = isset( $input['scrollbar_style'] ) ? sanitize_key( (string) $input['scrollbar_style'] ) : (string) $defaults['scrollbar_style'];
		if ( ! in_array( $scrollbar, self::ALLOWED_SCROLLBARS, true ) ) {
			$scrollbar = (string) $defaults['scrollbar_style'];
		}

		$logo_pos = isset( $input['custom_logo_position'] ) ? sanitize_key( (string) $input['custom_logo_position'] ) : (string) $defaults['custom_logo_position'];
		if ( ! in_array( $logo_pos, self::ALLOWED_LOGO_POS, true ) ) {
			$logo_pos = 'top-left';
		}

		$logo_frame = isset( $input['custom_logo_frame'] ) ? sanitize_key( (string) $input['custom_logo_frame'] ) : (string) $defaults['custom_logo_frame'];
		if ( ! in_array( $logo_frame, self::ALLOWED_LOGO_FRAME, true ) ) {
			$logo_frame = 'none';
		}

		$view_site_target = isset( $input['custom_logo_view_site_target'] ) ? sanitize_key( (string) $input['custom_logo_view_site_target'] ) : (string) $defaults['custom_logo_view_site_target'];
		if ( ! in_array( $view_site_target, self::ALLOWED_VIEW_SITE_TARGETS, true ) ) {
			$view_site_target = 'same';
		}

		$view_site_position = isset( $input['custom_logo_view_site_position'] ) ? sanitize_key( (string) $input['custom_logo_view_site_position'] ) : (string) $defaults['custom_logo_view_site_position'];
		if ( ! in_array( $view_site_position, self::ALLOWED_VIEW_SITE_POSITIONS, true ) ) {
			$view_site_position = 'logo_submenu';
		}

		$view_site_display = isset( $input['custom_logo_view_site_display'] ) ? sanitize_key( (string) $input['custom_logo_view_site_display'] ) : (string) $defaults['custom_logo_view_site_display'];
		if ( ! in_array( $view_site_display, self::ALLOWED_VIEW_SITE_DISPLAYS, true ) ) {
			$view_site_display = 'both';
		}

		$loader_style = isset( $input['loader_style'] ) ? sanitize_key( (string) $input['loader_style'] ) : (string) $defaults['loader_style'];
		if ( ! in_array( $loader_style, self::ALLOWED_LOADER_STYLES, true ) ) {
			$loader_style = (string) $defaults['loader_style'];
		}

		$loader_backdrop = isset( $input['loader_backdrop'] ) ? sanitize_key( (string) $input['loader_backdrop'] ) : (string) $defaults['loader_backdrop'];
		if ( ! in_array( $loader_backdrop, self::ALLOWED_LOADER_BACKDROPS, true ) ) {
			$loader_backdrop = 'translucent';
		}

		$width = isset( $input['sidebar_width'] ) ? absint( $input['sidebar_width'] ) : (int) $defaults['sidebar_width'];
		$width = max( 200, min( 320, $width ) );

		$menu_font_size = isset( $input['menu_font_size'] ) ? absint( $input['menu_font_size'] ) : (int) $defaults['menu_font_size'];
		$menu_font_size = max( 12, min( 18, $menu_font_size ) );

		$logo_height = isset( $input['custom_logo_height'] ) ? absint( $input['custom_logo_height'] ) : (int) $defaults['custom_logo_height'];
		$logo_height = max( 16, min( 42, $logo_height ) );

		$loader_size = isset( $input['loader_size'] ) ? absint( $input['loader_size'] ) : (int) $defaults['loader_size'];
		$loader_size = max( 80, min( 220, $loader_size ) );

		$loader_topbar_speed = isset( $input['loader_topbar_speed'] ) ? absint( $input['loader_topbar_speed'] ) : (int) $defaults['loader_topbar_speed'];
		$loader_topbar_speed = max( 400, min( 3000, $loader_topbar_speed ) );

		$loader_close_delay = isset( $input['loader_close_delay'] ) ? absint( $input['loader_close_delay'] ) : (int) $defaults['loader_close_delay'];
		if ( 0 !== $loader_close_delay ) {
			$loader_close_delay = max( 5, min( 3600, $loader_close_delay ) );
		}

		return array(
			'default_theme'            => $theme,
			'sidebar_width'            => $width,
			'menu_font_size'           => $menu_font_size,
			'menu_density'             => $density,
			'scrollbar_style'          => $scrollbar,
			'enable_sidebar_search'    => ! empty( $input['enable_sidebar_search'] ),
			'remember_scroll_position' => ! empty( $input['remember_scroll_position'] ),
			'expand_active_submenu'    => ! empty( $input['expand_active_submenu'] ),
			'enable_hover_submenus'    => ! empty( $input['enable_hover_submenus'] ),
			'wp_dark_mode_sync'        => ! empty( $input['wp_dark_mode_sync'] ),
			'preserve_accent_contrast' => ! empty( $input['preserve_accent_contrast'] ),
			'smart_dark_color_fix'     => ! empty( $input['smart_dark_color_fix'] ),
			'sync_editor_iframe'       => ! empty( $input['sync_editor_iframe'] ),
			'reduced_motion_respect'   => ! empty( $input['reduced_motion_respect'] ),
			'enable_admin_bar_toggle'  => ! empty( $input['enable_admin_bar_toggle'] ),
			'show_footer_info'         => ! empty( $input['show_footer_info'] ),
			'delete_data_on_uninstall' => ! empty( $input['delete_data_on_uninstall'] ),
			// Color tokens.
			'accent_color'             => $this->clean_hex( $input['accent_color'] ?? '', (string) $defaults['accent_color'] ),
			'dark_canvas'              => $this->clean_hex( $input['dark_canvas'] ?? '', (string) $defaults['dark_canvas'] ),
			'dark_surface'             => $this->clean_hex( $input['dark_surface'] ?? '', (string) $defaults['dark_surface'] ),
			'dark_surface_subtle'      => $this->clean_hex( $input['dark_surface_subtle'] ?? '', (string) $defaults['dark_surface_subtle'] ),
			'dark_sidebar'             => $this->clean_hex( $input['dark_sidebar'] ?? '', (string) $defaults['dark_sidebar'] ),
			'dark_menu_active_bg'      => $this->clean_hex( $input['dark_menu_active_bg'] ?? '', (string) $defaults['dark_menu_active_bg'] ),
			'dark_submenu_bg'          => $this->clean_hex( $input['dark_submenu_bg'] ?? '', (string) $defaults['dark_submenu_bg'] ),
			'dark_border'              => $this->clean_hex( $input['dark_border'] ?? '', (string) $defaults['dark_border'] ),
			'dark_text'                => $this->clean_hex( $input['dark_text'] ?? '', (string) $defaults['dark_text'] ),
			'dark_text_muted'          => $this->clean_hex( $input['dark_text_muted'] ?? '', (string) $defaults['dark_text_muted'] ),
			'dark_link'                => $this->clean_hex( $input['dark_link'] ?? '', (string) $defaults['dark_link'] ),
			'light_canvas'             => $this->clean_hex( $input['light_canvas'] ?? '', (string) $defaults['light_canvas'] ),
			'light_surface'            => $this->clean_hex( $input['light_surface'] ?? '', (string) $defaults['light_surface'] ),
			'light_surface_subtle'     => $this->clean_hex( $input['light_surface_subtle'] ?? '', (string) $defaults['light_surface_subtle'] ),
			'light_sidebar'            => $this->clean_hex( $input['light_sidebar'] ?? '', (string) $defaults['light_sidebar'] ),
			'light_menu_active_bg'     => $this->clean_hex( $input['light_menu_active_bg'] ?? '', (string) $defaults['light_menu_active_bg'] ),
			'light_submenu_bg'         => $this->clean_hex( $input['light_submenu_bg'] ?? '', (string) $defaults['light_submenu_bg'] ),
			'light_border'             => $this->clean_hex( $input['light_border'] ?? '', (string) $defaults['light_border'] ),
			'light_text'               => $this->clean_hex( $input['light_text'] ?? '', (string) $defaults['light_text'] ),
			'light_text_muted'         => $this->clean_hex( $input['light_text_muted'] ?? '', (string) $defaults['light_text_muted'] ),
			'light_link'               => $this->clean_hex( $input['light_link'] ?? '', (string) $defaults['light_link'] ),
			// Custom admin bar logo.
			'custom_logo_enabled'      => ! empty( $input['custom_logo_enabled'] ),
			'custom_logo_url'          => $this->clean_logo_url( $input['custom_logo_url'] ?? '' ),
			'custom_logo_alt'          => sanitize_text_field( (string) ( $input['custom_logo_alt'] ?? '' ) ) ?: (string) get_bloginfo( 'name' ),
			'custom_logo_height'       => $logo_height,
			'custom_logo_position'     => $logo_pos,
			'custom_logo_frame'        => $logo_frame,
			'custom_logo_link'             => $this->clean_logo_url( $input['custom_logo_link'] ?? '' ),
			'custom_logo_show_view_site'     => ! empty( $input['custom_logo_show_view_site'] ),
			'custom_logo_view_site_position' => $view_site_position,
			'custom_logo_view_site_display'  => $view_site_display,
			'custom_logo_view_site_target'   => 'new_tab' === $view_site_display ? 'new_tab' : ( 'same' === $view_site_display ? 'same' : $view_site_target ),
			// Loading animations & transition preloader.
			'loader_enabled'           => ! empty( $input['loader_enabled'] ),
			'loader_style'             => $loader_style,
			'loader_size'              => $loader_size,
			'loader_topbar_speed'      => $loader_topbar_speed,
			'loader_backdrop'          => $loader_backdrop,
			'loader_on_navigation'     => ! empty( $input['loader_on_navigation'] ),
			'loader_on_actions'        => ! empty( $input['loader_on_actions'] ),
			'loader_show_label'        => ! empty( $input['loader_show_label'] ),
			'loader_close_delay'       => $loader_close_delay,
		);
	}

	/**
	 * Read validated preference from cookie first (instant across navigation),
	 * then user_meta, then global default.
	 */
	public function get_user_theme( int $user_id ): string {
		// The cookie belongs to the current browser: never apply it to another user's profile.
		if ( get_current_user_id() === $user_id && isset( $_COOKIE[ self::COOKIE_KEY ] ) ) {
			$cookie = sanitize_key( wp_unslash( $_COOKIE[ self::COOKIE_KEY ] ) );
			if ( in_array( $cookie, self::ALLOWED_THEMES, true ) ) {
				return $cookie;
			}
		}

		if ( $user_id > 0 ) {
			$pref = (string) get_user_meta( $user_id, self::USER_META_KEY, true );
			if ( in_array( $pref, self::ALLOWED_THEMES, true ) ) {
				return $pref;
			}
		}

		return (string) $this->get_all()['default_theme'];
	}

	/**
	 * Return explicit 'light' or 'dark' when determinable server-side, or null for 'system'.
	 */
	public function get_resolved_server_theme( int $user_id ): ?string {
		$pref = $this->get_user_theme( $user_id );
		if ( 'light' === $pref || 'dark' === $pref ) {
			return $pref;
		}
		return null;
	}

	/**
	 * Save per-user theme preference safely in user_meta and cookie.
	 */
	public function set_user_theme( int $user_id, string $theme ): bool {
		if ( $user_id <= 0 || ! in_array( $theme, self::ALLOWED_THEMES, true ) ) {
			return false;
		}
		update_user_meta( $user_id, self::USER_META_KEY, $theme );
		if ( get_current_user_id() === $user_id && ! headers_sent() ) {
			setcookie(
				self::COOKIE_KEY,
				$theme,
				array(
					'expires'  => time() + YEAR_IN_SECONDS,
					'path'     => '/',
					'secure'   => is_ssl(),
					'httponly' => false,
					'samesite' => 'Lax',
				)
			);
		}
		return true;
	}

	/**
	 * Return accessible foreground color (#ffffff or #0f172a) for an accent hex.
	 */
	public function get_contrast_foreground( string $hex ): string {
		$clean = ltrim( sanitize_hex_color( $hex ) ?: '#4f6ef7', '#' );
		if ( 3 === strlen( $clean ) ) {
			$clean = $clean[0] . $clean[0] . $clean[1] . $clean[1] . $clean[2] . $clean[2];
		}

		$r = hexdec( substr( $clean, 0, 2 ) ) / 255;
		$g = hexdec( substr( $clean, 2, 2 ) ) / 255;
		$b = hexdec( substr( $clean, 4, 2 ) ) / 255;

		$lin = static function ( float $c ): float {
			return $c <= 0.03928 ? $c / 12.92 : ( ( $c + 0.055 ) / 1.055 ) ** 2.4;
		};

		$luminance = ( 0.2126 * $lin( $r ) ) + ( 0.7152 * $lin( $g ) ) + ( 0.0722 * $lin( $b ) );
		$vs_white  = 1.05 / ( $luminance + 0.05 );
		$vs_slate  = ( $luminance + 0.05 ) / 0.0588;

		return $vs_white >= $vs_slate ? '#ffffff' : '#0f172a';
	}

	public function darken_hex( string $hex, float $amount = 0.14 ): string {
		$clean = ltrim( sanitize_hex_color( $hex ) ?: '#4f6ef7', '#' );
		if ( 3 === strlen( $clean ) ) {
			$clean = $clean[0] . $clean[0] . $clean[1] . $clean[1] . $clean[2] . $clean[2];
		}

		$scale = max( 0.0, min( 1.0, 1.0 - $amount ) );
		$r     = max( 0, min( 255, (int) round( hexdec( substr( $clean, 0, 2 ) ) * $scale ) ) );
		$g     = max( 0, min( 255, (int) round( hexdec( substr( $clean, 2, 2 ) ) * $scale ) ) );
		$b     = max( 0, min( 255, (int) round( hexdec( substr( $clean, 4, 2 ) ) * $scale ) ) );

		return sprintf( '#%02x%02x%02x', $r, $g, $b );
	}

	public function get_density_vertical_padding( string $density ): string {
		return match ( $density ) {
			'compact'     => '5px',
			'comfortable' => '10px',
			default       => '7px',
		};
	}
}
