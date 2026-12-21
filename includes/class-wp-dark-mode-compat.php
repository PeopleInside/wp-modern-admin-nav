<?php
/**
 * Compatibility bridge for the WP Dark Mode plugin (WPPOOL) and similar admin theme switchers.
 *
 * @package ModernAdminNav
 */

declare(strict_types=1);

namespace ModernAdminNav;

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

final class Wp_Dark_Mode_Compat {

	public function __construct( private readonly Settings $settings ) {}

	public function register_hooks(): void {
		add_filter( 'wp_dark_mode_excluded_elements', array( $this, 'filter_excluded_elements' ) );
	}

	public function is_active_plugin(): bool {
		return defined( 'WP_DARK_MODE_VERSION' )
			|| defined( 'WPDM_VERSION' )
			|| class_exists( 'WP_Dark_Mode' )
			|| function_exists( 'wp_dark_mode' );
	}

	/**
	 * Prevent WP Dark Mode from inverting accent buttons and custom brand logos.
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
		$config = array(
			'pluginDetected' => $this->is_active_plugin(),
			'syncEnabled'    => (bool) $this->settings->get_all()['wp_dark_mode_sync'],
			'attributes'     => array( 'data-wp-dark-mode-active' ),
			'classes'        => array( 'wp-dark-mode-active' ),
			'storageKeys'    => array( 'wp_dark_mode_active', 'wpdm_mode' ),
			'events'         => array( 'wp_dark_mode' ),
		);

		return (array) apply_filters( 'man_wp_dark_mode_bridge_config', $config );
	}
}
