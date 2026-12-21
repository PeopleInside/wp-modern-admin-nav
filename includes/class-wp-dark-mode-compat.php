<?php
/**
 * Compatibility bridge and conflict detector for WP Dark Mode (WPPOOL)
 * and other WordPress admin dark mode plugins.
 *
 * @package ModernAdminNav
 */

declare(strict_types=1);

namespace ModernAdminNav;

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

final class Wp_Dark_Mode_Compat {

	/**
	 * Cached list of conflicting dark mode plugins for the current request.
	 *
	 * @var array<int, array{slug: string, name: string, file: string, version: string, backend_active: bool|null, backend_note: string, source: string}>|null
	 */
	private ?array $conflicts_cache = null;

	/**
	 * Cached per-request flag indicating WP Dark Mode admin dark mode was just disabled.
	 */
	private ?bool $wpdm_cleanup_pending_cache = null;

	/**
	 * Standalone WP Dark Mode option names that control backend/admin dark mode.
	 *
	 * @var array<int, string>
	 */
	private const WPDM_SINGLE_BACKEND_OPTIONS = array(
		'wp_dark_mode_admin_enabled',
		'wp_dark_mode_admin_enabled_dark_mode',
		'wp_dark_mode_enable_backend',
		'wp_dark_mode_backend_enabled',
		'wp_dark_mode_enabled_admin',
		'wp_dark_mode_admin_dark_mode',
		'wp_dark_mode_enable_admin',
		'wp_dark_mode_admin',
	);

	/**
	 * Structured WP Dark Mode option names that may contain a backend/admin flag.
	 *
	 * @var array<int, string>
	 */
	private const WPDM_STRUCTURED_OPTIONS = array(
		'wp_dark_mode_general',
		'wp_dark_mode_settings',
		'wp_dark_mode_admin_settings',
		'wp_dark_mode_options',
		'wp_dark_mode_advanced',
		'wp_dark_mode_admin',
		'wp_dark_mode_general_settings',
	);

	/**
	 * Candidate keys inside structured WP Dark Mode options.
	 *
	 * @var array<int, string>
	 */
	private const WPDM_BACKEND_KEYS = array(
		'enable_backend',
		'admin_enabled_dark_mode',
		'admin_enabled',
		'enable_admin',
		'enable_admin_dark_mode',
		'backend_dark_mode',
		'backend_darkmode',
		'backend',
		'admin_panel',
		'enable_backend_darkmode',
		'admin_panel_dark_mode',
		'is_admin_dark_mode',
		'admin_dark_mode',
		'admin_darkmode',
	);

	/**
	 * Admin/active cookie names used by WP Dark Mode across v3-v5.
	 *
	 * @var array<int, string>
	 */
	private const WPDM_ADMIN_COOKIES = array(
		'wp_dark_mode_admin_active',
		'wp_dark_mode_backend_active',
		'wp_dark_mode_admin',
		'wpdm_admin_mode',
		'wp_dark_mode_active',
		'wp-dark-mode-active',
		'wpdm_mode',
	);

	/**
	 * Admin-specific user meta keys storing active switch state.
	 *
	 * @var array<int, string>
	 */
	private const WPDM_ADMIN_USER_META_KEYS = array(
		'wp_dark_mode_admin_active',
		'wp_dark_mode_backend_active',
		'wpdm_admin_mode',
	);

	/**
	 * Known dark mode plugins: slug => metadata.
	 *
	 * @var array<string, array{name: string, slug_matches: array<int, string>, constants: array<int, string>, classes: array<int, string>, functions: array<int, string>, is_wpdm?: bool}>
	 */
	private const KNOWN_PLUGINS = array(
		'wp-dark-mode'          => array(
			'name'         => 'WP Dark Mode',
			'slug_matches' => array( 'wp-dark-mode', 'wp-dark-mode-ultimate', 'wp-dark-mode-pro' ),
			'constants'    => array( 'WP_DARK_MODE_VERSION', 'WPDM_VERSION', 'WP_DARK_MODE_ULTIMATE_VERSION' ),
			'classes'      => array( 'WP_Dark_Mode', 'WP_Dark_Mode_Ultimate' ),
			'functions'    => array( 'wp_dark_mode' ),
			'is_wpdm'      => true,
		),
		'dracula-dark-mode'     => array(
			'name'         => 'Dracula Dark Mode',
			'slug_matches' => array( 'dracula-dark-mode', 'dracula-dark-mode-pro', 'dracula-dark-mode-premium' ),
			'constants'    => array( 'DRACULA_VERSION', 'DRACULA_FILE' ),
			'classes'      => array( 'Dracula_Dark_Mode', 'Dracula' ),
			'functions'    => array( 'dracula_get_settings' ),
		),
		'darklup'               => array(
			'name'         => 'Darklup',
			'slug_matches' => array( 'darklup-lite-wp-dark-mode', 'darklup' ),
			'constants'    => array( 'DARKLUPLITE_VERSION', 'DARKLUP_VERSION' ),
			'classes'      => array( 'DarklupLite', 'Darklup' ),
			'functions'    => array( 'darkluplite_helper', 'darklup_helper' ),
		),
		'darkmysite'            => array(
			'name'         => 'DarkMySite',
			'slug_matches' => array( 'darkmysite', 'darkmysite-pro' ),
			'constants'    => array( 'DARKMYSITE_VERSION', 'DARKMYSITE_PATH' ),
			'classes'      => array( 'DarkMySite', 'DarkMySiteAdmin' ),
			'functions'    => array(),
		),
		'dusky-dark-mode'       => array(
			'name'         => 'Dusky Dark Mode',
			'slug_matches' => array( 'dusky-dark-mode', 'dusky-dark-mode-pro' ),
			'constants'    => array( 'DUSKY_VERSION', 'DUSKY_FILE' ),
			'classes'      => array( 'Dusky_Dark_Mode', 'Dusky' ),
			'functions'    => array( 'dusky_get_settings' ),
		),
		'wp-night-mode'         => array(
			'name'         => 'WP Night Mode',
			'slug_matches' => array( 'wp-night-mode' ),
			'constants'    => array( 'WP_NIGHT_MODE_VERSION' ),
			'classes'      => array( 'Wp_Night_Mode' ),
			'functions'    => array( 'run_wp_night_mode' ),
		),
		'wp-dashboard-darkmode' => array(
			'name'         => 'Dark Mode (WP Dashboard)',
			'slug_matches' => array( 'dark-mode', 'admin-dark-mode', 'wp-admin-dark-mode' ),
			'constants'    => array( 'WP_DARK_MODE_DASHBOARD_VERSION', 'DARK_MODE_VERSION' ),
			'classes'      => array( 'Dark_Mode', 'WP_Admin_Dark_Mode' ),
			'functions'    => array(),
		),
		'night-eye'             => array(
			'name'         => 'Night Eye',
			'slug_matches' => array( 'night-eye' ),
			'constants'    => array( 'NIGHT_EYE_VERSION' ),
			'classes'      => array( 'Night_Eye' ),
			'functions'    => array(),
		),
	);

	public function __construct( private readonly Settings $settings ) {}

	public function register_hooks(): void {
		add_filter( 'wp_dark_mode_excluded_elements', array( $this, 'filter_excluded_elements' ) );

		$watched = array_unique( array_merge( self::WPDM_SINGLE_BACKEND_OPTIONS, self::WPDM_STRUCTURED_OPTIONS ) );
		foreach ( $watched as $option_name ) {
			add_action( 'update_option_' . $option_name, array( $this, 'handle_wpdm_option_update' ), 10, 3 );
			add_action( 'add_option_' . $option_name, array( $this, 'handle_wpdm_option_add' ), 10, 2 );
		}
	}

	/**
	 * Detect when WP Dark Mode admin/backend dark mode is turned off via its settings screen
	 * and proactively clear the active admin switch state (cookies, user meta, and next-load JS cleanup).
	 */
	public function handle_wpdm_option_update( mixed $old_value, mixed $new_value, string $option = '' ): void {
		$this->conflicts_cache = null;

		$old_flag = $this->extract_backend_flag_from_option( $option, $old_value );
		$new_flag = $this->extract_backend_flag_from_option( $option, $new_value );

		if ( true === $old_flag && false === $new_flag ) {
			$this->schedule_wpdm_admin_cleanup();
		} elseif ( false === $new_flag && $this->has_active_wpdm_admin_cookie() ) {
			$this->schedule_wpdm_admin_cleanup();
		}
	}

	public function handle_wpdm_option_add( string $option, mixed $value ): void {
		$this->conflicts_cache = null;

		$new_flag = $this->extract_backend_flag_from_option( $option, $value );
		if ( false === $new_flag && $this->has_active_wpdm_admin_cookie() ) {
			$this->schedule_wpdm_admin_cleanup();
		}
	}

	private function extract_backend_flag_from_option( string $option, mixed $raw ): ?bool {
		if ( in_array( $option, self::WPDM_SINGLE_BACKEND_OPTIONS, true ) ) {
			$flag = $this->normalize_bool_flag( $raw );
			if ( null !== $flag ) {
				return $flag;
			}
		}

		if ( in_array( $option, self::WPDM_STRUCTURED_OPTIONS, true ) ) {
			return $this->extract_backend_flag_from_structured( $raw );
		}

		return null;
	}

	private function extract_backend_flag_from_structured( mixed $raw ): ?bool {
		$data = is_array( $raw ) ? $raw : ( is_string( $raw ) ? json_decode( $raw, true ) : null );
		if ( ! is_array( $data ) ) {
			return null;
		}

		$buckets = array( $data );
		foreach ( array( 'admin', 'general', 'backend', 'settings' ) as $sub_key ) {
			if ( isset( $data[ $sub_key ] ) && is_array( $data[ $sub_key ] ) ) {
				$buckets[] = $data[ $sub_key ];
			}
		}

		foreach ( $buckets as $bucket ) {
			foreach ( self::WPDM_BACKEND_KEYS as $key ) {
				if ( array_key_exists( $key, $bucket ) ) {
					$flag = $this->normalize_bool_flag( $bucket[ $key ] );
					if ( null !== $flag ) {
						return $flag;
					}
				}
			}
		}

		return null;
	}

	private function has_active_wpdm_admin_cookie(): bool {
		foreach ( array( 'wp_dark_mode_admin_active', 'wp_dark_mode_backend_active', 'wp_dark_mode_admin', 'wpdm_admin_mode' ) as $cookie_name ) {
			if ( ! isset( $_COOKIE[ $cookie_name ] ) ) {
				continue;
			}
			$val = strtolower( sanitize_text_field( wp_unslash( $_COOKIE[ $cookie_name ] ) ) );
			if ( in_array( $val, array( '1', 'true', 'dark', 'on', 'yes', 'enabled' ), true ) ) {
				return true;
			}
		}
		return false;
	}

	private function schedule_wpdm_admin_cleanup(): void {
		$user_id = get_current_user_id();
		if ( $user_id > 0 ) {
			foreach ( self::WPDM_ADMIN_USER_META_KEYS as $meta_key ) {
				if ( '' !== (string) get_user_meta( $user_id, $meta_key, true ) ) {
					delete_user_meta( $user_id, $meta_key );
				}
			}
			set_transient( 'man_wpdm_cleanup_' . $user_id, 1, 5 * MINUTE_IN_SECONDS );
		}

		if ( ! headers_sent() ) {
			$paths = array( '/' );
			if ( defined( 'COOKIEPATH' ) && is_string( COOKIEPATH ) && '' !== COOKIEPATH ) {
				$paths[] = COOKIEPATH;
			}
			if ( defined( 'ADMIN_COOKIE_PATH' ) && is_string( ADMIN_COOKIE_PATH ) && '' !== ADMIN_COOKIE_PATH ) {
				$paths[] = ADMIN_COOKIE_PATH;
			}
			$paths  = array_unique( $paths );
			$secure = is_ssl();

			foreach ( self::WPDM_ADMIN_COOKIES as $cookie_name ) {
				unset( $_COOKIE[ $cookie_name ] );
				foreach ( $paths as $path ) {
					setcookie(
						$cookie_name,
						'',
						array(
							'expires'  => time() - HOUR_IN_SECONDS,
							'path'     => $path,
							'secure'   => $secure,
							'httponly' => false,
							'samesite' => 'Lax',
						)
					);
				}
			}
		}

		$this->wpdm_cleanup_pending_cache = true;
	}

	public function is_wpdm_cleanup_pending(): bool {
		if ( null !== $this->wpdm_cleanup_pending_cache ) {
			return $this->wpdm_cleanup_pending_cache;
		}
		$user_id = get_current_user_id();
		if ( $user_id <= 0 ) {
			$this->wpdm_cleanup_pending_cache = false;
			return false;
		}
		$key     = 'man_wpdm_cleanup_' . $user_id;
		$pending = (bool) get_transient( $key );
		if ( $pending ) {
			delete_transient( $key );
		}
		$this->wpdm_cleanup_pending_cache = $pending;
		return $pending;
	}

	public function is_active_plugin(): bool {
		return defined( 'WP_DARK_MODE_VERSION' )
			|| defined( 'WPDM_VERSION' )
			|| defined( 'WP_DARK_MODE_ULTIMATE_VERSION' )
			|| class_exists( 'WP_Dark_Mode' )
			|| function_exists( 'wp_dark_mode' );
	}

	/**
	 * Normalize common boolean-like WordPress option values.
	 *
	 * @return bool|null True when explicitly enabled, false when explicitly disabled, null if unrecognized.
	 */
	private function normalize_bool_flag( mixed $val ): ?bool {
		if ( true === $val || 1 === $val || '1' === $val || 'on' === $val || 'yes' === $val || 'true' === $val || 'enabled' === $val ) {
			return true;
		}
		if ( false === $val || 0 === $val || '0' === $val || 'off' === $val || 'no' === $val || 'false' === $val || 'disabled' === $val || '' === $val ) {
			return false;
		}
		return null;
	}

	/**
	 * Safely inspect active WordPress options to check whether WP Dark Mode's
	 * admin/backend dark mode appears explicitly enabled.
	 *
	 * @return bool|null True if enabled, false if disabled, null if unknown.
	 */
	public function is_wp_dark_mode_backend_enabled(): ?bool {
		$missing = new \stdClass();

		// 1. WP Dark Mode v5 / standalone boolean options (authoritative when present).
		// Using a sentinel object distinguishes an explicitly saved false/'' (disabled)
		// from an option that does not exist in wp_options.
		foreach ( self::WPDM_SINGLE_BACKEND_OPTIONS as $single_opt ) {
			$raw = get_option( $single_opt, $missing );
			if ( $raw === $missing ) {
				continue;
			}
			$flag = $this->normalize_bool_flag( $raw );
			if ( null !== $flag ) {
				return $flag;
			}
		}

		// 2. WP Dark Mode v3 / v4 / structured array or JSON options.
		$candidate_options = self::WPDM_STRUCTURED_OPTIONS;
		$candidate_keys    = self::WPDM_BACKEND_KEYS;

		$frontend_only_evidence = false;

		foreach ( $candidate_options as $opt_name ) {
			$raw = get_option( $opt_name, $missing );
			if ( $raw === $missing ) {
				continue;
			}
			$data = is_array( $raw ) ? $raw : ( is_string( $raw ) ? json_decode( $raw, true ) : null );
			if ( ! is_array( $data ) ) {
				continue;
			}

			// Flatten one level of nested sections (e.g. ['general' => [...], 'admin' => [...]]).
			$buckets = array( $data );
			foreach ( array( 'admin', 'general', 'backend', 'settings' ) as $sub_key ) {
				if ( isset( $data[ $sub_key ] ) && is_array( $data[ $sub_key ] ) ) {
					$buckets[] = $data[ $sub_key ];
				}
			}

			foreach ( $buckets as $bucket ) {
				foreach ( $candidate_keys as $key ) {
					if ( array_key_exists( $key, $bucket ) ) {
						$flag = $this->normalize_bool_flag( $bucket[ $key ] );
						if ( null !== $flag ) {
							return $flag;
						}
					}
				}
				foreach ( array( 'enable_frontend', 'frontend_enabled', 'frontend' ) as $fe_key ) {
					if ( array_key_exists( $fe_key, $bucket ) ) {
						$frontend_only_evidence = true;
					}
				}
			}
		}

		// If WP Dark Mode v5 frontend option exists (or structured options only mention frontend)
		// without any backend dark mode option explicitly enabled, treat it as frontend-only.
		$fe_single = get_option( 'wp_dark_mode_frontend_enabled', $missing );
		if ( $fe_single !== $missing || $frontend_only_evidence ) {
			return false;
		}

		return null;
	}

	/**
	 * Safely inspect Dracula Dark Mode settings for backend/admin dark mode status.
	 *
	 * @return bool|null
	 */
	private function is_dracula_backend_enabled(): ?bool {
		foreach ( array( 'dracula_settings', 'dracula_options' ) as $opt_name ) {
			$raw = get_option( $opt_name, null );
			if ( is_string( $raw ) ) {
				$decoded = json_decode( $raw, true );
				$raw     = is_array( $decoded ) ? $decoded : null;
			}
			if ( ! is_array( $raw ) ) {
				continue;
			}
			foreach ( array( 'adminDarkMode', 'enableAdminDarkMode', 'backend_dark_mode', 'admin_dark_mode' ) as $key ) {
				if ( array_key_exists( $key, $raw ) ) {
					return $this->normalize_bool_flag( $raw[ $key ] );
				}
			}
		}
		return null;
	}

	/**
	 * Safely inspect Darklup settings for backend/admin dark mode status.
	 *
	 * @return bool|null
	 */
	private function is_darklup_backend_enabled(): ?bool {
		foreach ( array( 'darkluplite_settings', 'darklup_settings' ) as $opt_name ) {
			$raw = get_option( $opt_name, null );
			if ( ! is_array( $raw ) ) {
				continue;
			}
			foreach ( array( 'backend_darkmode', 'enable_backend_darkmode', 'admin_darkmode', 'enable_admin_darkmode' ) as $key ) {
				if ( array_key_exists( $key, $raw ) ) {
					return $this->normalize_bool_flag( $raw[ $key ] );
				}
			}
		}
		return null;
	}

	/**
	 * Safely inspect DarkMySite settings for backend/admin dark mode status.
	 *
	 * @return bool|null
	 */
	private function is_darkmysite_backend_enabled(): ?bool {
		$missing = new \stdClass();
		$single  = get_option( 'darkmysite_enable_backend', $missing );
		if ( $single !== $missing ) {
			$flag = $this->normalize_bool_flag( $single );
			if ( null !== $flag ) {
				return $flag;
			}
		}
		foreach ( array( 'darkmysite_options', 'darkmysite_settings' ) as $opt_name ) {
			$raw = get_option( $opt_name, $missing );
			if ( $raw === $missing ) {
				continue;
			}
			if ( is_string( $raw ) ) {
				$decoded = json_decode( $raw, true );
				$raw     = is_array( $decoded ) ? $decoded : null;
			}
			if ( ! is_array( $raw ) ) {
				continue;
			}
			foreach ( array( 'enable_backend', 'enable_admin_dark_mode', 'admin_dark_mode', 'backend_dark_mode', 'admin_enabled' ) as $key ) {
				if ( array_key_exists( $key, $raw ) ) {
					return $this->normalize_bool_flag( $raw[ $key ] );
				}
			}
		}
		return null;
	}

	/**
	 * Safely inspect Dusky Dark Mode settings for backend/admin dark mode status.
	 *
	 * @return bool|null
	 */
	private function is_dusky_backend_enabled(): ?bool {
		$raw = get_option( 'dusky_settings', null );
		if ( is_string( $raw ) ) {
			$decoded = json_decode( $raw, true );
			$raw     = is_array( $decoded ) ? $decoded : null;
		}
		if ( ! is_array( $raw ) ) {
			return null;
		}
		foreach ( array( 'adminDark', 'enableAdminDarkMode', 'admin_dark', 'admin_dark_mode' ) as $key ) {
			if ( array_key_exists( $key, $raw ) ) {
				return $this->normalize_bool_flag( $raw[ $key ] );
			}
		}
		return null;
	}

	/**
	 * Safely inspect WP Night Mode settings (frontend-only by default).
	 *
	 * @return bool|null
	 */
	private function is_wp_night_mode_backend_enabled(): ?bool {
		foreach ( array( 'wp_night_mode_options', 'wp_night_mode_settings' ) as $opt_name ) {
			$raw = get_option( $opt_name, null );
			if ( ! is_array( $raw ) ) {
				continue;
			}
			foreach ( array( 'enable_admin', 'admin_dark_mode', 'enable_backend', 'backend_dark_mode' ) as $key ) {
				if ( array_key_exists( $key, $raw ) ) {
					return $this->normalize_bool_flag( $raw[ $key ] );
				}
			}
		}
		return false;
	}

	/**
	 * Safely inspect Night Eye settings (frontend-only unless admin is explicitly enabled).
	 *
	 * @return bool|null
	 */
	private function is_night_eye_backend_enabled(): ?bool {
		foreach ( array( 'night_eye_settings', 'night_eye_options' ) as $opt_name ) {
			$raw = get_option( $opt_name, null );
			if ( ! is_array( $raw ) ) {
				continue;
			}
			foreach ( array( 'enable_admin', 'admin_dark_mode', 'enable_backend' ) as $key ) {
				if ( array_key_exists( $key, $raw ) ) {
					return $this->normalize_bool_flag( $raw[ $key ] );
				}
			}
		}
		return false;
	}

	/**
	 * Inspect dedicated wp-admin dark mode plugin user meta / state.
	 *
	 * @return bool|null
	 */
	private function is_dashboard_darkmode_enabled(): ?bool {
		if ( ! is_user_logged_in() ) {
			return null;
		}
		$meta = get_user_meta( get_current_user_id(), 'dark_mode', true );
		if ( '' !== $meta && false !== $meta ) {
			return $this->normalize_bool_flag( $meta );
		}
		return true;
	}

	/**
	 * Resolve backend dark mode status for known plugins when readable.
	 */
	private function resolve_backend_status( string $slug ): ?bool {
		return match ( $slug ) {
			'wp-dark-mode'          => $this->is_wp_dark_mode_backend_enabled(),
			'dracula-dark-mode'     => $this->is_dracula_backend_enabled(),
			'darklup'               => $this->is_darklup_backend_enabled(),
			'darkmysite'            => $this->is_darkmysite_backend_enabled(),
			'dusky-dark-mode'       => $this->is_dusky_backend_enabled(),
			'wp-night-mode'         => $this->is_wp_night_mode_backend_enabled(),
			'night-eye'             => $this->is_night_eye_backend_enabled(),
			'wp-dashboard-darkmode' => $this->is_dashboard_darkmode_enabled(),
			default                 => null,
		};
	}

	/**
	 * Retrieve all active plugin basenames (single site + multisite network active).
	 *
	 * @return array<int, string>
	 */
	private function get_active_plugin_files(): array {
		$active = get_option( 'active_plugins', array() );
		$files  = is_array( $active ) ? $active : array();

		if ( is_multisite() ) {
			$network = get_site_option( 'active_sitewide_plugins', array() );
			if ( is_array( $network ) ) {
				$files = array_merge( $files, array_keys( $network ) );
			}
		}

		$files = array_filter(
			$files,
			static fn( mixed $item ): bool => is_string( $item ) && '' !== $item && MAN_PLUGIN_BASENAME !== $item
		);

		return array_values( array_unique( $files ) );
	}

	/**
	 * Load plugin header metadata map when running inside wp-admin.
	 *
	 * @return array<string, array<string, mixed>>
	 */
	private function get_installed_plugins_map(): array {
		if ( ! is_admin() ) {
			return array();
		}
		if ( ! function_exists( 'get_plugins' ) ) {
			$plugin_inc = ABSPATH . 'wp-admin/includes/plugin.php';
			if ( is_readable( $plugin_inc ) ) {
				require_once $plugin_inc;
			}
		}
		if ( ! function_exists( 'get_plugins' ) ) {
			return array();
		}
		$plugins = get_plugins();
		return is_array( $plugins ) ? $plugins : array();
	}

	/**
	 * Detect active dark mode plugins that ACTUALLY have backend/wp-admin dark mode enabled.
	 * Frontend-only plugins (backend_active === false or unconfirmed null) are excluded here
	 * so administrators are never warned for frontend-only dark mode; if an unknown plugin
	 * actually activates dark mode in wp-admin at runtime, JS handles that notice instead.
	 *
	 * @return array<int, array{slug: string, name: string, file: string, version: string, backend_active: bool|null, backend_note: string, source: string}>
	 */
	public function get_conflicting_plugins(): array {
		if ( null !== $this->conflicts_cache ) {
			return $this->conflicts_cache;
		}

		$detected     = array();
		$active_files = $this->get_active_plugin_files();
		$plugins_map  = $this->get_installed_plugins_map();
		$seen_slugs   = array();

		// 1. Check active plugin files against known signatures.
		foreach ( $active_files as $file ) {
			$lower_file = strtolower( $file );
			$dir_slug   = str_contains( $lower_file, '/' ) ? dirname( $lower_file ) : basename( $lower_file, '.php' );
			$header     = $plugins_map[ $file ] ?? array();
			$name       = is_array( $header ) && ! empty( $header['Name'] ) ? trim( (string) $header['Name'] ) : '';
			$version    = is_array( $header ) && ! empty( $header['Version'] ) ? trim( (string) $header['Version'] ) : '';

			$matched_known = null;
			foreach ( self::KNOWN_PLUGINS as $canonical_slug => $meta ) {
				if ( in_array( $dir_slug, $meta['slug_matches'], true ) ) {
					$matched_known = $canonical_slug;
					break;
				}
			}

			if ( null !== $matched_known ) {
				$seen_slugs[ $matched_known ] = true;
				$backend_active               = $this->resolve_backend_status( $matched_known );
				// Only warn when backend/admin dark mode is confirmed active.
				if ( true !== $backend_active ) {
					continue;
				}
				$meta       = self::KNOWN_PLUGINS[ $matched_known ];
				$detected[] = array(
					'slug'           => $matched_known,
					'name'           => '' !== $name ? $name : $meta['name'],
					'file'           => $file,
					'version'        => $version,
					'backend_active' => true,
					'backend_note'   => $this->format_backend_note( true ),
					'source'         => 'known',
				);
			}
		}

		// 2. Check runtime constants/classes/functions in case a known plugin runs as mu-plugin or renamed folder.
		foreach ( self::KNOWN_PLUGINS as $canonical_slug => $meta ) {
			if ( isset( $seen_slugs[ $canonical_slug ] ) ) {
				continue;
			}

			$found = false;
			foreach ( $meta['constants'] as $const ) {
				if ( defined( $const ) ) {
					$found = true;
					break;
				}
			}
			if ( ! $found ) {
				foreach ( $meta['classes'] as $cls ) {
					if ( class_exists( $cls ) ) {
						$found = true;
						break;
					}
				}
			}
			if ( ! $found ) {
				foreach ( $meta['functions'] as $fn ) {
					if ( function_exists( $fn ) ) {
						$found = true;
						break;
					}
				}
			}

			if ( $found ) {
				$seen_slugs[ $canonical_slug ] = true;
				$backend_active               = $this->resolve_backend_status( $canonical_slug );
				if ( true !== $backend_active ) {
					continue;
				}
				$detected[] = array(
					'slug'           => $canonical_slug,
					'name'           => $meta['name'],
					'file'           => '',
					'version'        => '',
					'backend_active' => true,
					'backend_note'   => $this->format_backend_note( true ),
					'source'         => 'known',
				);
			}
		}

		$this->conflicts_cache = $detected;
		return $detected;
	}

	private function format_backend_note( ?bool $backend_active ): string {
		if ( true === $backend_active ) {
			return I18n::t( 'Admin dark mode appears enabled' );
		}
		if ( false === $backend_active ) {
			return I18n::t( 'Admin dark mode appears disabled in settings' );
		}
		return I18n::t( 'Check its admin/backend dark mode option' );
	}

	/**
	 * Stable signature of currently detected conflicts so dismissing a banner
	 * only hides it until the active dark mode plugin set changes.
	 */
	public function get_conflict_signature(): string {
		$conflicts = $this->get_conflicting_plugins();
		if ( empty( $conflicts ) ) {
			return '';
		}
		$parts = array();
		foreach ( $conflicts as $item ) {
			$state   = null === $item['backend_active'] ? 'u' : ( $item['backend_active'] ? '1' : '0' );
			$parts[] = $item['slug'] . ':' . $item['file'] . ':' . $state;
		}
		sort( $parts );
		return substr( md5( implode( '|', $parts ) ), 0, 16 );
	}

	/**
	 * Prevent WP Dark Mode from inverting accent buttons, custom brand logos, and conflict banners.
	 *
	 * @param array<int, string>|mixed $elements Existing excluded selectors.
	 * @return array<int, string>
	 */
	public function filter_excluded_elements( mixed $elements ): array {
		$list = is_array( $elements ) ? $elements : array();
		$opts = $this->settings->get_all();

		$protected = array(
			'.man-custom-logo-node',
			'.man-custom-logo-img',
			'.man-conflict-notice',
			'.man-conflict-box',
			'.man-dismissed-notices-box',
			'.man-runtime-conflict-notice',
			'.man-adminbar-toggle',
			'.man-adminbar-scroll-btn',
			'.man-adminbar-fade',
			'.man-adminbar-progress',
			'.vigilante-totp-qr-container',
			'.vigilante-totp-setup-qr',
		);

		if ( $opts['preserve_accent_contrast'] ) {
			$protected = array_merge(
				$protected,
				array(
					'.wp-dark-mode-ignore',
					'.man-preserve-color',
					'#adminmenu li.current > a.menu-top',
					'#adminmenu li.wp-has-current-submenu > a.wp-has-current-submenu',
					'#adminmenu .awaiting-mod',
					'#adminmenu .update-plugins',
					'.man-swatch-preview',
					'.man-preset-swatches',
					'.man-preset-swatch-split',
					'.man-preset-accent-dot',
					'.man-loader-overlay',
					'.man-loader-topbar',
				)
			);
		}

		$protected = (array) apply_filters( 'man_wpdm_protected_selectors', $protected );

		return array_values( array_unique( array_merge( $list, $protected ) ) );
	}

	/**
	 * Bridge metadata consumed by early-theme.js and admin-modern.js.
	 *
	 * @return array<string, mixed>
	 */
	public function get_bridge_config(): array {
		$conflicts = array();
		if ( is_admin() && current_user_can( 'manage_options' ) ) {
			foreach ( $this->get_conflicting_plugins() as $item ) {
				$conflicts[] = array(
					'slug'          => $item['slug'],
					'name'          => $item['name'],
					'version'       => $item['version'],
					'backendActive' => $item['backend_active'],
				);
			}
		}

		$config = array(
			'pluginDetected'       => $this->is_active_plugin(),
			'backendActive'        => $this->is_wp_dark_mode_backend_enabled(),
			'wpdmCleanupPending'   => $this->is_wpdm_cleanup_pending(),
			'wpdmAdminCookieSet'   => $this->has_active_wpdm_admin_cookie(),
			'syncEnabled'          => (bool) $this->settings->get_all()['wp_dark_mode_sync'],
			'attributes'           => array( 'data-wp-dark-mode-active', 'data-wp-dark-mode', 'data-wp-dark-mode-admin-active' ),
			'adminAttributes'      => array( 'data-wp-dark-mode-admin-active' ),
			'classes'              => array( 'wp-dark-mode-active', 'wp-dark-mode-active-admin', 'wp-dark-mode-admin-active', 'wp-dark-mode-on', 'wp-dark-mode-dark' ),
			'adminClasses'         => array( 'wp-dark-mode-active-admin', 'wp-dark-mode-admin-active' ),
			'storageKeys'          => array( 'wp_dark_mode_active', 'wp_dark_mode_admin_active', 'wp_dark_mode_backend_active', 'wp-dark-mode-active', 'wpdm_mode', 'wpdm_admin_mode', 'wpDarkMode' ),
			'adminStorageKeys'     => array( 'wp_dark_mode_admin_active', 'wp_dark_mode_backend_active', 'wpdm_admin_mode' ),
			'cookies'              => array( 'wp_dark_mode_active', 'wp_dark_mode_admin_active', 'wpdm_mode', 'wpdm_admin_mode' ),
			'adminCookies'         => array( 'wp_dark_mode_admin_active', 'wp_dark_mode_backend_active', 'wp_dark_mode_admin', 'wpdm_admin_mode' ),
			'events'               => array( 'wp_dark_mode', 'wpDarkModeToggled', 'wp_dark_mode_enabled', 'wp_dark_mode_disabled' ),
			'conflicts'            => $conflicts,
			'conflictSignature'    => is_admin() && current_user_can( 'manage_options' ) ? $this->get_conflict_signature() : '',
		);

		return (array) apply_filters( 'man_wp_dark_mode_bridge_config', $config );
	}
}
