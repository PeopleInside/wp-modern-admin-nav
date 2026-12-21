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
		// WP Dark Mode v3 / v4 / v5 structured array or JSON options.
		$candidate_options = array(
			'wp_dark_mode_general',
			'wp_dark_mode_settings',
			'wp_dark_mode_admin_settings',
			'wp_dark_mode_options',
			'wp_dark_mode_advanced',
			'wp_dark_mode_admin',
			'wp_dark_mode_general_settings',
		);

		$candidate_keys = array(
			'enable_backend',
			'admin_enabled_dark_mode',
			'admin_enabled',
			'enable_admin',
			'enable_admin_dark_mode',
			'backend_dark_mode',
			'backend_darkmode',
			'is_admin_dark_mode',
			'admin_dark_mode',
			'admin_darkmode',
		);

		foreach ( $candidate_options as $opt_name ) {
			$raw = get_option( $opt_name, null );
			if ( null === $raw || false === $raw ) {
				continue;
			}
			$data = is_array( $raw ) ? $raw : ( is_string( $raw ) ? json_decode( $raw, true ) : null );
			if ( ! is_array( $data ) ) {
				continue;
			}

			foreach ( $candidate_keys as $key ) {
				if ( array_key_exists( $key, $data ) ) {
					$flag = $this->normalize_bool_flag( $data[ $key ] );
					if ( null !== $flag ) {
						return $flag;
					}
				}
			}
		}

		// Legacy and v5 standalone boolean options.
		$single_options = array(
			'wp_dark_mode_admin_enabled',
			'wp_dark_mode_enable_backend',
			'wp_dark_mode_backend_enabled',
			'wp_dark_mode_enabled_admin',
			'wp_dark_mode_admin_dark_mode',
			'wp_dark_mode_admin_enabled_dark_mode',
			'wp_dark_mode_enable_admin',
			'wp_dark_mode_admin',
		);

		foreach ( $single_options as $single_opt ) {
			$raw = get_option( $single_opt, null );
			if ( null === $raw || false === $raw ) {
				continue;
			}
			$flag = $this->normalize_bool_flag( $raw );
			if ( null !== $flag ) {
				return $flag;
			}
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
		foreach ( array( 'darkmysite_options', 'darkmysite_settings' ) as $opt_name ) {
			$raw = get_option( $opt_name, null );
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
		$single = get_option( 'darkmysite_enable_backend', null );
		if ( null !== $single && false !== $single ) {
			return $this->normalize_bool_flag( $single );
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
			'.man-runtime-conflict-notice',
			'.man-adminbar-toggle',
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
			'pluginDetected'    => $this->is_active_plugin(),
			'backendActive'     => $this->is_wp_dark_mode_backend_enabled(),
			'syncEnabled'       => (bool) $this->settings->get_all()['wp_dark_mode_sync'],
			'attributes'        => array( 'data-wp-dark-mode-active', 'data-wp-dark-mode', 'data-wp-dark-mode-admin-active' ),
			'classes'           => array( 'wp-dark-mode-active', 'wp-dark-mode-active-admin', 'wp-dark-mode-admin-active', 'wp-dark-mode-on', 'wp-dark-mode-dark' ),
			'storageKeys'       => array( 'wp_dark_mode_active', 'wp_dark_mode_admin_active', 'wp_dark_mode_backend_active', 'wp-dark-mode-active', 'wpdm_mode', 'wpdm_admin_mode', 'wpDarkMode' ),
			'cookies'           => array( 'wp_dark_mode_active', 'wp_dark_mode_admin_active', 'wpdm_mode', 'wpdm_admin_mode' ),
			'events'            => array( 'wp_dark_mode', 'wpDarkModeToggled', 'wp_dark_mode_enabled', 'wp_dark_mode_disabled' ),
			'conflicts'         => $conflicts,
			'conflictSignature' => is_admin() && current_user_can( 'manage_options' ) ? $this->get_conflict_signature() : '',
		);

		return (array) apply_filters( 'man_wp_dark_mode_bridge_config', $config );
	}
}
