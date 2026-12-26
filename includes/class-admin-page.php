<?php
/**
 * Admin settings screen (Settings API) with color customization,
 * Media Library logo picker, and per-user Profile preference field.
 *
 * @package ModernAdminNav
 */

declare(strict_types=1);

namespace ModernAdminNav;

use WP_User;

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

final class Admin_Page {

	public const MENU_SLUG = 'modern-admin-nav';

	public function __construct(
		private readonly Settings $settings,
		private readonly Wp_Dark_Mode_Compat $wp_dark_mode
	) {}

	public function register_hooks(): void {
		add_action( 'admin_init', array( $this, 'maybe_redirect_on_activation' ) );
		add_action( 'admin_notices', array( $this, 'render_welcome_notice' ) );
		add_action( 'admin_notices', array( $this, 'render_dark_mode_conflict_notice' ) );
		add_action( 'admin_menu', array( $this, 'add_options_page' ) );
		add_action( 'admin_post_man_reset_settings', array( $this, 'handle_reset_settings' ) );
		add_action( 'admin_post_man_dismiss_welcome', array( $this, 'handle_dismiss_welcome' ) );
		add_action( 'admin_post_man_dismiss_conflict', array( $this, 'handle_dismiss_conflict' ) );
		add_action( 'admin_post_man_restore_conflict_notice', array( $this, 'handle_restore_conflict_notice' ) );
		add_action( 'show_user_profile', array( $this, 'render_profile_field' ) );
		add_action( 'edit_user_profile', array( $this, 'render_profile_field' ) );
		add_action( 'personal_options_update', array( $this, 'save_profile_field' ) );
		add_action( 'edit_user_profile_update', array( $this, 'save_profile_field' ) );
	}

	/**
	 * Safely redirect to the settings screen right after a single interactive activation.
	 */
	public function maybe_redirect_on_activation(): void {
		if (
			wp_doing_ajax()
			|| wp_doing_cron()
			|| ( defined( 'REST_REQUEST' ) && REST_REQUEST )
			|| ( defined( 'WP_CLI' ) && WP_CLI )
			|| is_network_admin()
			|| isset( $_GET['activate-multi'] ) // phpcs:ignore WordPress.Security.NonceVerification.Recommended
			|| ! current_user_can( 'manage_options' )
		) {
			return;
		}

		$target_user = get_transient( 'man_activation_redirect' );
		if ( false === $target_user || (int) $target_user !== get_current_user_id() ) {
			return;
		}

		delete_transient( 'man_activation_redirect' );

		wp_safe_redirect(
			add_query_arg(
				array(
					'page'          => self::MENU_SLUG,
					'man-activated' => '1',
				),
				admin_url( 'options-general.php' )
			)
		);
		exit;
	}

	/**
	 * Show a dismissible welcome banner after activation (e.g. bulk activation or skipped redirect)
	 * until the administrator dismisses it or visits the plugin settings page.
	 */
	public function render_welcome_notice(): void {
		if ( ! current_user_can( 'manage_options' ) ) {
			return;
		}

		$screen = function_exists( 'get_current_screen' ) ? get_current_screen() : null;
		if ( $screen && 'settings_page_' . self::MENU_SLUG === $screen->id ) {
			if ( get_option( 'man_welcome_notice_pending' ) ) {
				delete_option( 'man_welcome_notice_pending' );
			}
			return;
		}

		if ( ! get_option( 'man_welcome_notice_pending' ) ) {
			return;
		}

		$settings_url = admin_url( 'options-general.php?page=' . self::MENU_SLUG );
		$dismiss_url  = wp_nonce_url(
			admin_url( 'admin-post.php?action=man_dismiss_welcome' ),
			'man_dismiss_welcome',
			'man_dismiss_nonce'
		);
		?>
		<div class="notice notice-info man-welcome-banner">
			<div class="man-welcome-banner-body">
				<div>
					<strong><?php echo esc_html( I18n::t( 'Modern Admin Nav is active!' ) ); ?></strong>
					<span><?php echo esc_html( I18n::t( 'Customize your Light & Dark theme, choose a color kit, or upload your admin bar logo.' ) ); ?></span>
				</div>
				<div class="man-welcome-banner-actions">
					<a href="<?php echo esc_url( $settings_url ); ?>" class="button button-primary"><?php echo esc_html( I18n::t( 'Open settings' ) ); ?></a>
					<a href="<?php echo esc_url( $dismiss_url ); ?>" class="button button-secondary" aria-label="<?php esc_attr_e( 'Dismiss', 'modern-admin-nav' ); ?>">&times;</a>
				</div>
			</div>
		</div>
		<?php
	}

	public function handle_dismiss_welcome(): void {
		if ( ! current_user_can( 'manage_options' ) ) {
			wp_die( esc_html( I18n::t( 'You do not have permission to access this page.' ) ) );
		}
		check_admin_referer( 'man_dismiss_welcome', 'man_dismiss_nonce' );
		delete_option( 'man_welcome_notice_pending' );
		$referer = wp_get_referer();
		wp_safe_redirect( $referer ? $referer : admin_url() );
		exit;
	}

	/**
	 * Warn administrators globally when another dark mode plugin is active alongside Modern Admin Nav.
	 */
	public function render_dark_mode_conflict_notice(): void {
		if ( ! current_user_can( 'manage_options' ) ) {
			return;
		}

		$screen = function_exists( 'get_current_screen' ) ? get_current_screen() : null;
		// The settings page renders a permanent non-dismissible conflict box right at the top.
		if ( $screen && 'settings_page_' . self::MENU_SLUG === $screen->id ) {
			return;
		}

		$conflicts = $this->wp_dark_mode->get_conflicting_plugins();
		if ( empty( $conflicts ) ) {
			return;
		}

		$sig       = $this->wp_dark_mode->get_conflict_signature();
		$dismissed = (string) get_user_meta( get_current_user_id(), 'man_dismissed_conflict_sig', true );
		if ( '' !== $sig && $dismissed === $sig ) {
			return;
		}

		$plugin_labels = array();
		foreach ( $conflicts as $item ) {
			$label = $item['name'];
			if ( '' !== $item['version'] ) {
				$label .= ' ' . $item['version'];
			}
			$plugin_labels[] = $label;
		}
		$plugins_text = implode( ', ', $plugin_labels );

		$plugins_url  = admin_url( 'plugins.php' );
		$settings_url = admin_url( 'options-general.php?page=' . self::MENU_SLUG );
		$dismiss_url  = wp_nonce_url(
			add_query_arg(
				array(
					'action' => 'man_dismiss_conflict',
					'sig'    => $sig,
				),
				admin_url( 'admin-post.php' )
			),
			'man_dismiss_conflict',
			'man_conflict_nonce'
		);
		?>
		<div class="notice notice-warning man-conflict-notice" data-man-conflict-plugins="<?php echo esc_attr( implode( ',', array_column( $conflicts, 'slug' ) ) ); ?>">
			<div class="man-conflict-notice-body">
				<div class="man-conflict-notice-content">
					<strong class="man-conflict-title">
						<?php echo esc_html( sprintf( I18n::t( 'Dark mode conflict detected: %s' ), $plugins_text ) ); ?>
					</strong>
					<p class="man-conflict-desc">
						<?php echo esc_html( I18n::t( 'Having two dark mode plugins active at the same time can prevent Light Mode from working correctly. Disable admin/backend dark mode in the other plugin or deactivate one of them.' ) ); ?>
					</p>
					<ul class="man-conflict-list">
						<?php foreach ( $conflicts as $item ) : ?>
							<li>
								<strong><?php echo esc_html( $item['name'] ); ?></strong><?php echo '' !== $item['version'] ? ' <span class="man-conflict-ver">v' . esc_html( $item['version'] ) . '</span>' : ''; ?>
								— <span><?php echo esc_html( $item['backend_note'] ); ?></span>
							</li>
						<?php endforeach; ?>
					</ul>
					<?php if ( ! empty( $this->settings->get_all()['wp_dark_mode_sync'] ) && in_array( 'wp-dark-mode', array_column( $conflicts, 'slug' ), true ) ) : ?>
						<p class="man-conflict-desc">
							<?php echo esc_html( I18n::t( 'Automatic sync with WP Dark Mode is best-effort: if Light Mode does not switch WP Dark Mode off, disable backend dark mode inside WP Dark Mode settings.' ) ); ?>
						</p>
					<?php endif; ?>
				</div>
				<div class="man-conflict-notice-actions">
					<a href="<?php echo esc_url( $plugins_url ); ?>" class="button button-secondary"><?php echo esc_html( I18n::t( 'Manage plugins' ) ); ?></a>
					<a href="<?php echo esc_url( $settings_url ); ?>" class="button button-primary"><?php echo esc_html( I18n::t( 'Settings' ) ); ?></a>
					<a href="<?php echo esc_url( $dismiss_url ); ?>" class="button button-secondary" aria-label="<?php echo esc_attr( I18n::t( 'Dismiss notice' ) ); ?>"><?php echo esc_html( I18n::t( 'Dismiss' ) ); ?></a>
				</div>
			</div>
		</div>
		<?php
	}

	public function handle_dismiss_conflict(): void {
		if ( ! current_user_can( 'manage_options' ) ) {
			wp_die( esc_html( I18n::t( 'You do not have permission to access this page.' ) ) );
		}
		check_admin_referer( 'man_dismiss_conflict', 'man_conflict_nonce' );
		$sig = isset( $_GET['sig'] ) ? sanitize_key( wp_unslash( $_GET['sig'] ) ) : $this->wp_dark_mode->get_conflict_signature();
		if ( '' !== $sig ) {
			update_user_meta( get_current_user_id(), 'man_dismissed_conflict_sig', $sig );
		}
		$referer = wp_get_referer();
		wp_safe_redirect( $referer ? $referer : admin_url() );
		exit;
	}

	public function handle_restore_conflict_notice(): void {
		if ( ! current_user_can( 'manage_options' ) ) {
			wp_die( esc_html( I18n::t( 'You do not have permission to access this page.' ) ) );
		}
		check_admin_referer( 'man_restore_conflict', 'man_conflict_nonce' );
		delete_user_meta( get_current_user_id(), 'man_dismissed_conflict_sig' );
		$redirect = add_query_arg(
			array(
				'page'                => self::MENU_SLUG,
				'man-notice-restored' => '1',
			),
			admin_url( 'options-general.php' )
		);
		wp_safe_redirect( $redirect );
		exit;
	}

	public function add_options_page(): void {
		add_options_page(
			I18n::t( 'Modern Admin Nav' ),
			I18n::t( 'Modern Admin' ),
			'manage_options',
			self::MENU_SLUG,
			array( $this, 'render_page' )
		);
	}

	private function render_reset_icon_button( string $field, string $default_value, string $label, bool $is_default ): void {
		$title = sprintf( I18n::t( 'Reset %s to default' ), $label );
		?>
		<button
			type="button"
			class="man-field-reset-btn<?php echo $is_default ? ' is-default' : ''; ?>"
			data-reset-field="<?php echo esc_attr( $field ); ?>"
			data-default="<?php echo esc_attr( $default_value ); ?>"
			title="<?php echo esc_attr( $title ); ?>"
			aria-label="<?php echo esc_attr( $title ); ?>"
		>
			<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
				<path d="M3 12a9 9 0 1 0 3-6.7L3 8" />
				<path d="M3 3v5h5" />
			</svg>
		</button>
		<?php
	}

	private function render_color_input( string $key, string $field, string $label, string $value, string $default_value ): void {
		$id         = 'man-' . str_replace( '_', '-', $field );
		$is_default = ( strtolower( $value ) === strtolower( $default_value ) );
		?>
		<div class="man-color-field" data-color-field="<?php echo esc_attr( $field ); ?>">
			<label for="<?php echo esc_attr( $id ); ?>"><?php echo esc_html( $label ); ?></label>
			<div class="man-color-control">
				<input
					id="<?php echo esc_attr( $id ); ?>"
					type="color"
					class="man-swatch-preview"
					name="<?php echo esc_attr( $key ); ?>[<?php echo esc_attr( $field ); ?>]"
					value="<?php echo esc_attr( $value ); ?>"
					data-field="<?php echo esc_attr( $field ); ?>"
					data-default="<?php echo esc_attr( $default_value ); ?>"
				/>
				<input
					type="text"
					class="man-color-hex man-color-hex-input"
					value="<?php echo esc_attr( strtolower( $value ) ); ?>"
					maxlength="7"
					spellcheck="false"
					autocomplete="off"
					aria-label="<?php echo esc_attr( $label . ' (hex)' ); ?>"
					data-color-target="<?php echo esc_attr( $id ); ?>"
				/>
				<?php $this->render_reset_icon_button( $field, $default_value, $label, $is_default ); ?>
			</div>
		</div>
		<?php
	}

	private function render_feature_checkbox( string $key, string $field, string $label, bool $checked, bool $default_checked ): void {
		$is_default = ( $checked === $default_checked );
		?>
		<div class="man-feature-row">
			<label>
				<input
					type="checkbox"
					id="man-<?php echo esc_attr( str_replace( '_', '-', $field ) ); ?>"
					name="<?php echo esc_attr( $key ); ?>[<?php echo esc_attr( $field ); ?>]"
					value="1"
					data-field="<?php echo esc_attr( $field ); ?>"
					data-default="<?php echo $default_checked ? '1' : '0'; ?>"
					<?php checked( $checked ); ?>
				/>
				<span><?php echo esc_html( $label ); ?></span>
			</label>
			<?php $this->render_reset_icon_button( $field, $default_checked ? '1' : '0', $label, $is_default ); ?>
		</div>
		<?php
	}

	public function render_page(): void {
		if ( ! current_user_can( 'manage_options' ) ) {
			wp_die( esc_html__( 'You do not have permission to access this page.', 'modern-admin-nav' ) );
		}

		$opts            = $this->settings->get_all();
		$defaults        = Settings::get_defaults();
		$presets         = Settings::get_color_presets();
		$loader_styles   = Settings::get_loader_styles();
		$conflicts       = $this->wp_dark_mode->get_conflicting_plugins();
		$wpdm_live       = ( true === $this->wp_dark_mode->is_wp_dark_mode_backend_enabled() );
		$key             = Settings::OPTION_KEY;
		$reset_arg       = isset( $_GET['man-reset'] ) ? sanitize_key( wp_unslash( $_GET['man-reset'] ) ) : ''; // phpcs:ignore WordPress.Security.NonceVerification.Recommended
		$activated       = isset( $_GET['man-activated'] ) && '1' === sanitize_key( wp_unslash( $_GET['man-activated'] ) ); // phpcs:ignore WordPress.Security.NonceVerification.Recommended
		$notice_restored = isset( $_GET['man-notice-restored'] ) && '1' === sanitize_key( wp_unslash( $_GET['man-notice-restored'] ) ); // phpcs:ignore WordPress.Security.NonceVerification.Recommended

		$conflict_sig  = $this->wp_dark_mode->get_conflict_signature();
		$dismissed_sig = (string) get_user_meta( get_current_user_id(), 'man_dismissed_conflict_sig', true );
		if ( empty( $conflicts ) && '' !== $dismissed_sig ) {
			// Clear stale dismissal when no conflicting backend dark mode plugin is active anymore.
			delete_user_meta( get_current_user_id(), 'man_dismissed_conflict_sig' );
			$dismissed_sig = '';
		}
		$is_conflict_dismissed = ( ! empty( $conflicts ) && '' !== $conflict_sig && $dismissed_sig === $conflict_sig );
		?>
		<div class="wrap man-settings-wrap">
			<div class="man-settings-header">
				<div class="man-settings-header-title">
					<h1>
						<?php echo esc_html__( 'Modern Admin Nav', 'modern-admin-nav' ); ?>
						<span class="man-version-badge">v<?php echo esc_html( MAN_VERSION ); ?></span>
					</h1>
					<p class="description">
						<?php echo esc_html__( 'Configure the WordPress 7.2 admin shell, full light/dark color palette, custom admin bar logo, and WP Dark Mode bridge.', 'modern-admin-nav' ); ?>
					</p>
				</div>
				<div class="man-settings-header-actions">
					<button
						type="button"
						id="man-live-preview-toggle"
						class="button man-preview-toggle-btn is-active"
						aria-pressed="true"
						title="<?php echo esc_attr( I18n::t( 'Preview changes in real time before saving' ) ); ?>"
					>
						<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
							<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z" />
							<circle cx="12" cy="12" r="3" />
						</svg>
						<span class="man-preview-toggle-label"><?php echo esc_html( I18n::t( 'Live preview ON' ) ); ?></span>
					</button>
				</div>
			</div>

			<?php if ( $activated ) : ?>
				<div class="notice notice-success is-dismissible"><p><?php echo esc_html( I18n::t( 'Welcome to Modern Admin Nav! Use the color kits, Live Preview toggle, and per-setting reset buttons to customize your dashboard.' ) ); ?></p></div>
			<?php endif; ?>
			<?php if ( '1' === $reset_arg ) : ?>
				<div class="notice notice-success is-dismissible"><p><?php echo esc_html( I18n::t( 'Settings restored to defaults.' ) ); ?></p></div>
			<?php elseif ( 'section' === $reset_arg ) : ?>
				<div class="notice notice-success is-dismissible"><p><?php echo esc_html( I18n::t( 'Section restored to defaults.' ) ); ?></p></div>
			<?php elseif ( 'field' === $reset_arg ) : ?>
				<div class="notice notice-success is-dismissible"><p><?php echo esc_html( I18n::t( 'Setting restored to default.' ) ); ?></p></div>
			<?php endif; ?>
			<?php if ( $notice_restored ) : ?>
				<div class="notice notice-success is-dismissible"><p><?php echo esc_html( I18n::t( 'Conflict warning banner restored.' ) ); ?></p></div>
			<?php endif; ?>

			<?php if ( ! empty( $conflicts ) && ! $is_conflict_dismissed ) : ?>
				<?php
				$conflict_names = implode( ', ', array_column( $conflicts, 'name' ) );
				$dismiss_url    = wp_nonce_url(
					add_query_arg(
						array(
							'action' => 'man_dismiss_conflict',
							'sig'    => $conflict_sig,
						),
						admin_url( 'admin-post.php' )
					),
					'man_dismiss_conflict',
					'man_conflict_nonce'
				);
				?>
				<div class="man-conflict-box" role="alert" data-man-conflict-plugins="<?php echo esc_attr( implode( ',', array_column( $conflicts, 'slug' ) ) ); ?>">
					<div class="man-conflict-notice-body">
						<div class="man-conflict-notice-content">
							<strong class="man-conflict-title">
								<?php echo esc_html( sprintf( I18n::t( 'Dark mode conflict detected: %s' ), $conflict_names ) ); ?>
							</strong>
							<p class="man-conflict-desc">
								<?php echo esc_html( I18n::t( 'Having two dark mode plugins active at the same time can prevent Light Mode from working correctly. Disable admin/backend dark mode in the other plugin or deactivate one of them.' ) ); ?>
							</p>
							<ul class="man-conflict-list">
								<?php foreach ( $conflicts as $item ) : ?>
									<li>
										<strong><?php echo esc_html( $item['name'] ); ?></strong><?php echo '' !== $item['version'] ? ' <span class="man-conflict-ver">v' . esc_html( $item['version'] ) . '</span>' : ''; ?>
										— <span><?php echo esc_html( $item['backend_note'] ); ?></span>
									</li>
								<?php endforeach; ?>
							</ul>
							<?php if ( ! empty( $opts['wp_dark_mode_sync'] ) && in_array( 'wp-dark-mode', array_column( $conflicts, 'slug' ), true ) ) : ?>
								<p class="man-conflict-desc">
									<?php echo esc_html( I18n::t( 'Automatic sync with WP Dark Mode is best-effort: if Light Mode does not switch WP Dark Mode off, disable backend dark mode inside WP Dark Mode settings.' ) ); ?>
								</p>
							<?php endif; ?>
						</div>
						<div class="man-conflict-notice-actions">
							<a href="<?php echo esc_url( admin_url( 'plugins.php' ) ); ?>" class="button button-secondary"><?php echo esc_html( I18n::t( 'Manage plugins' ) ); ?></a>
							<a href="<?php echo esc_url( $dismiss_url ); ?>" class="button button-secondary" aria-label="<?php echo esc_attr( I18n::t( 'Dismiss notice' ) ); ?>"><?php echo esc_html( I18n::t( 'Dismiss' ) ); ?></a>
						</div>
					</div>
				</div>
			<?php endif; ?>

			<?php if ( $is_conflict_dismissed ) : ?>
				<?php $conflict_names = implode( ', ', array_column( $conflicts, 'name' ) ); ?>
				<section class="man-dismissed-notices-box" aria-label="<?php echo esc_attr( I18n::t( 'Hidden warning notices' ) ); ?>" data-man-conflict-plugins="<?php echo esc_attr( implode( ',', array_column( $conflicts, 'slug' ) ) ); ?>">
					<div class="man-conflict-notice-body">
						<div class="man-conflict-notice-content">
							<strong class="man-conflict-title">
								<?php echo esc_html( I18n::t( 'Hidden warning notices' ) ); ?>
							</strong>
							<p class="man-conflict-desc">
								<?php echo esc_html( sprintf( I18n::t( 'You dismissed the dark mode conflict banner for %s, but the conflict is still active. Restore it to show the warning across wp-admin again.' ), $conflict_names ) ); ?>
							</p>
						</div>
						<div class="man-conflict-notice-actions">
							<form method="post" action="<?php echo esc_url( admin_url( 'admin-post.php' ) ); ?>" class="man-inline-action-form">
								<input type="hidden" name="action" value="man_restore_conflict_notice" />
								<?php wp_nonce_field( 'man_restore_conflict', 'man_conflict_nonce' ); ?>
								<button type="submit" class="button button-primary">
									<?php echo esc_html( I18n::t( 'Restore warning banner' ) ); ?>
								</button>
							</form>
						</div>
					</div>
				</section>
			<?php endif; ?>

			<section id="man-dismissed-runtime-notices" class="man-dismissed-notices-box" aria-label="<?php echo esc_attr( I18n::t( 'Hidden warning notices' ) ); ?>" hidden>
				<div class="man-conflict-notice-body">
					<div class="man-conflict-notice-content">
						<strong class="man-conflict-title">
							<?php echo esc_html( I18n::t( 'Hidden warning notices' ) ); ?>
						</strong>
						<p class="man-conflict-desc">
							<?php echo esc_html( I18n::t( 'You dismissed a runtime dark mode conflict notice in this browser session. Restore it to check and show the warning again.' ) ); ?>
						</p>
					</div>
					<div class="man-conflict-notice-actions">
						<button type="button" id="man-restore-runtime-notices-btn" class="button button-secondary">
							<?php echo esc_html( I18n::t( 'Restore warning banner' ) ); ?>
						</button>
					</div>
				</div>
			</section>

			<div id="man-live-toast" class="man-live-toast" role="status" aria-live="polite" hidden></div>

			<form method="post" action="options.php" class="man-settings-form">
				<?php settings_fields( 'man_settings_group' ); ?>

				<div class="man-section-header">
					<h2><?php esc_html_e( 'General & Navigation', 'modern-admin-nav' ); ?></h2>
					<button type="button" class="button button-small man-section-reset-btn" data-reset-section="general">
						<?php echo esc_html( I18n::t( 'Reset section' ) ); ?>
					</button>
				</div>
				<table class="form-table" role="presentation">
					<tbody>
						<tr>
							<th scope="row"><label for="man-default-theme"><?php esc_html_e( 'Default theme mode', 'modern-admin-nav' ); ?></label></th>
							<td>
								<div class="man-inline-field">
									<select id="man-default-theme" name="<?php echo esc_attr( $key ); ?>[default_theme]" data-field="default_theme" data-default="<?php echo esc_attr( (string) $defaults['default_theme'] ); ?>">
										<option value="system" <?php selected( $opts['default_theme'], 'system' ); ?>><?php esc_html_e( 'Follow OS preference', 'modern-admin-nav' ); ?></option>
										<option value="light" <?php selected( $opts['default_theme'], 'light' ); ?>><?php esc_html_e( 'Light', 'modern-admin-nav' ); ?></option>
										<option value="dark" <?php selected( $opts['default_theme'], 'dark' ); ?>><?php esc_html_e( 'Dark', 'modern-admin-nav' ); ?></option>
									</select>
									<?php $this->render_reset_icon_button( 'default_theme', (string) $defaults['default_theme'], __( 'Default theme mode', 'modern-admin-nav' ), $opts['default_theme'] === $defaults['default_theme'] ); ?>
								</div>
								<p class="description"><?php echo esc_html( I18n::t( 'Sets the default for users without a personal preference. Updating it also syncs your current view.' ) ); ?></p>
							</td>
						</tr>
						<tr>
							<th scope="row"><label for="man-sidebar-width"><?php esc_html_e( 'Sidebar width (px)', 'modern-admin-nav' ); ?></label></th>
							<td>
								<div class="man-inline-field">
									<input id="man-sidebar-width" type="number" min="200" max="320" step="2" name="<?php echo esc_attr( $key ); ?>[sidebar_width]" value="<?php echo esc_attr( (string) (int) $opts['sidebar_width'] ); ?>" data-field="sidebar_width" data-default="<?php echo esc_attr( (string) (int) $defaults['sidebar_width'] ); ?>" />
									<?php $this->render_reset_icon_button( 'sidebar_width', (string) (int) $defaults['sidebar_width'], __( 'Sidebar width (px)', 'modern-admin-nav' ), (int) $opts['sidebar_width'] === (int) $defaults['sidebar_width'] ); ?>
								</div>
							</td>
						</tr>
						<tr>
							<th scope="row"><label for="man-menu-font-size"><?php echo esc_html( I18n::t( 'Menu font size' ) ); ?></label></th>
							<td>
								<div class="man-inline-field">
									<div class="man-range-control">
										<input id="man-menu-font-size" class="man-range-input" type="range" min="12" max="18" step="1" name="<?php echo esc_attr( $key ); ?>[menu_font_size]" value="<?php echo esc_attr( (string) (int) $opts['menu_font_size'] ); ?>" data-field="menu_font_size" data-default="<?php echo esc_attr( (string) (int) $defaults['menu_font_size'] ); ?>" />
										<output for="man-menu-font-size" class="man-range-value"><?php echo esc_html( (string) (int) $opts['menu_font_size'] ); ?>px</output>
									</div>
									<?php $this->render_reset_icon_button( 'menu_font_size', (string) (int) $defaults['menu_font_size'], I18n::t( 'Menu font size' ), (int) $opts['menu_font_size'] === (int) $defaults['menu_font_size'] ); ?>
								</div>
							</td>
						</tr>
						<tr>
							<th scope="row"><label for="man-menu-density"><?php esc_html_e( 'Menu density', 'modern-admin-nav' ); ?></label></th>
							<td>
								<div class="man-inline-field">
									<select id="man-menu-density" name="<?php echo esc_attr( $key ); ?>[menu_density]" data-field="menu_density" data-default="<?php echo esc_attr( (string) $defaults['menu_density'] ); ?>">
										<option value="compact" <?php selected( $opts['menu_density'], 'compact' ); ?>><?php esc_html_e( 'Compact', 'modern-admin-nav' ); ?></option>
										<option value="standard" <?php selected( $opts['menu_density'], 'standard' ); ?>><?php esc_html_e( 'Standard', 'modern-admin-nav' ); ?></option>
										<option value="comfortable" <?php selected( $opts['menu_density'], 'comfortable' ); ?>><?php esc_html_e( 'Comfortable', 'modern-admin-nav' ); ?></option>
									</select>
									<?php $this->render_reset_icon_button( 'menu_density', (string) $defaults['menu_density'], __( 'Menu density', 'modern-admin-nav' ), $opts['menu_density'] === $defaults['menu_density'] ); ?>
								</div>
							</td>
						</tr>
						<tr>
							<th scope="row"><label for="man-scrollbar-style"><?php esc_html_e( 'Sidebar scrollbar', 'modern-admin-nav' ); ?></label></th>
							<td>
								<div class="man-inline-field">
									<select id="man-scrollbar-style" name="<?php echo esc_attr( $key ); ?>[scrollbar_style]" data-field="scrollbar_style" data-default="<?php echo esc_attr( (string) $defaults['scrollbar_style'] ); ?>">
										<option value="thin" <?php selected( $opts['scrollbar_style'], 'thin' ); ?>><?php esc_html_e( 'Slim custom', 'modern-admin-nav' ); ?></option>
										<option value="auto" <?php selected( $opts['scrollbar_style'], 'auto' ); ?>><?php esc_html_e( 'Native browser', 'modern-admin-nav' ); ?></option>
										<option value="hidden" <?php selected( $opts['scrollbar_style'], 'hidden' ); ?>><?php esc_html_e( 'Hidden (still scrollable)', 'modern-admin-nav' ); ?></option>
									</select>
									<?php $this->render_reset_icon_button( 'scrollbar_style', (string) $defaults['scrollbar_style'], __( 'Sidebar scrollbar', 'modern-admin-nav' ), $opts['scrollbar_style'] === $defaults['scrollbar_style'] ); ?>
								</div>
							</td>
						</tr>
						<tr>
							<th scope="row"><?php esc_html_e( 'Features', 'modern-admin-nav' ); ?></th>
							<td class="man-features-list">
								<?php
								$this->render_feature_checkbox( $key, 'enable_sidebar_search', __( 'Enable quick filter inside left sidebar', 'modern-admin-nav' ), ! empty( $opts['enable_sidebar_search'] ), ! empty( $defaults['enable_sidebar_search'] ) );
								$this->render_feature_checkbox( $key, 'remember_scroll_position', __( 'Remember sidebar scroll offset across page loads', 'modern-admin-nav' ), ! empty( $opts['remember_scroll_position'] ), ! empty( $defaults['remember_scroll_position'] ) );
								$this->render_feature_checkbox( $key, 'expand_active_submenu', I18n::t( 'Keep active parent menu open and highlight the current submenu item (off keeps sidebar compact)' ), ! empty( $opts['expand_active_submenu'] ), ! empty( $defaults['expand_active_submenu'] ) );
								$this->render_feature_checkbox( $key, 'enable_hover_submenus', I18n::t( 'Show floating submenus on hover (off = click to expand inline)' ), ! empty( $opts['enable_hover_submenus'] ), ! empty( $defaults['enable_hover_submenus'] ) );
								$this->render_feature_checkbox( $key, 'enable_admin_bar_toggle', I18n::t( 'Show dark mode toggle in top admin bar' ), ! empty( $opts['enable_admin_bar_toggle'] ), ! empty( $defaults['enable_admin_bar_toggle'] ) );
								$this->render_feature_checkbox( $key, 'show_footer_info', I18n::t( 'Show PHP, database, memory, WP Memory, and IP info in admin footer (admins only)' ), ! empty( $opts['show_footer_info'] ), ! empty( $defaults['show_footer_info'] ) );
								$this->render_feature_checkbox( $key, 'wp_dark_mode_sync', I18n::t( 'Synchronize with WP Dark Mode' ), ! empty( $opts['wp_dark_mode_sync'] ), ! empty( $defaults['wp_dark_mode_sync'] ) );
								$this->render_feature_checkbox( $key, 'preserve_accent_contrast', I18n::t( 'Exclude active accent buttons from color inversion' ), ! empty( $opts['preserve_accent_contrast'] ), ! empty( $defaults['preserve_accent_contrast'] ) );
								$this->render_feature_checkbox( $key, 'smart_dark_color_fix', I18n::t( 'Smart dark mode color correction (softens overly bright/neon plugin colors)' ), ! empty( $opts['smart_dark_color_fix'] ), ! empty( $defaults['smart_dark_color_fix'] ) );
								$this->render_feature_checkbox( $key, 'sync_editor_iframe', I18n::t( 'Propagate dark mode tokens into Block/Site Editor iframe' ), ! empty( $opts['sync_editor_iframe'] ), ! empty( $defaults['sync_editor_iframe'] ) );
								$this->render_feature_checkbox( $key, 'delete_data_on_uninstall', I18n::t( 'Delete all plugin data on uninstall (settings and user preferences)' ), ! empty( $opts['delete_data_on_uninstall'] ), ! empty( $defaults['delete_data_on_uninstall'] ) );
								?>
								<p class="description">
									<?php
									if ( ! empty( $conflicts ) ) {
										$names = implode( ', ', array_column( $conflicts, 'name' ) );
										echo esc_html( sprintf( I18n::t( 'Warning: conflicting backend dark mode plugin(s) detected (%s). Keep only one active in wp-admin to ensure Light Mode works properly.' ), $names ) );
									} elseif ( $wpdm_live ) {
										echo esc_html( I18n::t( 'WP Dark Mode backend detected. Best-effort sync is enabled when the option above is checked.' ) );
									} else {
										echo esc_html( I18n::t( 'No conflicting backend dark mode plugins detected. Frontend-only dark mode plugins do not trigger warnings.' ) );
									}
									?>
								</p>
							</td>
						</tr>
					</tbody>
				</table>

				<div class="man-section-header">
					<h2><?php echo esc_html( I18n::t( 'Custom Admin Bar Logo' ) ); ?></h2>
					<button type="button" class="button button-small man-section-reset-btn" data-reset-section="logo">
						<?php echo esc_html( I18n::t( 'Reset section' ) ); ?>
					</button>
				</div>
				<table class="form-table" role="presentation">
					<tbody>
						<tr>
							<th scope="row"><?php echo esc_html( I18n::t( 'Enable logo' ) ); ?></th>
							<td>
								<?php $this->render_feature_checkbox( $key, 'custom_logo_enabled', I18n::t( 'Show custom logo inside the top admin bar' ), ! empty( $opts['custom_logo_enabled'] ), ! empty( $defaults['custom_logo_enabled'] ) ); ?>
								<p class="description"><?php echo esc_html( I18n::t( 'Hides the WordPress (W) logo when active.' ) ); ?></p>
							</td>
						</tr>
						<tr>
							<th scope="row"><label for="man-custom-logo-url"><?php echo esc_html( I18n::t( 'Logo image URL' ) ); ?></label></th>
							<td>
								<div class="man-inline-field man-logo-url-row">
									<input id="man-custom-logo-url" type="url" class="regular-text" name="<?php echo esc_attr( $key ); ?>[custom_logo_url]" value="<?php echo esc_url( (string) $opts['custom_logo_url'] ); ?>" placeholder="https://..." data-field="custom_logo_url" data-default="" />
									<button type="button" class="button man-pick-logo-btn" data-target="man-custom-logo-url"><?php echo esc_html( I18n::t( 'Choose from Media Library' ) ); ?></button>
									<button type="button" class="button man-clear-logo-btn" data-target="man-custom-logo-url"><?php echo esc_html( I18n::t( 'Remove' ) ); ?></button>
									<?php $this->render_reset_icon_button( 'custom_logo_url', '', I18n::t( 'Logo image URL' ), '' === (string) $opts['custom_logo_url'] ); ?>
								</div>
								<div id="man-logo-thumb-wrap" class="man-logo-thumb-wrap" <?php echo empty( $opts['custom_logo_url'] ) ? 'hidden' : ''; ?>>
									<img id="man-logo-thumb-img" src="<?php echo esc_url( (string) $opts['custom_logo_url'] ); ?>" alt="" />
								</div>
							</td>
						</tr>
						<tr>
							<th scope="row"><label for="man-custom-logo-position"><?php echo esc_html( I18n::t( 'Position' ) ); ?></label></th>
							<td>
								<div class="man-inline-field">
									<select id="man-custom-logo-position" name="<?php echo esc_attr( $key ); ?>[custom_logo_position]" data-field="custom_logo_position" data-default="<?php echo esc_attr( (string) $defaults['custom_logo_position'] ); ?>">
										<option value="top-left" <?php selected( $opts['custom_logo_position'], 'top-left' ); ?>><?php echo esc_html( I18n::t( 'Top left (replace site name & WP logo)' ) ); ?></option>
										<option value="top-right" <?php selected( $opts['custom_logo_position'], 'top-right' ); ?>><?php echo esc_html( I18n::t( 'Top right (next to profile)' ) ); ?></option>
									</select>
									<?php $this->render_reset_icon_button( 'custom_logo_position', (string) $defaults['custom_logo_position'], I18n::t( 'Position' ), $opts['custom_logo_position'] === $defaults['custom_logo_position'] ); ?>
								</div>
							</td>
						</tr>
						<tr>
							<th scope="row"><label for="man-custom-logo-height"><?php echo esc_html( I18n::t( 'Logo size (height)' ) ); ?></label></th>
							<td>
								<div class="man-inline-field">
									<div class="man-range-control">
										<input id="man-custom-logo-height" class="man-range-input" type="range" min="16" max="42" step="1" name="<?php echo esc_attr( $key ); ?>[custom_logo_height]" value="<?php echo esc_attr( (string) (int) $opts['custom_logo_height'] ); ?>" data-field="custom_logo_height" data-default="<?php echo esc_attr( (string) (int) $defaults['custom_logo_height'] ); ?>" />
										<output for="man-custom-logo-height" class="man-range-value"><?php echo esc_html( (string) (int) $opts['custom_logo_height'] ); ?>px</output>
									</div>
									<?php $this->render_reset_icon_button( 'custom_logo_height', (string) (int) $defaults['custom_logo_height'], I18n::t( 'Logo size (height)' ), (int) $opts['custom_logo_height'] === (int) $defaults['custom_logo_height'] ); ?>
								</div>
							</td>
						</tr>
						<tr>
							<th scope="row"><label for="man-custom-logo-frame"><?php esc_html_e( 'Frame shape', 'modern-admin-nav' ); ?></label></th>
							<td>
								<div class="man-inline-field">
									<select id="man-custom-logo-frame" name="<?php echo esc_attr( $key ); ?>[custom_logo_frame]" data-field="custom_logo_frame" data-default="<?php echo esc_attr( (string) $defaults['custom_logo_frame'] ); ?>">
										<option value="none" <?php selected( $opts['custom_logo_frame'], 'none' ); ?>><?php esc_html_e( 'None', 'modern-admin-nav' ); ?></option>
										<option value="rounded" <?php selected( $opts['custom_logo_frame'], 'rounded' ); ?>><?php esc_html_e( 'Rounded', 'modern-admin-nav' ); ?></option>
										<option value="circle" <?php selected( $opts['custom_logo_frame'], 'circle' ); ?>><?php esc_html_e( 'Circle', 'modern-admin-nav' ); ?></option>
									</select>
									<?php $this->render_reset_icon_button( 'custom_logo_frame', (string) $defaults['custom_logo_frame'], __( 'Frame shape', 'modern-admin-nav' ), $opts['custom_logo_frame'] === $defaults['custom_logo_frame'] ); ?>
								</div>
							</td>
						</tr>
						<tr>
							<th scope="row"><label for="man-custom-logo-alt"><?php esc_html_e( 'Alt text', 'modern-admin-nav' ); ?></label></th>
							<td>
								<div class="man-inline-field">
									<input id="man-custom-logo-alt" type="text" class="regular-text" name="<?php echo esc_attr( $key ); ?>[custom_logo_alt]" value="<?php echo esc_attr( (string) $opts['custom_logo_alt'] ); ?>" placeholder="<?php echo esc_attr( (string) get_bloginfo( 'name' ) ); ?>" data-field="custom_logo_alt" data-default="<?php echo esc_attr( (string) $defaults['custom_logo_alt'] ); ?>" />
									<?php $this->render_reset_icon_button( 'custom_logo_alt', (string) $defaults['custom_logo_alt'], __( 'Alt text', 'modern-admin-nav' ), $opts['custom_logo_alt'] === $defaults['custom_logo_alt'] ); ?>
								</div>
							</td>
						</tr>
						<tr>
							<th scope="row"><label for="man-custom-logo-link"><?php esc_html_e( 'Link URL (optional)', 'modern-admin-nav' ); ?></label></th>
							<td>
								<div class="man-inline-field">
									<input id="man-custom-logo-link" type="url" class="regular-text" name="<?php echo esc_attr( $key ); ?>[custom_logo_link]" value="<?php echo esc_url( (string) $opts['custom_logo_link'] ); ?>" placeholder="<?php echo esc_attr( admin_url() ); ?>" data-field="custom_logo_link" data-default="" />
									<?php $this->render_reset_icon_button( 'custom_logo_link', '', __( 'Link URL (optional)', 'modern-admin-nav' ), '' === (string) $opts['custom_logo_link'] ); ?>
								</div>
								<p class="description"><?php echo esc_html( I18n::t( 'Optional destination for the logo link, or for the "Go to Dashboard" item inside the logo hover menu (the logo is non-clickable only when "View site" is set to the logo hover submenu).' ) ); ?></p>
							</td>
						</tr>
						<tr>
							<th scope="row"><?php echo esc_html( I18n::t( '"View site" link' ) ); ?></th>
							<td>
								<?php $this->render_feature_checkbox( $key, 'custom_logo_show_view_site', I18n::t( 'Show "View site" link in the admin bar' ), ! empty( $opts['custom_logo_show_view_site'] ), ! empty( $defaults['custom_logo_show_view_site'] ) ); ?>
								<p class="description"><?php echo esc_html( I18n::t( 'Enabled by default as a submenu on logo hover so you can open your public site in the same tab or a new tab.' ) ); ?></p>
							</td>
						</tr>
						<tr>
							<th scope="row"><label for="man-custom-logo-view-site-position"><?php echo esc_html( I18n::t( '"View site" position' ) ); ?></label></th>
							<td>
								<div class="man-inline-field">
									<select id="man-custom-logo-view-site-position" name="<?php echo esc_attr( $key ); ?>[custom_logo_view_site_position]" data-field="custom_logo_view_site_position" data-default="<?php echo esc_attr( (string) $defaults['custom_logo_view_site_position'] ); ?>">
										<option value="logo_submenu" <?php selected( $opts['custom_logo_view_site_position'] ?? 'logo_submenu', 'logo_submenu' ); ?>><?php echo esc_html( I18n::t( 'Submenu on logo hover' ) ); ?></option>
										<option value="left" <?php selected( $opts['custom_logo_view_site_position'] ?? 'logo_submenu', 'left' ); ?>><?php echo esc_html( I18n::t( 'Left (next to logo)' ) ); ?></option>
										<option value="right" <?php selected( $opts['custom_logo_view_site_position'] ?? 'logo_submenu', 'right' ); ?>><?php echo esc_html( I18n::t( 'Right (next to profile)' ) ); ?></option>
									</select>
									<?php $this->render_reset_icon_button( 'custom_logo_view_site_position', (string) $defaults['custom_logo_view_site_position'], I18n::t( '"View site" position' ), ( $opts['custom_logo_view_site_position'] ?? 'logo_submenu' ) === $defaults['custom_logo_view_site_position'] ); ?>
								</div>
							</td>
						</tr>
						<tr>
							<th scope="row"><label for="man-custom-logo-view-site-display"><?php echo esc_html( I18n::t( '"View site" options' ) ); ?></label></th>
							<td>
								<div class="man-inline-field">
									<select id="man-custom-logo-view-site-display" name="<?php echo esc_attr( $key ); ?>[custom_logo_view_site_display]" data-field="custom_logo_view_site_display" data-default="<?php echo esc_attr( (string) $defaults['custom_logo_view_site_display'] ); ?>">
										<option value="both" <?php selected( $opts['custom_logo_view_site_display'] ?? 'both', 'both' ); ?>><?php echo esc_html( I18n::t( 'Both options (same tab + new tab)' ) ); ?></option>
										<option value="same" <?php selected( $opts['custom_logo_view_site_display'] ?? 'both', 'same' ); ?>><?php echo esc_html( I18n::t( 'Same tab only' ) ); ?></option>
										<option value="new_tab" <?php selected( $opts['custom_logo_view_site_display'] ?? 'both', 'new_tab' ); ?>><?php echo esc_html( I18n::t( 'New tab only' ) ); ?></option>
									</select>
									<?php $this->render_reset_icon_button( 'custom_logo_view_site_display', (string) $defaults['custom_logo_view_site_display'], I18n::t( '"View site" options' ), ( $opts['custom_logo_view_site_display'] ?? 'both' ) === $defaults['custom_logo_view_site_display'] ); ?>
								</div>
								<p class="description"><?php echo esc_html( I18n::t( 'Shows distinct icons after "View site": tab with inner arrow for same tab, external arrow for new tab.' ) ); ?></p>
							</td>
						</tr>
					</tbody>
				</table>

				<div class="man-section-header">
					<h2><?php echo esc_html( I18n::t( 'Color Palette' ) ); ?></h2>
				</div>

				<div class="man-presets-box">
					<div class="man-presets-head">
						<h3><?php echo esc_html( I18n::t( 'Color kits' ) ); ?></h3>
						<p class="description"><?php echo esc_html( I18n::t( 'Choose a coordinated palette that adapts to both Light and Dark mode. You can fine-tune or reset any individual color below.' ) ); ?></p>
					</div>
					<div class="man-presets-grid" role="group" aria-label="<?php echo esc_attr( I18n::t( 'Color kits' ) ); ?>">
						<?php foreach ( $presets as $preset_id => $preset ) : ?>
							<?php
							$p_colors = $preset['colors'];
							$is_match = true;
							foreach ( $p_colors as $ck => $cv ) {
								if ( strtolower( (string) ( $opts[ $ck ] ?? '' ) ) !== strtolower( $cv ) ) {
									$is_match = false;
									break;
								}
							}
							?>
							<button
								type="button"
								class="man-preset-card<?php echo $is_match ? ' is-active' : ''; ?>"
								data-preset-id="<?php echo esc_attr( $preset_id ); ?>"
								data-preset-colors="<?php echo esc_attr( (string) wp_json_encode( $p_colors ) ); ?>"
								aria-pressed="<?php echo $is_match ? 'true' : 'false'; ?>"
							>
								<span class="man-preset-swatches man-preserve-color wp-dark-mode-ignore" aria-hidden="true">
									<span
										class="man-preset-swatch-split man-preserve-color wp-dark-mode-ignore"
										style="--man-swatch-light: <?php echo esc_attr( $p_colors['light_canvas'] ); ?>; --man-swatch-dark: <?php echo esc_attr( $p_colors['dark_canvas'] ); ?>; background: linear-gradient(90deg, <?php echo esc_attr( $p_colors['light_canvas'] ); ?> 50%, <?php echo esc_attr( $p_colors['dark_canvas'] ); ?> 50%);"
									>
										<span class="man-preset-swatch-half man-preserve-color wp-dark-mode-ignore" style="background-color: <?php echo esc_attr( $p_colors['light_canvas'] ); ?>;"></span>
										<span class="man-preset-swatch-half man-preserve-color wp-dark-mode-ignore" style="background-color: <?php echo esc_attr( $p_colors['dark_canvas'] ); ?>;"></span>
									</span>
									<span class="man-preset-accent-dot man-preserve-color wp-dark-mode-ignore" style="background-color: <?php echo esc_attr( $p_colors['accent_color'] ); ?>;"></span>
								</span>
								<span class="man-preset-meta">
									<strong><?php echo esc_html( $preset['label'] ); ?></strong>
									<small><?php echo esc_html( $preset['description'] ); ?></small>
								</span>
							</button>
						<?php endforeach; ?>
					</div>
				</div>

				<div class="man-color-grid">
					<fieldset class="man-color-group" data-section="dark_palette">
						<legend>
							<span><?php echo esc_html( I18n::t( 'Accent & Dark Mode' ) ); ?></span>
							<button type="button" class="button button-small man-section-reset-btn" data-reset-section="dark_palette">
								<?php echo esc_html( I18n::t( 'Reset dark palette' ) ); ?>
							</button>
						</legend>
						<?php
						$this->render_color_input( $key, 'accent_color', __( 'Primary accent', 'modern-admin-nav' ), (string) $opts['accent_color'], (string) $defaults['accent_color'] );
						$this->render_color_input( $key, 'dark_canvas', __( 'Dark canvas', 'modern-admin-nav' ), (string) $opts['dark_canvas'], (string) $defaults['dark_canvas'] );
						$this->render_color_input( $key, 'dark_surface', __( 'Dark cards', 'modern-admin-nav' ), (string) $opts['dark_surface'], (string) $defaults['dark_surface'] );
						$this->render_color_input( $key, 'dark_surface_subtle', __( 'Dark subtle / inputs', 'modern-admin-nav' ), (string) $opts['dark_surface_subtle'], (string) $defaults['dark_surface_subtle'] );
						$this->render_color_input( $key, 'dark_sidebar', __( 'Dark sidebar', 'modern-admin-nav' ), (string) $opts['dark_sidebar'], (string) $defaults['dark_sidebar'] );
						$this->render_color_input( $key, 'dark_menu_active_bg', I18n::t( 'Dark active menu background' ), (string) $opts['dark_menu_active_bg'], (string) $defaults['dark_menu_active_bg'] );
						$this->render_color_input( $key, 'dark_submenu_bg', I18n::t( 'Dark submenu background' ), (string) $opts['dark_submenu_bg'], (string) $defaults['dark_submenu_bg'] );
						$this->render_color_input( $key, 'dark_border', __( 'Dark borders', 'modern-admin-nav' ), (string) $opts['dark_border'], (string) $defaults['dark_border'] );
						$this->render_color_input( $key, 'dark_text', __( 'Dark text', 'modern-admin-nav' ), (string) $opts['dark_text'], (string) $defaults['dark_text'] );
						$this->render_color_input( $key, 'dark_text_muted', __( 'Dark muted text', 'modern-admin-nav' ), (string) $opts['dark_text_muted'], (string) $defaults['dark_text_muted'] );
						$this->render_color_input( $key, 'dark_link', __( 'Dark links', 'modern-admin-nav' ), (string) $opts['dark_link'], (string) $defaults['dark_link'] );
						?>
					</fieldset>
					<fieldset class="man-color-group" data-section="light_palette">
						<legend>
							<span><?php esc_html_e( 'Light Mode', 'modern-admin-nav' ); ?></span>
							<button type="button" class="button button-small man-section-reset-btn" data-reset-section="light_palette">
								<?php echo esc_html( I18n::t( 'Reset light palette' ) ); ?>
							</button>
						</legend>
						<?php
						$this->render_color_input( $key, 'light_canvas', __( 'Light canvas', 'modern-admin-nav' ), (string) $opts['light_canvas'], (string) $defaults['light_canvas'] );
						$this->render_color_input( $key, 'light_surface', __( 'Light cards', 'modern-admin-nav' ), (string) $opts['light_surface'], (string) $defaults['light_surface'] );
						$this->render_color_input( $key, 'light_surface_subtle', __( 'Light subtle / inputs', 'modern-admin-nav' ), (string) $opts['light_surface_subtle'], (string) $defaults['light_surface_subtle'] );
						$this->render_color_input( $key, 'light_sidebar', __( 'Light sidebar', 'modern-admin-nav' ), (string) $opts['light_sidebar'], (string) $defaults['light_sidebar'] );
						$this->render_color_input( $key, 'light_menu_active_bg', I18n::t( 'Light active menu background' ), (string) $opts['light_menu_active_bg'], (string) $defaults['light_menu_active_bg'] );
						$this->render_color_input( $key, 'light_submenu_bg', I18n::t( 'Light submenu background' ), (string) $opts['light_submenu_bg'], (string) $defaults['light_submenu_bg'] );
						$this->render_color_input( $key, 'light_border', __( 'Light borders', 'modern-admin-nav' ), (string) $opts['light_border'], (string) $defaults['light_border'] );
						$this->render_color_input( $key, 'light_text', __( 'Light text', 'modern-admin-nav' ), (string) $opts['light_text'], (string) $defaults['light_text'] );
						$this->render_color_input( $key, 'light_text_muted', __( 'Light muted text', 'modern-admin-nav' ), (string) $opts['light_text_muted'], (string) $defaults['light_text_muted'] );
						$this->render_color_input( $key, 'light_link', __( 'Light links', 'modern-admin-nav' ), (string) $opts['light_link'], (string) $defaults['light_link'] );
						?>
					</fieldset>
				</div>

				<div class="man-section-header">
					<h2><?php echo esc_html( I18n::t( 'Loading Animations' ) ); ?></h2>
					<button type="button" class="button button-small man-section-reset-btn" data-reset-section="loader">
						<?php echo esc_html( I18n::t( 'Reset section' ) ); ?>
					</button>
				</div>

				<div class="man-loader-settings-box" data-section="loader">
					<p class="description">
						<?php echo esc_html( I18n::t( 'Show a subtle transition animation when switching pages, saving settings, or activating and updating plugins.' ) ); ?>
					</p>

					<div class="man-loader-top-row">
						<?php $this->render_feature_checkbox( $key, 'loader_enabled', I18n::t( 'Enable loading animations' ), ! empty( $opts['loader_enabled'] ), ! empty( $defaults['loader_enabled'] ) ); ?>
						<button type="button" id="man-preview-loader-btn" class="button button-secondary">
							<?php echo esc_html( I18n::t( 'Preview loader' ) ); ?>
						</button>
					</div>

					<h3 class="man-loader-subhead"><?php echo esc_html( I18n::t( 'Loader style' ) ); ?></h3>
					<div class="man-loader-grid" role="radiogroup" aria-label="<?php echo esc_attr( I18n::t( 'Loader style' ) ); ?>">
						<?php foreach ( $loader_styles as $style_id => $style_meta ) : ?>
							<?php $is_selected = ( (string) $opts['loader_style'] === $style_id ); ?>
							<label class="man-loader-card<?php echo $is_selected ? ' is-active' : ''; ?>" data-loader-style="<?php echo esc_attr( $style_id ); ?>">
								<input
									type="radio"
									class="screen-reader-text"
									name="<?php echo esc_attr( $key ); ?>[loader_style]"
									value="<?php echo esc_attr( $style_id ); ?>"
									data-field="loader_style"
									data-default="<?php echo esc_attr( (string) $defaults['loader_style'] ); ?>"
									<?php checked( $is_selected ); ?>
								/>
								<span class="man-loader-preview man-loader-preview-<?php echo esc_attr( $style_id ); ?>" aria-hidden="true">
									<?php if ( 'topbar' === $style_id || 'topbar_safe' === $style_id ) : ?>
										<span class="man-mini-topbar<?php echo 'topbar_safe' === $style_id ? ' man-mini-topbar-safe' : ''; ?>"><span></span></span>
									<?php elseif ( 'spinner' === $style_id ) : ?>
										<span class="man-anim-spinner"></span>
									<?php elseif ( 'dots' === $style_id ) : ?>
										<span class="man-anim-dots"><span></span><span></span><span></span></span>
									<?php elseif ( 'pulse' === $style_id ) : ?>
										<span class="man-anim-pulse"></span>
									<?php elseif ( 'wave' === $style_id ) : ?>
										<span class="man-anim-wave"><span></span><span></span><span></span><span></span></span>
									<?php else : ?>
										<span class="man-mini-card"><span class="man-anim-spinner man-anim-spinner-sm"></span></span>
									<?php endif; ?>
								</span>
								<span class="man-preset-meta">
									<strong><?php echo esc_html( $style_meta['label'] ); ?></strong>
									<small><?php echo esc_html( $style_meta['description'] ); ?></small>
								</span>
							</label>
						<?php endforeach; ?>
					</div>

					<table class="form-table man-loader-options-table" role="presentation">
						<tbody>
							<tr>
								<th scope="row"><label for="man-loader-backdrop"><?php echo esc_html( I18n::t( 'Loader backdrop' ) ); ?></label></th>
								<td>
									<div class="man-inline-field">
										<select id="man-loader-backdrop" name="<?php echo esc_attr( $key ); ?>[loader_backdrop]" data-field="loader_backdrop" data-default="<?php echo esc_attr( (string) $defaults['loader_backdrop'] ); ?>">
											<option value="none" <?php selected( $opts['loader_backdrop'], 'none' ); ?>><?php echo esc_html( I18n::t( 'No backdrop (indicator only)' ) ); ?></option>
											<option value="translucent" <?php selected( $opts['loader_backdrop'], 'translucent' ); ?>><?php echo esc_html( I18n::t( 'Semi-transparent backdrop' ) ); ?></option>
											<option value="blur" <?php selected( $opts['loader_backdrop'], 'blur' ); ?>><?php echo esc_html( I18n::t( 'Semi-transparent with blur' ) ); ?></option>
										</select>
										<?php $this->render_reset_icon_button( 'loader_backdrop', (string) $defaults['loader_backdrop'], I18n::t( 'Loader backdrop' ), $opts['loader_backdrop'] === $defaults['loader_backdrop'] ); ?>
									</div>
								</td>
							</tr>
							<tr>
								<th scope="row"><label for="man-loader-size"><?php echo esc_html( I18n::t( 'Loader size' ) ); ?></label></th>
								<td>
									<div class="man-inline-field">
										<div class="man-range-control">
											<input id="man-loader-size" class="man-range-input" type="range" min="80" max="220" step="5" name="<?php echo esc_attr( $key ); ?>[loader_size]" value="<?php echo esc_attr( (string) (int) $opts['loader_size'] ); ?>" data-field="loader_size" data-default="<?php echo esc_attr( (string) (int) $defaults['loader_size'] ); ?>" data-unit="%" />
											<output for="man-loader-size" class="man-range-value"><?php echo esc_html( (string) (int) $opts['loader_size'] ); ?>%</output>
										</div>
										<?php $this->render_reset_icon_button( 'loader_size', (string) (int) $defaults['loader_size'], I18n::t( 'Loader size' ), (int) $opts['loader_size'] === (int) $defaults['loader_size'] ); ?>
									</div>
								</td>
							</tr>
							<tr>
								<th scope="row"><label for="man-loader-topbar-speed"><?php echo esc_html( I18n::t( 'Top bar animation speed' ) ); ?></label></th>
								<td>
									<div class="man-inline-field">
										<div class="man-range-control">
											<input id="man-loader-topbar-speed" class="man-range-input" type="range" min="400" max="3000" step="50" name="<?php echo esc_attr( $key ); ?>[loader_topbar_speed]" value="<?php echo esc_attr( (string) (int) $opts['loader_topbar_speed'] ); ?>" data-field="loader_topbar_speed" data-default="<?php echo esc_attr( (string) (int) $defaults['loader_topbar_speed'] ); ?>" data-unit="ms" />
											<output for="man-loader-topbar-speed" class="man-range-value"><?php echo esc_html( (string) (int) $opts['loader_topbar_speed'] ); ?>ms</output>
										</div>
										<?php $this->render_reset_icon_button( 'loader_topbar_speed', (string) (int) $defaults['loader_topbar_speed'], I18n::t( 'Top bar animation speed' ), (int) $opts['loader_topbar_speed'] === (int) $defaults['loader_topbar_speed'] ); ?>
									</div>
									<p class="description"><?php echo esc_html( I18n::t( 'Lower values scroll faster across the top bar (default: 1150ms). Applies to both top bar styles.' ) ); ?></p>
								</td>
							</tr>
							<tr>
								<th scope="row"><label for="man-loader-close-delay-preset"><?php echo esc_html( I18n::t( 'Show close button after' ) ); ?></label></th>
								<td>
									<?php
									$delay_val     = (int) $opts['loader_close_delay'];
									$delay_presets = array( 15, 30, 60, 120, 180, 240, 300, 420, 600, 0 );
									$is_custom     = ! in_array( $delay_val, $delay_presets, true );
									?>
									<div class="man-inline-field">
										<select id="man-loader-close-delay-preset" aria-label="<?php echo esc_attr( I18n::t( 'Show close button after' ) ); ?>">
											<option value="15" <?php selected( ! $is_custom && 15 === $delay_val ); ?>><?php echo esc_html( I18n::t( '15 seconds' ) ); ?></option>
											<option value="30" <?php selected( ! $is_custom && 30 === $delay_val ); ?>><?php echo esc_html( I18n::t( '30 seconds' ) ); ?></option>
											<option value="60" <?php selected( ! $is_custom && 60 === $delay_val ); ?>><?php echo esc_html( I18n::t( '1 minute' ) ); ?></option>
											<option value="120" <?php selected( ! $is_custom && 120 === $delay_val ); ?>><?php echo esc_html( I18n::t( '2 minutes (default)' ) ); ?></option>
											<option value="180" <?php selected( ! $is_custom && 180 === $delay_val ); ?>><?php echo esc_html( I18n::t( '3 minutes' ) ); ?></option>
											<option value="240" <?php selected( ! $is_custom && 240 === $delay_val ); ?>><?php echo esc_html( I18n::t( '4 minutes' ) ); ?></option>
											<option value="300" <?php selected( ! $is_custom && 300 === $delay_val ); ?>><?php echo esc_html( I18n::t( '5 minutes' ) ); ?></option>
											<option value="420" <?php selected( ! $is_custom && 420 === $delay_val ); ?>><?php echo esc_html( I18n::t( '7 minutes' ) ); ?></option>
											<option value="600" <?php selected( ! $is_custom && 600 === $delay_val ); ?>><?php echo esc_html( I18n::t( '10 minutes' ) ); ?></option>
											<option value="custom" <?php selected( $is_custom ); ?>><?php echo esc_html( I18n::t( 'Custom interval…' ) ); ?></option>
											<option value="0" <?php selected( ! $is_custom && 0 === $delay_val ); ?>><?php echo esc_html( I18n::t( 'Never (hide close button)' ) ); ?></option>
										</select>
										<span id="man-loader-close-delay-custom-wrap" class="man-close-delay-custom" <?php echo $is_custom ? '' : 'hidden'; ?>>
											<input
												id="man-loader-close-delay"
												type="number"
												class="small-text"
												min="0"
												max="3600"
												step="1"
												name="<?php echo esc_attr( $key ); ?>[loader_close_delay]"
												value="<?php echo esc_attr( (string) $delay_val ); ?>"
												data-field="loader_close_delay"
												data-default="<?php echo esc_attr( (string) (int) $defaults['loader_close_delay'] ); ?>"
												aria-label="<?php echo esc_attr( I18n::t( 'Custom delay in seconds' ) ); ?>"
											/>
											<span class="man-close-delay-unit"><?php echo esc_html( I18n::t( 'seconds' ) ); ?></span>
										</span>
										<?php $this->render_reset_icon_button( 'loader_close_delay', (string) (int) $defaults['loader_close_delay'], I18n::t( 'Show close button after' ), $delay_val === (int) $defaults['loader_close_delay'] ); ?>
									</div>
									<p class="description"><?php echo esc_html( I18n::t( 'If loading takes longer than this delay, a close (×) button appears so you can dismiss it manually (custom: 5–3600 seconds).' ) ); ?></p>
								</td>
							</tr>
							<tr>
								<th scope="row"><?php echo esc_html( I18n::t( 'Triggers' ) ); ?></th>
								<td class="man-features-list">
									<?php
									$this->render_feature_checkbox( $key, 'loader_on_navigation', I18n::t( 'Show on page navigation (menus and internal admin links)' ), ! empty( $opts['loader_on_navigation'] ), ! empty( $defaults['loader_on_navigation'] ) );
									$this->render_feature_checkbox( $key, 'loader_on_actions', I18n::t( 'Show on buttons and plugin actions (Save, Update, Activate, Deactivate, Delete)' ), ! empty( $opts['loader_on_actions'] ), ! empty( $defaults['loader_on_actions'] ) );
									$this->render_feature_checkbox( $key, 'loader_show_label', I18n::t( 'Show contextual status label inside loader' ), ! empty( $opts['loader_show_label'] ), ! empty( $defaults['loader_show_label'] ) );
									?>
								</td>
							</tr>
						</tbody>
					</table>
				</div>

				<?php submit_button( I18n::t( 'Save settings' ) ); ?>
				<div id="man-floating-save-bar" class="man-floating-save-bar" role="status" aria-live="polite" hidden>
					<div class="man-floating-save-status">
						<span class="man-unsaved-dot" aria-hidden="true"></span>
						<span><?php echo esc_html( I18n::t( 'Unsaved changes' ) ); ?></span>
					</div>
					<div class="man-floating-save-actions">
						<button type="button" class="button button-secondary man-preview-toggle-btn is-active" aria-pressed="true">
							<span class="man-preview-toggle-label"><?php echo esc_html( I18n::t( 'Live preview ON' ) ); ?></span>
						</button>
						<button type="button" class="button button-secondary man-discard-btn"><?php echo esc_html( I18n::t( 'Discard changes' ) ); ?></button>
						<button type="submit" class="button button-primary"><?php echo esc_html( I18n::t( 'Save settings' ) ); ?></button>
					</div>
				</div>
			</form>

			<hr class="man-settings-divider" />
			<form method="post" action="<?php echo esc_url( admin_url( 'admin-post.php' ) ); ?>" class="man-reset-form">
				<input type="hidden" name="action" value="man_reset_settings" />
				<?php wp_nonce_field( 'man_reset_settings', 'man_reset_nonce' ); ?>
				<button type="submit" class="button button-secondary man-reset-btn" data-confirm="<?php echo esc_attr( I18n::t( 'Reset all Modern Admin Nav settings to defaults?' ) ); ?>">
					<?php echo esc_html( I18n::t( 'Reset all settings' ) ); ?>
				</button>
				<p class="description"><?php echo esc_html( I18n::t( 'Restores default colors, layout, logo options, and preferences without uninstalling the plugin.' ) ); ?></p>
			</form>
		</div>
		<?php
	}

	public function handle_reset_settings(): void {
		if ( ! current_user_can( 'manage_options' ) ) {
			wp_die( esc_html( I18n::t( 'You do not have permission to access this page.' ) ) );
		}
		check_admin_referer( 'man_reset_settings', 'man_reset_nonce' );

		$section = isset( $_POST['man_reset_section'] ) ? sanitize_key( wp_unslash( $_POST['man_reset_section'] ) ) : '';
		$field   = isset( $_POST['man_reset_field'] ) ? sanitize_key( wp_unslash( $_POST['man_reset_field'] ) ) : '';

		if ( '' !== $field && $this->settings->reset_field( $field ) ) {
			$flag = 'field';
		} elseif ( '' !== $section && $this->settings->reset_section( $section ) ) {
			$flag = 'section';
		} else {
			$defaults = Settings::get_defaults();
			update_option( Settings::OPTION_KEY, $defaults, false );
			$this->settings->set_user_theme( get_current_user_id(), (string) $defaults['default_theme'] );
			$flag = '1';
		}

		$redirect = add_query_arg(
			array(
				'page'      => self::MENU_SLUG,
				'man-reset' => $flag,
			),
			admin_url( 'options-general.php' )
		);
		wp_safe_redirect( $redirect );
		exit;
	}

	public function render_profile_field( WP_User $user ): void {
		$current = $this->settings->get_user_theme( $user->ID );
		wp_nonce_field( 'man_save_user_pref_' . $user->ID, 'man_user_pref_nonce' );
		?>
		<h2><?php esc_html_e( 'Modern Admin Nav', 'modern-admin-nav' ); ?></h2>
		<table class="form-table" role="presentation">
			<tr>
				<th><label for="man-user-theme"><?php esc_html_e( 'Dashboard theme', 'modern-admin-nav' ); ?></label></th>
				<td>
					<select id="man-user-theme" name="man_theme_preference">
						<option value="system" <?php selected( $current, 'system' ); ?>><?php esc_html_e( 'Follow OS preference', 'modern-admin-nav' ); ?></option>
						<option value="light" <?php selected( $current, 'light' ); ?>><?php esc_html_e( 'Light', 'modern-admin-nav' ); ?></option>
						<option value="dark" <?php selected( $current, 'dark' ); ?>><?php esc_html_e( 'Dark', 'modern-admin-nav' ); ?></option>
					</select>
				</td>
			</tr>
		</table>
		<?php
	}

	public function save_profile_field( int $user_id ): void {
		if ( ! current_user_can( 'edit_user', $user_id ) ) {
			return;
		}
		if ( ! isset( $_POST['man_user_pref_nonce'] ) ) {
			return;
		}
		$nonce = sanitize_text_field( wp_unslash( $_POST['man_user_pref_nonce'] ) );
		if ( ! wp_verify_nonce( $nonce, 'man_save_user_pref_' . $user_id ) ) {
			return;
		}
		if ( isset( $_POST['man_theme_preference'] ) ) {
			$pref = sanitize_key( wp_unslash( $_POST['man_theme_preference'] ) );
			$this->settings->set_user_theme( $user_id, $pref );
		}
	}
}
