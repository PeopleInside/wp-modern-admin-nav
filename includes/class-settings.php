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
