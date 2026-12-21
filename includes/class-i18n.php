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
