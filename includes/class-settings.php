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
	private const ALLOWED_LOGO_POS   = array( 'top-left', 'top-right' );
	private const ALLOWED_LOGO_FRAME = array( 'none', 'rounded', 'circle' );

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
			'expand_active_submenu'    => false,
			'enable_hover_submenus'    => false,
			'wp_dark_mode_sync'        => true,
			'preserve_accent_contrast' => true,
			'sync_editor_iframe'       => true,
			'reduced_motion_respect'   => true,
			'enable_admin_bar_toggle'  => true,
			'show_footer_info'         => true,
			'delete_data_on_uninstall' => false,
			// Color tokens.
			'accent_color'             => '#4f6ef7',
			'dark_canvas'              => '#141517',
			'dark_surface'             => '#1c1e22',
			'dark_surface_subtle'      => '#25282e',
			'dark_sidebar'             => '#17191c',
			'dark_menu_active_bg'      => '#232833',
			'dark_submenu_bg'          => '#121417',
			'dark_border'              => '#2c3038',
			'dark_text'                => '#eceef2',
			'dark_text_muted'          => '#9ea6b2',
			'dark_link'                => '#8ab4f8',
			'light_canvas'             => '#f4f5f7',
			'light_surface'            => '#ffffff',
			'light_surface_subtle'     => '#eceef2',
			'light_sidebar'            => '#ffffff',
			'light_menu_active_bg'     => '#e9edf5',
			'light_submenu_bg'         => '#f3f5f8',
			'light_border'             => '#dfe3ea',
			'light_text'               => '#16181d',
			'light_text_muted'         => '#555c68',
			'light_link'               => '#1d4ed8',
			// Custom admin bar logo.
			'custom_logo_enabled'      => false,
			'custom_logo_url'          => '',
			'custom_logo_alt'          => (string) get_bloginfo( 'name' ),
			'custom_logo_height'       => 22,
			'custom_logo_position'     => 'top-left',
			'custom_logo_frame'        => 'none',
			'custom_logo_link'         => '',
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
				'description' => I18n::t( 'Balanced graphite & indigo' ),
				'colors'      => array(
					'accent_color'         => '#4f6ef7',
					'dark_canvas'          => '#141517',
					'dark_surface'         => '#1c1e22',
					'dark_surface_subtle'  => '#25282e',
					'dark_sidebar'         => '#17191c',
					'dark_menu_active_bg'  => '#232833',
					'dark_submenu_bg'      => '#121417',
					'dark_border'          => '#2c3038',
					'dark_text'            => '#eceef2',
					'dark_text_muted'      => '#9ea6b2',
					'dark_link'            => '#8ab4f8',
					'light_canvas'         => '#f4f5f7',
					'light_surface'        => '#ffffff',
					'light_surface_subtle' => '#eceef2',
					'light_sidebar'        => '#ffffff',
					'light_menu_active_bg' => '#e9edf5',
					'light_submenu_bg'     => '#f3f5f8',
					'light_border'         => '#dfe3ea',
					'light_text'           => '#16181d',
					'light_text_muted'     => '#555c68',
					'light_link'           => '#1d4ed8',
				),
			),
			'blue'    => array(
				'label'       => I18n::t( 'Ocean Blue' ),
				'description' => I18n::t( 'Cool sky blue & navy slate' ),
				'colors'      => array(
					'accent_color'         => '#0284c7',
					'dark_canvas'          => '#0e1726',
					'dark_surface'         => '#142136',
					'dark_surface_subtle'  => '#1c2d47',
					'dark_sidebar'         => '#101a2b',
					'dark_menu_active_bg'  => '#1a3352',
					'dark_submenu_bg'      => '#0b1220',
					'dark_border'          => '#253957',
					'dark_text'            => '#e8f0fa',
					'dark_text_muted'      => '#94aac7',
					'dark_link'            => '#7dd3fc',
					'light_canvas'         => '#f0f5fb',
					'light_surface'        => '#ffffff',
					'light_surface_subtle' => '#e3edf8',
					'light_sidebar'        => '#f7faff',
					'light_menu_active_bg' => '#dbeafe',
					'light_submenu_bg'     => '#edf4fc',
					'light_border'         => '#cfdceb',
					'light_text'           => '#0f1d33',
					'light_text_muted'     => '#4a607a',
					'light_link'           => '#0369a1',
				),
			),
			'orange'  => array(
				'label'       => I18n::t( 'Amber Orange' ),
				'description' => I18n::t( 'Warm terracotta & espresso' ),
				'colors'      => array(
					'accent_color'         => '#ea580c',
					'dark_canvas'          => '#181412',
					'dark_surface'         => '#221c19',
					'dark_surface_subtle'  => '#2e2521',
					'dark_sidebar'         => '#1c1714',
					'dark_menu_active_bg'  => '#3a291f',
					'dark_submenu_bg'      => '#14100e',
					'dark_border'          => '#3c3029',
					'dark_text'            => '#f5efe9',
					'dark_text_muted'      => '#b8a89a',
					'dark_link'            => '#fdba74',
					'light_canvas'         => '#faf5f0',
					'light_surface'        => '#ffffff',
					'light_surface_subtle' => '#f2e8df',
					'light_sidebar'        => '#fffaf5',
					'light_menu_active_bg' => '#ffedd5',
					'light_submenu_bg'     => '#f8efe6',
					'light_border'         => '#e8d8ca',
					'light_text'           => '#231812',
					'light_text_muted'     => '#6b5344',
					'light_link'           => '#c2410c',
				),
			),
			'gray'    => array(
				'label'       => I18n::t( 'Minimal Gray' ),
				'description' => I18n::t( 'Clean neutral monochrome' ),
				'colors'      => array(
					'accent_color'         => '#52525b',
					'dark_canvas'          => '#121213',
					'dark_surface'         => '#1a1a1c',
					'dark_surface_subtle'  => '#242427',
					'dark_sidebar'         => '#161618',
					'dark_menu_active_bg'  => '#2a2a2e',
					'dark_submenu_bg'      => '#0f0f10',
					'dark_border'          => '#323236',
					'dark_text'            => '#f1f1f2',
					'dark_text_muted'      => '#a1a1aa',
					'dark_link'            => '#d4d4d8',
					'light_canvas'         => '#f4f4f5',
					'light_surface'        => '#ffffff',
					'light_surface_subtle' => '#e4e4e7',
					'light_sidebar'        => '#fafafa',
					'light_menu_active_bg' => '#e4e4e7',
					'light_submenu_bg'     => '#f0f0f2',
					'light_border'         => '#d4d4d8',
					'light_text'           => '#18181b',
					'light_text_muted'     => '#52525b',
					'light_link'           => '#27272a',
				),
			),
			'green'   => array(
				'label'       => I18n::t( 'Emerald Green' ),
				'description' => I18n::t( 'Fresh sage & deep forest' ),
				'colors'      => array(
					'accent_color'         => '#059669',
					'dark_canvas'          => '#0f1715',
					'dark_surface'         => '#15211e',
					'dark_surface_subtle'  => '#1e2e2a',
					'dark_sidebar'         => '#111b18',
					'dark_menu_active_bg'  => '#1b362d',
					'dark_submenu_bg'      => '#0c1311',
					'dark_border'          => '#263c35',
					'dark_text'            => '#eaf4f0',
					'dark_text_muted'      => '#95b2a8',
					'dark_link'            => '#6ee7b7',
					'light_canvas'         => '#f1f7f4',
					'light_surface'        => '#ffffff',
					'light_surface_subtle' => '#e0eee7',
					'light_sidebar'        => '#f7fbf9',
					'light_menu_active_bg' => '#d1fae5',
					'light_submenu_bg'     => '#eaf4ef',
					'light_border'         => '#c8dfd3',
					'light_text'           => '#10241d',
					'light_text_muted'     => '#446357',
					'light_link'           => '#047857',
				),
			),
			'violet'  => array(
				'label'       => I18n::t( 'Soft Violet' ),
				'description' => I18n::t( 'Refined plum & lavender gray' ),
				'colors'      => array(
					'accent_color'         => '#7c3aed',
					'dark_canvas'          => '#15121d',
					'dark_surface'         => '#1e192a',
					'dark_surface_subtle'  => '#292238',
					'dark_sidebar'         => '#181421',
					'dark_menu_active_bg'  => '#30244a',
					'dark_submenu_bg'      => '#110e18',
					'dark_border'          => '#382e4d',
					'dark_text'            => '#f0ecf8',
					'dark_text_muted'      => '#a99dc4',
					'dark_link'            => '#c4b5fd',
					'light_canvas'         => '#f5f3fa',
					'light_surface'        => '#ffffff',
					'light_surface_subtle' => '#ebe5f5',
					'light_sidebar'        => '#faf8fe',
					'light_menu_active_bg' => '#ede9fe',
					'light_submenu_bg'     => '#f2eef9',
					'light_border'         => '#dcd4ec',
					'light_text'           => '#1e1530',
					'light_text_muted'     => '#5e4f78',
					'light_link'           => '#6d28d9',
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

		$width = isset( $input['sidebar_width'] ) ? absint( $input['sidebar_width'] ) : (int) $defaults['sidebar_width'];
		$width = max( 200, min( 320, $width ) );

		$menu_font_size = isset( $input['menu_font_size'] ) ? absint( $input['menu_font_size'] ) : (int) $defaults['menu_font_size'];
		$menu_font_size = max( 12, min( 18, $menu_font_size ) );

		$logo_height = isset( $input['custom_logo_height'] ) ? absint( $input['custom_logo_height'] ) : (int) $defaults['custom_logo_height'];
		$logo_height = max( 16, min( 42, $logo_height ) );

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
			'custom_logo_link'         => $this->clean_logo_url( $input['custom_logo_link'] ?? '' ),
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
