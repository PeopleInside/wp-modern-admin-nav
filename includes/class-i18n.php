<?php
/**
 * Zero-dependency locale helper: serves Italian automatically whenever WordPress
 * uses an Italian locale (it_IT, it_CH, etc.), and English for all other languages.
 * Falls back cleanly to standard gettext translation files (.mo) if present.
 *
 * @package ModernAdminNav
 */

declare(strict_types=1);

namespace ModernAdminNav;

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

final class I18n {

	/**
	 * @var array<string, string>
	 */
	private const ITALIAN_MAP = array(
		'Settings'                                                                   => 'Impostazioni',
		'Modern Admin'                                                               => 'Admin Moderno',
		'Modern Admin Nav'                                                           => 'Modern Admin Nav',
		'System Mode'                                                                => 'Modalità sistema',
		'Dark Mode'                                                                  => 'Modalità scura',
		'Light Mode'                                                                 => 'Modalità chiara',
		'Cycle theme mode'                                                           => 'Cambia tema (Sistema / Chiaro / Scuro)',
		'Switch to light mode'                                                       => 'Passa alla modalità chiara',
		'Switch to dark mode'                                                        => 'Passa alla modalità scura',
		'Toggle admin dark mode'                                                     => 'Attiva o disattiva modalità scura',
		'Filter menu…'                                                               => 'Filtra menu…',
		'Filter admin navigation menu'                                               => 'Filtra voci del menu admin',
		'No matching items'                                                          => 'Nessuna voce corrispondente',
		'Toggle submenu'                                                             => 'Apri o chiudi sottomenu',
		'Auto-expand active submenu (off keeps sidebar compact)'                     => 'Espandi automaticamente il sottomenu attivo (spento = menu compatti)',
		'Show floating submenus on hover (off = click to expand inline)'             => 'Mostra sottomenu al passaggio del mouse (spento = clicca per espandere nel menu)',
		'Dark active menu background'                                                => 'Sfondo menu attivo (scuro)',
		'Dark submenu background'                                                    => 'Sfondo sottomenu (scuro)',
		'Light active menu background'                                               => 'Sfondo menu attivo (chiaro)',
		'Light submenu background'                                                   => 'Sfondo sottomenu (chiaro)',
		'Logo size (height)'                                                         => 'Dimensione logo (altezza)',
		'Menu font size'                                                             => 'Dimensione testo menu',
		'Delete all plugin data on uninstall (settings and user preferences)'         => 'Elimina tutti i dati alla disinstallazione (impostazioni e preferenze utenti)',
		'Reset all settings'                                                         => 'Ripristina impostazioni predefinite',
		'Reset all Modern Admin Nav settings to defaults?'                           => 'Ripristinare tutte le impostazioni di Modern Admin Nav ai valori predefiniti?',
		'Restores default colors, layout, logo options, and preferences without uninstalling the plugin.' => 'Ripristina colori, layout, opzioni logo e preferenze senza disinstallare il plugin.',
		'Settings restored to defaults.'                                             => 'Impostazioni ripristinate ai valori predefiniti.',
		'You do not have permission to access this page.'                            => 'Non hai i permessi necessari per accedere a questa pagina.',
		'Select admin bar logo'                                                      => 'Seleziona logo barra admin',
		'Use this logo'                                                              => 'Usa questo logo',
		'Mem'                                                                        => 'Mem',
		'Server IP'                                                                  => 'IP Server',
		'IPv6 only'                                                                  => 'solo IPv6',
		'IPv6 address active (no IPv4 detected)'                                     => 'Indirizzo IPv6 attivo (nessun IPv4 rilevato)',
		'Object Cache'                                                               => 'Object Cache',
		'Show dark mode toggle in top admin bar'                                     => 'Mostra toggle modalità scura nella barra admin',
		'Show PHP, memory, WP Memory, and IP info in admin footer (admins only)'     => 'Mostra PHP, memoria, WP Memory e IP nel footer admin (solo amministratori)',
		'Synchronize with WP Dark Mode'                                              => 'Sincronizza con WP Dark Mode',
		'Exclude active accent buttons from color inversion'                         => 'Escludi bottoni accento dall’inversione colori',
		'Propagate dark mode tokens into Block/Site Editor iframe'                  => 'Propaga la modalità scura nell’iframe dell’editor a blocchi',
		'Custom Admin Bar Logo'                                                      => 'Logo personalizzato nella barra admin',
		'Enable logo'                                                                => 'Abilita logo',
		'Show custom logo inside the top admin bar'                                  => 'Mostra logo personalizzato nella barra admin superiore',
		'Logo image URL'                                                             => 'URL immagine logo',
		'Choose from Media Library'                                                  => 'Scegli dalla Libreria Media',
		'Remove'                                                                     => 'Rimuovi',
		'Position'                                                                   => 'Posizione',
		'Top right (next to profile)'                                                => 'Alto a destra (accanto al profilo)',
		'Top left (replace site name & WP logo)'                                    => 'Alto a sinistra (sostituisce nome sito e logo WP)',
		'Color Palette'                                                              => 'Palette colori',
		'Accent & Dark Mode'                                                         => 'Accento e Dark Mode',
		'Save settings'                                                              => 'Salva impostazioni',
		'Unsaved changes'                                                            => 'Modifiche non salvate',
		'Discard changes'                                                            => 'Annulla modifiche',
		'You have unsaved changes. Leave without saving?'                             => 'Hai modifiche non salvate. Vuoi lasciare la pagina senza salvare?',
		'Live preview'                                                               => 'Anteprima dal vivo',
		'Live preview ON'                                                            => 'Anteprima attiva',
		'Live preview OFF'                                                           => 'Anteprima disattiva',
		'Preview changes in real time before saving'                                 => 'Visualizza le modifiche in tempo reale prima di salvare',
		'Color kits'                                                                 => 'Kit colori predefiniti',
		'Choose a coordinated palette that adapts to both Light and Dark mode. You can fine-tune or reset any individual color below.' => 'Scegli una combinazione coordinata adatta sia alla modalità chiara sia a quella scura. Puoi poi modificare o ripristinare ogni singolo colore.',
		'Indigo (Default)'                                                           => 'Indigo (Predefinito)',
		'Balanced graphite & indigo'                                                 => 'Grafite e indigo bilanciati',
		'Ocean Blue'                                                                 => 'Blu Oceano',
		'Cool sky blue & navy slate'                                                 => 'Blu cielo e ardesia scura',
		'Amber Orange'                                                               => 'Arancione Ambra',
		'Warm terracotta & espresso'                                                 => 'Terracotta calda ed espresso',
		'Minimal Gray'                                                               => 'Grigio Grafite',
		'Clean neutral monochrome'                                                   => 'Monocromatico neutro e pulito',
		'Emerald Green'                                                              => 'Verde Smeraldo',
		'Fresh sage & deep forest'                                                   => 'Salvia fresca e foresta scura',
		'Soft Violet'                                                                => 'Viola',
		'Refined plum & lavender gray'                                               => 'Prugna raffinato e grigio lavanda',
		'Reset section'                                                              => 'Ripristina sezione',
		'Reset dark palette'                                                         => 'Ripristina palette scura',
		'Reset light palette'                                                        => 'Ripristina palette chiara',
		'Reset this setting to default'                                              => 'Ripristina questo valore predefinito',
		'Section restored to defaults.'                                              => 'Sezione ripristinata ai valori predefiniti.',
		'Setting restored to default.'                                               => 'Impostazione ripristinata al valore predefinito.',
		'Reset %s to default'                                                        => 'Ripristina %s al valore predefinito',
		'Applied kit: %s'                                                            => 'Kit applicato: %s',
		'Modern Admin Nav is active!'                                                => 'Modern Admin Nav è attivo!',
		'Customize your Light & Dark theme, choose a color kit, or upload your admin bar logo.' => 'Personalizza la modalità chiara/scura, scegli un kit colori o carica il tuo logo nella barra admin.',
		'Open settings'                                                              => 'Apri impostazioni',
		'Welcome to Modern Admin Nav! Use the color kits, Live Preview toggle, and per-setting reset buttons to customize your dashboard.' => 'Benvenuto in Modern Admin Nav! Usa i kit colori, l’anteprima dal vivo e i pulsanti di ripristino singoli per personalizzare la bacheca.',
		'Sets the default for users without a personal preference. Updating it also syncs your current view.' => 'Imposta il valore predefinito per gli utenti senza preferenza personale. Modificandolo aggiorna anche la tua vista attuale.',
		'Hides the WordPress (W) logo when active.'                                  => 'Nasconde il logo WordPress (W) quando attivo.',
		'Admin dark mode appears enabled'                                            => 'La modalità scura in bacheca risulta attiva',
		'Admin dark mode appears disabled in settings'                               => 'La modalità scura in bacheca risulta disattivata nelle impostazioni',
		'Check its admin/backend dark mode option'                                   => 'Controlla l’opzione dark mode admin/backend del plugin',
		'Dark mode conflict detected: %s'                                            => 'Conflitto dark mode rilevato: %s',
		'Having two dark mode plugins active at the same time can prevent Light Mode from working correctly. Disable admin/backend dark mode in the other plugin or deactivate one of them.' => 'Avere due plugin di dark mode attivi contemporaneamente può impedire il corretto funzionamento della modalità chiara. Disattiva la modalità scura in bacheca nell’altro plugin oppure disattiva uno dei due.',
		'Manage plugins'                                                             => 'Gestisci plugin',
		'Dismiss notice'                                                             => 'Chiudi avviso',
		'Dismiss'                                                                    => 'Chiudi',
		'Warning: conflicting dark mode plugin(s) detected (%s). Keep only one active in wp-admin to ensure Light Mode works properly.' => 'Attenzione: rilevati plugin dark mode in conflitto (%s). Mantienine attivo solo uno in wp-admin per garantire il funzionamento della modalità chiara.',
		'Warning: conflicting backend dark mode plugin(s) detected (%s). Keep only one active in wp-admin to ensure Light Mode works properly.' => 'Attenzione: rilevati plugin con dark mode attiva nel backend (%s). Mantienine attivo solo uno in wp-admin per garantire il funzionamento della modalità chiara.',
		'WP Dark Mode detected: bidirectional bridge is active.'                     => 'WP Dark Mode rilevato: sincronizzazione automatica attiva (se supportata).',
		'Automatic sync with WP Dark Mode is best-effort: if Light Mode does not switch WP Dark Mode off, disable backend dark mode inside WP Dark Mode settings.' => 'La sincronizzazione con WP Dark Mode è di tipo best-effort: se passando a modalità chiara WP Dark Mode resta scuro, disattiva la dark mode backend nelle impostazioni di WP Dark Mode.',
		'WP Dark Mode backend detected. Best-effort sync is enabled when the option above is checked.' => 'Rilevata la dark mode backend di WP Dark Mode. La sincronizzazione best-effort viene tentata quando l’opzione sopra è attiva.',
		'No conflicting dark mode plugins detected. Built-in dark mode persists cleanly via cookie, localStorage, and user meta.' => 'Nessun plugin dark mode in conflitto rilevato. La modalità scura integrata viene salvata tramite cookie, localStorage e metadati utente.',
		'No conflicting backend dark mode plugins detected. Frontend-only dark mode plugins do not trigger warnings.' => 'Nessun plugin con dark mode attiva nel backend rilevato. I plugin attivi solo sul frontend non mostrano avvisi.',
		'Another dark mode plugin or browser extension is active on this page. Having both enabled can prevent Light Mode from working correctly.' => 'Un altro plugin o un’estensione del browser per la modalità scura è attivo in questa pagina. Tenerli entrambi attivi può impedire il corretto funzionamento della modalità chiara.',
	);

	public static function is_italian(): bool {
		$locale = function_exists( 'determine_locale' ) ? determine_locale() : get_locale();
		return str_starts_with( strtolower( (string) $locale ), 'it' );
	}

	public static function t( string $english ): string {
		if ( self::is_italian() && isset( self::ITALIAN_MAP[ $english ] ) ) {
			return self::ITALIAN_MAP[ $english ];
		}
		return __( $english, 'modern-admin-nav' );
	}
}
