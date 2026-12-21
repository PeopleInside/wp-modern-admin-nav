<?php
/**
 * Authenticated REST endpoint for persisting per-user theme preference.
 * Saves both user_meta and HTTP cookie so subsequent page loads render correctly server-side.
 *
 * @package ModernAdminNav
 */

declare(strict_types=1);

namespace ModernAdminNav;

use WP_Error;
use WP_REST_Request;
use WP_REST_Response;
use WP_REST_Server;

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

final class Rest_Controller {

	public const NAMESPACE = 'modern-admin-nav/v1';

	public function __construct( private readonly Settings $settings ) {}

	public function register_hooks(): void {
		add_action( 'rest_api_init', array( $this, 'register_routes' ) );
	}

	public function register_routes(): void {
		register_rest_route(
			self::NAMESPACE,
			'/preference',
			array(
				'methods'             => WP_REST_Server::CREATABLE,
				'callback'            => array( $this, 'update_preference' ),
				'permission_callback' => static fn (): bool => is_user_logged_in() && current_user_can( 'read' ),
				'args'                => array(
					'theme' => array(
						'required'          => true,
						'type'              => 'string',
						'enum'              => array( 'light', 'dark', 'system' ),
						'sanitize_callback' => 'sanitize_key',
					),
				),
			)
		);
	}

	public function update_preference( WP_REST_Request $request ): WP_REST_Response|WP_Error {
		$user_id = get_current_user_id();
		$theme   = (string) $request->get_param( 'theme' );

		if ( ! $this->settings->set_user_theme( $user_id, $theme ) ) {
			return new WP_Error(
				'man_invalid_theme',
				__( 'Unable to save theme preference.', 'modern-admin-nav' ),
				array( 'status' => 400 )
			);
		}

		return new WP_REST_Response(
			array(
				'saved' => true,
				'theme' => $theme,
			),
			200
		);
	}
}
