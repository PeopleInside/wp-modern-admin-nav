<?php
/**
 * Plugin updates from GitHub Releases through the native WordPress updater.
 * Downloading and installing is left entirely to WordPress.
 *
 * @package ModernAdminNav
 */

declare(strict_types=1);

namespace ModernAdminNav;

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

final class Updater {

	// ✅ CORRETTO: Il nome reale del repository su GitHub
	private const REPO      = 'PeopleInside/wp-modern-admin-nav';
	private const URL       = 'https://github.com/' . self::REPO;
	
	// Lo slug rimane 'modern-admin-nav' perché corrisponde al nome della cartella del plugin
	private const SLUG      = 'modern-admin-nav';
	private const CACHE_KEY = 'man_github_release';

	public function register_hooks(): void {
		// Native hook matching the "Update URI" plugin header.
		add_filter( 'update_plugins_github.com', array( $this, 'check_update' ), 10, 3 );
		add_filter( 'plugins_api', array( $this, 'plugin_info' ), 20, 3 );
		add_filter( 'upgrader_source_selection', array( $this, 'fix_source_dir' ), 10, 4 );
		add_action( 'upgrader_process_complete', array( $this, 'clear_cache' ) );
		add_action( 'load-update-core.php', array( $this, 'maybe_force_check' ) );
	}

	public function check_update( mixed $update, mixed $plugin_data, mixed $plugin_file ): mixed {
		if ( MAN_PLUGIN_BASENAME !== $plugin_file ) {
			return $update;
		}
		$release = $this->get_release();
		if ( null === $release ) {
			return $update;
		}
		return array(
			'id'           => self::URL,
			'slug'         => self::SLUG,
			'version'      => $release['version'],
			'url'          => self::URL . '/releases',
			'package'      => $release['package'],
			'requires_php' => '8.3',
		);
	}

	public function plugin_info( mixed $result, mixed $action, mixed $args ): mixed {
		if ( 'plugin_information' !== $action || self::SLUG !== ( $args->slug ?? '' ) ) {
			return $result;
		}
		$release = $this->get_release();
		if ( null === $release ) {
			return $result;
		}
		return (object) array(
			'name'          => 'Modern Admin Nav',
			'slug'          => self::SLUG,
			'version'       => $release['version'],
			'author'        => '<a href="' . esc_url( self::URL ) . '">PeopleInside</a>',
			'homepage'      => self::URL,
			'requires_php'  => '8.3',
			'download_link' => $release['package'],
			'sections'      => array( 'changelog' => wp_kses_post( wpautop( $release['notes'] ) ) ),
		);
	}

	/**
	 * Fetches the latest release from GitHub.
	 * Falls back to the native GitHub zipball if no specific release asset is attached.
	 *
	 * @return array{version: string, package: string, notes: string}|null
	 */
	private function get_release(): ?array {
		$cached = get_site_transient( self::CACHE_KEY );
		if ( is_array( $cached ) ) {
			return isset( $cached['version'] ) ? $cached : null;
		}

		$release  = null;
		$response = wp_safe_remote_get(
			'https://api.github.com/repos/' . self::REPO . '/releases/latest',
			array(
				'timeout' => 8,
				'headers' => array(
					'Accept'     => 'application/vnd.github+json',
					'User-Agent' => 'ModernAdminNav/' . MAN_VERSION,
				),
			)
		);

		if ( ! is_wp_error( $response ) && 200 === wp_remote_retrieve_response_code( $response ) ) {
			$body    = json_decode( wp_remote_retrieve_body( $response ), true );
			$tag     = is_array( $body ) ? (string) ( $body['tag_name'] ?? '' ) : '';
			$version = (string) preg_replace( '/^v/i', '', $tag );

			if ( preg_match( '/^\d+(\.\d+){1,3}$/', $version ) ) {
				$name     = self::SLUG . '-' . $version . '.zip';
				$expected = self::URL . '/releases/download/' . $tag . '/' . $name;
				
				// 1. Prova a trovare l'asset caricato manualmente
				foreach ( (array) ( $body['assets'] ?? array() ) as $asset ) {
					if ( is_array( $asset ) && ( $asset['browser_download_url'] ?? '' ) === $expected ) {
						$release = array(
							'version' => $version,
							'package' => $expected,
							'notes'   => (string) ( $body['body'] ?? '' ),
						);
						break;
					}
				}

				// ✅ 2. FALLBACK: se non c'è l'asset specifico, usa lo zipball nativo del tag di GitHub
				if ( null === $release && ! empty( $body['zipball_url'] ) ) {
					$release = array(
						'version' => $version,
						'package' => esc_url_raw( (string) $body['zipball_url'] ),
						'notes'   => (string) ( $body['body'] ?? '' ),
					);
				}
			}
		}

		// Failures are cached briefly to respect GitHub's rate limit.
		set_site_transient( self::CACHE_KEY, $release ?? array(), $release ? 6 * HOUR_IN_SECONDS : 15 * MINUTE_IN_SECONDS );
		return $release;
	}

	/** Keep the installed folder name, otherwise WordPress would deactivate the plugin. */
	public function fix_source_dir( mixed $source, mixed $remote_source, mixed $upgrader, mixed $hook_extra = array() ): mixed {
		global $wp_filesystem;
		if ( ! is_string( $source ) || MAN_PLUGIN_BASENAME !== ( $hook_extra['plugin'] ?? '' ) || ! $wp_filesystem ) {
			return $source;
		}
		$target = trailingslashit( (string) $remote_source ) . dirname( MAN_PLUGIN_BASENAME ) . '/';
		if ( trailingslashit( $source ) === $target ) {
			return $source;
		}
		if ( ! $wp_filesystem->move( untrailingslashit( $source ), untrailingslashit( $target ) ) ) {
			return new \WP_Error( 'man_rename_failed', __( 'Unable to prepare the update folder.', 'modern-admin-nav' ) );
		}
		return $target;
	}

	public function clear_cache(): void {
		delete_site_transient( self::CACHE_KEY );
	}

	/** "Check again" on Dashboard > Updates bypasses the cache. */
	public function maybe_force_check(): void {
		// phpcs:ignore WordPress.Security.NonceVerification.Recommended
		if ( isset( $_GET['force-check'] ) && current_user_can( 'update_plugins' ) ) {
			$this->clear_cache();
		}
	}
}
