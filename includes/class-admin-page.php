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
		add_action( 'admin_menu', array( $this, 'add_options_page' ) );
		add_action( 'admin_post_man_reset_settings', array( $this, 'handle_reset_settings' ) );
		add_action( 'show_user_profile', array( $this, 'render_profile_field' ) );
		add_action( 'edit_user_profile', array( $this, 'render_profile_field' ) );
		add_action( 'personal_options_update', array( $this, 'save_profile_field' ) );
		add_action( 'edit_user_profile_update', array( $this, 'save_profile_field' ) );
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

	private function render_color_input( string $key, string $field, string $label, string $value ): void {
		$id = 'man-' . str_replace( '_', '-', $field );
		?>
		<div class="man-color-field">
			<label for="<?php echo esc_attr( $id ); ?>"><?php echo esc_html( $label ); ?></label>
			<div class="man-color-control">
				<input id="<?php echo esc_attr( $id ); ?>" type="color" class="man-swatch-preview" name="<?php echo esc_attr( $key ); ?>[<?php echo esc_attr( $field ); ?>]" value="<?php echo esc_attr( $value ); ?>" />
				<code class="man-color-hex"><?php echo esc_html( $value ); ?></code>
			</div>
		</div>
		<?php
	}

	public function render_page(): void {
		if ( ! current_user_can( 'manage_options' ) ) {
			wp_die( esc_html__( 'You do not have permission to access this page.', 'modern-admin-nav' ) );
		}

		$opts      = $this->settings->get_all();
		$wpdm_live = $this->wp_dark_mode->is_active_plugin();
		$key       = Settings::OPTION_KEY;
		?>
		<div class="wrap man-settings-wrap">
			<h1><?php echo esc_html__( 'Modern Admin Nav', 'modern-admin-nav' ); ?></h1>
			<?php if ( isset( $_GET['man-reset'] ) && '1' === sanitize_key( wp_unslash( $_GET['man-reset'] ) ) ) : // phpcs:ignore WordPress.Security.NonceVerification.Recommended ?>
				<div class="notice notice-success is-dismissible"><p><?php echo esc_html( I18n::t( 'Settings restored to defaults.' ) ); ?></p></div>
			<?php endif; ?>
			<p class="description">
				<?php echo esc_html__( 'Configure the WordPress 7.2 admin shell, full light/dark color palette, custom admin bar logo, and WP Dark Mode bridge.', 'modern-admin-nav' ); ?>
			</p>

			<form method="post" action="options.php" class="man-settings-form">
				<?php settings_fields( 'man_settings_group' ); ?>

				<h2><?php esc_html_e( 'General & Navigation', 'modern-admin-nav' ); ?></h2>
				<table class="form-table" role="presentation">
					<tbody>
						<tr>
							<th scope="row"><label for="man-default-theme"><?php esc_html_e( 'Default theme mode', 'modern-admin-nav' ); ?></label></th>
							<td>
								<select id="man-default-theme" name="<?php echo esc_attr( $key ); ?>[default_theme]">
									<option value="light" <?php selected( $opts['default_theme'], 'light' ); ?>><?php esc_html_e( 'Light', 'modern-admin-nav' ); ?></option>
									<option value="dark" <?php selected( $opts['default_theme'], 'dark' ); ?>><?php esc_html_e( 'Dark', 'modern-admin-nav' ); ?></option>
									<option value="system" <?php selected( $opts['default_theme'], 'system' ); ?>><?php esc_html_e( 'Follow OS preference', 'modern-admin-nav' ); ?></option>
								</select>
							</td>
						</tr>
						<tr>
							<th scope="row"><label for="man-sidebar-width"><?php esc_html_e( 'Sidebar width (px)', 'modern-admin-nav' ); ?></label></th>
							<td>
								<input id="man-sidebar-width" type="number" min="200" max="320" step="2" name="<?php echo esc_attr( $key ); ?>[sidebar_width]" value="<?php echo esc_attr( (string) (int) $opts['sidebar_width'] ); ?>" />
							</td>
						</tr>
						<tr>
							<th scope="row"><label for="man-menu-font-size"><?php echo esc_html( I18n::t( 'Menu font size' ) ); ?></label></th>
							<td>
								<div class="man-range-control">
									<input id="man-menu-font-size" class="man-range-input" type="range" min="12" max="18" step="1" name="<?php echo esc_attr( $key ); ?>[menu_font_size]" value="<?php echo esc_attr( (string) (int) $opts['menu_font_size'] ); ?>" />
									<output for="man-menu-font-size" class="man-range-value"><?php echo esc_html( (string) (int) $opts['menu_font_size'] ); ?>px</output>
								</div>
							</td>
						</tr>
						<tr>
							<th scope="row"><label for="man-menu-density"><?php esc_html_e( 'Menu density', 'modern-admin-nav' ); ?></label></th>
							<td>
								<select id="man-menu-density" name="<?php echo esc_attr( $key ); ?>[menu_density]">
									<option value="compact" <?php selected( $opts['menu_density'], 'compact' ); ?>><?php esc_html_e( 'Compact', 'modern-admin-nav' ); ?></option>
									<option value="standard" <?php selected( $opts['menu_density'], 'standard' ); ?>><?php esc_html_e( 'Standard', 'modern-admin-nav' ); ?></option>
									<option value="comfortable" <?php selected( $opts['menu_density'], 'comfortable' ); ?>><?php esc_html_e( 'Comfortable', 'modern-admin-nav' ); ?></option>
								</select>
							</td>
						</tr>
						<tr>
							<th scope="row"><label for="man-scrollbar-style"><?php esc_html_e( 'Sidebar scrollbar', 'modern-admin-nav' ); ?></label></th>
							<td>
								<select id="man-scrollbar-style" name="<?php echo esc_attr( $key ); ?>[scrollbar_style]">
									<option value="thin" <?php selected( $opts['scrollbar_style'], 'thin' ); ?>><?php esc_html_e( 'Slim custom', 'modern-admin-nav' ); ?></option>
									<option value="auto" <?php selected( $opts['scrollbar_style'], 'auto' ); ?>><?php esc_html_e( 'Native browser', 'modern-admin-nav' ); ?></option>
									<option value="hidden" <?php selected( $opts['scrollbar_style'], 'hidden' ); ?>><?php esc_html_e( 'Hidden (still scrollable)', 'modern-admin-nav' ); ?></option>
								</select>
							</td>
						</tr>
						<tr>
							<th scope="row"><?php esc_html_e( 'Features', 'modern-admin-nav' ); ?></th>
							<td>
								<label><input type="checkbox" name="<?php echo esc_attr( $key ); ?>[enable_sidebar_search]" value="1" <?php checked( $opts['enable_sidebar_search'] ); ?> /> <?php esc_html_e( 'Enable quick filter inside left sidebar', 'modern-admin-nav' ); ?></label><br />
								<label><input type="checkbox" name="<?php echo esc_attr( $key ); ?>[remember_scroll_position]" value="1" <?php checked( $opts['remember_scroll_position'] ); ?> /> <?php esc_html_e( 'Remember sidebar scroll offset across page loads', 'modern-admin-nav' ); ?></label><br />
								<label><input type="checkbox" name="<?php echo esc_attr( $key ); ?>[expand_active_submenu]" value="1" <?php checked( $opts['expand_active_submenu'] ); ?> /> <?php echo esc_html( I18n::t( 'Auto-expand active submenu (off keeps sidebar compact)' ) ); ?></label><br />
								<label><input type="checkbox" name="<?php echo esc_attr( $key ); ?>[enable_hover_submenus]" value="1" <?php checked( $opts['enable_hover_submenus'] ); ?> /> <?php echo esc_html( I18n::t( 'Show floating submenus on hover (off = click to expand inline)' ) ); ?></label><br />
								<label><input type="checkbox" name="<?php echo esc_attr( $key ); ?>[enable_admin_bar_toggle]" value="1" <?php checked( $opts['enable_admin_bar_toggle'] ); ?> /> <?php echo esc_html( I18n::t( 'Show dark mode toggle in top admin bar' ) ); ?></label><br />
								<label><input type="checkbox" name="<?php echo esc_attr( $key ); ?>[show_footer_info]" value="1" <?php checked( $opts['show_footer_info'] ); ?> /> <?php echo esc_html( I18n::t( 'Show PHP, memory, WP Memory, and IP info in admin footer (admins only)' ) ); ?></label><br />
								<label><input type="checkbox" name="<?php echo esc_attr( $key ); ?>[wp_dark_mode_sync]" value="1" <?php checked( $opts['wp_dark_mode_sync'] ); ?> /> <?php echo esc_html( I18n::t( 'Synchronize with WP Dark Mode' ) ); ?></label><br />
								<label><input type="checkbox" name="<?php echo esc_attr( $key ); ?>[preserve_accent_contrast]" value="1" <?php checked( $opts['preserve_accent_contrast'] ); ?> /> <?php echo esc_html( I18n::t( 'Exclude active accent buttons from color inversion' ) ); ?></label><br />
								<label><input type="checkbox" name="<?php echo esc_attr( $key ); ?>[sync_editor_iframe]" value="1" <?php checked( $opts['sync_editor_iframe'] ); ?> /> <?php echo esc_html( I18n::t( 'Propagate dark mode tokens into Block/Site Editor iframe' ) ); ?></label><br />
								<label><input type="checkbox" name="<?php echo esc_attr( $key ); ?>[delete_data_on_uninstall]" value="1" <?php checked( $opts['delete_data_on_uninstall'] ); ?> /> <?php echo esc_html( I18n::t( 'Delete all plugin data on uninstall (settings and user preferences)' ) ); ?></label>
								<p class="description">
									<?php
									echo $wpdm_live
										? esc_html__( 'WP Dark Mode detected: bidirectional bridge is active.', 'modern-admin-nav' )
										: esc_html__( 'WP Dark Mode not active. Built-in dark mode persists cleanly via cookie, localStorage, and user meta.', 'modern-admin-nav' );
									?>
								</p>
							</td>
						</tr>
					</tbody>
				</table>

				<h2><?php echo esc_html( I18n::t( 'Custom Admin Bar Logo' ) ); ?></h2>
				<table class="form-table" role="presentation">
					<tbody>
						<tr>
							<th scope="row"><?php echo esc_html( I18n::t( 'Enable logo' ) ); ?></th>
							<td>
								<label><input type="checkbox" id="man-custom-logo-enabled" name="<?php echo esc_attr( $key ); ?>[custom_logo_enabled]" value="1" <?php checked( $opts['custom_logo_enabled'] ); ?> /> <?php echo esc_html( I18n::t( 'Show custom logo inside the top admin bar' ) ); ?></label>
							</td>
						</tr>
						<tr>
							<th scope="row"><label for="man-custom-logo-url"><?php echo esc_html( I18n::t( 'Logo image URL' ) ); ?></label></th>
							<td>
								<input id="man-custom-logo-url" type="url" class="regular-text" name="<?php echo esc_attr( $key ); ?>[custom_logo_url]" value="<?php echo esc_url( (string) $opts['custom_logo_url'] ); ?>" placeholder="https://..." />
								<button type="button" class="button man-pick-logo-btn" data-target="man-custom-logo-url"><?php echo esc_html( I18n::t( 'Choose from Media Library' ) ); ?></button>
								<button type="button" class="button man-clear-logo-btn" data-target="man-custom-logo-url"><?php echo esc_html( I18n::t( 'Remove' ) ); ?></button>
							</td>
						</tr>
						<tr>
							<th scope="row"><label for="man-custom-logo-position"><?php echo esc_html( I18n::t( 'Position' ) ); ?></label></th>
							<td>
								<select id="man-custom-logo-position" name="<?php echo esc_attr( $key ); ?>[custom_logo_position]">
									<option value="top-left" <?php selected( $opts['custom_logo_position'], 'top-left' ); ?>><?php echo esc_html( I18n::t( 'Top left (replace site name & WP logo)' ) ); ?></option>
									<option value="top-right" <?php selected( $opts['custom_logo_position'], 'top-right' ); ?>><?php echo esc_html( I18n::t( 'Top right (next to profile)' ) ); ?></option>
								</select>
							</td>
						</tr>
						<tr>
							<th scope="row"><label for="man-custom-logo-height"><?php echo esc_html( I18n::t( 'Logo size (height)' ) ); ?></label></th>
							<td>
								<div class="man-range-control">
									<input id="man-custom-logo-height" class="man-range-input" type="range" min="16" max="42" step="1" name="<?php echo esc_attr( $key ); ?>[custom_logo_height]" value="<?php echo esc_attr( (string) (int) $opts['custom_logo_height'] ); ?>" />
									<output for="man-custom-logo-height" class="man-range-value"><?php echo esc_html( (string) (int) $opts['custom_logo_height'] ); ?>px</output>
								</div>
							</td>
						</tr>
						<tr>
							<th scope="row"><label for="man-custom-logo-frame"><?php esc_html_e( 'Frame shape', 'modern-admin-nav' ); ?></label></th>
							<td>
								<select id="man-custom-logo-frame" name="<?php echo esc_attr( $key ); ?>[custom_logo_frame]">
									<option value="none" <?php selected( $opts['custom_logo_frame'], 'none' ); ?>><?php esc_html_e( 'None', 'modern-admin-nav' ); ?></option>
									<option value="rounded" <?php selected( $opts['custom_logo_frame'], 'rounded' ); ?>><?php esc_html_e( 'Rounded', 'modern-admin-nav' ); ?></option>
									<option value="circle" <?php selected( $opts['custom_logo_frame'], 'circle' ); ?>><?php esc_html_e( 'Circle', 'modern-admin-nav' ); ?></option>
								</select>
							</td>
						</tr>
						<tr>
							<th scope="row"><label for="man-custom-logo-alt"><?php esc_html_e( 'Alt text', 'modern-admin-nav' ); ?></label></th>
							<td>
								<input id="man-custom-logo-alt" type="text" class="regular-text" name="<?php echo esc_attr( $key ); ?>[custom_logo_alt]" value="<?php echo esc_attr( (string) $opts['custom_logo_alt'] ); ?>" placeholder="<?php echo esc_attr( (string) get_bloginfo( 'name' ) ); ?>" />
							</td>
						</tr>
						<tr>
							<th scope="row"><label for="man-custom-logo-link"><?php esc_html_e( 'Link URL (optional)', 'modern-admin-nav' ); ?></label></th>
							<td>
								<input id="man-custom-logo-link" type="url" class="regular-text" name="<?php echo esc_attr( $key ); ?>[custom_logo_link]" value="<?php echo esc_url( (string) $opts['custom_logo_link'] ); ?>" placeholder="<?php echo esc_attr( admin_url() ); ?>" />
							</td>
						</tr>
					</tbody>
				</table>

				<h2><?php echo esc_html( I18n::t( 'Color Palette' ) ); ?></h2>
				<div class="man-color-grid">
					<fieldset class="man-color-group">
						<legend><?php echo esc_html( I18n::t( 'Accent & Dark Mode' ) ); ?></legend>
						<?php
						$this->render_color_input( $key, 'accent_color', __( 'Primary accent', 'modern-admin-nav' ), (string) $opts['accent_color'] );
						$this->render_color_input( $key, 'dark_canvas', __( 'Dark canvas', 'modern-admin-nav' ), (string) $opts['dark_canvas'] );
						$this->render_color_input( $key, 'dark_surface', __( 'Dark cards', 'modern-admin-nav' ), (string) $opts['dark_surface'] );
						$this->render_color_input( $key, 'dark_surface_subtle', __( 'Dark subtle / inputs', 'modern-admin-nav' ), (string) $opts['dark_surface_subtle'] );
						$this->render_color_input( $key, 'dark_sidebar', __( 'Dark sidebar', 'modern-admin-nav' ), (string) $opts['dark_sidebar'] );
						$this->render_color_input( $key, 'dark_menu_active_bg', I18n::t( 'Dark active menu background' ), (string) $opts['dark_menu_active_bg'] );
						$this->render_color_input( $key, 'dark_submenu_bg', I18n::t( 'Dark submenu background' ), (string) $opts['dark_submenu_bg'] );
						$this->render_color_input( $key, 'dark_border', __( 'Dark borders', 'modern-admin-nav' ), (string) $opts['dark_border'] );
						$this->render_color_input( $key, 'dark_text', __( 'Dark text', 'modern-admin-nav' ), (string) $opts['dark_text'] );
						$this->render_color_input( $key, 'dark_text_muted', __( 'Dark muted text', 'modern-admin-nav' ), (string) $opts['dark_text_muted'] );
						$this->render_color_input( $key, 'dark_link', __( 'Dark links', 'modern-admin-nav' ), (string) $opts['dark_link'] );
						?>
					</fieldset>
					<fieldset class="man-color-group">
						<legend><?php esc_html_e( 'Light Mode', 'modern-admin-nav' ); ?></legend>
						<?php
						$this->render_color_input( $key, 'light_canvas', __( 'Light canvas', 'modern-admin-nav' ), (string) $opts['light_canvas'] );
						$this->render_color_input( $key, 'light_surface', __( 'Light cards', 'modern-admin-nav' ), (string) $opts['light_surface'] );
						$this->render_color_input( $key, 'light_surface_subtle', __( 'Light subtle / inputs', 'modern-admin-nav' ), (string) $opts['light_surface_subtle'] );
						$this->render_color_input( $key, 'light_sidebar', __( 'Light sidebar', 'modern-admin-nav' ), (string) $opts['light_sidebar'] );
						$this->render_color_input( $key, 'light_menu_active_bg', I18n::t( 'Light active menu background' ), (string) $opts['light_menu_active_bg'] );
						$this->render_color_input( $key, 'light_submenu_bg', I18n::t( 'Light submenu background' ), (string) $opts['light_submenu_bg'] );
						$this->render_color_input( $key, 'light_border', __( 'Light borders', 'modern-admin-nav' ), (string) $opts['light_border'] );
						$this->render_color_input( $key, 'light_text', __( 'Light text', 'modern-admin-nav' ), (string) $opts['light_text'] );
						$this->render_color_input( $key, 'light_text_muted', __( 'Light muted text', 'modern-admin-nav' ), (string) $opts['light_text_muted'] );
						$this->render_color_input( $key, 'light_link', __( 'Light links', 'modern-admin-nav' ), (string) $opts['light_link'] );
						?>
					</fieldset>
				</div>

				<?php submit_button( I18n::t( 'Save settings' ) ); ?>
				<div id="man-floating-save-bar" class="man-floating-save-bar" role="status" aria-live="polite" hidden>
					<div class="man-floating-save-status">
						<span class="man-unsaved-dot" aria-hidden="true"></span>
						<span><?php echo esc_html( I18n::t( 'Unsaved changes' ) ); ?></span>
					</div>
					<div class="man-floating-save-actions">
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

		$defaults = Settings::get_defaults();
		update_option( Settings::OPTION_KEY, $defaults, false );
		$this->settings->set_user_theme( get_current_user_id(), (string) $defaults['default_theme'] );

		$redirect = add_query_arg(
			array(
				'page'      => self::MENU_SLUG,
				'man-reset' => '1',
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
						<option value="light" <?php selected( $current, 'light' ); ?>><?php esc_html_e( 'Light', 'modern-admin-nav' ); ?></option>
						<option value="dark" <?php selected( $current, 'dark' ); ?>><?php esc_html_e( 'Dark', 'modern-admin-nav' ); ?></option>
						<option value="system" <?php selected( $current, 'system' ); ?>><?php esc_html_e( 'Follow OS preference', 'modern-admin-nav' ); ?></option>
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
