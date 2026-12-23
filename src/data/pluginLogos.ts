export interface PluginLogoSource {
  /** Primary verified official SVG or high-res PNG URL. */
  url?: string;
  /** Optional fallback domain used with Google S2 128px + DuckDuckGo ip3 favicons. */
  domain?: string;
  /** Optional custom secondary URL (e.g. DuckDuckGo ICO when Google S2 returns a tiny image). */
  fallbackUrl?: string;
  /** Tile background class (defaults to crisp white frame for universal light/dark legibility). */
  tileClass?: string;
  /** Inner image padding class (defaults to p-1.5). */
  padClass?: string;
}

const DASH_SVG = (name: string) =>
  `https://cdn.jsdelivr.net/gh/homarr-labs/dashboard-icons/svg/${name}.svg`;

const SIMPLE_ICON = (slug: string, hex: string) =>
  `https://cdn.simpleicons.org/${slug}/${hex}`;

const GOOGLE_S2 = (domain: string) =>
  `https://www.google.com/s2/favicons?domain=${encodeURIComponent(domain)}&sz=128`;

const DDG_ICO = (domain: string) =>
  `https://icons.duckduckgo.com/ip3/${encodeURIComponent(domain)}.ico`;

/**
 * Verified official brand logos & domains for Clavion plugins.
 * Every primary SVG/PNG and favicon domain was checked live for HTTP 200.
 * Generic category workflows intentionally omit an entry here and render a dedicated crisp Lucide icon.
 */
export const PLUGIN_LOGO_SOURCES: Record<string, PluginLogoSource> = {
  // === CORE CLAVION PLUGINS WITH OFFICIAL BRAND / TECH MARKS ===
  frontier_chain: { url: DASH_SVG('google-gemini'), padClass: 'p-1.5' },
  youtube_dna_cloner: { url: DASH_SVG('youtube'), padClass: 'p-1.5' },
  viral_script_packager: { url: DASH_SVG('youtube'), padClass: 'p-1.5' },
  python_sandbox: { url: DASH_SVG('python'), padClass: 'p-1.5' },
  threejs_webgl_studio: { url: SIMPLE_ICON('threedotjs', '111827'), padClass: 'p-2' },
  chartjs_visualizer: { url: SIMPLE_ICON('chartdotjs', 'FF6384'), padClass: 'p-1.5' },
  google_maps_places: { url: DASH_SVG('google-maps'), padClass: 'p-1.5' },
  ethical_hacking_lab: { url: DASH_SVG('kali-linux'), padClass: 'p-1' },
  live_web_search: { url: SIMPLE_ICON('google', '4285F4'), padClass: 'p-2' },

  // === POPULAR ===
  eco_google_drive: { url: DASH_SVG('google-drive'), domain: 'drive.google.com' },
  eco_google_calendar: { url: DASH_SVG('google-calendar'), domain: 'calendar.google.com' },
  eco_gmail: { url: DASH_SVG('gmail'), domain: 'mail.google.com' },
  eco_outlook_email: { url: DASH_SVG('microsoft-outlook'), fallbackUrl: DDG_ICO('outlook.live.com') },
  eco_github: { url: DASH_SVG('github'), domain: 'github.com' },

  // === NEW & NOTEWORTHY ===
  eco_shop: { domain: 'shop.app' },
  eco_booking_com: { domain: 'booking.com', padClass: 'p-1' },
  eco_icloud_mail: { url: DASH_SVG('icloud'), domain: 'icloud.com' },
  eco_icloud_calendar: { url: DASH_SVG('icloud'), domain: 'apple.com' },
  eco_elevenlabs: { url: SIMPLE_ICON('elevenlabs', '18181B'), padClass: 'p-2' },
  eco_tripsy: { domain: 'tripsy.app' },

  // === SMALL BUSINESS ===
  eco_dropbox: { url: DASH_SVG('dropbox'), domain: 'dropbox.com' },
  eco_hubspot: { url: SIMPLE_ICON('hubspot', 'FF7A59'), domain: 'hubspot.com', padClass: 'p-1.5' },
  eco_stripe: { url: DASH_SVG('stripe'), domain: 'stripe.com' },
  eco_canva: { domain: 'canva.com', padClass: 'p-1' },
  eco_gusto: { url: SIMPLE_ICON('gusto', 'F45D48'), domain: 'gusto.com', padClass: 'p-1.5' },

  // === REAL ESTATE ===
  eco_follow_up_boss: { domain: 'followupboss.com' },
  eco_cloze: { domain: 'cloze.com' },
  eco_boldtrail: { domain: 'boldtrail.com' },
  eco_boldtrail_backoffice: { domain: 'insiderealestate.com' },
  eco_docusign: { url: DASH_SVG('docusign'), domain: 'docusign.com' },

  // === PRODUCTIVITY ===
  eco_notion: { url: DASH_SVG('notion'), domain: 'notion.so' },
  eco_firecrawl: { domain: 'firecrawl.dev' },
  eco_metricool: { domain: 'metricool.com' },
  eco_sharepoint: { url: DASH_SVG('microsoft-sharepoint'), fallbackUrl: DDG_ICO('sharepoint.com') },
  eco_outlook_calendar: { url: DASH_SVG('microsoft-outlook'), fallbackUrl: DDG_ICO('outlook.live.com') },

  // === COMMUNICATION ===
  eco_slack: { url: DASH_SVG('slack'), domain: 'slack.com' },
  eco_hostinger_mail: { domain: 'hostinger.com' },
  eco_teams: { url: DASH_SVG('microsoft-teams'), domain: 'teams.microsoft.com' },
  eco_zoom: { url: DASH_SVG('zoom'), domain: 'zoom.us' },
  eco_mailopoly_inbox: { domain: 'mailopoly.com' },

  // === CREATIVITY ===
  eco_figma: { url: DASH_SVG('figma'), domain: 'figma.com' },
  eco_higgsfield: { domain: 'higgsfield.ai' },
  eco_heygen_computer: { domain: 'heygen.com' },
  eco_runway: { domain: 'runwayml.com' },
  eco_descript: { domain: 'descript.com' },

  // === DEVELOPER TOOLS ===
  eco_supabase: { url: DASH_SVG('supabase'), domain: 'supabase.com' },
  eco_tinyfish: { domain: 'tinyfish.ai' },
  eco_vercel: { url: DASH_SVG('vercel'), domain: 'vercel.com', padClass: 'p-2' },
  eco_remote_desktop_commander: { domain: 'desktopcommander.app' },
  eco_lovable: { url: DASH_SVG('lovable'), domain: 'lovable.dev' },
  eco_wpvibe: { domain: 'wpvibe.ai' },

  // === HEALTHCARE ===
  eco_hevy: { url: SIMPLE_ICON('hevy', '18181B'), domain: 'hevyapp.com', padClass: 'p-1.5' },
  eco_coros: { domain: 'coros.com' },
  eco_fitness_ai_connector: { url: SIMPLE_ICON('garmin', '007CC3'), domain: 'garmin.com', padClass: 'p-1.5' },
  eco_tredict: { domain: 'tredict.com' },
  eco_freddy_health: { url: DDG_ICO('freddy.coach') },

  // === FINANCE ===
  eco_interactive_brokers: { domain: 'interactivebrokers.com' },
  eco_binance: { url: SIMPLE_ICON('binance', 'F0B90B'), domain: 'binance.com', padClass: 'p-1.5' },
  eco_longbridge: { domain: 'longbridge.com' },

  // === TRAVEL ===
  eco_skyscanner: { domain: 'skyscanner.com' },
  eco_trip_com: { domain: 'trip.com' },
  eco_flight_network: { domain: 'www.flightnetwork.com', fallbackUrl: DDG_ICO('www.flightnetwork.com') },
  eco_tripadvisor: { url: SIMPLE_ICON('tripadvisor', '00AA6C'), domain: 'tripadvisor.com', padClass: 'p-1.5' },

  // === ENTERTAINMENT ===
  eco_spotify: { url: DASH_SVG('spotify'), domain: 'spotify.com' },
  eco_flaim_fantasy: { domain: 'flaim.app' },
  eco_steer_astro: { domain: 'steercorp.io' },
  eco_fantasybot_sports: { domain: 'fantasybot.ai' },

  // === EDUCATION ===
  eco_consensus: { domain: 'consensus.app' },
  eco_zotero: { url: SIMPLE_ICON('zotero', 'CC2936'), domain: 'zotero.org', padClass: 'p-1.5' },
  eco_scispace: { domain: 'scispace.com' },
  eco_scite: { domain: 'scite.ai' },
  eco_sider_scholar: { domain: 'sider.ai' },

  // === SALES ===
  eco_actively: { domain: 'actively.ai' },
  eco_zoom_revenue_accelerator: { url: DASH_SVG('zoom'), domain: 'zoom.us' },
  eco_apollo_io: { domain: 'apollo.io' },
  eco_outreach: { domain: 'outreach.io' },
  eco_rox: { domain: 'rox.com' },

  // === MARKETING ===
  eco_ahrefs: { domain: 'ahrefs.com' },
  eco_monday_com: { domain: 'monday.com' },
  eco_replit: { url: SIMPLE_ICON('replit', 'F26207'), domain: 'replit.com', padClass: 'p-1.5' },
  eco_adspirer: { domain: 'adspirer.com' },
  eco_activecampaign: { domain: 'activecampaign.com' },
  eco_adobe_express: { url: DASH_SVG('adobe'), domain: 'www.adobe.com' },

  // === LEGAL ===
  eco_mitratech_legal: { domain: 'mitratech.com' },
  eco_highq: { domain: 'thomsonreuters.com' },
  eco_clio: { domain: 'clio.com' },
  eco_relativity: { domain: 'relativity.com' },
  eco_imanage_work: { domain: 'imanage.com' },
  eco_netdocuments: { domain: 'netdocuments.com' },

  // === ACCOUNTING ===
  eco_quickstart: { domain: 'netsuite.com' },
  eco_netsuite: { domain: 'netsuite.com' },
  eco_xero: { domain: 'xero.com', padClass: 'p-1' },
  eco_coupa_io: { domain: 'coupa.com' },
  eco_rillet: { domain: 'rillet.com' },

  // === BUSINESS & OPERATIONS ===
  eco_shopify: { url: DASH_SVG('shopify'), domain: 'shopify.com' },
  eco_vidiq: { domain: 'vidiq.com' },
  eco_windsor_ai: { domain: 'windsor.ai' },
  eco_wix: { url: SIMPLE_ICON('wix', '0C6EFC'), domain: 'wix.com', padClass: 'p-1.5' },
  eco_wordpress: { url: DASH_SVG('wordpress'), domain: 'wordpress.org' },

  // === DATA & ANALYTICS ===
  eco_gsc_wizard: { domain: 'gscwizard.com' },
  eco_semrush: { url: SIMPLE_ICON('semrush', 'FF642D'), domain: 'semrush.com', padClass: 'p-1.5' },
  eco_posthog: { url: DASH_SVG('posthog'), domain: 'posthog.com' },
  eco_profittree: { domain: 'profittree.io' },

  // === SCIENTIFIC RESEARCH ===
  eco_undermind: { domain: 'undermind.ai' },

  // === SECURITY ===
  eco_malwarebytes: { domain: 'malwarebytes.com' },
  eco_privacyhawk: { domain: 'privacyhawk.com' },
  eco_ajaxx_data_scrubber: { domain: 'ajaxxdatascrubber.com' },
  eco_bitdefender: { url: SIMPLE_ICON('bitdefender', 'ED1C24'), domain: 'bitdefender.com', padClass: 'p-1.5' },

  // === OTHER ===
  eco_linkedin: { url: DASH_SVG('linkedin'), domain: 'linkedin.com' },
  eco_kleinanzeigen: { domain: 'kleinanzeigen.de' },
  eco_etsy: { url: SIMPLE_ICON('etsy', 'F16521'), domain: 'etsy.com', padClass: 'p-1.5' },
  eco_homey: { url: DASH_SVG('homey'), domain: 'homey.com' },
  eco_zen_shopping: { domain: 'zen.com' },
};

/**
 * Returns an ordered, deduplicated list of real logo candidate URLs for a plugin.
 * Empty array means the plugin is a generic workflow and should show its dedicated Lucide icon.
 */
export function resolvePluginLogoUrls(pluginId: string): string[] {
  const entry = PLUGIN_LOGO_SOURCES[pluginId];
  if (!entry) return [];
  const candidates: string[] = [];
  if (entry.url) candidates.push(entry.url);
  if (entry.domain) candidates.push(GOOGLE_S2(entry.domain));
  if (entry.fallbackUrl) candidates.push(entry.fallbackUrl);
  if (entry.domain) candidates.push(DDG_ICO(entry.domain));
  return Array.from(new Set(candidates));
}
