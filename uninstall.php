<?php
/**
 * Uninstall routine for Modern Admin Nav.
 * Cleans up plugin options and per-user theme metadata across single and multisite.
 *
 * @package ModernAdminNav
 */

declare(strict_types=1);

if ( ! defined( 'WP_UNINSTALL_PLUGIN' ) ) {
	exit;
}

delete_site_transient( 'man_github_release' );

$man_cleanup_site = static function (): void {
	delete_transient( 'man_activation_redirect' );
	delete_option( 'man_welcome_notice_pending' );
	$man_opts = get_option( 'man_settings', array() );
	if ( is_array( $man_opts ) && ! empty( $man_opts['delete_data_on_uninstall'] ) ) {
		delete_option( 'man_settings' );
		delete_option( 'man_v161_expand_active_migrated' );
		delete_option( 'man_v163_defaults_migrated' );
		delete_option( 'man_v165_defaults_migrated' );
		delete_metadata( 'user', 0, 'man_theme_preference', '', true );
		delete_metadata( 'user', 0, 'man_dismissed_conflict_sig', '', true );
	}
};

if ( is_multisite() ) {
	$man_site_ids = get_sites(
		array(
			'fields' => 'ids',
			'number' => 0,
		)
	);
	foreach ( $man_site_ids as $man_site_id ) {
		switch_to_blog( (int) $man_site_id );
		$man_cleanup_site();
		restore_current_blog();
	}
} else {
	$man_cleanup_site();
}
