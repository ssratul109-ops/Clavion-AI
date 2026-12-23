import type {
  ClavionEcosystemPluginCategory,
  ClavionPluginDefinition,
  ToolPreset,
} from '../types/clavion';

export const ECOSYSTEM_CATEGORY_ORDER: ClavionEcosystemPluginCategory[] = [
  'popular',
  'new_noteworthy',
  'small_business',
  'real_estate',
  'productivity',
  'communication',
  'creativity',
  'developer_tools',
  'healthcare',
  'finance',
  'travel',
  'entertainment',
  'education',
  'sales',
  'marketing',
  'legal',
  'accounting',
  'business_ops',
  'data_analytics',
  'scientific_research',
  'security',
  'other',
];

export const ECOSYSTEM_CATEGORY_LABELS: Record<ClavionEcosystemPluginCategory, string> = {
  popular: 'Popular',
  new_noteworthy: 'New & Noteworthy',
  small_business: 'Small Business',
  real_estate: 'Real Estate',
  productivity: 'Productivity',
  communication: 'Communication',
  creativity: 'Creativity',
  developer_tools: 'Developer Tools',
  healthcare: 'Healthcare',
  finance: 'Finance',
  travel: 'Travel',
  entertainment: 'Entertainment',
  education: 'Education',
  sales: 'Sales',
  marketing: 'Marketing',
  legal: 'Legal',
  accounting: 'Accounting',
  business_ops: 'Business & Operations',
  data_analytics: 'Data & Analytics',
  scientific_research: 'Scientific Research',
  security: 'Security',
  other: 'Other',
};

type EcoSeed = {
  id: string;
  name: string;
  category: ClavionEcosystemPluginCategory;
  extraSections?: ClavionEcosystemPluginCategory[];
  tagline: string;
  description?: string;
  badge?: string;
  directive: string;
  quickPrompt: string;
  color: string;
  glyph: string;
  targetTab?: ClavionPluginDefinition['targetTab'];
  recommendedTool?: ToolPreset;
};

function makeEco(seed: EcoSeed): ClavionPluginDefinition {
  const sections: ClavionEcosystemPluginCategory[] = seed.extraSections
    ? [seed.category, ...seed.extraSections]
    : [seed.category];
  return {
    id: `eco_${seed.id}`,
    name: seed.name,
    category: seed.category,
    directorySections: sections,
    sourceGroup: 'ecosystem',
    tagline: seed.tagline,
    description:
      seed.description ||
      `${seed.tagline}. Activates specialized Clavion AI workflows and structured templates directly in chat (connect external accounts separately if needed).`,
    badge: seed.badge || 'Workflow',
    directive: seed.directive,
    quickPrompt: seed.quickPrompt,
    brandColor: seed.color,
    brandGlyph: seed.glyph,
    targetTab: seed.targetTab,
    recommendedTool: seed.recommendedTool,
    isDefaultEnabled: false,
  };
}

export const ECOSYSTEM_CLAVION_PLUGINS: ClavionPluginDefinition[] = [
  // Popular (6)
  makeEco({
    id: 'google_drive',
    name: 'Google Drive',
    category: 'popular',
    tagline: 'Drive, Docs, Sheets or Slides',
    description:
      'Structures Docs briefs, Sheets formulas, Slides outlines, and Drive folder organization directly in chat. Pair with uploaded files for instant analysis.',
    badge: 'Docs Workflow',
    directive:
      'Google Drive Workflow Active: Draft Docs-ready outlines, Sheets formulas, Slides decks, and clean Drive folder taxonomies.',
    quickPrompt: 'Create a structured Google Sheets budget tracker formula layout and folder structure for a small team.',
    color: '#2F855A',
    glyph: 'GD',
    targetTab: 'structured',
  }),
  makeEco({
    id: 'google_calendar',
    name: 'Google Calendar',
    category: 'popular',
    tagline: 'Manage Google Calendar events',
    directive:
      'Google Calendar Workflow Active: Draft event invites, time-blocked weekly schedules, agenda blocks, and .ics calendar snippets.',
    quickPrompt: 'Build a focused weekly deep-work calendar schedule with ready-to-import .ics events.',
    color: '#2563EB',
    glyph: '31',
  }),
  makeEco({
    id: 'gmail',
    name: 'Gmail',
    category: 'popular',
    tagline: 'Read and manage Gmail',
    directive:
      'Gmail Workflow Active: Draft concise replies, inbox triage rules, Gmail search filters, and clean follow-up sequences.',
    quickPrompt: 'Write Gmail filter rules to auto-label client invoices, newsletters, and urgent messages.',
    color: '#DC2626',
    glyph: 'M',
  }),
  makeEco({
    id: 'outlook_email',
    name: 'Outlook Email',
    category: 'popular',
    tagline: 'Triage Outlook inboxes',
    directive:
      'Outlook Email Workflow Active: Summarize pasted email threads, draft executive replies, and create Outlook inbox rules.',
    quickPrompt: 'Help me triage these email threads and draft crisp, professional Outlook replies.',
    color: '#0284C7',
    glyph: 'O',
  }),
  makeEco({
    id: 'github',
    name: 'GitHub',
    category: 'popular',
    tagline: 'Triage PRs, issues, CI, and publish flows',
    description:
      'Inspects real public GitHub repositories via built-in inspect_github_repo, reviews PR diffs, drafts issues, and writes GitHub Actions CI workflows.',
    badge: 'Live Tool',
    directive:
      'GitHub Plugin Active: Call inspect_github_repo on public repos when relevant, triage PRs/issues, and write production GitHub Actions CI/CD workflows.',
    quickPrompt: 'Inspect a public GitHub repo and propose a concise PR review checklist and CI workflow.',
    color: '#334155',
    glyph: 'GH',
  }),
  makeEco({
    id: 'health',
    name: 'Health',
    category: 'popular',
    tagline: 'Explore your health data',
    description:
      'Helps organize wellness logs, sleep habits, nutrition patterns, and questions to discuss with a qualified healthcare professional.',
    badge: 'Wellness',
    directive:
      'Health Workflow Active: Organize wellness data clearly with evidence-based education and remind users to consult a clinician for medical decisions.',
    quickPrompt: 'Help me analyze my weekly sleep, steps, and hydration log to spot simple sustainable improvements.',
    color: '#E11D48',
    glyph: 'H+',
  }),

  // New & Noteworthy (6)
  makeEco({
    id: 'shop',
    name: 'Shop',
    category: 'new_noteworthy',
    tagline: 'Shop millions of stores',
    badge: 'Live Search',
    directive:
      'Shop Assistant Active: Compare products objectively by specs, durability, value, and verified reviews using live web search.',
    quickPrompt: 'Compare the best budget noise-canceling headphones under $100 with pros and cons.',
    color: '#6D28D9',
    glyph: 'S',
    recommendedTool: 'search',
  }),
  makeEco({
    id: 'booking_com',
    name: 'Booking.com',
    category: 'new_noteworthy',
    extraSections: ['travel'],
    tagline: 'Find all best stays and more.',
    badge: 'Live Search',
    directive:
      'Booking & Stays Active: Compare neighborhoods, hotel options, cancellation trade-offs, and budgets using live web search and Maps.',
    quickPrompt: 'Compare the best neighborhoods and top-rated boutique stays in Cox’s Bazar for a 3-night trip.',
    color: '#1D4ED8',
    glyph: 'B.',
    recommendedTool: 'search',
  }),
  makeEco({
    id: 'icloud_mail',
    name: 'iCloud Mail',
    category: 'new_noteworthy',
    tagline: 'Read and manage iCloud email',
    directive:
      'iCloud Mail Workflow Active: Draft clean email replies, summarize pasted threads, and organize iCloud mail filtering rules.',
    quickPrompt: 'Draft a polite, concise email reply declining a meeting while offering two alternative times.',
    color: '#0EA5E9',
    glyph: 'iM',
  }),
  makeEco({
    id: 'icloud_calendar',
    name: 'iCloud Calendar',
    category: 'new_noteworthy',
    tagline: 'Read and manage iCloud events',
    directive:
      'iCloud Calendar Workflow Active: Structure event schedules, reminders, travel buffers, and exportable .ics calendar invites.',
    quickPrompt: 'Create a clean weekend family trip itinerary with calendar time blocks and reminders.',
    color: '#0F172A',
    glyph: '1',
  }),
  makeEco({
    id: 'elevenlabs',
    name: 'ElevenLabs',
    category: 'new_noteworthy',
    tagline: 'Voice agents and media',
    description:
      'Formats expressive narration scripts with pacing pauses and launches directly into Clavion Voice Studio for instant MP3 synthesis.',
    badge: 'Studio Linked',
    directive:
      'ElevenLabs Voice Workflow Active: Write natural, expressive voice-agent and narration scripts with clear pacing cues ready for MP3 synthesis.',
    quickPrompt: 'Write a 30-second dramatic documentary narrator script with pause cues ready for voice synthesis.',
    color: '#18181B',
    glyph: 'II',
    targetTab: 'tts',
  }),
  makeEco({
    id: 'tripsy',
    name: 'Tripsy',
    category: 'new_noteworthy',
    extraSections: ['travel'],
    tagline: 'Plan and organize your trips',
    directive:
      'Tripsy Travel Planner Active: Build day-by-day itineraries with transit timing, packing lists, budgets, and backup indoor plans.',
    quickPrompt: 'Plan a realistic 5-day budget-friendly itinerary for Sylhet and Sreemangal with daily schedules.',
    color: '#EA580C',
    glyph: 'TR',
    recommendedTool: 'maps',
  }),

  // Small Business (6)
  makeEco({
    id: 'dropbox',
    name: 'Dropbox',
    category: 'small_business',
    tagline: 'Find, create, and take action',
    directive:
      'Dropbox Workflow Active: Design clean file naming standards, client handoff folders, backup checklists, and shared workspace structures.',
    quickPrompt: 'Design a scalable client project folder structure and file-naming standard for a creative agency.',
    color: '#2563EB',
    glyph: 'DB',
  }),
  makeEco({
    id: 'hubspot',
    name: 'HubSpot',
    category: 'small_business',
    tagline: 'Insights to action in HubSpot',
    directive:
      'HubSpot CRM Workflow Active: Design lead lifecycle stages, deal pipelines, automated follow-up emails, and attribution reports.',
    quickPrompt: 'Build a B2B HubSpot deal pipeline with clear exit criteria and automated follow-up sequences.',
    color: '#F97316',
    glyph: 'HS',
  }),
  makeEco({
    id: 'stripe',
    name: 'Stripe',
    category: 'small_business',
    extraSections: ['finance'],
    tagline: 'Accept payments, grow revenue.',
    directive:
      'Stripe Payments Workflow Active: Architect Checkout flows, webhook signature verification, idempotency, subscription tiers, and dunning retries.',
    quickPrompt: 'Design a secure Stripe subscription webhook handler with signature verification and idempotent retries.',
    color: '#635BFF',
    glyph: 'ST',
  }),
  makeEco({
    id: 'canva',
    name: 'Canva',
    category: 'small_business',
    extraSections: ['creativity'],
    tagline: 'Editable designs, made in chat',
    badge: 'Editable SVG',
    directive:
      'Canva Design Workflow Active: Whenever the user asks for an editable poster, banner, card, thumbnail, social post, logo, or wants to edit text/size of an image in Canva, ALWAYS output a clean, self-contained layered SVG code block (```svg ... ```) with an explicit xmlns="http://www.w3.org/2000/svg" and viewBox, keeping every headline, subtext, badge, background, and shape as separate editable <text>, <rect>, <circle>, or <path> elements (avoid flattening text into images). Use widely available clean fonts (Arial, Helvetica, Georgia, sans-serif), generous margins, and briefly remind the user they can download the .svg file from Canvas and upload it directly into Canva to resize and edit every text layer freely. Never claim you directly modified their private Canva cloud account.',
    quickPrompt: 'Create an editable layered SVG poster/banner I can download and open in Canva to resize and edit every text layer freely.',
    color: '#06B6D4',
    glyph: 'Cv',
    targetTab: 'visual_studio',
  }),
  makeEco({
    id: 'gusto',
    name: 'Gusto',
    category: 'small_business',
    tagline: 'People and payroll, made easy',
    directive:
      'Gusto People Ops Active: Draft onboarding checklists, contractor vs employee criteria, PTO policies, and payroll preparation checklists.',
    quickPrompt: 'Create a 30-day remote employee onboarding checklist and simple payroll runbook.',
    color: '#DC2626',
    glyph: 'g',
  }),
  makeEco({
    id: 'ads_manager',
    name: 'Ads Manager',
    category: 'small_business',
    tagline: 'Manage ads and performance',
    directive:
      'Ads Manager Workflow Active: Structure ad campaigns, audience hypotheses, A/B creatives, ROAS/CAC tracking, and budget pacing rules.',
    quickPrompt: 'Build a structured paid-ad testing matrix with 3 creative angles, KPIs, and stop-loss rules.',
    color: '#111827',
    glyph: 'AD',
  }),

  // Real Estate (6)
  makeEco({
    id: 'real_estate_agent',
    name: 'Real Estate Agent',
    category: 'real_estate',
    tagline: 'Grow your real estate business',
    directive:
      'Real Estate Agent Workflow Active: Draft listing copy, buyer qualification scripts, neighborhood comparisons, and open-house marketing plans.',
    quickPrompt: 'Write a compelling property listing description and 5 follow-up SMS templates for warm buyers.',
    color: '#0284C7',
    glyph: 'RE',
  }),
  makeEco({
    id: 'follow_up_boss',
    name: 'Follow Up Boss',
    category: 'real_estate',
    tagline: 'Your real estate CRM assistant',
    directive:
      'Real Estate CRM Workflow Active: Design lead routing rules, 14-day follow-up cadences, call scripts, and stage conversion trackers.',
    quickPrompt: 'Build a 14-day SMS and email follow-up plan for new real estate website inquiries.',
    color: '#EA580C',
    glyph: 'FB',
  }),
  makeEco({
    id: 'cloze',
    name: 'Cloze',
    category: 'real_estate',
    tagline: 'AI-driven real estate platform',
    directive:
      'Cloze Relationship Workflow Active: Draft sphere-of-influence touchpoints, referral check-ins, and client anniversary notes.',
    quickPrompt: 'Write 6 natural, non-salesy past-client check-in messages to generate real estate referrals.',
    color: '#D97706',
    glyph: 'CZ',
  }),
  makeEco({
    id: 'boldtrail',
    name: 'BoldTrail',
    category: 'real_estate',
    tagline: 'Take action with BoldTrail',
    directive:
      'BoldTrail Workflow Active: Create lead-gen landing copy, drip campaigns, listing launch checklists, and team accountability metrics.',
    quickPrompt: 'Outline a 7-day digital launch plan for a new residential property listing.',
    color: '#C026D3',
    glyph: 'BT',
  }),
  makeEco({
    id: 'boldtrail_backoffice',
    name: 'BoldTrail BackOffice',
    category: 'real_estate',
    tagline: 'Real estate back office',
    directive:
      'Real Estate BackOffice Active: Build transaction checklists, commission split tables, closing timelines, and compliance audit sheets.',
    quickPrompt: 'Create a complete real estate transaction closing checklist from accepted offer to handover.',
    color: '#A21CAF',
    glyph: 'BO',
  }),
  makeEco({
    id: 'docusign',
    name: 'Docusign',
    category: 'real_estate',
    tagline: 'Manage contracts & signatures',
    directive:
      'Docusign Contract Workflow Active: Draft contract checklists, signing order workflows, clause summaries, and reminder templates.',
    quickPrompt: 'Review a service agreement checklist and identify key signing fields, milestones, and red flags.',
    color: '#4F46E5',
    glyph: 'DS',
  }),

  // Productivity (6)
  makeEco({
    id: 'notion',
    name: 'Notion',
    category: 'productivity',
    tagline: 'Create docs, tasks, databases',
    directive:
      'Notion Workflow Active: Design relational database schemas, Kanban/wiki templates, SOP docs, and clean Markdown ready to paste into Notion.',
    quickPrompt: 'Design a complete Notion Content OS with database properties, views, and a weekly review template.',
    color: '#18181B',
    glyph: 'N',
  }),
  makeEco({
    id: 'sites',
    name: 'Sites',
    category: 'productivity',
    tagline: 'Build interactive site previews',
    badge: 'Live Canvas',
    directive:
      'Sites Builder Active: Output complete, self-contained responsive HTML/Tailwind sites that render live in Clavion Canvas.',
    quickPrompt: 'Build a sleek minimalist portfolio landing page in a single interactive Canvas HTML file.',
    color: '#2563EB',
    glyph: 'SI',
  }),
  makeEco({
    id: 'firecrawl',
    name: 'Firecrawl',
    category: 'productivity',
    tagline: 'Search and access more data',
    badge: 'Live Tool',
    directive:
      'Firecrawl Extraction Active: Use fetch_webpage and search_web_sources to crawl public URLs and return clean structured Markdown/JSON data.',
    quickPrompt: 'Extract key pricing, features, and takeaways from a public website URL into a clean JSON summary.',
    color: '#EA580C',
    glyph: 'FC',
    recommendedTool: 'search',
  }),
  makeEco({
    id: 'metricool',
    name: 'Metricool',
    category: 'productivity',
    tagline: 'Analyze and schedule posts',
    directive:
      'Metricool Social Planner Active: Generate 30-day multi-platform posting calendars, optimal cadence matrices, and engagement reports.',
    quickPrompt: 'Create a 2-week posting calendar for YouTube Shorts, Instagram Reels, and LinkedIn with hooks.',
    color: '#16A34A',
    glyph: 'MC',
  }),
  makeEco({
    id: 'sharepoint',
    name: 'SharePoint',
    category: 'productivity',
    tagline: 'Summarize SharePoint content',
    directive:
      'SharePoint Knowledge Active: Organize intranet documentation structures, summarize uploaded policies, and define permission tiers.',
    quickPrompt: 'Design a clean team SharePoint wiki architecture with permission levels and document retention rules.',
    color: '#0D9488',
    glyph: 'SP',
  }),
  makeEco({
    id: 'outlook_calendar',
    name: 'Outlook Calendar',
    category: 'productivity',
    tagline: 'Manage Outlook schedules',
    directive:
      'Outlook Calendar Active: Plan meeting agendas, recurring team sync cadences, focus blocks, and time-zone friendly invite text.',
    quickPrompt: 'Build a cross-timezone weekly sprint calendar balancing US, EU, and Dhaka team hours.',
    color: '#0284C7',
    glyph: 'OC',
  }),

  // Communication (6)
  makeEco({
    id: 'slack',
    name: 'Slack',
    category: 'communication',
    tagline: 'Read and manage Slack',
    directive:
      'Slack Workflow Active: Summarize long channel threads into decisions/owners, draft crisp updates, and design channel naming conventions.',
    quickPrompt: 'Turn these messy team updates into a crisp Slack standup summary with owners and blockers.',
    color: '#7C3AED',
    glyph: 'SL',
  }),
  makeEco({
    id: 'hostinger_mail',
    name: 'Hostinger Mail',
    category: 'communication',
    tagline: 'Use Hostinger Mail',
    directive:
      'Hostinger Mail Active: Configure SPF/DKIM/DMARC DNS guidance, IMAP/SMTP checklists, and draft professional custom-domain emails.',
    quickPrompt: 'Give me the exact SPF, DKIM, and DMARC checklist to keep custom-domain emails out of spam.',
    color: '#6D28D9',
    glyph: 'HM',
  }),
  makeEco({
    id: 'teams',
    name: 'Teams',
    category: 'communication',
    tagline: 'Summarize Teams and follow up',
    directive:
      'Microsoft Teams Workflow Active: Turn meeting notes into decisions, action items with deadlines, and polite follow-up recaps.',
    quickPrompt: 'Convert a rough meeting transcript into a crisp Microsoft Teams recap with action owners.',
    color: '#4F46E5',
    glyph: 'T',
  }),
  makeEco({
    id: 'zoom',
    name: 'Zoom',
    category: 'communication',
    tagline: 'Insights from Zoom',
    directive:
      'Zoom Meeting Insights Active: Extract key takeaways, open questions, speaker commitments, and timestamped chapters from call notes.',
    quickPrompt: 'Summarize my Zoom call notes into key decisions, objections raised, and next steps.',
    color: '#2563EB',
    glyph: 'ZM',
  }),
  makeEco({
    id: 'rhythm_ai_tuner',
    name: 'Rhythm AI Personality Tuner',
    category: 'communication',
    tagline: 'Tune how Clavion talks to you',
    directive:
      'Rhythm Personality Tuner Active: Adapt tone, pacing, warmth, brevity, and directness smoothly to the user’s preferred style.',
    quickPrompt: 'Help me design my ideal custom AI communication style across work, study, and creative tasks.',
    color: '#C2410C',
    glyph: 'RT',
  }),
  makeEco({
    id: 'mailopoly_inbox',
    name: 'Mailopoly Inbox',
    category: 'communication',
    tagline: 'Search, send emails & messages',
    directive:
      'Mailopoly Inbox Active: Batch-draft clear outreach emails, summarize pasted inbox messages, and organize priority follow-ups.',
    quickPrompt: 'Draft 3 short, high-reply follow-up emails for leads who have not responded after 5 days.',
    color: '#6D28D9',
    glyph: 'MP',
  }),

  // Creativity (5 unique + Canva shared)
  makeEco({
    id: 'figma',
    name: 'Figma',
    category: 'creativity',
    tagline: 'Create designs, ship to code',
    badge: 'Studio Linked',
    directive:
      'Figma Design-to-Code Active: Translate design specs, layout tokens, auto-layout grids, and screenshots into responsive Tailwind/HTML code.',
    quickPrompt: 'Convert a clean SaaS dashboard wireframe spec into responsive HTML + Tailwind with design tokens.',
    color: '#9333EA',
    glyph: 'FG',
    targetTab: 'vision_ui',
  }),
  makeEco({
    id: 'higgsfield',
    name: 'Higgsfield',
    category: 'creativity',
    tagline: 'Every image and video model',
    badge: 'Studio Linked',
    directive:
      'Higgsfield Prompt Studio Active: Craft hyper-detailed camera movement, lighting, lens, and continuity prompts for image and video models.',
    quickPrompt: 'Write 5 cinematic camera-motion prompts with lighting and lens specs for a moody sci-fi trailer.',
    color: '#65A30D',
    glyph: 'HF',
    targetTab: 'visual_studio',
  }),
  makeEco({
    id: 'heygen_computer',
    name: 'HeyGen Computer',
    category: 'creativity',
    tagline: 'Create videos, voice & avatars',
    badge: 'Studio Linked',
    directive:
      'HeyGen Avatar Video Active: Package scripts with scene timing, presenter framing, lower-thirds, and narration ready for Clavion Video Editor.',
    quickPrompt: 'Script a 45-second explainer video with avatar cues, b-roll overlays, and synced voiceover lines.',
    color: '#0D9488',
    glyph: 'HG',
    targetTab: 'video_editor',
  }),
  makeEco({
    id: 'runway',
    name: 'Runway',
    category: 'creativity',
    tagline: 'Generate with every AI model',
    badge: 'Studio Linked',
    directive:
      'Runway Generative Film Active: Write shot lists, motion-brush directions, seed consistency cues, and color-grade prompts for AI cinema.',
    quickPrompt: 'Build a 6-shot storyboard with exact motion prompts and transitions for a 20-second brand teaser.',
    color: '#18181B',
    glyph: 'RW',
    targetTab: 'video_editor',
  }),
  makeEco({
    id: 'descript',
    name: 'Descript',
    category: 'creativity',
    tagline: 'Edit videos, clips, podcasts',
    badge: 'Studio Linked',
    directive:
      'Descript Edit Workflow Active: Clean filler words, extract viral highlight clips, draft SRT captions, and structure podcast cuts.',
    quickPrompt: 'Turn this raw interview script into 3 punchy 45-second Shorts clips with hook lines and captions.',
    color: '#DC2626',
    glyph: 'DE',
    targetTab: 'video_editor',
  }),

  // Developer Tools (6)
  makeEco({
    id: 'supabase',
    name: 'Supabase',
    category: 'developer_tools',
    tagline: 'Manage and query databases',
    directive:
      'Supabase Backend Active: Write PostgreSQL schemas, strict Row-Level Security (RLS) policies, Edge Functions, and typed client queries.',
    quickPrompt: 'Design a multi-tenant Supabase Postgres schema with strict RLS policies and indexed queries.',
    color: '#16A34A',
    glyph: 'SB',
  }),
  makeEco({
    id: 'tinyfish',
    name: 'TinyFish',
    category: 'developer_tools',
    tagline: 'Automate web work, logins too',
    directive:
      'TinyFish Automation Active: Write resilient Playwright/Puppeteer automation workflows with retry guards, selectors, and safe auth patterns.',
    quickPrompt: 'Write a clean Playwright script blueprint to automate form checks and capture visual regression screenshots.',
    color: '#EA580C',
    glyph: 'TF',
  }),
  makeEco({
    id: 'vercel',
    name: 'Vercel',
    category: 'developer_tools',
    tagline: 'Build and deploy apps',
    directive:
      'Vercel Deployment Active: Optimize Vite/Next.js builds, caching headers, Edge Middleware, preview workflows, and env-var hygiene.',
    quickPrompt: 'Audit my deployment config for faster cold starts, clean caching headers, and zero-downtime rollouts.',
    color: '#18181B',
    glyph: '▲',
  }),
  makeEco({
    id: 'remote_desktop_commander',
    name: 'Remote Desktop Commander',
    category: 'developer_tools',
    tagline: 'Use your computer from chat',
    directive:
      'Desktop Commander Active: Provide safe, verified bash/PowerShell/macOS CLI commands, automation scripts, and troubleshooting steps.',
    quickPrompt: 'Give me a safe shell script to find oversized log files and check port usage on Linux/macOS.',
    color: '#334155',
    glyph: 'DC',
  }),
  makeEco({
    id: 'lovable',
    name: 'Lovable',
    category: 'developer_tools',
    tagline: 'Build and grow your business',
    directive:
      'Lovable Full-Stack Builder Active: Deliver polished React/Tailwind/HTML prototypes and MVP launch plans ready for immediate Canvas preview.',
    quickPrompt: 'Build a clean interactive SaaS pricing & feature calculator landing page in Canvas.',
    color: '#EC4899',
    glyph: 'LV',
  }),
  makeEco({
    id: 'wpvibe',
    name: 'WPVibe',
    category: 'developer_tools',
    tagline: 'AI WordPress tools',
    directive:
      'WPVibe WordPress Active: Write Gutenberg blocks, secure PHP hooks, WooCommerce tweaks, SEO meta structures, and speed optimizations.',
    quickPrompt: 'Write a secure, lightweight WordPress shortcode plugin to display a responsive FAQ accordion.',
    color: '#0EA5E9',
    glyph: 'WP',
  }),

  // Healthcare (6)
  makeEco({
    id: 'hevy',
    name: 'Hevy',
    category: 'healthcare',
    tagline: 'Gym workout plans and insights',
    directive:
      'Hevy Strength Coach Active: Create progressive overload routines, balanced splits, RPE guidance, and recovery-aware volume tracking tables.',
    quickPrompt: 'Design a 4-day Upper/Lower hypertrophy workout plan with progressive overload targets.',
    color: '#18181B',
    glyph: 'HV',
  }),
  makeEco({
    id: 'coros',
    name: 'COROS',
    category: 'healthcare',
    tagline: 'Know your training. Plan ahead',
    directive:
      'COROS Endurance Active: Build running/cycling heart-rate zone plans, taper weeks, and race pacing tables.',
    quickPrompt: 'Build an 8-week 10K training schedule using heart-rate zones and easy/tempo balance.',
    color: '#DC2626',
    glyph: 'CO',
  }),
  makeEco({
    id: 'fitness_ai_connector',
    name: 'Fitness AI Connector',
    category: 'healthcare',
    tagline: 'AI coach for your Garmin data',
    directive:
      'Fitness AI Coach Active: Interpret pasted HRV, VO2 max, sleep, and training load metrics into practical recovery recommendations.',
    quickPrompt: 'Analyze my pasted weekly mileage, resting HR, and sleep score to adjust next week’s workouts.',
    color: '#0284C7',
    glyph: 'FA',
  }),
  makeEco({
    id: 'tredict',
    name: 'Tredict',
    category: 'healthcare',
    tagline: 'Analyze workouts, create plans',
    directive:
      'Tredict Training Planner Active: Structure threshold intervals, power/pace targets, and fatigue management cycles.',
    quickPrompt: 'Create a balanced 6-week cycling base + threshold interval plan for 5 hours/week.',
    color: '#0D9488',
    glyph: 'TD',
  }),
  makeEco({
    id: 'calorie_tracker',
    name: 'Calorie Tracker',
    category: 'healthcare',
    tagline: 'Track your food and calories',
    directive:
      'Calorie Tracker Active: Estimate macro breakdowns clearly, label approximations honestly, and build realistic high-protein meal plans.',
    quickPrompt: 'Build a simple high-protein Bangladeshi daily meal plan around 2,100 kcal with rough macros.',
    color: '#78716C',
    glyph: 'CT',
  }),
  makeEco({
    id: 'freddy_health',
    name: 'freddy health',
    category: 'healthcare',
    tagline: 'Health memory & workout plans',
    directive:
      'freddy health Active: Track habit consistency, mobility routines, and realistic step-by-step fitness progressions.',
    quickPrompt: 'Design a 20-minute daily home mobility and core strength routine with zero equipment.',
    color: '#EA580C',
    glyph: 'fh',
  }),

  // Finance (5 unique + Stripe shared)
  makeEco({
    id: 'public_equity_investing',
    name: 'Public Equity Investing',
    category: 'finance',
    tagline: 'Public equity research',
    badge: 'Live Search',
    directive:
      'Equity Research Active: Structure thesis memos, bull/bear cases, valuation multiples, and risk checklists grounded in verified public data (not personalized financial advice).',
    quickPrompt: 'Write a structured equity research memo framework comparing revenue growth, margins, and moat risks.',
    color: '#16A34A',
    glyph: 'EQ',
    recommendedTool: 'search',
  }),
  makeEco({
    id: 'interactive_brokers',
    name: 'Interactive Brokers (IBKR)',
    category: 'finance',
    tagline: 'Analyze global markets',
    badge: 'Live Search',
    directive:
      'Global Markets Research Active: Compare global ETFs, FX exposure, order types, and portfolio diversification concepts accurately.',
    quickPrompt: 'Explain limit vs stop-limit vs trailing-stop orders with concrete risk examples.',
    color: '#DC2626',
    glyph: 'IB',
    recommendedTool: 'search',
  }),
  makeEco({
    id: 'binance',
    name: 'Binance',
    category: 'finance',
    tagline: 'Explore Binance market data',
    badge: 'Live Search',
    directive:
      'Crypto Market Research Active: Verify live market news/prices via search, explain liquidity/volatility/security risks objectively, and never give hype financial advice.',
    quickPrompt: 'Check the latest Bitcoin market context and summarize key macro drivers and downside risks.',
    color: '#EAB308',
    glyph: 'BN',
    recommendedTool: 'search',
  }),
  makeEco({
    id: 'investment_banking',
    name: 'Investment Banking',
    category: 'finance',
    tagline: 'M&A, valuation, and financing',
    directive:
      'Investment Banking Active: Build DCF frameworks, comparable company tables, LBO assumptions, and M&A synergy diligence checklists using exact math.',
    quickPrompt: 'Build a step-by-step DCF valuation template with WACC sensitivity drivers and terminal value formulas.',
    color: '#15803D',
    glyph: 'IBK',
  }),
  makeEco({
    id: 'longbridge',
    name: 'Longbridge',
    category: 'finance',
    tagline: 'Stock quotes, financial data',
    badge: 'Live Search',
    directive:
      'Longbridge Data Workflow Active: Summarize earnings reports, key ratios (P/E, EV/EBITDA, FCF yield), and verified news catalysts.',
    quickPrompt: 'Break down the 5 most important financial ratios to check before analyzing a tech stock.',
    color: '#0F172A',
    glyph: 'LB',
    recommendedTool: 'search',
  }),

  // Travel (4 unique + Booking.com & Tripsy shared)
  makeEco({
    id: 'skyscanner',
    name: 'Skyscanner',
    category: 'travel',
    tagline: 'Find cheap flights',
    badge: 'Live Search',
    directive:
      'Skyscanner Flight Strategist Active: Compare route hubs, layover risks, seasonal fare windows, and baggage fees via live web search.',
    quickPrompt: 'What are the best flight routing options and cheapest booking windows from Dhaka to Kuala Lumpur?',
    color: '#0284C7',
    glyph: 'SK',
    recommendedTool: 'search',
  }),
  makeEco({
    id: 'trip_com',
    name: 'Trip.com',
    category: 'travel',
    tagline: 'All-in-one Travel Companion',
    badge: 'Live Search',
    directive:
      'Trip.com Companion Active: Combine transit passes, visas/entry checklists, neighborhood stays, and budget tables accurately.',
    quickPrompt: 'Create a complete Dhaka-to-Bangkok 4-day budget breakdown covering flights, hotels, food, and transit.',
    color: '#2563EB',
    glyph: 'Tp',
    recommendedTool: 'search',
  }),
  makeEco({
    id: 'flight_network',
    name: 'Flight Network',
    category: 'travel',
    tagline: 'Search and book flights',
    badge: 'Live Search',
    directive:
      'Flight Network Workflow Active: Compare multi-city itineraries, connection safety margins, and refundable vs basic fare trade-offs.',
    quickPrompt: 'Compare direct vs 1-stop flight trade-offs and layover safety tips for international travel.',
    color: '#1D4ED8',
    glyph: 'FN',
    recommendedTool: 'search',
  }),
  makeEco({
    id: 'tripadvisor',
    name: 'Tripadvisor',
    category: 'travel',
    tagline: 'Book top-rated hotels',
    badge: 'Live Maps',
    directive:
      'Tripadvisor Discovery Active: Surface top-rated local attractions, honest review patterns, and food spots using Maps & Search.',
    quickPrompt: 'Find the best-reviewed family-friendly restaurants and quiet cafes in Dhanmondi, Dhaka.',
    color: '#16A34A',
    glyph: 'TA',
    recommendedTool: 'maps',
  }),

  // Entertainment (6)
  makeEco({
    id: 'spotify',
    name: 'Spotify',
    category: 'entertainment',
    tagline: 'Music and podcasts for you',
    directive:
      'Spotify Curator Active: Build mood-matched playlists, discovery artists, BPM workout sequences, and podcast recommendations.',
    quickPrompt: 'Curate a 15-song late-night coding & deep-focus playlist spanning ambient, lo-fi, and synthwave.',
    color: '#16A34A',
    glyph: 'SP',
  }),
  makeEco({
    id: 'flaim_fantasy',
    name: 'Flaim Fantasy',
    category: 'entertainment',
    tagline: 'Your fantasy sports leagues',
    directive:
      'Fantasy League Strategist Active: Compare roster trade-offs, fixture difficulty, bye weeks, and waiver priorities objectively.',
    quickPrompt: 'Help me evaluate a fantasy trade by comparing upcoming fixtures, consistency, and injury risk.',
    color: '#334155',
    glyph: 'FF',
  }),
  makeEco({
    id: 'daily_tarot',
    name: 'Daily Tarot',
    category: 'entertainment',
    tagline: 'Draw cards and reflect',
    directive:
      'Daily Tarot Reflection Active: Present tarot card symbolism strictly as creative journaling and self-reflection prompts.',
    quickPrompt: 'Draw a symbolic 3-card reflection spread for career clarity and turn it into journaling questions.',
    color: '#475569',
    glyph: 'DT',
  }),
  makeEco({
    id: 'steer_astro',
    name: 'Steer Astro',
    category: 'entertainment',
    tagline: 'Your Personal AI Astrologer',
    directive:
      'Steer Astro Active: Share traditional astrology concepts clearly as cultural/entertainment reflection without presenting them as scientific fact.',
    quickPrompt: 'Explain how sun, moon, and rising signs work in traditional astrology for fun self-reflection.',
    color: '#B45309',
    glyph: 'SA',
  }),
  makeEco({
    id: 'fantasybot_sports',
    name: 'FantasyBot Sports',
    category: 'entertainment',
    tagline: 'AI Start/Sit, Waivers & Trades',
    directive:
      'FantasyBot Analyst Active: Give data-structured start/sit comparisons, ceiling vs floor breakdowns, and weekly waiver rankings.',
    quickPrompt: 'Create a start/sit decision checklist balancing target share, matchup defense, and weather risk.',
    color: '#18181B',
    glyph: 'FB',
  }),
  makeEco({
    id: 'destiny_ai_astrology',
    name: 'Destiny AI Astrology',
    category: 'entertainment',
    tagline: 'Birth Charts & Horoscopes',
    directive:
      'Destiny Astrology Active: Walk through zodiac archetypes and chart houses clearly for entertainment and creative reflection.',
    quickPrompt: 'Summarize the meaning of the 12 astrology houses in a clean quick-reference table.',
    color: '#52525B',
    glyph: 'DA',
  }),

  // Education (6)
  makeEco({
    id: 'consensus',
    name: 'Consensus',
    category: 'education',
    tagline: 'Search peer-reviewed research',
    badge: 'Live Research',
    directive:
      'Consensus Evidence Active: Prioritize peer-reviewed scientific consensus, study limitations, and cited sources from open scholarly archives.',
    quickPrompt: 'Summarize peer-reviewed research evidence on spaced repetition vs rereading for exam retention.',
    color: '#0284C7',
    glyph: 'CS',
    targetTab: 'deep_research',
  }),
  makeEco({
    id: 'zotero',
    name: 'Zotero',
    category: 'education',
    tagline: 'Find papers and add citations from Zotero',
    badge: 'Live Search',
    directive:
      'Zotero Citation Workflow Active: Format accurate APA/MLA/IEEE/BibTeX entries cleanly and never invent DOIs or page numbers.',
    quickPrompt: 'Generate clean BibTeX and APA 7 citation templates and a literature review matrix table.',
    color: '#DC2626',
    glyph: 'Z',
    recommendedTool: 'search',
  }),
  makeEco({
    id: 'scispace',
    name: 'SciSpace',
    category: 'education',
    tagline: 'Find and cite research papers',
    badge: 'Live Research',
    directive:
      'SciSpace Paper Assistant Active: Break down dense papers into Problem, Method, Key Result, and Limitations in plain language.',
    quickPrompt: 'Explain how to critically read an academic paper in 20 minutes using a repeatable worksheet.',
    color: '#EA580C',
    glyph: 'SC',
    targetTab: 'deep_research',
  }),
  makeEco({
    id: 'scite',
    name: 'Scite',
    category: 'education',
    tagline: 'Search scientific literature',
    badge: 'Live Research',
    directive:
      'Scite Literature Audit Active: Separate supporting vs contradicting evidence carefully and call out sample-size limitations.',
    quickPrompt: 'Compare supporting and contradicting evidence on caffeine timing and afternoon cognitive focus.',
    color: '#2563EB',
    glyph: 'S_',
    targetTab: 'deep_research',
  }),
  makeEco({
    id: 'sider_scholar',
    name: 'Sider Scholar',
    category: 'education',
    tagline: 'Search Papers & Research',
    badge: 'Live Search',
    directive:
      'Sider Scholar Active: Synthesize multi-paper comparisons into structured literature tables with verified URLs.',
    quickPrompt: 'Build a structured literature comparison table across 5 key research questions on LLM RAG.',
    color: '#3B82F6',
    glyph: 'SS',
    recommendedTool: 'search',
  }),
  makeEco({
    id: 'legal_data_hunter',
    name: 'Legal Data Hunter',
    category: 'education',
    tagline: 'Find laws and cases worldwide',
    badge: 'Live Search',
    directive:
      'Legal Research Active: Cite jurisdiction-specific statutory principles via verified sources and include a clear not-legal-advice disclaimer.',
    quickPrompt: 'Compare core copyright fair-use principles across the US, UK, and Bangladesh for creators.',
    color: '#9A3412',
    glyph: 'LD',
    recommendedTool: 'search',
  }),

  // Sales (6)
  makeEco({
    id: 'sales',
    name: 'Sales',
    category: 'sales',
    extraSections: ['business_ops'],
    tagline: 'Practical workflows for sales',
    directive:
      'Sales Playbook Active: Build discovery questions, objection-handling matrices, proposal outlines, and pipeline qualification rules (MEDDPICC/BANT).',
    quickPrompt: 'Build a concise B2B discovery call script and top 5 objection-handling responses.',
    color: '#0D9488',
    glyph: 'SL',
  }),
  makeEco({
    id: 'actively',
    name: 'Actively',
    category: 'sales',
    tagline: 'Per-Account Agents for GTM',
    directive:
      'Actively GTM Active: Research target accounts, trigger events, stakeholder maps, and tailored outreach hypotheses.',
    quickPrompt: 'Create a 1-page account research brief template with buying triggers and outreach hooks.',
    color: '#18181B',
    glyph: 'AC',
  }),
  makeEco({
    id: 'zoom_revenue_accelerator',
    name: 'Zoom Revenue Accelerator',
    category: 'sales',
    tagline: 'Find sales insights',
    directive:
      'Revenue Insights Active: Audit pasted sales call transcripts for talk ratio, discovery depth, missed objections, and next-step clarity.',
    quickPrompt: 'Review my sales call notes and score discovery strength, objection handling, and closing next steps.',
    color: '#2563EB',
    glyph: 'ZR',
  }),
  makeEco({
    id: 'apollo_io',
    name: 'Apollo.io',
    category: 'sales',
    tagline: 'Find buyers and close deals',
    directive:
      'Apollo Outbound Active: Define crisp ICP filters, Boolean prospecting criteria, and personalized cold-email sequences.',
    quickPrompt: 'Define a sharp ICP profile and write a 4-touch B2B cold email sequence under 90 words each.',
    color: '#CA8A04',
    glyph: 'AP',
  }),
  makeEco({
    id: 'outreach',
    name: 'Outreach',
    category: 'sales',
    tagline: 'AI Agents for Revenue Teams',
    directive:
      'Outreach Sequence Active: Design multi-channel email + LinkedIn + call cadences with clear reply-rate hypotheses.',
    quickPrompt: 'Build a 10-day multi-channel outbound sequence for SaaS founders launching a developer tool.',
    color: '#4F46E5',
    glyph: 'OR',
  }),
  makeEco({
    id: 'rox',
    name: 'Rox',
    category: 'sales',
    tagline: 'Revenue Agent',
    directive:
      'Rox Revenue Agent Active: Synthesize executive account plans, renewal risk signals, and expansion upsell narratives.',
    quickPrompt: 'Draft a quarterly business review (QBR) outline focused on ROI proof and expansion opportunities.',
    color: '#1E293B',
    glyph: 'RX',
  }),

  // Marketing (6)
  makeEco({
    id: 'ahrefs',
    name: 'Ahrefs',
    category: 'marketing',
    tagline: 'Marketing, SEO & AI analytics',
    badge: 'Live Search',
    directive:
      'Ahrefs SEO Active: Build keyword clusters, search-intent maps, internal-linking plans, and content-gap outlines grounded in live SERP checks.',
    quickPrompt: 'Create a topical SEO content cluster and internal-linking plan for a tech tutorial blog.',
    color: '#2563EB',
    glyph: 'a',
    recommendedTool: 'search',
  }),
  makeEco({
    id: 'monday_com',
    name: 'monday.com',
    category: 'marketing',
    tagline: 'Manage projects, tasks & CRM',
    directive:
      'monday.com Work OS Active: Structure campaign boards, status columns, dependency timelines, and weekly stakeholder dashboards.',
    quickPrompt: 'Design a monday.com marketing launch board covering concept, assets, QA, launch, and retro.',
    color: '#E11D48',
    glyph: 'M.',
  }),
  makeEco({
    id: 'replit',
    name: 'Replit',
    category: 'marketing',
    tagline: 'Turn your ideas into real apps',
    directive:
      'Replit Rapid Builder Active: Write clean, zero-dependency runnable app blueprints and interactive Canvas prototypes ready to ship.',
    quickPrompt: 'Build an interactive marketing ROI & ad-spend break-even calculator in Canvas.',
    color: '#EA580C',
    glyph: 'RP',
  }),
  makeEco({
    id: 'adspirer',
    name: 'Adspirer',
    category: 'marketing',
    tagline: 'Create, launch & analyze ads',
    directive:
      'Adspirer Creative Active: Generate scroll-stopping ad hooks, primary copy variations, visual briefs, and landing-page message match.',
    quickPrompt: 'Write 6 high-converting Meta & YouTube ad hook variations for an online course launch.',
    color: '#4338CA',
    glyph: 'AS',
  }),
  makeEco({
    id: 'activecampaign',
    name: 'ActiveCampaign',
    category: 'marketing',
    tagline: 'Autonomous marketing',
    directive:
      'ActiveCampaign Automation Active: Map email lifecycle journeys, tag taxonomies, win-back triggers, and lead-scoring rules.',
    quickPrompt: 'Design a 5-email automated welcome sequence that moves new subscribers toward a demo booking.',
    color: '#2563EB',
    glyph: '>',
  }),
  makeEco({
    id: 'adobe_express',
    name: 'Adobe Express',
    category: 'marketing',
    tagline: 'Design posts, flyers, and more',
    badge: 'Studio Linked',
    directive:
      'Adobe Express Design Active: Compose balanced poster typography, flyer copy hierarchy, color palettes, and crisp SVG/HTML visuals.',
    quickPrompt: 'Design a clean event flyer layout spec with headline hierarchy, color palette, and SVG graphics.',
    color: '#7C3AED',
    glyph: 'Ae',
    targetTab: 'visual_studio',
  }),

  // Legal (6)
  makeEco({
    id: 'mitratech_legal',
    name: 'Mitratech Legal',
    category: 'legal',
    tagline: 'Powered by ARIES™',
    directive:
      'Legal Ops Workflow Active: Structure compliance checklists, vendor intake questionnaires, and policy review summaries (educational only).',
    quickPrompt: 'Create a vendor privacy & security intake questionnaire for a growing software company.',
    color: '#1D4ED8',
    glyph: 'ML',
  }),
  makeEco({
    id: 'highq',
    name: 'HighQ',
    category: 'legal',
    tagline: 'Search your matter data',
    directive:
      'Matter Organization Active: Summarize uploaded case documents into chronological timelines, issues lists, and key exhibits tables.',
    quickPrompt: 'Turn a pasted set of case notes into a clean chronological timeline and open-questions log.',
    color: '#334155',
    glyph: 'HQ',
  }),
  makeEco({
    id: 'clio',
    name: 'Clio',
    category: 'legal',
    tagline: 'Access Vincent in Clio',
    directive:
      'Practice Management Active: Draft clear client intake letters, matter checklists, billing descriptions, and deadline trackers.',
    quickPrompt: 'Draft a crisp client onboarding welcome email and document-collection checklist for a legal practice.',
    color: '#1E293B',
    glyph: 'CL',
  }),
  makeEco({
    id: 'relativity',
    name: 'Relativity',
    category: 'legal',
    tagline: 'Administer Relativity aiR',
    directive:
      'eDiscovery Review Active: Design search-term protocols, privilege review criteria, and structured document-tagging guidelines.',
    quickPrompt: 'Draft a defensible eDiscovery keyword search & review protocol checklist.',
    color: '#EA580C',
    glyph: 'R',
  }),
  makeEco({
    id: 'imanage_work',
    name: 'iManage Work',
    category: 'legal',
    tagline: 'Governed knowledge. AI ready.',
    directive:
      'Knowledge Governance Active: Build document taxonomy, versioning standards, retention schedules, and access-control matrices.',
    quickPrompt: 'Design a clean matter-centric document taxonomy and version-naming policy.',
    color: '#2563EB',
    glyph: 'iM',
  }),
  makeEco({
    id: 'netdocuments',
    name: 'NetDocuments',
    category: 'legal',
    tagline: 'Search and retrieve documents',
    directive:
      'Document Retrieval Active: Draft metadata tagging schemas, ethical-wall rules, and fast search filter guidelines.',
    quickPrompt: 'Propose a standardized metadata schema so teams can retrieve contracts in under 10 seconds.',
    color: '#0284C7',
    glyph: 'nd',
  }),

  // Accounting (6)
  makeEco({
    id: 'accounting',
    name: 'Accounting',
    category: 'accounting',
    tagline: 'Help with accounting, reporting, and more',
    directive:
      'Accounting Workflow Active: Build double-entry journal examples, month-end close checklists, variance explanations, and P&L structures using exact math.',
    quickPrompt: 'Create a complete monthly close checklist and clean P&L category structure for a SaaS startup.',
    color: '#EA580C',
    glyph: 'AC',
  }),
  makeEco({
    id: 'quickstart',
    name: 'QuickStart',
    category: 'accounting',
    tagline: 'Connect to NetSuite QuickStart',
    directive:
      'ERP QuickStart Active: Outline chart-of-accounts migrations, opening balance validation, and rollout test scripts.',
    quickPrompt: 'Build a clean ERP chart-of-accounts migration checklist with reconciliation checkpoints.',
    color: '#0D9488',
    glyph: 'QS',
  }),
  makeEco({
    id: 'netsuite',
    name: 'NetSuite',
    category: 'accounting',
    tagline: 'ERP & financial workflows',
    directive:
      'NetSuite ERP Active: Assist with Saved Search logic, SuiteScript patterns, approval workflows, and financial reporting structures.',
    quickPrompt: 'Design an approval workflow and variance report structure for purchase orders over $2,500.',
    color: '#334155',
    glyph: 'NS',
  }),
  makeEco({
    id: 'xero',
    name: 'Xero',
    category: 'accounting',
    tagline: 'Check your business finances',
    directive:
      'Xero Finance Active: Help reconcile bank feeds, categorize expenses cleanly, track receivables aging, and forecast 13-week cash flow.',
    quickPrompt: 'Build a 13-week cash flow forecast template covering AR aging, payroll, and fixed expenses.',
    color: '#0284C7',
    glyph: 'X',
  }),
  makeEco({
    id: 'coupa_io',
    name: 'Coupa I&O',
    category: 'accounting',
    tagline: 'Submit requests through chat',
    directive:
      'Procurement Workflow Active: Draft purchase request templates, vendor scoring rubrics, and budget approval summaries.',
    quickPrompt: 'Draft a crisp SaaS vendor procurement justification comparing 3 options by TCO and risk.',
    color: '#2563EB',
    glyph: 'CI',
  }),
  makeEco({
    id: 'rillet',
    name: 'Rillet',
    category: 'accounting',
    tagline: 'Manage financial operations',
    directive:
      'Rillet SaaS Finance Active: Model ARR/MRR waterfalls, deferred revenue schedules, net dollar retention (NDR), and board decks.',
    quickPrompt: 'Build an ARR waterfall breakdown showing new, expansion, contraction, and churn metrics.',
    color: '#7C3AED',
    glyph: 'R',
  }),

  // Business & Operations (5 unique + Sales shared)
  makeEco({
    id: 'shopify',
    name: 'Shopify',
    category: 'business_ops',
    tagline: 'Create and manage your store',
    directive:
      'Shopify Store Ops Active: Write high-converting product pages, Liquid/theme snippets, upsell flows, and checkout CRO audits.',
    quickPrompt: 'Write a conversion-focused Shopify product page layout with trust cues, FAQs, and bundle offer.',
    color: '#16A34A',
    glyph: 'SH',
  }),
  makeEco({
    id: 'vidiq',
    name: 'vidIQ',
    category: 'business_ops',
    tagline: 'Grow on YouTube, IG & TikTok',
    badge: 'Studio Linked',
    directive:
      'vidIQ Growth Active: Engineer high-CTR titles, thumbnail concepts, retention hooks, search tags, and channel audits in YouTube Cloner.',
    quickPrompt: 'Generate 10 high-CTR YouTube titles, 3 thumbnail text combos, and a 15-second retention hook.',
    color: '#2563EB',
    glyph: 'IQ',
    targetTab: 'youtube',
  }),
  makeEco({
    id: 'windsor_ai',
    name: 'Windsor.ai',
    category: 'business_ops',
    tagline: 'Marketing reports, manage ads',
    directive:
      'Windsor Attribution Active: Unify ad-spend CSV data across Meta/Google/TikTok into ROAS, CPA, MER, and cohort attribution tables.',
    quickPrompt: 'Build a cross-channel marketing attribution report comparing CAC, ROAS, and blended MER.',
    color: '#1E293B',
    glyph: 'W.',
  }),
  makeEco({
    id: 'wix',
    name: 'Wix',
    category: 'business_ops',
    tagline: 'Create your own website',
    directive:
      'Wix Site Builder Active: Draft structured section wireframes, SEO metadata, responsive copy, and custom HTML embeds.',
    quickPrompt: 'Create a complete 6-section homepage wireframe and conversion copy for a local service business.',
    color: '#18181B',
    glyph: 'WX',
  }),
  makeEco({
    id: 'wordpress',
    name: 'WordPress',
    category: 'business_ops',
    tagline: 'Build & publish with WordPress',
    directive:
      'WordPress Publisher Active: Format SEO-ready posts, Gutenberg block layouts, schema JSON-LD, and clean plugin/CSS snippets.',
    quickPrompt: 'Draft a complete SEO blog article structure with FAQ Schema JSON-LD ready for WordPress.',
    color: '#1D4ED8',
    glyph: 'W',
  }),

  // Data & Analytics (6)
  makeEco({
    id: 'data',
    name: 'Data',
    category: 'data_analytics',
    tagline: 'Answer questions with data',
    badge: 'Python Linked',
    directive:
      'Data Analyst Active: Clean datasets, compute exact stats via Python/analyze_dataset_stats, surface anomalies, and chart key findings.',
    quickPrompt: 'Analyze a pasted CSV dataset with exact Python stats, outliers, and executive takeaways.',
    color: '#2563EB',
    glyph: 'DA',
    recommendedTool: 'python',
  }),
  makeEco({
    id: 'gsc_wizard',
    name: 'GSC Wizard - SEO analysis',
    category: 'data_analytics',
    tagline: 'Search Console, Bing and GA4',
    badge: 'Live Search',
    directive:
      'SEO Analytics Active: Audit CTR drops, cannibalization, indexing issues, and quick-win striking-distance keywords from pasted exports.',
    quickPrompt: 'Show me how to spot striking-distance keywords and CTR leaks in my Search Console export.',
    color: '#475569',
    glyph: 'GW',
    recommendedTool: 'search',
  }),
  makeEco({
    id: 'semrush',
    name: 'Semrush',
    category: 'data_analytics',
    tagline: 'SEO and competitor data',
    badge: 'Live Search',
    directive:
      'Semrush Competitor Active: Benchmark positioning, keyword gaps, backlink angles, and SERP content briefs using verified web search.',
    quickPrompt: 'Run a competitor SEO content-gap framework comparing topic depth, intent, and SERP features.',
    color: '#EA580C',
    glyph: 'SR',
    recommendedTool: 'search',
  }),
  makeEco({
    id: 'posthog',
    name: 'PostHog',
    category: 'data_analytics',
    tagline: 'Analyze your product data',
    directive:
      'PostHog Product Analytics Active: Write HogQL/SQL funnel queries, event naming taxonomies, cohort retention checks, and A/B test plans.',
    quickPrompt: 'Design a clean PostHog event taxonomy and HogQL query to measure 7-day activation and retention.',
    color: '#D97706',
    glyph: 'PH',
  }),
  makeEco({
    id: 'tubealfred',
    name: 'TubeAlfred',
    category: 'data_analytics',
    tagline: 'Research YouTube videos',
    badge: 'Studio Linked',
    directive:
      'TubeAlfred YouTube Research Active: Analyze public video angles, pacing, title patterns, and content gaps using live inspection.',
    quickPrompt: 'Research winning video formats and repeatable topic series for a fast-growing educational channel.',
    color: '#DC2626',
    glyph: 'TA',
    targetTab: 'youtube',
  }),
  makeEco({
    id: 'profittree',
    name: 'ProfitTree',
    category: 'data_analytics',
    tagline: 'Etsy analytics for sellers',
    directive:
      'ProfitTree Seller Active: Calculate true net margin after fees/shipping/ads, optimize listing keywords, and identify hero SKUs.',
    quickPrompt: 'Build a clean unit-economics calculator template for Etsy digital and physical product listings.',
    color: '#0D9488',
    glyph: 'PT',
  }),

  // Scientific Research (6)
  makeEco({
    id: 'undermind',
    name: 'Undermind',
    category: 'scientific_research',
    tagline: 'Find and read research papers',
    badge: 'Live Research',
    directive:
      'Undermind Deep Literature Active: Conduct exhaustive multi-angle scientific reviews with careful attention to methodology and citations.',
    quickPrompt: 'Map the key open problems and seminal breakthroughs in battery solid-state electrolytes.',
    color: '#1D4ED8',
    glyph: 'U',
    targetTab: 'deep_research',
  }),
  makeEco({
    id: 'life_sciences_literature',
    name: 'Life Sciences Literature',
    category: 'scientific_research',
    tagline: 'Find biomedical papers, preprints, and more',
    badge: 'Live Research',
    directive:
      'Biomedical Literature Active: Distinguish preprints from peer-reviewed RCTs and flag effect sizes, sample limits, and clinical relevance.',
    quickPrompt: 'Outline how to compare a preprint cohort study against a peer-reviewed randomized trial.',
    color: '#2563EB',
    glyph: 'LS',
    targetTab: 'deep_research',
  }),
  makeEco({
    id: 'ngs_analysis_workbench',
    name: 'NGS Analysis Workbench',
    category: 'scientific_research',
    tagline: 'Analyze sequencing data',
    badge: 'Python Linked',
    directive:
      'NGS Bioinformatics Active: Write clean FASTQ/BAM/VCF QC pipelines, Snakemake/Nextflow steps, and reproducible Python analysis scripts.',
    quickPrompt: 'Write a clean Nextflow pipeline outline for RNA-seq QC, trimming, alignment, and differential expression.',
    color: '#0284C7',
    glyph: 'NG',
    recommendedTool: 'python',
  }),
  makeEco({
    id: 'life_sciences_databases',
    name: 'Life Sciences Databases',
    category: 'scientific_research',
    tagline: 'Query structured public life-science data',
    badge: 'Live Research',
    directive:
      'Life Sciences Data Active: Guide queries across public resources (PubMed, UniProt, Ensembl, PDB, ClinVar) with verified schemas.',
    quickPrompt: 'Show me how to programmatically query UniProt and PubMed APIs cleanly in Python with rate limits.',
    color: '#15803D',
    glyph: 'DB',
    recommendedTool: 'search',
  }),
  makeEco({
    id: 'molecular_structure_viewer',
    name: 'Molecular Structure Viewer',
    category: 'scientific_research',
    tagline: 'Visualize and interact with molecular structures',
    badge: 'Live Canvas',
    directive:
      'Molecular Viewer Active: Build interactive 3D ball-and-stick or protein-motif visualizations using Three.js inside Clavion Canvas.',
    quickPrompt: 'Build an interactive 3D water & benzene molecule viewer with OrbitControls in Canvas.',
    color: '#0D9488',
    glyph: 'MV',
  }),
  makeEco({
    id: 'biological_sequence_alignment',
    name: 'Biological Sequence & Alignment',
    category: 'scientific_research',
    tagline: 'Inspect, analyze, and compare biological sequences',
    badge: 'Python Linked',
    directive:
      'Sequence Alignment Active: Compute GC content, motif scans, translations, and pairwise/MSA comparisons accurately via Python.',
    quickPrompt: 'Write a Python helper to inspect FASTA sequences, calculate GC%, and highlight conserved motifs.',
    color: '#16A34A',
    glyph: 'BS',
    recommendedTool: 'python',
  }),

  // Security (6)
  makeEco({
    id: 'codex_security',
    name: 'Codex Security',
    category: 'security',
    tagline: 'Security scanning for your codebase',
    badge: 'Live Tool',
    directive:
      'Code Security Audit Active: Call analyze_code_and_security on code snippets to catch XSS, SQLi, SSRF, auth bypasses, and leaked secrets.',
    quickPrompt: 'Scan this API route for auth bypass, injection, SSRF, and missing rate-limit risks and patch it.',
    color: '#1D4ED8',
    glyph: 'CS',
  }),
  makeEco({
    id: 'malwarebytes',
    name: 'Malwarebytes',
    category: 'security',
    tagline: 'Verify links, domains, phones.',
    badge: 'Live Search',
    directive:
      'Link & Threat Check Active: Analyze URLs for homoglyphs, phishing signs, suspicious redirects, and advise safe verification steps.',
    quickPrompt: 'Analyze this suspicious email and link for phishing indicators, domain spoofing, and safe next steps.',
    color: '#2563EB',
    glyph: 'M',
    recommendedTool: 'search',
  }),
  makeEco({
    id: 'daybreak',
    name: 'Daybreak',
    category: 'security',
    tagline: 'Find and fix vulnerabilities',
    directive:
      'Daybreak Defensive Sec Active: Produce prioritized CVE triage tables, root-cause fixes, and secure-by-default regression tests.',
    quickPrompt: 'Prioritize and remediate a list of OWASP Top 10 findings with minimal breaking changes.',
    color: '#18181B',
    glyph: 'DB',
  }),
  makeEco({
    id: 'privacyhawk',
    name: 'PrivacyHawk',
    category: 'security',
    tagline: 'Protect your personal data',
    directive:
      'PrivacyHawk Defense Active: Audit personal digital footprint, password/2FA hygiene, app permissions, and data-removal checklists.',
    quickPrompt: 'Give me a practical 15-minute personal privacy and 2FA lockdown checklist for phone and laptop.',
    color: '#DC2626',
    glyph: 'PH',
  }),
  makeEco({
    id: 'ajaxx_data_scrubber',
    name: 'AJAXX Data Scrubber',
    category: 'security',
    tagline: 'Remove exposed personal data',
    directive:
      'Data Scrubber Active: Help identify exposed PII (emails, phones, IDs, addresses) in pasted drafts and sanitize datasets safely.',
    quickPrompt: 'Redact all PII from this sample customer log while preserving technical debugging fields.',
    color: '#0891B2',
    glyph: 'AX',
  }),
  makeEco({
    id: 'bitdefender',
    name: 'Bitdefender',
    category: 'security',
    tagline: 'Digital security tools',
    directive:
      'Bitdefender Hygiene Active: Guide malware triage, router/Wi-Fi hardening, scam checks, and incident containment steps.',
    quickPrompt: 'Give me a step-by-step home Wi-Fi and device security hardening checklist.',
    color: '#DC2626',
    glyph: 'B',
  }),

  // Other (6)
  makeEco({
    id: 'linkedin',
    name: 'LinkedIn',
    category: 'other',
    tagline: 'Find the right professional',
    directive:
      'LinkedIn Career & Growth Active: Optimize profiles, write high-signal posts, craft crisp networking DMs, and prepare outreach targeting.',
    quickPrompt: 'Rewrite my LinkedIn headline, About section, and a concise recruiter outreach message.',
    color: '#0A66C2',
    glyph: 'in',
  }),
  makeEco({
    id: 'kleinanzeigen',
    name: 'Kleinanzeigen',
    category: 'other',
    tagline: 'Echte Deals. Echte Menschen.',
    directive:
      'Classifieds Assistant Active: Write trustworthy listing descriptions, fair price checks, negotiation messages, and scam-safety checklists.',
    quickPrompt: 'Write an honest, high-trust classified listing and safe pickup checklist for selling a used laptop.',
    color: '#65A30D',
    glyph: 'KA',
  }),
  makeEco({
    id: 'etsy',
    name: 'Etsy',
    category: 'other',
    tagline: 'Shop Home, Style & More',
    directive:
      'Etsy Shop Assistant Active: Craft SEO-rich titles, 13 keyword tags, product descriptions, gift angles, and seasonal launch ideas.',
    quickPrompt: 'Generate an Etsy listing title, 13 high-intent tags, and description for a minimalist digital planner.',
    color: '#EA580C',
    glyph: 'E',
  }),
  makeEco({
    id: 'homey',
    name: 'Homey',
    category: 'other',
    tagline: 'A better smart home.',
    directive:
      'Homey Smart Home Active: Design automation flows, Matter/Zigbee/Z-Wave compatibility checklists, and energy-saving routines.',
    quickPrompt: 'Design 5 practical smart-home automation flows for lighting, AC efficiency, and night security.',
    color: '#7C3AED',
    glyph: 'HM',
  }),
  makeEco({
    id: 'ask_tarot_cards',
    name: 'Ask Tarot Cards',
    category: 'other',
    tagline: 'Tarot card readings',
    directive:
      'Ask Tarot Active: Offer symbolic card interpretations strictly as lighthearted creative reflection and storytelling prompts.',
    quickPrompt: 'Share a creative 1-card symbolic reflection prompt to spark fresh ideas on a stuck project.',
    color: '#D97706',
    glyph: 'TC',
  }),
  makeEco({
    id: 'zen_shopping',
    name: 'Zen Shopping',
    category: 'other',
    tagline: 'Smart shopping, all stores',
    badge: 'Live Search',
    directive:
      'Zen Shopping Active: Build unbiased buying comparison matrices covering specs, warranty, hidden costs, and durable alternatives.',
    quickPrompt: 'Help me compare 3 ergonomic office chairs by durability, lumbar support, and long-term value.',
    color: '#0D9488',
    glyph: 'Z',
    recommendedTool: 'search',
  }),
];
