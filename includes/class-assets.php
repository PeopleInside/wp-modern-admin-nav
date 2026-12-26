<?php
/**
 * Script, style, zero-FOUC bootstrap, custom palette tokens, Block Editor iframe,
 * custom top-right/top-left admin bar logo, and crisp WP 7.2 SVG toggle loader.
 *
 * @package ModernAdminNav
 */

declare(strict_types=1);

namespace ModernAdminNav;

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

final class Assets {

	private ?bool $fresh_system_mode = null;

	public function __construct(
		private readonly Settings $settings,
		private readonly Wp_Dark_Mode_Compat $wp_dark_mode
	) {}

	private function is_fresh_system_activation(): bool {
		if ( null === $this->fresh_system_mode ) {
			$this->fresh_system_mode = (bool) get_transient( 'man_fresh_system_mode' );
		}
		return $this->fresh_system_mode;
	}

	public function register_hooks(): void {
		add_action( 'admin_head', array( $this, 'print_early_theme_script' ), 1 );
		add_action( 'admin_enqueue_scripts', array( $this, 'enqueue_admin_assets' ), 20 );
		add_action( 'customize_controls_print_styles', array( $this, 'print_customizer_early_theme_script' ), 1 );
		add_action( 'customize_controls_enqueue_scripts', array( $this, 'enqueue_customizer_assets' ), 20 );
		add_action( 'enqueue_block_assets', array( $this, 'enqueue_editor_iframe_assets' ) );
		add_action( 'admin_bar_menu', array( $this, 'register_admin_bar_nodes' ), 999 );
	}

	/**
	 * Print the zero-FOUC theme bootstrap inside wp-admin/customize.php <head>
	 * (with the page-load blocking loader disabled for the Customizer UI).
	 */
	public function print_customizer_early_theme_script(): void {
		$this->print_early_theme_script( true );
	}

	/**
	 * Enqueue Modern Admin Nav styles/scripts on wp-admin/customize.php controls UI
	 * (never inside the live frontend preview iframe).
	 */
	public function enqueue_customizer_assets(): void {
		$this->enqueue_admin_assets( 'customize.php' );
	}

	/**
	 * Runs at priority 1 in <head> before paint. Reads cookie, localStorage, and
	 * (only when active) WP Dark Mode attributes strictly checking for 'true' or ''.
	 */
	public function print_early_theme_script( bool $is_customizer = false ): void {
		$opts          = $this->settings->get_all();
		$fresh_system  = $this->is_fresh_system_activation();
		$user_pref     = $fresh_system ? 'system' : $this->settings->get_user_theme( get_current_user_id() );
		$bridge        = $this->wp_dark_mode->get_bridge_config();

		$is_iframe       = defined( 'IFRAME_REQUEST' ) && IFRAME_REQUEST;
		$is_playground   = $this->is_playground_environment();
		$loader_enabled  = ! $is_iframe && ! $is_customizer && ! empty( $opts['loader_enabled'] ) && ! empty( $opts['loader_on_navigation'] );
		$allowed_styles  = array( 'topbar_safe', 'topbar', 'spinner', 'dots', 'pulse', 'wave', 'card' );
		$allowed_backs   = array( 'none', 'translucent', 'blur' );
		$loader_style    = in_array( (string) $opts['loader_style'], $allowed_styles, true ) ? (string) $opts['loader_style'] : 'topbar_safe';
		$loader_backdrop = in_array( (string) $opts['loader_backdrop'], $allowed_backs, true ) ? (string) $opts['loader_backdrop'] : 'translucent';
		$topbar_speed    = max( 400, min( 3000, (int) ( $opts['loader_topbar_speed'] ?? 1150 ) ) );

		$boot = array(
			'isPlayground'       => $is_playground,
			'forceSystem'        => $fresh_system,
			'pref'               => $user_pref,
			'syncWpdm'           => (bool) $opts['wp_dark_mode_sync'],
			'wpdmDetected'       => ( true === $bridge['backendActive'] ),
			'pluginDetected'     => ! empty( $bridge['pluginDetected'] ),
			'wpdmCleanupPending' => ! empty( $bridge['wpdmCleanupPending'] ),
			'storageKeys'        => $bridge['storageKeys'],
			'adminStorageKeys'   => $bridge['adminStorageKeys'],
			'cookies'            => $bridge['cookies'],
			'adminCookies'       => $bridge['adminCookies'],
			'attrs'              => $bridge['attributes'],
			'classes'            => $bridge['classes'],
			'loader'             => array(
				'enabled'       => $loader_enabled,
				'style'         => $loader_style,
				'topbarSpeed'   => $topbar_speed,
				'backdrop'      => $loader_backdrop,
				'showLabel'     => ! empty( $opts['loader_show_label'] ),
				'reducedMotion' => ! empty( $opts['reduced_motion_respect'] ),
				'loadingLabel'  => I18n::t( 'Loading…' ),
				'closeDelay'    => (int) ( $opts['loader_close_delay'] ?? 120 ),
				'closeLabel'    => I18n::t( 'Close loader' ),
			),
		);

		$json = wp_json_encode(
			$boot,
			JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT
		);

		if ( false === $json ) {
			return;
		}

		if ( $loader_enabled ) {
			$accent       = esc_attr( (string) $opts['accent_color'] );
			$light_canvas = esc_attr( (string) $opts['light_canvas'] );
			$light_surf   = esc_attr( (string) $opts['light_surface'] );
			$light_border = esc_attr( (string) $opts['light_border'] );
			$light_text   = esc_attr( (string) $opts['light_text'] );
			$light_subtle = esc_attr( (string) $opts['light_surface_subtle'] );
			$dark_canvas  = esc_attr( (string) $opts['dark_canvas'] );
			$dark_surf    = esc_attr( (string) $opts['dark_surface'] );
			$dark_border  = esc_attr( (string) $opts['dark_border'] );
			$dark_text    = esc_attr( (string) $opts['dark_text'] );
			$dark_subtle  = esc_attr( (string) $opts['dark_surface_subtle'] );
			$loader_scale = number_format( max( 80, min( 220, (int) ( $opts['loader_size'] ?? 220 ) ) ) / 100, 3, '.', '' );

			$critical_css = ":root{--man-accent:{$accent};--man-loader-scale:{$loader_scale};--man-topbar-duration:{$topbar_speed}ms;--man-canvas:{$light_canvas};--man-surface:{$light_surf};--man-surface-subtle:{$light_subtle};--man-border-strong:{$light_border};--man-text:{$light_text};--man-shadow-flyout:0 12px 32px rgba(15,23,42,.14),0 2px 6px rgba(15,23,42,.06);}"
				. "html[data-man-theme=\"dark\"]{--man-canvas:{$dark_canvas};--man-surface:{$dark_surf};--man-surface-subtle:{$dark_subtle};--man-border-strong:{$dark_border};--man-text:{$dark_text};--man-shadow-flyout:0 16px 40px rgba(0,0,0,.55),0 0 0 1px rgba(255,255,255,.08);}"
				. ".man-loader-topbar{position:fixed;top:0;left:0;right:0;height:clamp(3px,calc(3px * var(--man-loader-scale,2.2)),10px);z-index:999999;pointer-events:none;opacity:0;transition:opacity 160ms ease;background:color-mix(in srgb,var(--man-accent) 18%,transparent);overflow:hidden;}"
				. ".man-loader-topbar.is-visible{opacity:1;}"
				. ".man-loader-topbar-fill{position:absolute;top:0;bottom:0;left:0;width:42%;border-radius:999px;background:linear-gradient(90deg,transparent,var(--man-accent),color-mix(in srgb,var(--man-accent) 85%,#fff));animation:man-topbar-slide var(--man-topbar-duration,1150ms) cubic-bezier(.4,0,.2,1) infinite;}"
				. ".man-loader-overlay{position:fixed;inset:0;z-index:999998;display:flex;align-items:center;justify-content:center;opacity:0;visibility:hidden;pointer-events:none;transition:opacity 160ms ease,visibility 160ms ease;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;}"
				. ".man-loader-overlay.is-visible{opacity:1;visibility:visible;}"
				. ".man-loader-overlay[data-backdrop=\"none\"]{background:transparent;pointer-events:none;}"
				. ".man-loader-overlay[data-backdrop=\"translucent\"]{background:color-mix(in srgb,var(--man-canvas) 62%,transparent);pointer-events:auto;}"
				. ".man-loader-overlay[data-backdrop=\"blur\"]{background:color-mix(in srgb,var(--man-canvas) 48%,transparent);backdrop-filter:blur(6px);-webkit-backdrop-filter:blur(6px);pointer-events:auto;}"
				. ".man-loader-shell{display:inline-flex;flex-direction:column;align-items:center;gap:calc(12px * var(--man-loader-scale,2.2));padding:20px 26px;border-radius:12px;background:transparent;color:var(--man-text);}"
				. ".man-loader-overlay[data-style=\"card\"] .man-loader-shell,.man-loader-overlay[data-backdrop=\"none\"] .man-loader-shell{flex-direction:row;gap:calc(10px * var(--man-loader-scale,2.2));padding:calc(11px * var(--man-loader-scale,2.2)) calc(17px * var(--man-loader-scale,2.2));border-radius:999px;background:var(--man-surface);border:1px solid var(--man-border-strong);box-shadow:var(--man-shadow-flyout);}"
				. ".man-anim-spinner{width:22px;height:22px;border-radius:999px;border:2.5px solid color-mix(in srgb,var(--man-accent) 22%,transparent);border-top-color:var(--man-accent);animation:man-spin .78s linear infinite;}"
				. ".man-anim-spinner-sm{width:13px;height:13px;border-width:2px;}"
				. ".man-loader-overlay[data-style=\"spinner\"] .man-anim-spinner{width:calc(38px * var(--man-loader-scale,2.2));height:calc(38px * var(--man-loader-scale,2.2));border-width:calc(3.5px * var(--man-loader-scale,2.2));}"
				. ".man-loader-overlay[data-style=\"card\"] .man-anim-spinner-sm{width:calc(15px * var(--man-loader-scale,2.2));height:calc(15px * var(--man-loader-scale,2.2));border-width:calc(2.2px * var(--man-loader-scale,2.2));}"
				. ".man-loader-overlay[data-style=\"dots\"] .man-anim-dots{display:inline-flex;align-items:center;gap:calc(5px * var(--man-loader-scale,2.2));}"
				. ".man-loader-overlay[data-style=\"dots\"] .man-anim-dots span{width:calc(10px * var(--man-loader-scale,2.2));height:calc(10px * var(--man-loader-scale,2.2));border-radius:999px;background:var(--man-accent);animation:man-dot-bounce 1.15s ease-in-out infinite;}"
				. ".man-loader-overlay[data-style=\"dots\"] .man-anim-dots span:nth-child(2){animation-delay:.16s;}.man-loader-overlay[data-style=\"dots\"] .man-anim-dots span:nth-child(3){animation-delay:.32s;}"
				. ".man-loader-overlay[data-style=\"pulse\"] .man-anim-pulse{position:relative;width:calc(44px * var(--man-loader-scale,2.2));height:calc(44px * var(--man-loader-scale,2.2));display:inline-flex;align-items:center;justify-content:center;}"
				. ".man-loader-overlay[data-style=\"pulse\"] .man-anim-pulse::before,.man-loader-overlay[data-style=\"pulse\"] .man-anim-pulse::after{content:'';position:absolute;inset:0;border-radius:999px;border:calc(2px * var(--man-loader-scale,2.2)) solid var(--man-accent);animation:man-pulse-ring 1.35s cubic-bezier(.2,.7,.2,1) infinite;}"
				. ".man-loader-overlay[data-style=\"pulse\"] .man-anim-pulse::after{animation-delay:.55s;}"
				. ".man-loader-overlay[data-style=\"wave\"] .man-anim-wave{display:inline-flex;align-items:center;gap:calc(5px * var(--man-loader-scale,2.2));height:calc(30px * var(--man-loader-scale,2.2));}"
				. ".man-loader-overlay[data-style=\"wave\"] .man-anim-wave span{width:calc(5px * var(--man-loader-scale,2.2));height:100%;border-radius:999px;background:var(--man-accent);transform-origin:center;animation:man-wave-bar .95s ease-in-out infinite;}"
				. ".man-loader-overlay[data-style=\"wave\"] .man-anim-wave span:nth-child(2){animation-delay:.12s;}.man-loader-overlay[data-style=\"wave\"] .man-anim-wave span:nth-child(3){animation-delay:.24s;}.man-loader-overlay[data-style=\"wave\"] .man-anim-wave span:nth-child(4){animation-delay:.36s;}"
				. ".man-loader-label{font-size:clamp(13px,calc(11px + 3px * var(--man-loader-scale,2.2)),20px);font-weight:500;color:var(--man-text);letter-spacing:.01em;white-space:nowrap;}"
				. ".man-loader-overlay[data-style=\"topbar\"]{display:none;}"
				. ".man-loader-close{position:fixed;top:18px;right:20px;z-index:1000000;display:inline-flex;align-items:center;justify-content:center;width:36px;height:36px;padding:0;border-radius:999px;border:1px solid var(--man-border-strong);background:var(--man-surface);color:var(--man-text);box-shadow:var(--man-shadow-flyout);cursor:pointer;opacity:0;visibility:hidden;pointer-events:none;transition:opacity 180ms ease,transform 160ms ease,border-color 160ms ease,background 160ms ease;}"
				. ".man-loader-close[hidden]{display:none !important;}"
				. ".man-loader-close.is-visible{opacity:1;visibility:visible;pointer-events:auto;}"
				. ".man-loader-close:hover,.man-loader-close:focus-visible{border-color:var(--man-accent);background:var(--man-surface-subtle);transform:scale(1.06);outline:none;}"
				. ".man-loader-close:focus-visible{box-shadow:0 0 0 2px color-mix(in srgb,var(--man-accent) 45%,transparent),var(--man-shadow-flyout);}"
				. "@keyframes man-spin{to{transform:rotate(360deg);}}"
				. "@keyframes man-topbar-slide{0%{transform:translateX(-110%);}100%{transform:translateX(350%);}}"
				. "@keyframes man-dot-bounce{0%,80%,100%{transform:scale(.65) translateY(0);opacity:.45;}40%{transform:scale(1) translateY(-4px);opacity:1;}}"
				. "@keyframes man-pulse-ring{0%{transform:scale(.25);opacity:.9;}100%{transform:scale(1);opacity:0;}}"
				. "@keyframes man-wave-bar{0%,100%{transform:scaleY(.35);opacity:.55;}50%{transform:scaleY(1);opacity:1;}}"
				. "@media (prefers-reduced-motion:reduce){html.man-reduced-motion .man-anim-spinner,html.man-reduced-motion .man-anim-dots span,html.man-reduced-motion .man-anim-pulse::before,html.man-reduced-motion .man-anim-pulse::after,html.man-reduced-motion .man-anim-wave span,html.man-reduced-motion .man-loader-topbar-fill{animation-duration:2.8s !important;}}";

			echo '<style id="man-early-loader-css">' . $critical_css . "</style>\n"; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped
		}

		$js = "(function(cfg){try{"
			. "var d=document.documentElement;"
			. "if(cfg.forceSystem){try{localStorage.removeItem('man_theme_mode');}catch(err0){}document.cookie='man_theme_mode=; path=/; max-age=0; SameSite=Lax'+(location.protocol==='https:'?'; Secure':'');}"
			. "var m=cfg.forceSystem?null:document.cookie.match(/(?:^|; )man_theme_mode=(light|dark|system)/);"
			. "var saved=null;if(!cfg.forceSystem){try{saved=localStorage.getItem('man_theme_mode');}catch(err){}}"
			. "var validSaved=(saved==='light'||saved==='dark'||saved==='system');"
			. "var hasSaved=validSaved||!!m;"
			. "var mode=cfg.forceSystem?'system':(m?m[1]:(validSaved?saved:(cfg.pref==='light'||cfg.pref==='dark'||cfg.pref==='system'?cfg.pref:'system')));"
			. "var wpdmActive=false;"
			. "if(!hasSaved&&mode!=='system'&&cfg.syncWpdm&&cfg.wpdmDetected){"
			. "for(var i=0;i<cfg.attrs.length;i++){var av=d.getAttribute(cfg.attrs[i]);if(av==='true'||av===''||av==='1'||av==='dark'){wpdmActive=true;}}"
			. "try{for(var j=0;j<cfg.storageKeys.length;j++){var v=localStorage.getItem(cfg.storageKeys[j]);if(v==='true'||v==='dark'||v==='1'){wpdmActive=true;}}}catch(err2){}"
			. "}"
			. "var finalMode=wpdmActive?'dark':mode;"
			. "var resolved=finalMode==='system'?(window.matchMedia&&window.matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light'):finalMode;"
			. "d.setAttribute('data-man-mode',finalMode);"
			. "d.setAttribute('data-man-theme',resolved);"
			. "d.style.colorScheme=resolved;"
			. "var hasDarkMarker=false;"
			. "var cls=cfg.classes||['wp-dark-mode-active'];"
			. "for(var dc=0;dc<cls.length;dc++){if(d.classList.contains(cls[dc])){hasDarkMarker=true;break;}}"
			. "if(!hasDarkMarker){for(var da=0;da<cfg.attrs.length;da++){var dv=d.getAttribute(cfg.attrs[da]);if(dv==='true'||dv===''||dv==='1'||dv==='dark'){hasDarkMarker=true;break;}}}"
			. "if((cfg.wpdmCleanupPending&&cfg.syncWpdm)||(resolved==='light'&&cfg.syncWpdm&&(cfg.wpdmDetected||(cfg.pluginDetected&&hasDarkMarker)))){"
			. "for(var c=0;c<cls.length;c++){d.classList.remove(cls[c]);}"
			. "for(var a=0;a<cfg.attrs.length;a++){var cur=d.getAttribute(cfg.attrs[a]);if(cur==='true'||cur===''||cur==='1'||cur==='dark'){d.setAttribute(cfg.attrs[a],'false');}}"
			. "if(cfg.wpdmCleanupPending){"
			. "try{var keys=cfg.storageKeys||[];for(var sk=0;sk<keys.length;sk++){var lv=localStorage.getItem(keys[sk]);if(lv==='dark')localStorage.setItem(keys[sk],'light');else if(lv==='true')localStorage.setItem(keys[sk],'false');else if(lv==='1')localStorage.setItem(keys[sk],'0');}}catch(err3){}"
			. "var cks=cfg.cookies||[];var sec=location.protocol==='https:'?'; Secure':'';"
			. "for(var ck=0;ck<cks.length;ck++){document.cookie=cks[ck]+'='+(cks[ck].indexOf('mode')>-1&&cks[ck].indexOf('active')===-1?'light':'0')+'; path=/; max-age=31536000; SameSite=Lax'+sec;}"
			. "}"
			. "}"
			. "if(cfg.isPlayground){d.classList.add('man-playground-env','man-loader-safe-mode');}else if(cfg.loader&&cfg.loader.style==='topbar_safe'){d.classList.add('man-loader-safe-mode');}"
			. "if(cfg.loader&&cfg.loader.enabled&&!cfg.isPlayground&&window.self===window.top){"
			. "if(cfg.loader.reducedMotion){d.classList.add('man-reduced-motion');}"
			. "var safeEarly=cfg.loader.style==='topbar_safe';"
			. "var lLabel=cfg.loader.loadingLabel||'Loading…';"
			. "if(!safeEarly){try{var pend=sessionStorage.getItem('man_pending_loader_label');if(pend){sessionStorage.removeItem('man_pending_loader_label');var po=JSON.parse(pend);if(po&&po.label&&Date.now()-po.ts<15000){lLabel=String(po.label);}}}catch(err4){}}"
			. "var st=safeEarly?'topbar':(cfg.loader.style||'topbar_safe');var bd=safeEarly?'none':(cfg.loader.backdrop||'translucent');var sl=!!cfg.loader.showLabel;"
			. "var topbar=document.createElement('div');topbar.id='man-loader-topbar';topbar.className='man-loader-topbar man-preserve-color wp-dark-mode-ignore';topbar.setAttribute('aria-hidden','true');"
			. "var tFill=document.createElement('div');tFill.className='man-loader-topbar-fill';topbar.appendChild(tFill);"
			. "var overlay=document.createElement('div');overlay.id='man-loader-overlay';overlay.className='man-loader-overlay man-preserve-color wp-dark-mode-ignore';overlay.setAttribute('role','status');overlay.setAttribute('aria-live','polite');overlay.setAttribute('data-style',st);overlay.setAttribute('data-backdrop',bd);overlay.setAttribute('data-source','pageload');"
			. "var shell=document.createElement('div');shell.className='man-loader-shell';"
			. "var aw=document.createElement('div');aw.className='man-loader-anim';aw.setAttribute('aria-hidden','true');"
			. "if(st==='dots'){var dots=document.createElement('span');dots.className='man-anim-dots';for(var di=0;di<3;di++){dots.appendChild(document.createElement('span'));}aw.appendChild(dots);}"
			. "else if(st==='pulse'){var pl=document.createElement('span');pl.className='man-anim-pulse';aw.appendChild(pl);}"
			. "else if(st==='wave'){var wv=document.createElement('span');wv.className='man-anim-wave';for(var wi=0;wi<4;wi++){wv.appendChild(document.createElement('span'));}aw.appendChild(wv);}"
			. "else if(st==='card'){var spc=document.createElement('span');spc.className='man-anim-spinner man-anim-spinner-sm';aw.appendChild(spc);}"
			. "else if(st!=='topbar'){var sp=document.createElement('span');sp.className='man-anim-spinner';aw.appendChild(sp);}"
			. "var lb=document.createElement('span');lb.className='man-loader-label';lb.textContent=sl?lLabel:'';lb.hidden=!(sl&&lLabel);"
			. "shell.appendChild(aw);shell.appendChild(lb);overlay.appendChild(shell);"
			. "var closeLbl=cfg.loader.closeLabel||'Close loader';"
			. "var closeBtn=document.createElement('button');closeBtn.type='button';closeBtn.id='man-loader-close';closeBtn.className='man-loader-close man-preserve-color wp-dark-mode-ignore';closeBtn.hidden=true;closeBtn.setAttribute('aria-label',closeLbl);closeBtn.setAttribute('title',closeLbl);"
			. "var cSvg=document.createElementNS('http://www.w3.org/2000/svg','svg');cSvg.setAttribute('viewBox','0 0 24 24');cSvg.setAttribute('width','18');cSvg.setAttribute('height','18');cSvg.setAttribute('fill','none');cSvg.setAttribute('stroke','currentColor');cSvg.setAttribute('stroke-width','2.2');cSvg.setAttribute('stroke-linecap','round');cSvg.setAttribute('aria-hidden','true');"
			. "var cP1=document.createElementNS('http://www.w3.org/2000/svg','path');cP1.setAttribute('d','M18 6L6 18');var cP2=document.createElementNS('http://www.w3.org/2000/svg','path');cP2.setAttribute('d','M6 6l12 12');cSvg.appendChild(cP1);cSvg.appendChild(cP2);closeBtn.appendChild(cSvg);"
			. "if(st==='topbar'){topbar.classList.add('is-visible');overlay.setAttribute('aria-hidden','true');}"
			. "else{overlay.classList.add('is-visible');overlay.setAttribute('aria-hidden','false');}"
			. "var mounted=false;var hideDone=false;var maxTimer=null;var closeTimer=null;var closeUnlocked=false;"
			. "var closeDelaySec=(typeof cfg.loader.closeDelay==='number'&&cfg.loader.closeDelay>=0)?cfg.loader.closeDelay:120;"
			. "var resetClose=function(){if(closeTimer){clearTimeout(closeTimer);closeTimer=null;}closeUnlocked=false;closeBtn.classList.remove('is-visible');closeBtn.hidden=true;if(window.__manPageLoader){window.__manPageLoader.closeUnlocked=false;}};"
			. "var unlockClose=function(){if(hideDone)return;closeUnlocked=true;closeBtn.hidden=false;closeBtn.classList.add('is-visible');if(window.__manPageLoader){window.__manPageLoader.closeUnlocked=true;}};"
			. "var mount=function(){if(mounted||!document.body)return;mounted=true;document.body.appendChild(topbar);document.body.appendChild(overlay);document.body.appendChild(closeBtn);};"
			. "if(document.body){mount();}else{var mo=new MutationObserver(function(){if(document.body){mo.disconnect();mount();}});mo.observe(d,{childList:true});}"
			. "var hideLoader=function(){if(hideDone)return;hideDone=true;if(maxTimer){clearTimeout(maxTimer);maxTimer=null;}resetClose();if(window.__manPageLoader){window.__manPageLoader.active=false;}topbar.classList.remove('is-visible');overlay.classList.remove('is-visible');overlay.removeAttribute('data-source');overlay.setAttribute('aria-hidden','true');};"
			. "closeBtn.addEventListener('click',function(ev){ev.preventDefault();ev.stopPropagation();if(closeUnlocked){hideLoader();}});"
			. "window.__manPageLoader={active:true,style:st,startedAt:Date.now(),closeDelay:closeDelaySec,closeUnlocked:false,hide:hideLoader,unlockClose:unlockClose,resetClose:resetClose};"
			. "if(document.readyState==='complete'){setTimeout(hideLoader,80);}else{window.addEventListener('load',function(){setTimeout(hideLoader,80);},{once:true});}"
			. "window.addEventListener('pageshow',function(ev){if(ev&&ev.persisted){hideLoader();}});"
			. "document.addEventListener('DOMContentLoaded',function(){mount();if(!hideDone&&!maxTimer){maxTimer=setTimeout(hideLoader,safeEarly?6000:8000);}},{once:true});"
			. "document.addEventListener('keydown',function(ev){if(ev.key==='Escape'&&window.__manPageLoader&&window.__manPageLoader.active&&(safeEarly||window.__manPageLoader.closeUnlocked)){hideLoader();}});"
			. "if(safeEarly){setTimeout(hideLoader,8000);}else if(closeDelaySec>0){closeTimer=setTimeout(unlockClose,closeDelaySec*1000);}else{setTimeout(hideLoader,9000);}"
			. "}"
			. "}catch(e){}})({$json});";

		if ( function_exists( 'wp_print_inline_script_tag' ) ) {
			wp_print_inline_script_tag( $js, array( 'id' => 'man-early-theme-js' ) );
		} else {
			echo '<script id="man-early-theme-js">' . $js . '</script>' . "\n"; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped
		}
	}

	public function enqueue_admin_assets( mixed $hook_suffix = '' ): void {
		$opts             = $this->settings->get_all();
		$is_customizer    = ( 'customize.php' === $hook_suffix );
		$is_settings_page = ! $is_customizer && (
			'settings_page_' . Admin_Page::MENU_SLUG === $hook_suffix
			|| ( isset( $_GET['page'] ) && Admin_Page::MENU_SLUG === sanitize_key( wp_unslash( $_GET['page'] ) ) ) // phpcs:ignore WordPress.Security.NonceVerification.Recommended
		);

		if ( $is_settings_page ) {
			wp_enqueue_media();
		}

		$css_path = MAN_PLUGIN_DIR . 'assets/css/admin-modern.css';
		$js_path  = MAN_PLUGIN_DIR . 'assets/js/admin-modern.js';
		$css_ver  = file_exists( $css_path ) ? (string) filemtime( $css_path ) : MAN_VERSION;
		$js_ver   = file_exists( $js_path ) ? (string) filemtime( $js_path ) : MAN_VERSION;

		wp_enqueue_style(
			'modern-admin-nav',
			MAN_PLUGIN_URL . 'assets/css/admin-modern.css',
			array(),
			$css_ver
		);

		$accent      = (string) $opts['accent_color'];
		$accent_hov  = $this->settings->darken_hex( $accent, 0.14 );
		$accent_text = $this->settings->get_contrast_foreground( $accent );
		$density_py  = $this->settings->get_density_vertical_padding( (string) $opts['menu_density'] );

		$logo_h       = (int) $opts['custom_logo_height'];
		$loader_scale = number_format( max( 80, min( 220, (int) ( $opts['loader_size'] ?? 220 ) ) ) / 100, 3, '.', '' );
		$topbar_speed = max( 400, min( 3000, (int) ( $opts['loader_topbar_speed'] ?? 1150 ) ) );
		$bar_h        = ( ! empty( $opts['custom_logo_enabled'] ) && ! empty( $opts['custom_logo_url'] ) && $logo_h > 22 ) ? max( 32, $logo_h + 12 ) : 32;
		$inline_vars = sprintf(
			':root{--man-adminbar-h:%dpx;--wp-admin--admin-bar--height:%dpx;--man-sidebar-width:%dpx;--man-menu-font-size:%dpx;--man-accent:%s;--man-accent-hover:%s;--man-accent-contrast:%s;--man-density-py:%s;--man-light-canvas:%s;--man-light-surface:%s;--man-light-surface-subtle:%s;--man-light-sidebar:%s;--man-light-menu-active-bg:%s;--man-light-submenu-bg:%s;--man-light-border:%s;--man-light-text:%s;--man-light-text-muted:%s;--man-light-link:%s;--man-dark-canvas:%s;--man-dark-surface:%s;--man-dark-surface-subtle:%s;--man-dark-sidebar:%s;--man-dark-menu-active-bg:%s;--man-dark-submenu-bg:%s;--man-dark-border:%s;--man-dark-text:%s;--man-dark-text-muted:%s;--man-dark-link:%s;--man-logo-height:%dpx;--man-loader-scale:%s;--man-topbar-duration:%dms;}',
			$bar_h,
			$bar_h,
			(int) $opts['sidebar_width'],
			(int) $opts['menu_font_size'],
			esc_attr( $accent ),
			esc_attr( $accent_hov ),
			esc_attr( $accent_text ),
			esc_attr( $density_py ),
			esc_attr( (string) $opts['light_canvas'] ),
			esc_attr( (string) $opts['light_surface'] ),
			esc_attr( (string) $opts['light_surface_subtle'] ),
			esc_attr( (string) $opts['light_sidebar'] ),
			esc_attr( (string) $opts['light_menu_active_bg'] ),
			esc_attr( (string) $opts['light_submenu_bg'] ),
			esc_attr( (string) $opts['light_border'] ),
			esc_attr( (string) $opts['light_text'] ),
			esc_attr( (string) $opts['light_text_muted'] ),
			esc_attr( (string) $opts['light_link'] ),
			esc_attr( (string) $opts['dark_canvas'] ),
			esc_attr( (string) $opts['dark_surface'] ),
			esc_attr( (string) $opts['dark_surface_subtle'] ),
			esc_attr( (string) $opts['dark_sidebar'] ),
			esc_attr( (string) $opts['dark_menu_active_bg'] ),
			esc_attr( (string) $opts['dark_submenu_bg'] ),
			esc_attr( (string) $opts['dark_border'] ),
			esc_attr( (string) $opts['dark_text'] ),
			esc_attr( (string) $opts['dark_text_muted'] ),
			esc_attr( (string) $opts['dark_link'] ),
			$logo_h,
			esc_attr( $loader_scale ),
			$topbar_speed
		);
		wp_add_inline_style( 'modern-admin-nav', $inline_vars );

		wp_enqueue_script(
			'modern-admin-nav',
			MAN_PLUGIN_URL . 'assets/js/admin-modern.js',
			array(),
			$js_ver,
			array(
				'in_footer' => true,
				'strategy'  => 'defer',
			)
		);

		$custom_logo_active = ! empty( $opts['custom_logo_enabled'] ) && ! empty( $opts['custom_logo_url'] );
		$fresh_system       = $this->is_fresh_system_activation();
		if ( $fresh_system ) {
			delete_transient( 'man_fresh_system_mode' );
			$uid = get_current_user_id();
			if ( $uid > 0 ) {
				delete_user_meta( $uid, Settings::USER_META_KEY );
			}
		}

		$payload = array(
			'restUrl'           => esc_url_raw( rest_url( Rest_Controller::NAMESPACE . '/preference' ) ),
			'nonce'             => wp_create_nonce( 'wp_rest' ),
			'initialPref'       => $fresh_system ? 'system' : $this->settings->get_user_theme( get_current_user_id() ),
			'freshSystemMode'      => $fresh_system,
			'isSettingsPage'       => $is_settings_page,
			'isCustomizer'         => $is_customizer,
			'enableAdminBarToggle' => ! empty( $opts['enable_admin_bar_toggle'] ),
			'isPlayground'         => $this->is_playground_environment(),
			'enableSearch'      => (bool) $opts['enable_sidebar_search'],
			'rememberScroll'    => (bool) $opts['remember_scroll_position'],
			'expandActive'      => (bool) $opts['expand_active_submenu'],
			'hoverSubmenus'     => (bool) $opts['enable_hover_submenus'],
			'smartDarkColorFix' => ! empty( $opts['smart_dark_color_fix'] ),
			'syncEditor'        => (bool) $opts['sync_editor_iframe'],
			'darkSurface'       => (string) $opts['dark_surface'],
			'darkCanvas'        => (string) $opts['dark_canvas'],
			'darkBorder'        => (string) $opts['dark_border'],
			'darkText'          => (string) $opts['dark_text'],
			'darkTextMuted'     => (string) $opts['dark_text_muted'],
			'accentColor'       => (string) $opts['accent_color'],
			'darkLink'          => (string) $opts['dark_link'],
			'adminUrl'          => esc_url_raw( admin_url() ),
			'homeUrl'           => esc_url_raw( home_url( '/' ) ),
			'siteName'          => (string) get_bloginfo( 'name' ),
			'customLogoActive'  => $custom_logo_active,
			'customLogoUrl'     => $custom_logo_active ? esc_url_raw( (string) $opts['custom_logo_url'] ) : '',
			'customLogoAlt'     => (string) ( $opts['custom_logo_alt'] ?: get_bloginfo( 'name' ) ),
			'customLogoFrame'   => (string) $opts['custom_logo_frame'],
			'viewSiteShow'      => ! empty( $opts['custom_logo_show_view_site'] ),
			'viewSitePosition'  => (string) ( $opts['custom_logo_view_site_position'] ?? 'logo_submenu' ),
			'viewSiteDisplay'   => (string) ( $opts['custom_logo_view_site_display'] ?? 'both' ),
			'loaderEnabled'     => ! empty( $opts['loader_enabled'] ),
			'loaderStyle'       => (string) $opts['loader_style'],
			'loaderSize'        => (int) $opts['loader_size'],
			'loaderTopbarSpeed' => $topbar_speed,
			'loaderBackdrop'    => (string) $opts['loader_backdrop'],
			'loaderOnNav'       => ! empty( $opts['loader_on_navigation'] ),
			'loaderOnActions'   => ! empty( $opts['loader_on_actions'] ),
			'loaderShowLabel'   => ! empty( $opts['loader_show_label'] ),
			'loaderCloseDelay'  => (int) ( $opts['loader_close_delay'] ?? 120 ),
			'reducedMotion'     => ! empty( $opts['reduced_motion_respect'] ),
			'bridge'            => $this->wp_dark_mode->get_bridge_config(),
			'i18n'              => array(
				'searchPlaceholder'  => I18n::t( 'Filter menu…' ),
				'searchLabel'        => I18n::t( 'Filter admin navigation menu' ),
				'noResults'          => I18n::t( 'No matching items' ),
				'toggleSubmenu'      => I18n::t( 'Toggle submenu' ),
				'systemModeLabel'     => I18n::t( 'System Mode' ),
				'darkModeLabel'       => I18n::t( 'Dark Mode' ),
				'lightModeLabel'      => I18n::t( 'Light Mode' ),
				'systemModeTooltip'   => I18n::t( 'System Mode (follows your device) — click for Light Mode' ),
				'lightModeTooltip'    => I18n::t( 'Light Mode — click for Dark Mode' ),
				'darkModeTooltip'     => I18n::t( 'Dark Mode — click for System Mode' ),
				'cycleThemeLabel'     => I18n::t( 'Cycle theme mode' ),
				'viewSiteLabel'       => I18n::t( 'View site' ),
				'viewSiteSameTitle'      => I18n::t( 'View public site (opens in the same tab)' ),
				'viewSiteNewTabTitle'    => I18n::t( 'View public site (opens in a new tab)' ),
				'openInSameTab'          => I18n::t( 'Open public site in same tab' ),
				'openInNewTab'           => I18n::t( 'Open public site in a new tab' ),
				'viewSiteSubmenuHeading' => I18n::t( 'View public site' ),
				'goToDashboard'          => I18n::t( 'Go to Dashboard' ),
				'goToDashboardTitle'     => I18n::t( 'Go to Dashboard (opens in the same tab)' ),
				'copyLabel'           => I18n::t( 'Copy' ),
				'copiedLabel'         => I18n::t( 'Copied!' ),
				'closeLabel'          => I18n::t( 'Close' ),
				'mediaTitle'          => I18n::t( 'Select admin bar logo' ),
				'mediaButton'         => I18n::t( 'Use this logo' ),
				'unsavedWarning'      => I18n::t( 'You have unsaved changes. Leave without saving?' ),
				'previewOn'           => I18n::t( 'Live preview ON' ),
				'previewOff'          => I18n::t( 'Live preview OFF' ),
				'kitApplied'          => I18n::t( 'Applied kit: %s' ),
				'sectionResetDone'    => I18n::t( 'Section restored to defaults.' ),
				'fieldResetDone'      => I18n::t( 'Setting restored to default.' ),
				'conflictTitle'         => I18n::t( 'Dark mode conflict detected: %s' ),
				'conflictBody'          => I18n::t( 'Another dark mode plugin or browser extension is active on this page. Having both enabled can prevent Light Mode from working correctly.' ),
				'conflictWpdmStaleBody' => I18n::t( 'WP Dark Mode appears disabled in settings, but its admin bar switch or browser dark state is still active on this page. Turn off the WP Dark Mode switch in the top admin bar or reload after clearing browser state so Light Mode works correctly.' ),
				'externalDarkMode'      => I18n::t( 'External dark mode' ),
				'noticesRestored'       => I18n::t( 'Conflict warning banner restored.' ),
				'dismiss'               => I18n::t( 'Dismiss' ),
				'loading'               => I18n::t( 'Loading…' ),
				'saving'                => I18n::t( 'Saving…' ),
				'activatingPlugin'      => I18n::t( 'Activating plugin…' ),
				'deactivatingPlugin'    => I18n::t( 'Deactivating plugin…' ),
				'updating'              => I18n::t( 'Updating…' ),
				'installing'            => I18n::t( 'Installing…' ),
				'deleting'              => I18n::t( 'Deleting…' ),
				'closeLoader'           => I18n::t( 'Close loader' ),
				'scrollBarLeft'         => I18n::t( 'Scroll admin bar left' ),
				'scrollBarRight'        => I18n::t( 'Scroll admin bar right' ),
			),
		);

		if ( $is_settings_page ) {
			$payload['defaults']      = Settings::get_defaults();
			$payload['sections']      = Settings::get_sections();
			$payload['presets']       = Settings::get_color_presets();
			$payload['savedSettings'] = $opts;
		}

		wp_add_inline_script(
			'modern-admin-nav',
			'window.manConfig = ' . wp_json_encode( $payload, JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT ) . ';',
			'before'
		);
	}

	public function enqueue_editor_iframe_assets(): void {
		if ( ! is_admin() || ! $this->settings->get_all()['sync_editor_iframe'] ) {
			return;
		}

		$path = MAN_PLUGIN_DIR . 'assets/css/editor-dark.css';
		$ver  = file_exists( $path ) ? (string) filemtime( $path ) : MAN_VERSION;

		wp_enqueue_style(
			'modern-admin-nav-editor',
			MAN_PLUGIN_URL . 'assets/css/editor-dark.css',
			array(),
			$ver
		);
	}

	/**
	 * Register crisp inline-SVG 3-state theme toggle and optional custom brand logo
	 * in the WordPress 7.2 admin bar (top-left replaces WP logo & site name, ordered before Ctrl+K;
	 * top-right also hides the native WordPress "W" logo).
	 */
	public function register_admin_bar_nodes( \WP_Admin_Bar $wp_admin_bar ): void {
		if ( ! is_admin() || ! is_user_logged_in() ) {
			return;
		}

		$opts = $this->settings->get_all();

		if ( $opts['enable_admin_bar_toggle'] ) {
			// Pure <path> icons only so WordPress/plugin KSES filters cannot strip <rect>/<circle>.
			$icon_svg = '<span class="man-toggle-icon" aria-hidden="true">'
				. '<svg class="man-icon-system" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">'
				. '<path d="M4 3h16a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z"/>'
				. '<path d="M12 6a4 4 0 0 1 0 8V6z" fill="currentColor" stroke="none"/>'
				. '<path d="M8 21h8"/><path d="M12 17v4"/>'
				. '</svg>'
				. '<svg class="man-icon-moon" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">'
				. '<path d="M21 12.79A9 9 0 1 1 11.21 3a7 7 0 0 0 9.79 9.79z"/>'
				. '</svg>'
				. '<svg class="man-icon-sun" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">'
				. '<path d="M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8z"/>'
				. '<path d="M12 2v2"/><path d="M12 20v2"/><path d="M4.93 4.93l1.41 1.41"/><path d="M17.66 17.66l1.41 1.41"/><path d="M2 12h2"/><path d="M20 12h2"/><path d="M6.34 17.66l-1.41 1.41"/><path d="M19.07 4.93l-1.41 1.41"/>'
				. '</svg></span>';

			$user_mode  = $this->settings->get_user_theme( get_current_user_id() );
			$mode_label = match ( $user_mode ) {
				'dark'  => I18n::t( 'Dark Mode' ),
				'light' => I18n::t( 'Light Mode' ),
				default => I18n::t( 'System Mode' ),
			};
			$mode_tooltip = match ( $user_mode ) {
				'dark'  => I18n::t( 'Dark Mode — click for System Mode' ),
				'light' => I18n::t( 'Light Mode — click for Dark Mode' ),
				default => I18n::t( 'System Mode (follows your device) — click for Light Mode' ),
			};

			$wp_admin_bar->add_node(
				array(
					'id'     => 'man-theme-toggle',
					'parent' => 'top-secondary',
					'title'  => $icon_svg . '<span class="man-toggle-label">' . esc_html( $mode_label ) . '</span>',
					'href'   => '#man-toggle-theme',
					'meta'   => array(
						'class' => 'man-adminbar-toggle man-preserve-color',
						'title' => $mode_tooltip,
					),
				)
			);
		}

		$has_custom_logo   = ! empty( $opts['custom_logo_enabled'] ) && ! empty( $opts['custom_logo_url'] );
		$logo_position     = (string) ( $opts['custom_logo_position'] ?? 'top-left' );
		$vs_show           = ! empty( $opts['custom_logo_show_view_site'] );
		$vs_pos            = (string) ( $opts['custom_logo_view_site_position'] ?? 'logo_submenu' );
		$vs_display        = (string) ( $opts['custom_logo_view_site_display'] ?? 'both' );
		$logo_uses_submenu = $has_custom_logo && $vs_show && 'logo_submenu' === $vs_pos;

		// Tab with inward arrow (same tab) vs external arrow (new tab). Pure <path> for KSES safety.
		$same_icon = '<svg class="man-view-site-icon man-vs-icon-same" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'
			. '<path d="M4 6a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2z"/><path d="M4 9h16"/><path d="M8.5 14.5h6.5"/><path d="M12.5 12L15 14.5 12.5 17"/>'
			. '</svg>';
		$new_tab_icon = '<svg class="man-view-site-icon man-vs-icon-new-tab" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'
			. '<path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/><path d="M15 3h6v6"/><path d="M10 14L21 3"/>'
			. '</svg>';

		if ( $has_custom_logo ) {
			$logo_url  = (string) $opts['custom_logo_url'];
			$logo_alt  = (string) ( $opts['custom_logo_alt'] ?: get_bloginfo( 'name' ) );
			$logo_link = ! empty( $opts['custom_logo_link'] ) ? (string) $opts['custom_logo_link'] : admin_url();
			$frame     = sanitize_html_class( (string) $opts['custom_logo_frame'] );

			$img = sprintf(
				'<img src="%s" alt="%s" class="man-custom-logo-img man-logo-frame-%s" decoding="async" draggable="false" />',
				esc_url( $logo_url ),
				esc_attr( $logo_alt ),
				esc_attr( $frame )
			);

			// Always hide the native WordPress "W" logo whenever a custom logo is active.
			$wp_admin_bar->remove_node( 'wp-logo' );

			$logo_classes = 'man-custom-logo-node ' . ( 'top-left' === $logo_position ? 'man-logo-left' : 'man-logo-right' ) . ' man-preserve-color' . ( $logo_uses_submenu ? ' man-logo-submenu-mode' : '' );
			$logo_node    = array(
				'id'    => 'man-custom-logo',
				'title' => $img,
				'meta'  => array(
					'class' => $logo_classes,
					'title' => $logo_alt,
				),
			);

			if ( 'top-left' === $logo_position ) {
				$wp_admin_bar->remove_node( 'site-name' );
			} else {
				$logo_node['parent'] = 'top-secondary';
			}

			// Make the logo non-clickable only when View site uses the logo hover submenu.
			if ( ! $logo_uses_submenu ) {
				$logo_node['href'] = esc_url( $logo_link );
			}

			$wp_admin_bar->add_node( $logo_node );
		}

		// Render "Go to Dashboard" + "View public site" (enabled by default in hover submenu) with clear "tab" labels.
		if ( $vs_show ) {
			$home_url   = esc_url( home_url( '/' ) );
			$view_label = I18n::t( 'View site' );
			$dash_url   = ( $has_custom_logo && ! empty( $opts['custom_logo_link'] ) ) ? (string) $opts['custom_logo_link'] : admin_url();

			if ( 'logo_submenu' === $vs_pos ) {
				$parent_id = $has_custom_logo ? 'man-custom-logo' : ( $wp_admin_bar->get_node( 'site-name' ) ? 'site-name' : '' );
				if ( 'site-name' === $parent_id ) {
					// phpcs:ignore WordPress.Security.NonceVerification.Recommended
					$is_settings_screen = isset( $_GET['page'] ) && Admin_Page::MENU_SLUG === sanitize_key( wp_unslash( $_GET['page'] ) );
					if ( ! $is_settings_screen ) {
						$wp_admin_bar->remove_node( 'view-site' );
					}
				}
				if ( '' !== $parent_id ) {
					$wp_admin_bar->add_node(
						array(
							'id'     => 'man-logo-dashboard',
							'parent' => $parent_id,
							'title'  => $same_icon . '<span class="man-view-site-label">' . esc_html( I18n::t( 'Go to Dashboard' ) ) . '</span>',
							'href'   => esc_url( $dash_url ),
							'meta'   => array(
								'class' => 'man-view-site-subnode man-logo-dashboard-node man-preserve-color',
								'title' => I18n::t( 'Go to Dashboard (opens in the same tab)' ),
							),
						)
					);
					$wp_admin_bar->add_node(
						array(
							'id'     => 'man-view-site-heading',
							'parent' => $parent_id,
							'title'  => '<span class="man-view-site-heading-text">' . esc_html( I18n::t( 'View public site' ) ) . '</span>',
							'meta'   => array(
								'class' => 'man-view-site-heading man-preserve-color',
							),
						)
					);
					if ( 'both' === $vs_display || 'same' === $vs_display ) {
						$wp_admin_bar->add_node(
							array(
								'id'     => 'man-view-site-same',
								'parent' => $parent_id,
								'title'  => $same_icon . '<span class="man-view-site-label">' . esc_html( I18n::t( 'Open public site in same tab' ) ) . '</span>',
								'href'   => $home_url,
								'meta'   => array(
									'class' => 'man-view-site-subnode man-view-site-same-node man-preserve-color',
									'title' => I18n::t( 'View public site (opens in the same tab)' ),
								),
							)
						);
					}
					if ( 'both' === $vs_display || 'new_tab' === $vs_display ) {
						$wp_admin_bar->add_node(
							array(
								'id'     => 'man-view-site-new-tab',
								'parent' => $parent_id,
								'title'  => $new_tab_icon . '<span class="man-view-site-label">' . esc_html( I18n::t( 'Open public site in a new tab' ) ) . '</span>',
								'href'   => $home_url,
								'meta'   => array(
									'class'  => 'man-view-site-subnode man-view-site-newtab-node man-preserve-color',
									'title'  => I18n::t( 'View public site (opens in a new tab)' ),
									'target' => '_blank',
									'rel'    => 'noopener noreferrer',
								),
							)
						);
					}
				}
			} else {
				$is_right    = ( 'right' === $vs_pos );
				$parent_id   = $is_right ? 'top-secondary' : '';
				$pos_class   = $is_right ? 'man-view-site-right' : 'man-view-site-left';
				$show_same   = ( 'both' === $vs_display || 'same' === $vs_display );
				$show_newtab = ( 'both' === $vs_display || 'new_tab' === $vs_display );

				if ( $show_same && $show_newtab ) {
					// Label followed by two symmetric icon buttons (same tab + new tab).
					$label_args = array(
						'id'    => 'man-view-site',
						'title' => '<span class="man-view-site-label">' . esc_html( $view_label ) . '</span>',
						'meta'  => array(
							'class' => 'man-view-site-node man-vs-group-label man-preserve-color ' . $pos_class,
						),
					);
					$same_args = array(
						'id'    => 'man-view-site-same',
						'title' => $same_icon . '<span class="screen-reader-text">' . esc_html( I18n::t( 'Open public site in same tab' ) ) . '</span>',
						'href'  => $home_url,
						'meta'  => array(
							'class' => 'man-view-site-node man-view-site-same-node man-vs-group-btn man-vs-group-same man-preserve-color ' . $pos_class,
							'title' => I18n::t( 'View public site (opens in the same tab)' ),
						),
					);
					$nt_args = array(
						'id'    => 'man-view-site-new-tab',
						'title' => $new_tab_icon . '<span class="screen-reader-text">' . esc_html( I18n::t( 'Open public site in a new tab' ) ) . '</span>',
						'href'  => $home_url,
						'meta'  => array(
							'class'  => 'man-view-site-node man-view-site-newtab-node man-vs-group-btn man-vs-group-newtab man-preserve-color ' . $pos_class,
							'title'  => I18n::t( 'View public site (opens in a new tab)' ),
							'target' => '_blank',
							'rel'    => 'noopener noreferrer',
						),
					);
					if ( '' !== $parent_id ) {
						$label_args['parent'] = $parent_id;
						$same_args['parent']  = $parent_id;
						$nt_args['parent']    = $parent_id;
					}
					$wp_admin_bar->add_node( $label_args );
					$wp_admin_bar->add_node( $same_args );
					$wp_admin_bar->add_node( $nt_args );
				} elseif ( $show_same ) {
					$node_args = array(
						'id'    => 'man-view-site',
						'title' => $same_icon . '<span class="man-view-site-label">' . esc_html( $view_label ) . '</span>',
						'href'  => $home_url,
						'meta'  => array(
							'class' => 'man-view-site-node man-view-site-same-node man-vs-single man-preserve-color ' . $pos_class,
							'title' => I18n::t( 'View public site (opens in the same tab)' ),
						),
					);
					if ( '' !== $parent_id ) {
						$node_args['parent'] = $parent_id;
					}
					$wp_admin_bar->add_node( $node_args );
				} elseif ( $show_newtab ) {
					$nt_args = array(
						'id'    => 'man-view-site',
						'title' => $new_tab_icon . '<span class="man-view-site-label">' . esc_html( $view_label ) . '</span>',
						'href'  => $home_url,
						'meta'  => array(
							'class'  => 'man-view-site-node man-view-site-newtab-node man-vs-single man-preserve-color ' . $pos_class,
							'title'  => I18n::t( 'View public site (opens in a new tab)' ),
							'target' => '_blank',
							'rel'    => 'noopener noreferrer',
						),
					);
					if ( '' !== $parent_id ) {
						$nt_args['parent'] = $parent_id;
					}
					$wp_admin_bar->add_node( $nt_args );
				}
			}
		}
	}

	/**
	 * Detect WordPress Playground / PHP-WASM sandbox environments so the loader
	 * uses non-blocking safety behavior there without changing normal WordPress sites.
	 */
	private function is_playground_environment(): bool {
		if ( defined( 'WORDPRESS_PLAYGROUND' ) && WORDPRESS_PLAYGROUND ) {
			return true;
		}

		if (
			extension_loaded( 'wasm_memory_storage' )
			|| extension_loaded( 'post_message_to_js' )
			|| extension_loaded( 'dns_polyfill' )
		) {
			return true;
		}

		$candidates = array( home_url(), site_url() );
		foreach ( $candidates as $url ) {
			if ( ! is_string( $url ) || '' === $url ) {
				continue;
			}
			$host = strtolower( (string) wp_parse_url( $url, PHP_URL_HOST ) );
			if ( $this->is_playground_host( $host ) ) {
				return true;
			}
			$path = (string) wp_parse_url( $url, PHP_URL_PATH );
			if ( '' !== $path && 1 === preg_match( '#^/scope:[0-9a-z._-]+(?:/|$)#i', $path ) ) {
				return true;
			}
		}

		if ( isset( $_SERVER['HTTP_HOST'] ) && is_string( $_SERVER['HTTP_HOST'] ) ) {
			$req_host = strtolower( (string) wp_parse_url( 'https://' . wp_unslash( $_SERVER['HTTP_HOST'] ), PHP_URL_HOST ) ); // phpcs:ignore WordPress.Security.ValidatedSanitizedInput.InputNotSanitized
			if ( $this->is_playground_host( $req_host ) ) {
				return true;
			}
		}

		if ( isset( $_SERVER['REQUEST_URI'] ) && is_string( $_SERVER['REQUEST_URI'] ) ) {
			$req_uri = (string) wp_unslash( $_SERVER['REQUEST_URI'] ); // phpcs:ignore WordPress.Security.ValidatedSanitizedInput.InputNotSanitized
			if ( 1 === preg_match( '#^/scope:[0-9a-z._-]+(?:/|$)#i', $req_uri ) ) {
				return true;
			}
		}

		return false;
	}

	private function is_playground_host( string $host ): bool {
		if ( '' === $host ) {
			return false;
		}
		return (
			'playground.wordpress.net' === $host
			|| str_ends_with( $host, '.playground.wordpress.net' )
			|| 'wasm.wordpress.net' === $host
			|| 'wpsandbox.wordpress.net' === $host
			|| str_ends_with( $host, '.wpsandbox.wordpress.net' )
		);
	}
}
