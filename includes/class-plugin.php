<?php
/**
 * Main plugin orchestrator.
 *
 * @package ModernAdminNav
 */

declare(strict_types=1);

namespace ModernAdminNav;

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

final class Plugin {

	private static ?self $instance = null;

	public readonly Settings $settings;
	public readonly Wp_Dark_Mode_Compat $wp_dark_mode;
	public readonly Assets $assets;
	public readonly Admin_Page $admin_page;
	public readonly Rest_Controller $rest;

	private function __construct() {
		$this->settings     = new Settings();
		$this->wp_dark_mode = new Wp_Dark_Mode_Compat( $this->settings );
		$this->assets       = new Assets( $this->settings, $this->wp_dark_mode );
		$this->admin_page   = new Admin_Page( $this->settings, $this->wp_dark_mode );
		$this->rest         = new Rest_Controller( $this->settings );
	}

	public static function instance(): self {
		if ( null === self::$instance ) {
			self::$instance = new self();
		}
		return self::$instance;
	}

	public function init(): void {
		// Outside is_admin(): auto-updates run in WP-Cron and WP-CLI.
		( new Updater() )->register_hooks();
		$this->rest->register_hooks();
		$this->wp_dark_mode->register_hooks();

		if ( is_admin() ) {
			$this->maybe_migrate_expand_active_submenu();
			$this->maybe_migrate_v163_defaults();
			$this->maybe_migrate_v165_defaults();
			$this->maybe_migrate_v166_defaults();
			$this->settings->register_hooks();
			$this->assets->register_hooks();
			$this->admin_page->register_hooks();
			add_filter( 'language_attributes', array( $this, 'filter_admin_html_attributes' ), 20, 1 );
			add_filter( 'admin_body_class', array( $this, 'filter_admin_body_class' ) );
			add_filter( 'update_footer', array( $this, 'filter_admin_footer_info' ), 20 );
			add_filter(
				'plugin_action_links_' . MAN_PLUGIN_BASENAME,
				array( $this, 'add_settings_action_link' )
			);
		}
	}

	/**
	 * One-time v1.6.1 migration: enable keeping the active parent menu expanded
	 * on sites upgrading from <= 1.6.0 while respecting any later manual opt-out.
	 */
	private function maybe_migrate_expand_active_submenu(): void {
		if ( get_option( 'man_v161_expand_active_migrated', false ) ) {
			return;
		}
		$stored = get_option( Settings::OPTION_KEY, null );
		if ( is_array( $stored ) ) {
			$merged                          = array_merge( Settings::get_defaults(), $stored );
			$merged['expand_active_submenu'] = true;
			update_option( Settings::OPTION_KEY, $this->settings->sanitize( $merged ), false );
		}
		update_option( 'man_v161_expand_active_migrated', 1, false );
	}

	/**
	 * One-time v1.6.3 migration: ensure sites upgrading from <= 1.6.2 have the
	 * "View site" link next to the custom logo and smart dark color correction
	 * enabled by default (fixing sites affected by missing-key sanitization),
	 * and move the unmodified old default close delay (180s) to 120s (2 min).
	 */
	private function maybe_migrate_v163_defaults(): void {
		if ( get_option( 'man_v163_defaults_migrated', false ) ) {
			return;
		}
		$stored = get_option( Settings::OPTION_KEY, null );
		if ( is_array( $stored ) ) {
			$merged                               = array_merge( Settings::get_defaults(), $stored );
			$merged['custom_logo_show_view_site'] = true;
			$merged['smart_dark_color_fix']       = true;
			if ( empty( $merged['custom_logo_view_site_target'] ) ) {
				$merged['custom_logo_view_site_target'] = 'same';
			}
			if ( isset( $stored['loader_close_delay'] ) && 180 === (int) $stored['loader_close_delay'] ) {
				$merged['loader_close_delay'] = 120;
			}
			update_option( Settings::OPTION_KEY, $this->settings->sanitize( $merged ), false );
		}
		update_option( 'man_v163_defaults_migrated', 1, false );
	}

	/**
	 * One-time v1.6.5 migration: enable "View site" by default and initialize
	 * its new position ('left') and display mode ('both') on upgrading sites.
	 */
	private function maybe_migrate_v165_defaults(): void {
		if ( get_option( 'man_v165_defaults_migrated', false ) ) {
			return;
		}
		$stored = get_option( Settings::OPTION_KEY, null );
		if ( is_array( $stored ) ) {
			$merged                                   = array_merge( Settings::get_defaults(), $stored );
			$merged['custom_logo_show_view_site']     = true;
			$merged['custom_logo_view_site_position'] = ! empty( $stored['custom_logo_view_site_position'] ) ? (string) $stored['custom_logo_view_site_position'] : 'left';
			$merged['custom_logo_view_site_display']  = ! empty( $stored['custom_logo_view_site_display'] ) ? (string) $stored['custom_logo_view_site_display'] : 'both';
			update_option( Settings::OPTION_KEY, $this->settings->sanitize( $merged ), false );
		}
		update_option( 'man_v165_defaults_migrated', 1, false );
	}

	/**
	 * One-time v1.6.6 migration: set "View site" default position to the logo
	 * hover submenu ('logo_submenu') on upgrading sites that were still using
	 * the previous default ('left') or had no position stored.
	 */
	private function maybe_migrate_v166_defaults(): void {
		if ( get_option( 'man_v166_view_site_submenu_migrated', false ) ) {
			return;
		}
		$stored = get_option( Settings::OPTION_KEY, null );
		if ( is_array( $stored ) ) {
			$merged = array_merge( Settings::get_defaults(), $stored );
			$cur    = isset( $stored['custom_logo_view_site_position'] ) ? (string) $stored['custom_logo_view_site_position'] : '';
			if ( '' === $cur || 'left' === $cur ) {
				$merged['custom_logo_view_site_position'] = 'logo_submenu';
			}
			$merged['custom_logo_view_site_display'] = ! empty( $stored['custom_logo_view_site_display'] ) ? (string) $stored['custom_logo_view_site_display'] : 'both';
			update_option( Settings::OPTION_KEY, $this->settings->sanitize( $merged ), false );
		}
		update_option( 'man_v166_view_site_submenu_migrated', 1, false );
	}

	/**
	 * Show useful runtime diagnostics in the admin footer (admins only, toggleable in settings).
	 */
	public function filter_admin_footer_info( mixed $content ): mixed {
		$opts = $this->settings->get_all();
		if ( empty( $opts['show_footer_info'] ) || ! current_user_can( 'manage_options' ) ) {
			return $content;
		}

		global $wpdb;

		$php_ver    = PHP_VERSION;
		$wp_ver     = (string) get_bloginfo( 'version' );
		$mem_used   = size_format( memory_get_usage( true ) );
		$mem_limit  = (string) ini_get( 'memory_limit' );
		$wp_mem     = defined( 'WP_MEMORY_LIMIT' ) ? (string) WP_MEMORY_LIMIT : $mem_limit;
		$db_label   = $this->resolve_database_version_label();
		$srv_ips     = $this->resolve_server_ips();
		$server_ipv4 = $srv_ips['ipv4'];
		$server_ipv6 = $srv_ips['ipv6'];
		$raw_cli_ip = isset( $_SERVER['REMOTE_ADDR'] ) ? sanitize_text_field( wp_unslash( $_SERVER['REMOTE_ADDR'] ) ) : '';
		$client_ip  = filter_var( $raw_cli_ip, FILTER_VALIDATE_IP ) ? $raw_cli_ip : '';
		$debug_on   = defined( 'WP_DEBUG' ) && WP_DEBUG;
		$cache_on   = function_exists( 'wp_using_ext_object_cache' ) && wp_using_ext_object_cache();

		$parts = array(
			sprintf( 'WP %s', esc_html( $wp_ver ) ),
			sprintf( 'PHP %s', esc_html( $php_ver ) ),
			sprintf( '%s %s / %s', esc_html( I18n::t( 'Mem' ) ), esc_html( (string) $mem_used ), esc_html( $mem_limit ) ),
			sprintf( 'WP Memory %s', esc_html( $wp_mem ) ),
		);

		if ( '' !== $db_label ) {
			$parts[] = esc_html( $db_label );
		}
		if ( '' !== $server_ipv4 ) {
			$ip_html = sprintf( '%s %s', esc_html( I18n::t( 'Server IP' ) ), esc_html( $server_ipv4 ) );
			if ( '' !== $server_ipv6 ) {
				$ip_html .= sprintf(
					' <button type="button" class="man-footer-badge man-ipv6-badge" data-ipv6="%s" data-ipv6-label="%s" aria-expanded="false" aria-haspopup="dialog">IPv6</button>',
					esc_attr( $server_ipv6 ),
					esc_attr( 'IPv6: ' . $server_ipv6 )
				);
			}
			$parts[] = $ip_html;
		} elseif ( '' !== $server_ipv6 ) {
			$parts[] = sprintf(
				'%s %s <button type="button" class="man-footer-badge man-ipv6-badge" data-ipv6="%s" data-ipv6-label="%s" aria-expanded="false" aria-haspopup="dialog">%s</button>',
				esc_html( I18n::t( 'Server IP' ) ),
				esc_html( $server_ipv6 ),
				esc_attr( $server_ipv6 ),
				esc_attr( I18n::t( 'IPv6 address active (no IPv4 detected)' ) ),
				esc_html( I18n::t( 'IPv6 only' ) )
			);
		}
		if ( '' !== $client_ip ) {
			$parts[] = sprintf( 'IP %s', esc_html( $client_ip ) );
		}
		if ( $cache_on ) {
			$parts[] = esc_html( I18n::t( 'Object Cache' ) );
		}
		if ( $debug_on ) {
			$parts[] = 'WP_DEBUG';
		}

		return '<span class="man-footer-info">' . implode( ' <span class="man-footer-sep" aria-hidden="true">·</span> ', $parts ) . '</span>';
	}

	/**
	 * Detect the database engine name and version (e.g. "MariaDB 10.11.6", "MySQL 8.0.36", or "SQLite 3.45.0").
	 */
	private function resolve_database_version_label(): string {
		global $wpdb;
		if ( ! is_object( $wpdb ) ) {
			return '';
		}

		$server_info = '';
		if ( method_exists( $wpdb, 'db_server_info' ) ) {
			$server_info = trim( (string) $wpdb->db_server_info() );
		}
		$db_ver = method_exists( $wpdb, 'db_version' ) ? trim( (string) $wpdb->db_version() ) : '';

		$raw = '' !== $server_info ? $server_info : $db_ver;
		if ( '' === $raw ) {
			return '';
		}

		$lower = strtolower( $raw );
		if ( str_contains( $lower, 'mariadb' ) ) {
			$engine = 'MariaDB';
			$ver    = preg_match( '/(\d+\.\d+(?:\.\d+)?)-mariadb/i', $raw, $m )
				? $m[1]
				: ( '' !== $db_ver ? $db_ver : $raw );
			return $engine . ' ' . $ver;
		}
		if ( str_contains( $lower, 'sqlite' ) || defined( 'SQLITE_DB_DROPIN_VERSION' ) ) {
			$ver = preg_match( '/(\d+\.\d+(?:\.\d+)?)/', $raw, $m ) ? $m[1] : $db_ver;
			return '' !== $ver ? 'SQLite ' . $ver : 'SQLite';
		}
		if ( str_contains( $lower, 'percona' ) ) {
			$ver = '' !== $db_ver ? $db_ver : ( preg_match( '/(\d+\.\d+(?:\.\d+)?)/', $raw, $m ) ? $m[1] : '' );
			return '' !== $ver ? 'Percona ' . $ver : 'Percona';
		}

		$clean_ver = '' !== $db_ver ? $db_ver : ( preg_match( '/(\d+\.\d+(?:\.\d+)?)/', $raw, $m ) ? $m[1] : $raw );
		return 'MySQL ' . $clean_ver;
	}

	/**
	 * Resolve server IPv4 (priority) and optional IPv6 indicator, cached for 12h in a transient.
	 *
	 * @return array{ipv4: string, ipv6: string}
	 */
	private function resolve_server_ips(): array {
				$host      = strtolower( (string) wp_parse_url( home_url(), PHP_URL_HOST ) );
		$cache_key = 'man_srv_ips_' . substr( md5( $host ), 0, 10 );
		$cached    = get_transient( $cache_key );
		if ( is_array( $cached ) && isset( $cached['ipv4'], $cached['ipv6'] ) ) {
			return array(
				'ipv4' => (string) $cached['ipv4'],
				'ipv6' => (string) $cached['ipv6'],
			);
		}

		$ipv4 = '';
		$ipv6 = '';

		foreach ( array( 'SERVER_ADDR', 'LOCAL_ADDR' ) as $env_key ) {
			$val = isset( $_SERVER[ $env_key ] ) ? sanitize_text_field( wp_unslash( $_SERVER[ $env_key ] ) ) : '';
			if ( '' === $ipv4 && filter_var( $val, FILTER_VALIDATE_IP, FILTER_FLAG_IPV4 ) ) {
				$ipv4 = $val;
			} elseif ( '' === $ipv6 && filter_var( $val, FILTER_VALIDATE_IP, FILTER_FLAG_IPV6 ) ) {
				$ipv6 = $val;
			}
		}

		if ( '' === $ipv4 && function_exists( 'gethostname' ) && function_exists( 'gethostbynamel' ) ) {
			$local_name = gethostname();
			if ( is_string( $local_name ) && '' !== $local_name ) {
				$list = @gethostbynamel( $local_name );
				if ( is_array( $list ) ) {
					foreach ( $list as $cand ) {
						if ( filter_var( $cand, FILTER_VALIDATE_IP, FILTER_FLAG_IPV4 ) ) {
							$ipv4 = $cand;
							break;
						}
					}
				}
			}
		}

		if ( ( '' === $ipv4 || '' === $ipv6 ) && '' !== $host && 'localhost' !== $host && ! filter_var( $host, FILTER_VALIDATE_IP ) && function_exists( 'dns_get_record' ) ) {
			if ( '' === $ipv4 ) {
				$a_recs = @dns_get_record( $host, DNS_A );
				if ( is_array( $a_recs ) && ! empty( $a_recs[0]['ip'] ) && filter_var( $a_recs[0]['ip'], FILTER_VALIDATE_IP, FILTER_FLAG_IPV4 ) ) {
					$ipv4 = (string) $a_recs[0]['ip'];
				}
			}
			if ( '' === $ipv6 ) {
				$aaaa_recs = @dns_get_record( $host, DNS_AAAA );
				if ( is_array( $aaaa_recs ) && ! empty( $aaaa_recs[0]['ipv6'] ) && filter_var( $aaaa_recs[0]['ipv6'], FILTER_VALIDATE_IP, FILTER_FLAG_IPV6 ) ) {
					$ipv6 = (string) $aaaa_recs[0]['ipv6'];
				}
			}
		}

		$result = array(
			'ipv4' => $ipv4,
			'ipv6' => $ipv6,
		);
		set_transient( $cache_key, $result, 12 * HOUR_IN_SECONDS );
		return $result;
	}

	/**
	 * Stamp data-man-theme directly on <html> server-side using cookie + user meta
	 * so navigating between wp-admin screens never flashes or loses dark mode.
	 */
	public function filter_admin_html_attributes( mixed $output ): string {
		$output       = is_string( $output ) ? $output : '';
		$fresh_system = (bool) get_transient( 'man_fresh_system_mode' );
		$mode         = $fresh_system ? 'system' : $this->settings->get_user_theme( get_current_user_id() );
		$resolved     = $fresh_system ? null : $this->settings->get_resolved_server_theme( get_current_user_id() );

		$attrs = sprintf( ' data-man-mode="%s"', esc_attr( $mode ) );
		if ( null !== $resolved ) {
			$attrs .= sprintf(
				' data-man-theme="%s" style="color-scheme:%s;"',
				esc_attr( $resolved ),
				esc_attr( $resolved )
			);
		}

		return trim( $output . $attrs );
	}

	/**
	 * Append scoped state classes to body.wp-admin so CSS avoids global side effects.
	 */
	public function filter_admin_body_class( mixed $classes ): string {
		$classes  = is_string( $classes ) ? $classes : '';
		$opts     = $this->settings->get_all();
		$resolved = $this->settings->get_resolved_server_theme( get_current_user_id() );

		$extra = array(
			'man-enabled',
			'man-density-' . sanitize_html_class( (string) $opts['menu_density'] ),
			'man-scrollbar-' . sanitize_html_class( (string) $opts['scrollbar_style'] ),
		);

		if ( 'dark' === $resolved ) {
			$extra[] = 'man-theme-dark';
		} elseif ( 'light' === $resolved ) {
			$extra[] = 'man-theme-light';
		}

		if ( $this->is_wp_72_or_newer() ) {
			$extra[] = 'man-wp72-svg';
		}

		if ( $this->wp_dark_mode->is_active_plugin() && $opts['wp_dark_mode_sync'] ) {
			$extra[] = 'man-wpdm-linked';
		}

		if ( $opts['enable_sidebar_search'] ) {
			$extra[] = 'man-has-search';
		}

		if ( ! empty( $opts['expand_active_submenu'] ) ) {
			$extra[] = 'man-expand-active-submenu';
		}

		if ( ! empty( $opts['smart_dark_color_fix'] ) ) {
			$extra[] = 'man-smart-dark-colors';
		}

		$has_custom_logo = ! empty( $opts['custom_logo_enabled'] ) && ! empty( $opts['custom_logo_url'] );
		$vs_show         = ! empty( $opts['custom_logo_show_view_site'] );
		$vs_pos          = (string) ( $opts['custom_logo_view_site_position'] ?? 'logo_submenu' );

		if ( $has_custom_logo ) {
			$extra[] = 'man-has-custom-logo';
			if ( 'top-left' === $opts['custom_logo_position'] ) {
				$extra[] = 'man-custom-logo-left';
			}
		} elseif ( $vs_show && 'logo_submenu' === $vs_pos ) {
			$extra[] = 'man-hide-native-view-site';
		}

		return trim( $classes . ' ' . implode( ' ', $extra ) );
	}

	/**
	 * WordPress 7.2 ("Vince") migrated sidebar & admin bar icons to inline SVGs.
	 */
	public function is_wp_72_or_newer(): bool {
		$version = (string) get_bloginfo( 'version' );
		return version_compare( $version, '7.2', '>=' );
	}

	/**
	 * Add a direct Settings link on the Plugins list screen.
	 *
	 * @param array<int, string> $links Existing plugin action links.
	 * @return array<int, string>
	 */
	public function add_settings_action_link( mixed $links ): array {
		$links = is_array( $links ) ? $links : array();
		if ( ! current_user_can( 'manage_options' ) ) {
			return $links;
		}

		$url  = admin_url( 'options-general.php?page=' . Admin_Page::MENU_SLUG );
		$link = sprintf(
			'<a href="%s">%s</a>',
			esc_url( $url ),
			esc_html( I18n::t( 'Settings' ) )
		);

		array_unshift( $links, $link );
		return $links;
	}
}
