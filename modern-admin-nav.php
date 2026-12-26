<?php
/**
 * Plugin Name:       Modern Admin Nav
 * Description:       Modernizes the WordPress 7.2 admin interface with native inline SVG support, persistent zero-FOUC dark mode synced with WP Dark Mode, 3-state System Mode toggle, customizable colors and admin bar logo, modernized buttons, and a compact scrollable left navigation menu.
 * Version:           1.6.5
 * Requires at least: 7.2
 * Tested up to:      7.2
 * Requires PHP:      8.3
 * Author:            PeopleInside
 * Author URI:        https://github.com/PeopleInside/wp-modern-admin-nav
 * Plugin URI:        https://github.com/PeopleInside/wp-modern-admin-nav
 * Update URI:        https://github.com/PeopleInside/wp-modern-admin-nav
 * License:           GPL-2.0-or-later
 * License URI:       https://www.gnu.org/licenses/gpl-2.0.html
 * Text Domain:       modern-admin-nav
 * Domain Path:       /languages
 *
 * @package ModernAdminNav
 */

declare(strict_types=1);

namespace ModernAdminNav;

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

define( 'MAN_VERSION', '1.6.5' );
define( 'MAN_PLUGIN_FILE', __FILE__ );
define( 'MAN_PLUGIN_DIR', plugin_dir_path( __FILE__ ) );
define( 'MAN_PLUGIN_URL', plugin_dir_url( __FILE__ ) );
define( 'MAN_PLUGIN_BASENAME', plugin_basename( __FILE__ ) );

/**
 * Restricted autoloader for the ModernAdminNav namespace.
 * Prevents path traversal by verifying the resolved file stays within includes/.
 */
spl_autoload_register(
	static function ( string $class_name ): void {
		$prefix = 'ModernAdminNav\\';
		if ( ! str_starts_with( $class_name, $prefix ) ) {
			return;
		}

		$relative = substr( $class_name, strlen( $prefix ) );
		$slug     = strtolower( str_replace( array( '\\', '_' ), array( '/', '-' ), $relative ) );
		$segments = explode( '/', $slug );
		$filename = 'class-' . array_pop( $segments ) . '.php';
		$subdir   = $segments ? implode( '/', $segments ) . '/' : '';

		$base_dir = realpath( MAN_PLUGIN_DIR . 'includes' );
		$target   = realpath( MAN_PLUGIN_DIR . 'includes/' . $subdir . $filename );

		if ( $base_dir && $target && str_starts_with( $target, $base_dir . DIRECTORY_SEPARATOR ) && is_readable( $target ) ) {
			require_once $target;
		}
	}
);

/**
 * Initialize default options on activation with autoload disabled so frontend
 * requests never pay the memory cost of admin-only configuration. Also schedules
 * a safe redirect / welcome notice pointing to the plugin settings page.
 */
register_activation_hook(
	__FILE__,
	static function ( bool $network_wide = false ): void {
		if ( false === get_option( Settings::OPTION_KEY, false ) ) {
			add_option( Settings::OPTION_KEY, Settings::get_defaults(), '', false );
			set_transient( 'man_fresh_system_mode', 1, 120 );
		}

		if ( $network_wide || ( defined( 'WP_CLI' ) && WP_CLI ) ) {
			return;
		}

		update_option( 'man_welcome_notice_pending', 1, false );

		// phpcs:ignore WordPress.Security.NonceVerification.Recommended
		if ( ! isset( $_GET['activate-multi'] ) && current_user_can( 'manage_options' ) ) {
			set_transient( 'man_activation_redirect', get_current_user_id(), 60 );
		}
	}
);

add_action(
	'plugins_loaded',
	static function (): void {
		load_plugin_textdomain(
			'modern-admin-nav',
			false,
			dirname( MAN_PLUGIN_BASENAME ) . '/languages'
		);
		Plugin::instance()->init();
	}
);
