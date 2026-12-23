import { PLUGIN_LOGO_SOURCES } from './pluginLogos';
import type { ClavionPluginDefinition } from '../types/clavion';

export type PluginConnectMode =
  | 'builtin_live'
  | 'google_workspace'
  | 'oauth_vendor'
  | 'workflow';

export interface PluginQuickAction {
  label: string;
  prompt: string;
}

export interface PluginActionMeta {
  /** Official external workspace / sign-in URL (if the plugin represents a web service). */
  appUrl?: string;
  /** Honest integration status badge text. */
  statusLabel: string;
  /** Detailed honest explanation of current integration vs full account OAuth. */
  statusNote: string;
  /** Classification used by the Connect modal & Composer popup. */
  connectMode: PluginConnectMode;
  /** Optional export/handoff hint (e.g., SVG import for Canva, .ics for Calendar). */
  handoffHint?: string;
  /** Tailored quick-action prompts shown in the Connect modal & Composer popup. */
  quickActions: PluginQuickAction[];
  /** Optional zero-auth direct web compose/launch URL label (e.g. "Open Canva", "Open Gmail"). */
  openLabel?: string;
  /** Optional secondary deep link (e.g. Canva Upload / Gmail Compose). */
  secondaryUrl?: string;
  secondaryLabel?: string;
}

const GOOGLE_WORKSPACE_IDS = new Set([
  'eco_google_drive',
  'eco_google_calendar',
  'eco_gmail',
]);

const EXPLICIT_APP_URLS: Record<string, string> = {
  // Core brand-backed plugins
  youtube_dna_cloner: 'https://studio.youtube.com',
  viral_script_packager: 'https://studio.youtube.com',
  google_maps_places: 'https://maps.google.com',
  live_web_search: 'https://www.google.com',

  // Popular
  eco_google_drive: 'https://drive.google.com',
  eco_google_calendar: 'https://calendar.google.com',
  eco_gmail: 'https://mail.google.com',
  eco_outlook_email: 'https://outlook.live.com/mail/',
  eco_github: 'https://github.com',

  // New & Noteworthy
  eco_shop: 'https://shop.app',
  eco_booking_com: 'https://www.booking.com',
  eco_icloud_mail: 'https://www.icloud.com/mail/',
  eco_icloud_calendar: 'https://www.icloud.com/calendar/',
  eco_elevenlabs: 'https://elevenlabs.io',
  eco_tripsy: 'https://tripsy.app',

  // Small Business
  eco_dropbox: 'https://www.dropbox.com',
  eco_hubspot: 'https://app.hubspot.com',
  eco_stripe: 'https://dashboard.stripe.com',
  eco_canva: 'https://www.canva.com',
  eco_gusto: 'https://app.gusto.com',

  // Real Estate
  eco_follow_up_boss: 'https://app.followupboss.com',
  eco_cloze: 'https://www.cloze.com',
  eco_boldtrail: 'https://boldtrail.com',
  eco_boldtrail_backoffice: 'https://www.insiderealestate.com',
  eco_docusign: 'https://app.docusign.com',

  // Productivity
  eco_notion: 'https://www.notion.so',
  eco_firecrawl: 'https://www.firecrawl.dev',
  eco_metricool: 'https://app.metricool.com',
  eco_sharepoint: 'https://www.microsoft.com/microsoft-365/sharepoint',
  eco_outlook_calendar: 'https://outlook.live.com/calendar/',

  // Communication
  eco_slack: 'https://app.slack.com',
  eco_hostinger_mail: 'https://mail.hostinger.com',
  eco_teams: 'https://teams.microsoft.com',
  eco_zoom: 'https://zoom.us/signin',
  eco_mailopoly_inbox: 'https://mailopoly.com',

  // Creativity
  eco_figma: 'https://www.figma.com',
  eco_higgsfield: 'https://higgsfield.ai',
  eco_heygen_computer: 'https://app.heygen.com',
  eco_runway: 'https://app.runwayml.com',
  eco_descript: 'https://web.descript.com',

  // Developer Tools
  eco_supabase: 'https://supabase.com/dashboard',
  eco_tinyfish: 'https://tinyfish.ai',
  eco_vercel: 'https://vercel.com/dashboard',
  eco_remote_desktop_commander: 'https://desktopcommander.app',
  eco_lovable: 'https://lovable.dev',
  eco_wpvibe: 'https://wpvibe.ai',

  // Healthcare
  eco_hevy: 'https://hevy.com',
  eco_coros: 'https://www.coros.com',
  eco_fitness_ai_connector: 'https://connect.garmin.com',
  eco_tredict: 'https://www.tredict.com',
  eco_freddy_health: 'https://freddy.coach',

  // Finance
  eco_interactive_brokers: 'https://www.interactivebrokers.com',
  eco_binance: 'https://www.binance.com',
  eco_longbridge: 'https://longbridge.com',

  // Travel
  eco_skyscanner: 'https://www.skyscanner.com',
  eco_trip_com: 'https://www.trip.com',
  eco_flight_network: 'https://www.flightnetwork.com',
  eco_tripadvisor: 'https://www.tripadvisor.com',

  // Entertainment
  eco_spotify: 'https://open.spotify.com',
  eco_flaim_fantasy: 'https://flaim.app',
  eco_steer_astro: 'https://steercorp.io',
  eco_fantasybot_sports: 'https://fantasybot.ai',

  // Education
  eco_consensus: 'https://consensus.app',
  eco_zotero: 'https://www.zotero.org/user/login',
  eco_scispace: 'https://scispace.com',
  eco_scite: 'https://scite.ai',
  eco_sider_scholar: 'https://sider.ai',

  // Sales
  eco_actively: 'https://actively.ai',
  eco_zoom_revenue_accelerator: 'https://zoom.us/signin',
  eco_apollo_io: 'https://app.apollo.io',
  eco_outreach: 'https://www.outreach.io',
  eco_rox: 'https://rox.com',

  // Marketing
  eco_ahrefs: 'https://app.ahrefs.com',
  eco_monday_com: 'https://monday.com',
  eco_replit: 'https://replit.com',
  eco_adspirer: 'https://adspirer.com',
  eco_activecampaign: 'https://www.activecampaign.com',
  eco_adobe_express: 'https://express.adobe.com',

  // Legal
  eco_mitratech_legal: 'https://mitratech.com',
  eco_highq: 'https://www.thomsonreuters.com',
  eco_clio: 'https://app.clio.com',
  eco_relativity: 'https://www.relativity.com',
  eco_imanage_work: 'https://imanage.com',
  eco_netdocuments: 'https://www.netdocuments.com',

  // Accounting
  eco_quickstart: 'https://www.netsuite.com',
  eco_netsuite: 'https://www.netsuite.com',
  eco_xero: 'https://go.xero.com',
  eco_coupa_io: 'https://www.coupa.com',
  eco_rillet: 'https://rillet.com',

  // Business & Ops
  eco_shopify: 'https://admin.shopify.com',
  eco_vidiq: 'https://app.vidiq.com',
  eco_windsor_ai: 'https://onboard.windsor.ai',
  eco_wix: 'https://manage.wix.com',
  eco_wordpress: 'https://wordpress.com',

  // Data & Analytics
  eco_gsc_wizard: 'https://gscwizard.com',
  eco_semrush: 'https://www.semrush.com',
  eco_posthog: 'https://app.posthog.com',
  eco_profittree: 'https://profittree.io',

  // Scientific Research
  eco_undermind: 'https://undermind.ai',

  // Security
  eco_malwarebytes: 'https://my.malwarebytes.com',
  eco_privacyhawk: 'https://privacyhawk.com',
  eco_ajaxx_data_scrubber: 'https://ajaxxdatascrubber.com',
  eco_bitdefender: 'https://central.bitdefender.com',

  // Other
  eco_linkedin: 'https://www.linkedin.com',
  eco_kleinanzeigen: 'https://www.kleinanzeigen.de',
  eco_etsy: 'https://www.etsy.com/your/shops/me/dashboard',
  eco_homey: 'https://my.homey.app',
  eco_zen_shopping: 'https://zen.com',
};

const CUSTOM_META: Record<string, Partial<PluginActionMeta>> = {
  eco_canva: {
    statusLabel: 'Workflow Ready · Editable SVG',
    statusNote:
      'Your Canva account is not signed in directly inside Clavion yet (direct 1-click Canva cloud sync requires Canva Connect API keys). Right now, Clavion builds layered editable .svg designs you can download and upload straight into Canva — every text layer, color, and shape stays fully editable.',
    handoffHint:
      'Download the generated .svg from Canvas, then click "Upload to Canva" — Canva opens it with editable text and shapes.',
    secondaryUrl: 'https://www.canva.com/create/logos/',
    secondaryLabel: 'Open Canva Editor',
    quickActions: [
      {
        label: 'Create editable Canva SVG',
        prompt:
          'Create an editable layered SVG design (separate <text>, <rect>, and vector layers with clean typography and exact viewBox) ready to download and import into Canva so I can resize every text and shape. Design: ',
      },
      {
        label: 'Resize attached image concept',
        prompt:
          'Recreate my attached image or concept as a clean, layered editable SVG file for Canva with editable headings, subheadings, colors, and shapes (no baked raster text).',
      },
      {
        label: 'Social carousel layout',
        prompt:
          'Design a 1080x1080 editable SVG social media post template with clean hierarchy, bold headline, subtext, badge, and CTA ready to import into Canva. Topic: ',
      },
    ],
  },
  eco_google_drive: {
    statusLabel: 'Account Not Linked · Docs Ready',
    statusNote:
      'Google Drive is not linked to your Google account yet. You can open Google Drive directly or let Clavion build Docs outlines, CSV/Sheets tables, and Slides decks ready to upload. Direct Google sign-in can be enabled whenever you want.',
    secondaryUrl: 'https://docs.google.com',
    secondaryLabel: 'Open Google Docs',
    quickActions: [
      {
        label: 'Build Sheets CSV table',
        prompt: 'Create a downloadable CSV table with clean headers and formulas for Google Sheets: ',
      },
      {
        label: 'Draft Google Doc outline',
        prompt: 'Write a structured, formatted Google Docs document ready to paste or download for: ',
      },
      {
        label: 'Plan Drive folder structure',
        prompt: 'Organize a clean Google Drive folder hierarchy and naming system for: ',
      },
    ],
  },
  eco_gmail: {
    statusLabel: 'Account Not Linked · Compose Ready',
    statusNote:
      'Gmail is not linked to read your inbox yet. Right now, Clavion drafts replies, subject lines, and inbox filters, and gives you a 1-click button to open Gmail Compose. Direct Google sign-in can be enabled whenever you want.',
    secondaryUrl: 'https://mail.google.com/mail/?view=cm&fs=1',
    secondaryLabel: 'Compose in Gmail',
    quickActions: [
      {
        label: 'Draft a professional email',
        prompt: 'Draft a clear, concise email (subject + body) ready to send in Gmail about: ',
      },
      {
        label: 'Write a polite follow-up',
        prompt: 'Write a short, friendly follow-up email for Gmail regarding: ',
      },
      {
        label: 'Create Gmail filter rules',
        prompt: 'Write exact Gmail search filter rules to auto-label and organize: ',
      },
    ],
  },
  eco_google_calendar: {
    statusLabel: 'Account Not Linked · .ics Export',
    statusNote:
      'Google Calendar is not linked directly yet. Right now, Clavion builds clean schedules and downloadable .ics calendar files you can import into Google Calendar in one click. Direct Google sign-in can be enabled whenever you want.',
    quickActions: [
      {
        label: 'Create .ics calendar file',
        prompt:
          'Create a valid downloadable .ics calendar invite file (as a code block I can save and import into Google Calendar) for: ',
      },
      {
        label: 'Plan weekly time blocks',
        prompt: 'Build a realistic weekly time-blocked schedule ready for Google Calendar for: ',
      },
    ],
  },
  eco_figma: {
    statusLabel: 'Workflow Ready · Editable SVG',
    statusNote:
      'External Figma login is not linked yet. Clavion generates clean layered SVG UI frames, wireframes, and design tokens you can drag straight into Figma as editable vector layers.',
    quickActions: [
      {
        label: 'Create editable Figma SVG frame',
        prompt:
          'Generate a crisp, layered editable SVG wireframe/UI mockup with grouped elements and clean spacing ready to paste or import into Figma for: ',
      },
      {
        label: 'Build color & type tokens',
        prompt: 'Design a complete JSON design-token system (colors, type scale, radii, spacing) for Figma: ',
      },
    ],
  },
  eco_github: {
    statusLabel: 'Workflow Ready · Code & PRs',
    statusNote:
      'Private GitHub account sign-in is not connected yet. Clavion can draft pull requests, workflows, READMEs, and issue triage specs, and open your GitHub workspace in one click.',
    quickActions: [
      {
        label: 'Write PR description & checklist',
        prompt: 'Draft a crisp GitHub pull request description, risk summary, and test checklist for: ',
      },
      {
        label: 'Create GitHub Actions YAML',
        prompt: 'Write a production-ready GitHub Actions CI workflow YAML file for: ',
      },
    ],
  },
  eco_notion: {
    statusLabel: 'Workflow Ready · Markdown Export',
    statusNote:
      'Notion workspace login is not connected yet. Clavion outputs clean Notion-ready Markdown pages, databases, and templates you can paste or import straight into Notion.',
    quickActions: [
      {
        label: 'Create Notion page template',
        prompt: 'Build a clean Notion-ready Markdown template with callouts, checklists, and database schema for: ',
      },
      {
        label: 'Design project tracker schema',
        prompt: 'Design a Notion database schema (properties, views, statuses, relations) for: ',
      },
    ],
  },
  eco_slack: {
    statusLabel: 'Workflow Ready · Updates & Rules',
    statusNote:
      'Slack workspace login is not connected yet. Clavion crafts crisp Slack updates, standup summaries, and announcement drafts ready to copy into your channel.',
    quickActions: [
      {
        label: 'Write team announcement',
        prompt: 'Draft a short, well-formatted Slack channel announcement for: ',
      },
      {
        label: 'Summarize into standup note',
        prompt: 'Turn these notes into a crisp Slack async standup update:\n\n',
      },
    ],
  },
  eco_linkedin: {
    statusLabel: 'Workflow Ready · Post & Bio',
    statusNote:
      'LinkedIn login is not connected yet. Clavion writes high-trust posts, profile rewrites, and outreach messages ready to paste into LinkedIn.',
    quickActions: [
      {
        label: 'Write a sharp LinkedIn post',
        prompt: 'Write an authentic, non-clickbait LinkedIn post with a strong hook about: ',
      },
      {
        label: 'Rewrite headline & About',
        prompt: 'Rewrite my LinkedIn headline and About section for maximum clarity and trust:\n\n',
      },
    ],
  },
  eco_adobe_express: {
    statusLabel: 'Workflow Ready · Editable SVG',
    statusNote:
      'Adobe Express login is not connected yet. Clavion generates layered editable SVG artwork and layout specs ready to open in Adobe Express.',
    quickActions: [
      {
        label: 'Create editable SVG poster',
        prompt:
          'Generate a layered editable SVG poster with separate editable text and shape elements ready for Adobe Express: ',
      },
    ],
  },
  eco_shopify: {
    statusLabel: 'Workflow Ready · Store Copy',
    statusNote:
      'Shopify Admin login is not connected yet. Clavion drafts high-converting product pages, SEO metadata, and CSV product import sheets ready for Shopify.',
    quickActions: [
      {
        label: 'Write product page copy',
        prompt: 'Write a conversion-focused Shopify product title, description, bullets, and SEO meta for: ',
      },
      {
        label: 'Generate product CSV sheet',
        prompt: 'Generate a Shopify-ready CSV template for these products:\n\n',
      },
    ],
  },
  eco_stripe: {
    statusLabel: 'Workflow Ready · Billing Code',
    statusNote:
      'Stripe account login is not connected yet. Clavion writes Stripe Checkout integrations, webhook handlers, pricing tables, and invoice drafts.',
    quickActions: [
      {
        label: 'Design pricing page & tiers',
        prompt: 'Create a clear SaaS pricing structure with Stripe tier mapping for: ',
      },
    ],
  },
};

export function resolvePluginActionMeta(plugin: ClavionPluginDefinition): PluginActionMeta {
  const logoEntry = PLUGIN_LOGO_SOURCES[plugin.id];
  const explicitUrl = EXPLICIT_APP_URLS[plugin.id];
  const derivedUrl =
    explicitUrl ||
    (logoEntry?.domain
      ? logoEntry.domain.startsWith('http')
        ? logoEntry.domain
        : `https://${logoEntry.domain}`
      : undefined);

  const custom = CUSTOM_META[plugin.id];
  const isCore = plugin.sourceGroup !== 'ecosystem';

  if (isCore) {
    return {
      appUrl: derivedUrl,
      openLabel: derivedUrl ? `Open ${plugin.name}` : undefined,
      connectMode: 'builtin_live',
      statusLabel: 'Built-in · Live Ready',
      statusNote: plugin.targetTab
        ? `Runs directly inside Clavion Studio with zero external login required.`
        : `Active natively inside Clavion chat — zero external login required.`,
      quickActions: custom?.quickActions || [
        {
          label: `Use ${plugin.name}`,
          prompt: plugin.quickPrompt,
        },
      ],
      handoffHint: custom?.handoffHint,
      secondaryUrl: custom?.secondaryUrl,
      secondaryLabel: custom?.secondaryLabel,
    };
  }

  if (GOOGLE_WORKSPACE_IDS.has(plugin.id)) {
    return {
      appUrl: derivedUrl,
      openLabel: `Open ${plugin.name}`,
      connectMode: 'google_workspace',
      statusLabel: custom?.statusLabel || 'Google Account Not Linked',
      statusNote:
        custom?.statusNote ||
        `This app is not linked to your Google account yet. You can open ${plugin.name} directly or use Clavion's structured workflow output right now.`,
      handoffHint: custom?.handoffHint,
      secondaryUrl: custom?.secondaryUrl,
      secondaryLabel: custom?.secondaryLabel,
      quickActions: custom?.quickActions || [
        {
          label: `Draft with ${plugin.name}`,
          prompt: plugin.quickPrompt,
        },
      ],
    };
  }

  if (derivedUrl) {
    return {
      appUrl: derivedUrl,
      openLabel: `Open ${plugin.name}`,
      connectMode: 'oauth_vendor',
      statusLabel: custom?.statusLabel || 'Workflow Ready · Not Signed In',
      statusNote:
        custom?.statusNote ||
        `${plugin.name} runs as a Clavion AI workflow right now. Direct account login requires ${plugin.name} developer OAuth keys configured for Clavion.`,
      handoffHint: custom?.handoffHint,
      secondaryUrl: custom?.secondaryUrl,
      secondaryLabel: custom?.secondaryLabel,
      quickActions: custom?.quickActions || [
        {
          label: `Run ${plugin.name} workflow`,
          prompt: plugin.quickPrompt,
        },
      ],
    };
  }

  return {
    connectMode: 'workflow',
    statusLabel: 'Workflow Ready · Built-in',
    statusNote: `Runs directly as a specialized Clavion AI workflow mode — no external account required.`,
    quickActions: custom?.quickActions || [
      {
        label: `Use ${plugin.name}`,
        prompt: plugin.quickPrompt,
      },
    ],
  };
}
