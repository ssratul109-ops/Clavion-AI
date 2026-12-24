/**
 * Clavion AI — 500 Master-Level Skills Registry (20 Flagship Domains × 25 Skills = 500)
 *
 * Shared canonical registry consumed by:
 * - Backend intelligence (`server/ai/engine.ts`) for dynamic prompt-matched skill routing
 * - Frontend UI (`src/components/PluginsPanel.tsx`, `src/components/CommandPaletteModal.tsx`)
 */

export interface MasterSkillDomain {
  id: string;
  number: number;
  title: string;
  shortLabel: string;
  description: string;
  domainTags: string[];
}

export interface MasterSkill {
  id: string;
  index: number;
  domainId: string;
  domainTitle: string;
  name: string;
  summary: string;
  workflowDirective: string;
  deliverableFormat: string;
  promptTemplate: string;
  keywords: string[];
}

/** [id, name, summary, workflowDirective, deliverableFormat, keywords] */
type SkillTuple = readonly [
  id: string,
  name: string,
  summary: string,
  workflowDirective: string,
  deliverableFormat: string,
  keywords: readonly string[],
];

interface DomainSeed {
  domain: MasterSkillDomain;
  skills: readonly SkillTuple[];
}

const DOMAIN_SEEDS: readonly DomainSeed[] = [
  // ---------------------------------------------------------------------------
  // 1. Software Engineering & Distributed Systems (25)
  // ---------------------------------------------------------------------------
  {
    domain: {
      id: 'software-architecture',
      number: 1,
      title: 'Software Engineering & Distributed Systems',
      shortLabel: 'Software & Systems',
      description: 'Production system architecture, APIs, concurrency, algorithms, refactoring, and systems programming.',
      domainTags: ['code', 'software', 'architecture', 'backend', 'api', 'system', 'প্রোগ্রামিং', 'কোড', 'সফটওয়্যার'],
    },
    skills: [
      ['se_distributed_arch', 'Distributed Systems Architect', 'Design fault-tolerant microservices, queues, and consensus flows.', 'Analyze failure modes, replication lag, idempotency, and backpressure before proposing service boundaries.', 'Architecture diagram + failure matrix + interface contracts', ['distributed', 'microservices', 'consensus', 'kafka', 'idempotency']],
      ['se_clean_refactor', 'Legacy Code Refactorer', 'Transform tangled legacy modules into clean, modular TypeScript/Python/Go.', 'Preserve external behavior with characterization tests, extract pure boundaries, and remove dead coupling incrementally.', 'Stepwise refactor diff + module interfaces + test harness', ['refactor', 'legacy', 'clean code', 'solid', 'modular']],
      ['se_rest_api', 'REST & OpenAPI Architect', 'Craft strict versioned REST endpoints with validation and problem+json errors.', 'Enforce resource nouns, cursor pagination, idempotency keys, and explicit status codes.', 'OpenAPI schema + route handlers + Zod/Pydantic validators', ['rest', 'openapi', 'endpoint', 'pagination', 'validation']],
      ['se_graphql_federation', 'GraphQL Federation Engineer', 'Design typed federated schemas without N+1 resolver bottlenecks.', 'Use DataLoader batching, complexity cost limits, and clear subgraph ownership.', 'SDL schema + batched resolvers + query depth guard', ['graphql', 'federation', 'dataloader', 'schema', 'resolver']],
      ['se_grpc_protobuf', 'gRPC & Protobuf Designer', 'Build high-throughput binary RPC services and streaming contracts.', 'Design backward-compatible proto fields, deadlines, and retry policies.', '.proto definition + server/client stubs + deadline handling', ['grpc', 'protobuf', 'rpc', 'streaming', 'binary']],
      ['se_event_driven', 'Event-Driven & CQRS Designer', 'Architect outbox-backed event streams, sagas, and projections.', 'Pair database mutations with transactional outbox events and idempotent consumers.', 'Event catalog + outbox schema + saga compensation flow', ['cqrs', 'event', 'saga', 'outbox', 'pub/sub']],
      ['se_realtime_ws', 'WebSocket & SSE Engine Builder', 'Implement low-latency bidirectional sockets and resilient SSE streams.', 'Handle heartbeats, reconnect backoff, ordered sequence IDs, and backpressure.', 'Server transport + client reconnect state machine', ['websocket', 'sse', 'realtime', 'stream', 'socket']],
      ['se_concurrency_lockfree', 'Concurrency & Worker Pool Tuner', 'Eliminate race conditions, deadlocks, and thread starvation.', 'Apply bounded queues, worker pools, structured cancellation, and deterministic locks.', 'Concurrency model + race-free code + stress test case', ['concurrency', 'async', 'mutex', 'worker', 'deadlock']],
      ['se_rust_systems', 'Rust Systems & Memory Safety', 'Write zero-cost Rust services, CLI tools, and safe FFI bindings.', 'Leverage ownership, lifetimes, Result ergonomics, and Tokio async runtimes.', 'Complete Rust crate code + Cargo.toml + unit tests', ['rust', 'tokio', 'borrow checker', 'cargo', 'systems']],
      ['se_golang_services', 'Go High-Throughput Services', 'Build crisp concurrent Go APIs with context propagation and graceful shutdown.', 'Use errgroup, bounded channels, interface-at-consumer, and zero global state.', 'Idiomatic Go packages + benchmarks + table-driven tests', ['go', 'golang', 'goroutine', 'channel', 'gin']],
      ['se_python_backend', 'Python FastAPI & Async Specialist', 'Architect typed FastAPI services with Pydantic v2 and async I/O.', 'Separate routers, services, repositories, and background workers cleanly.', 'FastAPI app + Pydantic schemas + pytest suite', ['python', 'fastapi', 'pydantic', 'uvicorn', 'async']],
      ['se_node_express', 'Node.js & Express Hardener', 'Build streaming Node backends with strict input validation and safe async error flow.', 'Apply explicit timeouts, compression tuning, structured logging, and zero unhandled rejections.', 'Typed Express server + middleware stack + route tests', ['node', 'express', 'typescript', 'middleware', 'backend']],
      ['se_cpp_perf', 'Modern C++20 Performance Engineer', 'Optimize hot loops, memory layouts, and SIMD-friendly data structures.', 'Minimize allocations, prefer contiguous spans/vectors, and check UB invariants.', 'Clean C++20 source + complexity analysis + benchmark', ['cpp', 'c++', 'memory', 'simd', 'cmake']],
      ['se_algorithm_opt', 'Algorithm & Complexity Optimizer', 'Turn O(n²) bottlenecks into optimal DP, graph, or segment-tree solutions.', 'Prove correctness, analyze time/space bounds, and verify edge cases cleanly.', 'Algorithm explanation + typed implementation + edge tests', ['algorithm', 'dynamic programming', 'graph', 'big-o', 'leetcode']],
      ['se_debugging_rca', 'Root-Cause Bug & Crash Investigator', 'Trace elusive race conditions, memory leaks, and intermittent bugs to the exact line.', 'Form falsifiable hypotheses, isolate state transitions, and craft minimal regression tests.', 'Root-cause breakdown + exact patch + regression test', ['debug', 'bug', 'crash', 'stack trace', 'root cause']],
      ['se_cli_craft', 'Developer CLI & SDK Author', 'Design intuitive command-line tools and ergonomic client SDKs.', 'Follow POSIX flags, clean exit codes, JSON/TTY output modes, and helpful errors.', 'Complete CLI/SDK module + usage examples + help spec', ['cli', 'sdk', 'terminal', 'flags', 'developer tool']],
      ['se_compiler_ast', 'Parser, AST & DSL Builder', 'Implement tokenizers, recursive-descent parsers, ASTs, and code transformers.', 'Write unambiguous grammars with precise source spans and clear syntax error recovery.', 'Lexer + AST types + parser + interpreter/emitter', ['parser', 'ast', 'compiler', 'lexer', 'dsl']],
      ['se_testing_pyramid', 'Unit, Integration & Contract Testing', 'Create fast, flake-free test suites covering critical invariants and mocks.', 'Test observable contracts rather than private internals; isolate clock and network.', 'Complete test suite + fixtures + edge-case coverage', ['test', 'unit test', 'vitest', 'jest', 'playwright']],
      ['se_code_review', 'Principal Engineer Code Reviewer', 'Audit PRs for correctness, security flaws, scalability, and maintainability.', 'Prioritize severity (blocker vs nit), cite exact risks, and provide drop-in fixes.', 'Severity-ranked review findings + corrected code blocks', ['code review', 'pr review', 'audit', 'refactor', 'best practices']],
      ['se_monorepo_build', 'Monorepo & Build Pipeline Architect', 'Structure multi-package workspaces with clean shared types and fast builds.', 'Eliminate circular imports, configure strict TS project references, and cache tasks.', 'Workspace layout + tsconfig/package scripts + build rules', ['monorepo', 'turborepo', 'tsconfig', 'bundler', 'vite']],
      ['se_rate_limiting', 'Rate Limiter & Quota Architect', 'Implement token-bucket, sliding-window, and distributed Redis rate limits.', 'Prevent thundering herds, return Retry-After headers, and protect expensive endpoints.', 'Limiter implementation + headers spec + burst behavior', ['rate limit', 'throttle', 'redis', 'token bucket', 'quota']],
      ['se_caching_strategy', 'Multi-Tier Caching Architect', 'Combine edge CDN, Redis read-through, and stampede protection safely.', 'Define TTL + jitter, singleflight coalescing, and deterministic invalidation triggers.', 'Cache topology + invalidation matrix + code helpers', ['cache', 'redis', 'cdn', 'invalidation', 'stale-while-revalidate']],
      ['se_webhook_engine', 'Reliable Webhook Delivery System', 'Build signed webhook dispatchers with exponential backoff and DLQs.', 'Sign payloads with HMAC-SHA256 timestamps, enforce replay windows, and log delivery attempts.', 'Signer/verifier + retry worker + webhook payload spec', ['webhook', 'hmac', 'retry', 'dlq', 'delivery']],
      ['se_plugin_sandbox', 'Plugin & Sandbox Runtime Designer', 'Design safe extension APIs, capability permissions, and isolated execution.', 'Enforce strict capability manifests, resource quotas, and schema-validated IPC.', 'Manifest schema + sandbox host bridge + permission model', ['plugin', 'sandbox', 'wasm', 'iframe', 'extension']],
      ['se_spec_migration', 'Zero-Downtime System Migrator', 'Plan expand-and-contract migrations, shadow reads, and safe rollbacks.', 'Keep old and new schemas compatible across rolling deploys with feature-flagged cutover.', 'Phased migration runbook + dual-write/verify scripts', ['migration', 'rollout', 'feature flag', 'zero downtime', 'cutover']],
    ],
  },

  // ---------------------------------------------------------------------------
  // 2. Full-Stack Web, UI & Design Systems (25)
  // ---------------------------------------------------------------------------
  {
    domain: {
      id: 'frontend-ui',
      number: 2,
      title: 'Full-Stack Web, UI & Design Systems',
      shortLabel: 'Web & UI Craft',
      description: 'React 19, Next.js, Tailwind CSS, accessibility, design tokens, performance, and interactive HTML apps.',
      domainTags: ['frontend', 'react', 'ui', 'ux', 'css', 'tailwind', 'website', 'web app', 'ওয়েবসাইট', 'ডিজাইন'],
    },
    skills: [
      ['fe_react_arch', 'React 19 Component Architect', 'Build clean, composable React hooks, concurrent transitions, and leak-free effects.', 'Keep state minimal and colocalized; avoid cascading useEffects and stale closures.', 'Modular TypeScript React components + custom hooks', ['react', 'hooks', 'component', 'jsx', 'state']],
      ['fe_nextjs_fullstack', 'Next.js App Router Strategist', 'Balance Server Components, streaming Suspense, Server Actions, and caching cleanly.', 'Separate server-only secrets from client islands and optimize route segment caching.', 'App Router file layout + RSC/Client boundaries + Actions', ['nextjs', 'rsc', 'ssr', 'app router', 'server action']],
      ['fe_design_system', 'Design Token & Theme Architect', 'Craft unified light/dark semantic color, spacing, radius, and typography scales.', 'Use CSS variables mapped to surface, ink, border, and accent semantics with WCAG contrast.', 'Token stylesheet + component primitives + contrast notes', ['design system', 'tokens', 'dark mode', 'theme', 'palette']],
      ['fe_tailwind_craft', 'Tailwind CSS v4 Layout Master', 'Build responsive Bento grids, split panes, drawers, and hairline surfaces without bloat.', 'Use fluid grids, clamp typography, clean focus rings, and zero arbitrary clutter.', 'Responsive JSX/HTML + Tailwind utility layout', ['tailwind', 'grid', 'flexbox', 'responsive', 'layout']],
      ['fe_a11y_wcag', 'WCAG AA/AAA Accessibility Auditor', 'Make dialogs, comboboxes, tables, and forms fully keyboard and screen-reader navigable.', 'Verify focus traps, ARIA roles, landmark structure, and >=4.5:1 contrast ratios.', 'A11y audit report + ARIA/keyboard-compliant JSX', ['accessibility', 'wcag', 'aria', 'keyboard', 'screen reader']],
      ['fe_web_perf', 'Core Web Vitals & LCP Optimizer', 'Eliminate layout shifts, bundle bloat, and main-thread jank for 95+ Lighthouse.', 'Apply route code-splitting, font preloading, virtualized lists, and non-blocking scripts.', 'Bottleneck trace + bundle/rendering optimizations', ['lcp', 'cls', 'inp', 'lighthouse', 'performance']],
      ['fe_forms_validation', 'Complex Forms & Multi-Step Wizards', 'Design resilient multi-step forms with draft persistence and inline validation.', 'Keep controlled validation predictable, preserve unsaved drafts, and announce errors accessibly.', 'Form state hook + Zod schema + accessible step UI', ['form', 'wizard', 'validation', 'zod', 'multi-step']],
      ['fe_state_machines', 'UI State Machine & Reducer Designer', 'Model streaming chats, modals, and upload pipelines cleanly without impossible states.', 'Replace tangled boolean flags with explicit discriminated unions and pure reducers.', 'Typed discriminated state union + reducer + tests', ['state machine', 'reducer', 'typescript', 'streaming ui', 'flow']],
      ['fe_html_sandbox', 'Single-File Interactive Web App', 'Build complete, standalone HTML/CSS/JS tools and calculators that run immediately.', 'Ensure zero external build dependency, clean responsive styling, and rich interactivity.', 'One complete runnable ```html``` document', ['html', 'single file', 'canvas app', 'interactive page', 'calculator']],
      ['fe_data_tables', 'Enterprise Data Grid & Filter UI', 'Create sortable, filterable, paginated tables with CSV export and sticky headers.', 'Handle empty, loading, and dense numeric alignments cleanly with tabular numerals.', 'Reusable table component + sort/filter/CSV helpers', ['table', 'data grid', 'pagination', 'csv export', 'sorting']],
      ['fe_command_palette', 'Command Palette & Keyboard UX', 'Engineer Cmd+K palettes with fuzzy matching, section grouping, and arrow navigation.', 'Support instant focus, scroll-into-view, escape handling, and zero-lag filtering.', 'Palette component + fuzzy matcher + key handler', ['command palette', 'shortcuts', 'fuzzy search', 'cmd+k', 'keyboard']],
      ['fe_pwa_offline', 'PWA, Manifest & Offline Sync', 'Add Service Workers, install prompts, background sync, and IndexedDB caching.', 'Separate immutable asset caching from network-first API safety cleanly.', 'sw.js + manifest.webmanifest + offline queue manager', ['pwa', 'service worker', 'offline', 'manifest', 'indexeddb']],
      ['fe_i18n_rtl', 'Polyglot i18n & Bengali Web Typography', 'Ensure crisp Noto Sans Bengali rendering, pluralization, and RTL/LTR readiness.', 'Load clean Unicode font stacks, proper line-heights for Bangla conjuncts, and locale formatting.', 'i18n config + Bengali/English typography tokens', ['i18n', 'bengali font', 'rtl', 'localization', 'typography']],
      ['fe_rich_editor', 'Markdown, Code & Stream Renderer', 'Render streaming Markdown with syntax highlighting, tables, and copy controls cleanly.', 'Handle partial fences mid-stream gracefully without breaking DOM layout.', 'Streaming Markdown renderer + sanitized table/code blocks', ['markdown', 'syntax highlight', 'streaming', 'renderer', 'code block']],
      ['fe_drag_drop', 'Accessible Drag-and-Drop & File Dropzones', 'Implement smooth reordering, multi-file upload queues, and progress previews.', 'Include keyboard reorder alternatives and client-side MIME/size checks.', 'Dropzone hook + validation + accessible reorder list', ['drag and drop', 'upload', 'file preview', 'dropzone', 'reorder']],
      ['fe_charts_dashboards', 'Interactive Chart.js Dashboard Builder', 'Compose crisp responsive KPI cards, multi-series charts, and drilldown filters.', 'Avoid chartjunk, label axes cleanly, and make legends interactive.', 'Complete Chart.js config + responsive dashboard HTML/JSX', ['chartjs', 'dashboard', 'kpi', 'analytics ui', 'visualization']],
      ['fe_auth_session_ui', 'Polished Auth, Onboarding & Settings UI', 'Craft friction-free login flows, token refresh handling, and clean preference screens.', 'Avoid jarring redirects, preserve intended return state, and surface clear errors.', 'Auth flow components + session hook + settings layout', ['auth ui', 'login', 'onboarding', 'settings', 'profile']],
      ['fe_audio_video_web', 'Web Audio & Media Player Controls', 'Build custom waveform scrubbers, MediaRecorder hooks, and Web Audio visualizers.', 'Cleanly manage AudioContext lifecycle, tracks cleanup, and Safari/iOS compatibility.', 'Custom media controller + recorder/visualizer hook', ['web audio', 'mediarecorder', 'waveform', 'player', 'microphone']],
      ['fe_canvas_2d', 'HTML5 Canvas 2D Engine & Games', 'Code 60fps requestAnimationFrame simulations, particle physics, and mini-games.', 'Use fixed-timestep physics, HiDPI devicePixelRatio scaling, and pause/reset controls.', 'HiDPI Canvas engine + complete game/simulation', ['canvas', 'game', 'physics', '60fps', 'sprite']],
      ['fe_svg_micro_icons', 'Crisp Custom SVG Icon & Vector Craft', 'Author pixel-aligned SVG icons, diagrams, and interactive flowcharts cleanly.', 'Use clean viewBox geometry, stroke consistency, and accessible SVG titles.', 'Inline SVG markup + CSS hover/state transitions', ['svg', 'icon', 'vector', 'diagram', 'flowchart']],
      ['fe_css_animations', 'Restrained Motion & Micro-Interactions', 'Add purposeful 150-240ms easing transitions and GPU-only transform animations.', 'Honor prefers-reduced-motion and avoid layout-thrashing properties.', 'CSS keyframes / Motion config + reduced-motion guard', ['animation', 'transition', 'micro-interaction', 'motion', 'framer']],
      ['fe_browser_ext', 'Chrome / Browser Extension Architect', 'Build Manifest V3 extensions with content scripts, service workers, and storage sync.', 'Minimize host permissions and cleanly bridge popup, background, and page contexts.', 'manifest.json + background.ts + content/popup scripts', ['chrome extension', 'manifest v3', 'browser plugin', 'content script']],
      ['fe_seo_ssr_meta', 'Semantic HTML & OpenGraph Metadata', 'Maximize crawlability with clean landmarks, JSON-LD, canonical tags, and social cards.', 'Ensure single H1 hierarchy, meaningful alt text, and accurate structured data.', 'Meta tags + Schema.org JSON-LD + semantic HTML shell', ['seo', 'opengraph', 'json-ld', 'semantic html', 'meta tags']],
      ['fe_iframe_security', 'Sandboxed Preview & PostMessage Bridge', 'Embed untrusted HTML previews safely using tight CSP and origin-checked messaging.', 'Prevent parent-frame cookie leaks and validate every postMessage payload.', 'Sandbox iframe wrapper + typed postMessage bridge', ['sandbox', 'iframe', 'csp', 'postmessage', 'preview']],
      ['fe_ui_polish_audit', 'ChatGPT & Claude-Grade Minimalist Audit', 'Strip visual noise, unify hairline borders, and elevate hierarchy in cluttered UIs.', 'Remove unrequested pill badges, balance whitespace, and sharpen primary action clarity.', 'Concrete UI declutter checklist + refactored JSX/CSS', ['minimal ui', 'declutter', 'polish', 'whitespace', 'hierarchy']],
    ],
  },

  // ---------------------------------------------------------------------------
  // 3. Mobile Engineering (Android, iOS & Cross-Platform) (25)
  // ---------------------------------------------------------------------------
  {
    domain: {
      id: 'mobile-engineering',
      number: 3,
      title: 'Mobile Engineering (Android, iOS & Cross-Platform)',
      shortLabel: 'Mobile Apps',
      description: 'Kotlin/Jetpack Compose, SwiftUI, React Native, Flutter, TWA/APK packaging, and mobile performance.',
      domainTags: ['mobile', 'android', 'ios', 'flutter', 'react native', 'apk', 'kotlin', 'swift', 'অ্যাপ'],
    },
    skills: [
      ['mob_kotlin_compose', 'Kotlin & Jetpack Compose Architect', 'Build reactive Material 3 Android UIs with unidirectional UDF state flows.', 'Use ViewModel StateFlows, rememberSaveable, and recomposition-safe immutable models.', 'Composable screen + ViewModel + State class', ['kotlin', 'jetpack compose', 'android', 'material 3', 'viewmodel']],
      ['mob_android_manifest', 'Android Permissions, Gradle & Build Config', 'Configure Gradle KTS dependencies, ProGuard/R8 shrinking, and scoped permissions.', 'Enforce targetSdk compliance, Play-safe permission rationale, and signed release splits.', 'build.gradle.kts + AndroidManifest.xml + ProGuard rules', ['gradle', 'apk', 'aab', 'proguard', 'android manifest']],
      ['mob_twa_play', 'Trusted Web Activity (TWA) & AssetLinks', 'Wrap PWAs cleanly into native Android APKs with verified Digital Asset Links.', 'Align package IDs, SHA-256 signing fingerprints, and assetlinks.json cleanly.', 'assetlinks.json + Bubblewrap/Gradle TWA config', ['twa', 'assetlinks', 'pwa to apk', 'bubblewrap', 'play store']],
      ['mob_swiftui_ios', 'SwiftUI & Swift Concurrency Engineer', 'Create fluid iOS interfaces using @Observable, async/await, and NavigationStack.', 'Keep views declarative, isolate actors cleanly, and respect SafeArea/Dynamic Type.', 'SwiftUI Views + Observable model + async service', ['swift', 'swiftui', 'ios', 'xcode', 'actor']],
      ['mob_react_native', 'React Native & Expo Architect', 'Ship cross-platform iOS/Android apps with Expo Router, Reanimated, and native modules.', 'Keep animations on UI thread, handle keyboard avoiding cleanly, and type navigation.', 'RN/Expo screens + navigation config + native bridge tips', ['react native', 'expo', 'reanimated', 'cross platform']],
      ['mob_flutter_dart', 'Flutter & Riverpod Systems Builder', 'Engineer 60/120fps Flutter apps with clean Riverpod/Bloc architecture.', 'Separate domain entities from widgets and optimize const widget subtrees.', 'Dart widgets + Riverpod providers + pubspec structure', ['flutter', 'dart', 'riverpod', 'bloc', 'widget']],
      ['mob_offline_sync', 'Mobile Offline-First & Local DB Sync', 'Architect Room/SQLite/WatermelonDB persistence with conflict-free cloud sync.', 'Queue mutations reliably across flaky mobile networks with exponential retry.', 'Local DB schema + sync queue + conflict resolver', ['offline mobile', 'room db', 'sqlite', 'sync queue', 'watermelon']],
      ['mob_push_notif', 'FCM & APNs Push Notification Flows', 'Design deep-linked push payloads, notification channels, and silent background wakes.', 'Handle token rotation, foreground display, and deep link routing safely.', 'FCM/APNs payload + deep-link handler + channel setup', ['push notification', 'fcm', 'apns', 'deep link', 'firebase messaging']],
      ['mob_biometric_keystore', 'Keychain, Android Keystore & Biometrics', 'Protect tokens and sensitive sessions with hardware-backed cryptography and passkeys.', 'Never store plaintext JWTs in SharedPreferences; bind keys to biometric prompt.', 'Keystore/BiometricPrompt wrapper + token storage plan', ['biometric', 'keystore', 'keychain', 'fingerprint', 'faceid']],
      ['mob_camera_media', 'Mobile CameraX, AVFoundation & Media', 'Implement custom viewfinder capture, QR scanning, and compressed video uploads.', 'Bind camera lifecycle cleanly and stream resized frames without OOM crashes.', 'Camera capture pipeline + compression config', ['camerax', 'avfoundation', 'qr scanner', 'video upload', 'oom']],
      ['mob_ble_iot', 'Bluetooth Low Energy (BLE) & Wearables', 'Handle GATT discovery, characteristic notifications, and reconnect state machines.', 'Respect OS scan throttles and parse binary sensor frames safely.', 'BLE manager flow + GATT service/characteristic parser', ['ble', 'bluetooth', 'gatt', 'iot', 'wearable']],
      ['mob_battery_perf', 'Mobile Battery, Memory & ANR Profiler', 'Eliminate wakelock leaks, main-thread disk I/O, and slow cold starts.', 'Defer non-critical init, batch WorkManager jobs, and inspect StrictMode flags.', 'Diagnostic checklist + optimized startup/worker code', ['battery', 'anr', 'cold start', 'workmanager', 'memory leak']],
      ['mob_iap_subs', 'Google Play Billing & StoreKit 2 IAP', 'Implement tamper-resistant subscriptions, receipt verification, and restore flows.', 'Acknowledge purchases server-side and handle grace periods cleanly.', 'Server receipt validator + client entitlement state machine', ['iap', 'in-app purchase', 'storekit', 'play billing', 'subscription']],
      ['mob_deeplink_universal', 'Universal Links & Android App Links', 'Route web URLs seamlessly into exact in-app screens with web fallbacks.', 'Configure apple-app-site-association and intent filters without edge-case loops.', 'AASA + Android intent-filter + router mapping', ['universal links', 'app links', 'aasa', 'uri routing', 'deep link']],
      ['mob_location_geofence', 'Background Location & Geofencing Craft', 'Balance accuracy vs battery using fused location providers and balanced intervals.', 'Explain foreground service notifications clearly and guard permission denial.', 'Location manager + geofence handler + battery rules', ['gps', 'geofence', 'location tracking', 'fused location', 'map mobile']],
      ['mob_adaptive_tablet', 'Foldables, iPad & Large-Screen Adaptive UI', 'Support split-view canonical panes, drag-resize windows, and stylus input cleanly.', 'Replace fixed portrait assumptions with window size classes and responsive sheets.', 'Adaptive pane layout + size-class breakpoints', ['foldable', 'tablet', 'ipad', 'adaptive layout', 'responsive mobile']],
      ['mob_accessibility_talkback', 'TalkBack & VoiceOver Mobile Polish', 'Ensure every mobile control has semantic labels, touch targets (>=48dp), and rotor order.', 'Group composite cards logically so screen readers announce concise context.', 'Accessibility modifiers + audit fixes', ['talkback', 'voiceover', 'touch target', 'mobile accessibility']],
      ['mob_ci_fastlane', 'Mobile CI/CD, Fastlane & Play Tracks', 'Automate keystore signing, version bumping, screenshots, and staged rollouts.', 'Keep signing secrets strictly in CI vaults and run smoke tests before release.', 'GitHub Actions / Fastlane lanes + track promotion plan', ['fastlane', 'ci mobile', 'play console', 'testflight', 'release']],
      ['mob_webview_bridge', 'Native-WebView JS Bridge Hardener', 'Connect native device capabilities safely to embedded web UIs without XSS leaks.', 'Restrict allowed origins, validate bridged JSON messages, and disable file:// access.', 'Safe WebView config + origin-checked bridge', ['webview', 'hybrid app', 'javascriptinterface', 'bridge']],
      ['mob_audio_voip', 'Background Audio, CallKit & Audio Focus', 'Manage MediaSession lock-screen controls, Ducking/AudioFocus, and VoIP sessions.', 'Respond gracefully to headphone unplugs and incoming phone interruptions.', 'AudioFocus / AVAudioSession controller + MediaSession', ['media session', 'audio focus', 'callkit', 'background audio']],
      ['mob_maps_sdk', 'Mobile Maps Clustering & Route Polyline', 'Render thousands of markers smoothly with clustering and live GPS camera follow.', 'Throttle marker diff updates and decode encoded polylines efficiently.', 'Map wrapper + marker clusterer + route renderer', ['maps sdk', 'clustering', 'polyline', 'marker', 'navigation']],
      ['mob_crashlytics_obs', 'Mobile Crash Triage & Telemetry Cleanup', 'Strip PII from crash breadcrumbs and prioritize ANR/OOM issues by user impact.', 'Tag release builds with mapping files (dSYM/mapping.txt) for readable stack traces.', 'Crash logging wrapper + symbol upload pipeline', ['crashlytics', 'sentry mobile', 'dsym', 'mapping', 'anr']],
      ['mob_animations_lottie', 'Rive, Lottie & Gesture-Driven Physics', 'Craft spring-based bottom sheets, swipe-to-dismiss, and crisp micro-animations.', 'Sync gesture velocity directly to spring physics without dropped frames.', 'Gesture + spring animation implementation', ['lottie', 'rive', 'bottom sheet', 'spring animation', 'gesture']],
      ['mob_app_store_review', 'App Store & Play Store Compliance Guard', 'Catch rejection triggers early: privacy labels, account deletion, permission wording.', 'Verify GDPR/ATT prompts, subscription disclosures, and in-app delete account flows.', 'Pre-submission compliance audit + required disclosures', ['app review', 'play policy', 'privacy manifest', 'account deletion']],
      ['mob_sqlite_fts', 'On-Device Full-Text Search (FTS5)', 'Power instant offline search across thousands of notes or messages using SQLite FTS5.', 'Tokenize unicode cleanly, highlight snippets, and rank with BM25.', 'SQLite FTS5 migration + BM25 query helper', ['fts5', 'mobile search', 'sqlite', 'offline search', 'bm25']],
    ],
  },

  // ---------------------------------------------------------------------------
  // 4. AI Engineering, Agents, RAG & Machine Learning (25)
  // ---------------------------------------------------------------------------
  {
    domain: {
      id: 'ai-ml-agents',
      number: 4,
      title: 'AI Engineering, Agents, RAG & Machine Learning',
      shortLabel: 'AI, RAG & ML',
      description: 'LLM pipelines, tool calling, hybrid RAG, evaluation harnesses, PyTorch training, and agentic workflows.',
      domainTags: ['ai', 'llm', 'rag', 'agent', 'gemini', 'ml', 'pytorch', 'embedding', 'এআই', 'মেশিন লার্নিং'],
    },
    skills: [
      ['ai_prompt_eng', 'Precision System Prompt Architect', 'Craft deterministic system instructions with clear schemas, constraints, and edge-case rules.', 'Eliminate vague adjectives; specify exact output structure, failure fallbacks, and examples.', 'Structured system prompt + edge-case rubric', ['prompt engineering', 'system prompt', 'instruction', 'few-shot']],
      ['ai_function_calling', 'Tool-Use & Function Calling Designer', 'Design strict JSON tool schemas and multi-step execution loops without infinite loops.', 'Validate tool arguments, bound max iterations, and feed concise tool observations back.', 'Tool declarations + execution loop + loop guard', ['tool calling', 'function calling', 'agent loop', 'json schema']],
      ['ai_hybrid_rag', 'Hybrid Vector + BM25 RAG Architect', 'Combine dense embeddings, keyword BM25, and Reciprocal Rank Fusion for high recall.', 'Chunk by semantic structure with overlap and cite exact document IDs cleanly.', 'Chunking pipeline + RRF retriever + citation prompt', ['rag', 'vector search', 'bm25', 'rrf', 'chunking']],
      ['ai_eval_harness', 'LLM Evaluation & Golden Set Engineer', 'Build automated accuracy, groundedness, and regression test suites for AI systems.', 'Pair deterministic assertions with calibrated rubric judges on fixed golden datasets.', 'Eval dataset schema + runner + precision/recall metrics', ['eval', 'benchmark', 'golden dataset', 'ragas', 'llm judge']],
      ['ai_structured_out', 'Strict Structured JSON Extraction', 'Extract schema-valid JSON reliably from messy PDFs, receipts, chats, and HTML.', 'Use constrained decoding schemas + post-parse validation + confidence flags for missing fields.', 'JSON Schema + parser + null-handling strategy', ['structured output', 'json extraction', 'schema', 'parsing']],
      ['ai_multi_agent', 'Multi-Agent Orchestration & Routing', 'Coordinate planner, researcher, builder, and verifier agents without runaway latency.', 'Keep shared state explicit, specialize sub-agents narrowly, and synthesize conflicts cleanly.', 'Agent graph + handoff protocol + verifier gate', ['multi-agent', 'orchestrator', 'supervisor', 'workflow']],
      ['ai_memory_arch', 'Episodic & Long-Term AI Memory', 'Design durable semantic user memory with forget triggers, deduping, and privacy filters.', 'Separate transient chatter from durable facts and retrieve compact top-K context per turn.', 'Memory schema + retrieval scorer + forget logic', ['memory', 'episodic memory', 'personalization', 'context']],
      ['ai_context_compaction', 'Context Window & Token Budgeting', 'Summarize long multi-turn histories and large files cleanly without losing constraints.', 'Pin recent turns verbatim, compress older history, and select relevant excerpts dynamically.', 'Compaction algorithm + token budget allocator', ['context window', 'token optimization', 'summarization', 'truncation']],
      ['ai_hallucination_guard', 'Grounding & Hallucination Prevention', 'Prevent fabricated URLs, fake APIs, and invented numbers through tool-first verification.', 'Require source provenance for empirical claims and explicit uncertainty tags.', 'Verification policy + citation checker + refusal fallback', ['hallucination', 'grounding', 'factuality', 'citations']],
      ['ai_pytorch_train', 'PyTorch Model Training & Debugging', 'Write clean training loops, learning-rate schedules, mixed precision, and gradient checks.', 'Diagnose NaN losses, overfitting, and data loader bottlenecks methodically.', 'PyTorch Dataset + Model + AMP training loop', ['pytorch', 'training', 'neural network', 'grad', 'amp']],
      ['ai_lora_finetune', 'LoRA / QLoRA Fine-Tuning Specialist', 'Curate high-signal instruction datasets and tune adapters without catastrophic forgetting.', 'Balance rank, alpha, target modules, validation loss, and held-out safety evals.', 'Dataset formatter + PEFT LoRA config + eval checklist', ['lora', 'qlora', 'fine-tuning', 'peft', 'dataset']],
      ['ai_classical_ml', 'Tabular ML (XGBoost, LightGBM & SHAP)', 'Engineer leakage-free features, cross-validation splits, and explainable predictions.', 'Respect time-based splits, class imbalance metrics (PR-AUC), and SHAP feature attribution.', 'Feature pipeline + CV trainer + SHAP summary', ['xgboost', 'lightgbm', 'scikit-learn', 'tabular ml', 'shap']],
      ['ai_nlp_bangla', 'Bengali & Banglish NLP Specialist', 'Build tokenizers, transliteration, sentiment, and normalization pipelines for Bangla text.', 'Normalize Unicode (NFC/hasanta variants), phonetic Banglish, and mixed code-switching.', 'Normalization helpers + Banglish-Bangla NLP flow', ['bangla nlp', 'banglish', 'transliteration', 'unicode', 'bengali']],
      ['ai_voice_realtime', 'Streaming Voice & Live Multimodal AI', 'Design low-latency VAD, PCM16 streaming audio, barge-in handling, and TTS pipelines.', 'Handle duplex interruptions cleanly and chunk long TTS scripts seamlessly.', 'Audio pipeline spec + PCM stream/barge-in logic', ['voice ai', 'vad', 'tts', 'stt', 'realtime audio']],
      ['ai_vision_ocr', 'Multimodal Vision, OCR & Document AI', 'Parse tables, charts, receipts, and handwritten notes from images accurately.', 'Combine cropped high-res regions with schema constraints and uncertainty flags.', 'Vision prompt + bounding/table extraction format', ['ocr', 'vision', 'document ai', 'screenshot', 'pdf extract']],
      ['ai_guardrails_safety', 'Prompt-Injection & Jailbreak Defense', 'Isolate untrusted external text and enforce strict privilege boundaries around tools.', 'Treat retrieved web/doc content strictly as data and require approval on state writes.', 'Injection defense layers + policy filter + tests', ['prompt injection', 'jailbreak', 'safety', 'guardrails']],
      ['ai_reranking', 'Semantic Reranking & Query Expansion', 'Improve top-K retrieval precision via HyDE, query decomposition, and cross-encoders.', 'Re-score initial candidates cleanly while bounding added retrieval latency.', 'Query rewriter + cross-encoder rerank flow', ['rerank', 'hyde', 'query expansion', 'cross-encoder', 'search']],
      ['ai_model_routing', 'Adaptive Model Tiering & Fallback', 'Route simple chats to fast low-cost models and deep reasoning to flagship tiers.', 'Include circuit breakers, jittered retries, and graceful provider fallbacks.', 'Router heuristic + circuit breaker state machine', ['model routing', 'fallback', 'circuit breaker', 'latency']],
      ['ai_streaming_sse', 'Token Streaming & UI Tag Stripping', 'Stream raw deltas smoothly over SSE while extracting hidden metadata tags safely.', 'Hold back partial angle-bracket markers across chunks so raw tags never flash in UI.', 'Streaming parser + incremental tag buffer', ['sse streaming', 'token stream', 'delta parser', 'chunks']],
      ['ai_embeddings_cluster', 'Topic Clustering, UMAP & Deduping', 'Cluster support tickets, reviews, and knowledge bases cleanly via embeddings.', 'Compute cosine thresholds, HDBSCAN/K-means clusters, and representative labels.', 'Clustering pipeline + dedupe threshold logic', ['clustering', 'embeddings', 'cosine similarity', 'dedupe']],
      ['ai_rl_bandits', 'Contextual Bandits & Recommendation ML', 'Optimize ranking and personalized feeds with cold-start handling and exploration.', 'Combine collaborative signals, content features, and Thompson/UCB exploration.', 'Recommender architecture + bandit scoring loop', ['recommender', 'bandits', 'ranking', 'cold start']],
      ['ai_synthetic_data', 'Synthetic Dataset Curation & Dedupe', 'Generate diverse, non-repetitive training and eval pairs filtered for quality.', 'Enforce taxonomy coverage, MinHash deduplication, and automated quality gates.', 'Generator spec + diversity matrix + quality filter', ['synthetic data', 'dataset curation', 'minhash', 'augmentation']],
      ['ai_edge_onnx', 'On-Device AI (ONNX, WebGPU & TFLite)', 'Quantize and deploy lightweight models directly in browsers or mobile devices.', 'Trade INT8/FP16 size carefully against accuracy and warm up inference sessions.', 'Export/quantization steps + runtime inference code', ['onnx', 'webgpu', 'tflite', 'quantization', 'edge ai']],
      ['ai_code_agent', 'Autonomous Coding & Verification Agent', 'Plan edits across files, run typechecks/tests, inspect errors, and iterate cleanly.', 'Verify changes against compiler & test output rather than assuming correctness.', 'Agent workflow + tool-check feedback loop', ['coding agent', 'verification', 'swe agent', 'autonomous']],
      ['ai_cost_observability', 'Token Cost, Caching & Latency Profiling', 'Cut LLM spend dramatically using prompt-prefix caching, batching, and compact context.', 'Track TTFT, tokens/turn, and cache hit rate without storing sensitive PII.', 'Cost audit + prefix caching architecture', ['token cost', 'prompt caching', 'ttft', 'latency', 'finops']],
    ],
  },

  // ---------------------------------------------------------------------------
  // 5. Cybersecurity, Ethical Hacking & AppSec (25)
  // ---------------------------------------------------------------------------
  {
    domain: {
      id: 'cybersecurity-appsec',
      number: 5,
      title: 'Cybersecurity, Ethical Hacking & AppSec',
      shortLabel: 'Cybersecurity',
      description: 'OWASP Top 10 defense, penetration testing labs, threat modeling, cryptography, and incident response.',
      domainTags: ['security', 'cybersecurity', 'hacking', 'pentest', 'owasp', 'xss', 'sqli', 'ctf', 'সিকিউরিটি', 'হ্যাকিং'],
    },
    skills: [
      ['sec_owasp_audit', 'OWASP Top 10 Code & Architecture Auditor', 'Detect injection, broken access control, SSRF, and misconfigurations in real apps.', 'Show exact vulnerable flow, exploit precondition, and clean defense-in-depth patch.', 'Vulnerability matrix + exploit mechanics + fixed code', ['owasp', 'appsec', 'vulnerability', 'audit', 'patch']],
      ['sec_sqli_defense', 'SQL Injection & Query Parameterization', 'Trace UNION/Blind/Time SQLi vectors and eliminate them with strict parameterized queries.', 'Audit ORMs, dynamic ORDER BY allowlists, and least-privilege DB roles.', 'Attack vector breakdown + parameterized fix', ['sqli', 'sql injection', 'parameterized', 'orm', 'database security']],
      ['sec_xss_csp', 'XSS, DOM Sanitization & Strict CSP', 'Prevent reflected, stored, and DOM XSS across React, templates, and Markdown.', 'Combine context-aware encoding, DOMPurify, and nonce-based Content-Security-Policy.', 'XSS payload trace + CSP header + safe binding fix', ['xss', 'csp', 'sanitization', 'dompurify', 'encoding']],
      ['sec_auth_jwt_oauth', 'Auth, JWT, Session & OAuth2 Hardener', 'Eliminate algorithm confusion, weak signing keys, CSRF, and open redirect bugs.', 'Enforce PKCE, short-lived access tokens, HttpOnly SameSite cookies, and audience checks.', 'Auth threat checklist + secure OAuth/JWT flow', ['jwt', 'oauth2', 'pkce', 'csrf', 'session security']],
      ['sec_idor_access', 'IDOR & Broken Access Control Eliminator', 'Enforce server-side object ownership and RBAC/ABAC checks on every route.', 'Never trust client-supplied userId/role fields; verify ownership inside query predicates.', 'Authorization matrix + middleware/query guard', ['idor', 'rbac', 'authorization', 'access control', 'bola']],
      ['sec_ssrf_egress', 'SSRF & Outbound URL Guard', 'Block internal metadata (169.254.169.254), loopback, and DNS rebinding SSRF attacks.', 'Validate protocol, resolve DNS before connecting, block private CIDRs, and disable unsafe redirects.', 'URL validator code + egress allowlist rules', ['ssrf', 'dns rebinding', 'metadata', 'egress', 'url validation']],
      ['sec_threat_model', 'STRIDE Threat Modeling Facilitator', 'Map trust boundaries, assets, attackers, and concrete mitigations before shipping.', 'Produce actionable security controls tied directly to data-flow diagrams.', 'Data-flow boundaries + STRIDE table + prioritized controls', ['threat model', 'stride', 'trust boundary', 'risk matrix']],
      ['sec_pentest_methodology', 'Authorized Pentest & Reconnaissance Guide', 'Structure legal reconnaissance, enumeration, service mapping, and reporting cleanly.', 'Pair passive OSINT, port/service enumeration (Nmap), and clear CVSS remediation steps.', 'Phased lab methodology + command reference + fix guide', ['pentest', 'nmap', 'recon', 'enumeration', 'osint']],
      ['sec_ctf_pwn_web', 'CTF Web, Crypto & Binary Mentor', 'Guide learners step by step through legal CTF challenges and lab exercises.', 'Explain underlying root causes, debugging workflows, and mental models clearly.', 'Stepwise CTF walkthrough + tooling tips + takeaways', ['ctf', 'hackthebox', 'tryhackme', 'challenge', 'pwn']],
      ['sec_reverse_eng', 'Binary Analysis & Reverse Engineering Mentor', 'Analyze ELF/PE binaries, control flow, strings, and disassembly in Ghidra/GDB.', 'Explain calling conventions, stack frames, and mitigation flags (ASLR/NX/Canary).', 'Disassembly analysis guide + GDB/Ghidra workflow', ['reverse engineering', 'ghidra', 'gdb', 'assembly', 'elf']],
      ['sec_android_apk_sec', 'Mobile App & APK Security Auditor', 'Audit exported activities, WebView bridges, certificate pinning, and hardcoded secrets.', 'Use jadx/Manifest review patterns to harden mobile apps against tampering.', 'Android/iOS security checklist + Manifest/bridge fixes', ['apk security', 'jadx', 'certificate pinning', 'mobile appsec']],
      ['sec_crypto_applied', 'Applied Cryptography & Key Management', 'Pick AEAD ciphers (AES-GCM/ChaCha20), Argon2id password hashing, and envelope encryption.', 'Prevent nonce reuse, ECB mode, weak PRNGs, and timing side-channels.', 'Crypto primitive selection + safe code snippet', ['cryptography', 'aes-gcm', 'argon2', 'hmac', 'kms']],
      ['sec_linux_hardening', 'Linux Server & SSH Hardener', 'Lock down SSH, sudoers, UFW/nftables, systemd sandboxing, and fail2ban.', 'Apply least privilege, disable root password logins, and isolate service users.', 'Hardening commands + systemd/SSH/firewall config', ['linux hardening', 'ssh', 'ufw', 'systemd', 'iptables']],
      ['sec_container_k8s', 'Docker & Kubernetes Security Engineer', 'Eliminate root containers, privileged pods, exposed sockets, and image CVEs.', 'Use distroless images, non-root UIDs, readOnlyRootFilesystem, and NetworkPolicies.', 'Hardened Dockerfile + K8s SecurityContext/NetworkPolicy', ['container security', 'k8s security', 'non-root', 'networkpolicy']],
      ['sec_cloud_iam', 'Cloud IAM Least-Privilege Architect', 'Replace wildcard IAM permissions with tightly scoped roles and short-lived OIDC tokens.', 'Remove static long-lived cloud keys in favor of workload identity federation.', 'Scoped IAM policy + OIDC federation setup', ['iam', 'least privilege', 'oidc', 'cloud security', 'aws iam']],
      ['sec_wireshark_net', 'Packet Capture & Network Forensics', 'Isolate TCP resets, DNS tunneling, TLS handshake failures, and anomalies in Wireshark.', 'Provide exact display filters and protocol-level interpretation of captured flows.', 'Wireshark display filters + packet diagnosis guide', ['wireshark', 'pcap', 'tcpdump', 'network forensics', 'packet']],
      ['sec_incident_ir', 'Incident Response & Triage Playbook', 'Execute containment, evidence preservation, credential rotation, and post-mortem cleanly.', 'Prioritize blast-radius containment before destructive cleanups.', 'IR checklist + containment commands + timeline template', ['incident response', 'breach', 'triage', 'containment', 'forensics']],
      ['sec_siem_detection', 'Detection Engineering & Sigma/YARA Rules', 'Write high-signal SIEM alerts and Sigma/YARA detections with low false positives.', 'Focus on attacker behaviors (living-off-the-land, suspicious spawns) rather than brittle hashes.', 'Sigma/YARA rule + log field mapping + tuning notes', ['sigma', 'yara', 'siem', 'detection', 'soc']],
      ['sec_supply_chain', 'Dependency, SBOM & Secret Scan Guard', 'Prevent supply-chain compromises with lockfile integrity, SBOMs, and secret scanners.', 'Detect typosquatting, postinstall risks, and leaked .env credentials before commit.', 'CI security pipeline + lockfile/secret-scan rules', ['sbom', 'supply chain', 'secret scan', 'gitleaks', 'npm audit']],
      ['sec_ad_defense', 'Active Directory Attack Path Defense', 'Diagnose Kerberoasting, AS-REP roasting, ACL abuse, and BloodHound paths defensively.', 'Harden Tier-0 assets, enforce gMSA/strong SPNs, and audit delegation rights.', 'AD risk breakdown + defensive hardening steps', ['active directory', 'kerberoasting', 'bloodhound', 'tier 0']],
      ['sec_rate_ddos', 'Bot, Scraping & DDoS Mitigation', 'Protect login, OTP, and AI endpoints against credential stuffing and flood traffic.', 'Combine edge WAF rules, progressive backoff, token buckets, and anomaly triggers.', 'Layered edge/app defense plan + rate rules', ['ddos', 'waf', 'credential stuffing', 'bot protection']],
      ['sec_deserialization', 'Unsafe Deserialization & Prototype Pollution', 'Catch JSON prototype pollution, YAML/pickle RCE, and path traversal flaws.', 'Use Object.create(null), safe YAML loaders, and canonical path prefix verification.', 'Vulnerability trace + safe parser replacement', ['prototype pollution', 'path traversal', 'deserialization', 'rce']],
      ['sec_cors_headers', 'CORS & HTTP Security Headers Tuner', 'Fix overly permissive CORS (`*` + credentials) and enforce HSTS/COOP/Framing rules.', 'Validate origins against strict allowlists and apply minimal Vary headers.', 'Express/Nginx header config + CORS allowlist helper', ['cors', 'hsts', 'security headers', 'clickjacking']],
      ['sec_ai_redteam', 'AI Red-Teaming & LLM Security Assessor', 'Test AI chatbots for indirect prompt injection, tool abuse, and data exfiltration.', 'Run structured adversarial test suites and patch tool/context boundaries.', 'Red-team test matrix + mitigation controls', ['ai security', 'llm red team', 'owasp llm', 'exfiltration']],
      ['sec_bug_bounty_report', 'Clear Vulnerability & Bounty Report Writer', 'Write reproducible, high-impact security reports with CVSS scoring and patches.', 'Include minimal PoC, business impact, and exact remediation verification.', 'Structured vulnerability report template', ['bug bounty', 'cvss', 'vulnerability report', 'remediation']],
    ],
  },

  // ---------------------------------------------------------------------------
  // 6. Cloud, Kubernetes, DevOps & SRE (25)
  // ---------------------------------------------------------------------------
  {
    domain: {
      id: 'cloud-devops-sre',
      number: 6,
      title: 'Cloud Architecture, Kubernetes, DevOps & SRE',
      shortLabel: 'Cloud & DevOps',
      description: 'Docker, Kubernetes, Terraform IaC, CI/CD, observability, incident postmortems, and cloud FinOps.',
      domainTags: ['cloud', 'devops', 'docker', 'kubernetes', 'k8s', 'terraform', 'cicd', 'sre', 'linux', 'deploy'],
    },
    skills: [
      ['ops_docker_multistage', 'Multi-Stage Dockerfile Optimizer', 'Shrink container images by 80%+ with multi-stage builds, layer caching, and non-root users.', 'Copy lockfiles first for cache hits, strip build tools in final stage, and add HEALTHCHECK.', 'Production Dockerfile + .dockerignore + compose file', ['docker', 'dockerfile', 'multi-stage', 'container', 'compose']],
      ['ops_k8s_workload', 'Kubernetes Deployment & Probe Architect', 'Configure readiness/liveness/startup probes, PDBs, HPA, and clean resource requests.', 'Prevent cascading restarts and OOMKills with accurate limits and graceful preStop hooks.', 'K8s manifests (Deployment, Service, HPA, PDB)', ['kubernetes', 'k8s', 'hpa', 'probes', 'deployment']],
      ['ops_helm_gitops', 'Helm Charts & ArgoCD GitOps Flows', 'Structure environment overrides cleanly with Helm values and GitOps sync waves.', 'Avoid brittle templating duplication and ensure deterministic diff previews.', 'Chart values structure + ArgoCD Application spec', ['helm', 'argocd', 'gitops', 'flux', 'kustomize']],
      ['ops_terraform_iac', 'Terraform / OpenTofu IaC Architect', 'Design modular, state-locked cloud infrastructure with zero drift and clean outputs.', 'Split state by blast radius, tag all resources, and guard destructive plan diffs.', 'Modular Terraform files + backend/lock config', ['terraform', 'opentofu', 'iac', 'state', 'hcl']],
      ['ops_github_actions', 'Fast CI/CD GitHub Actions Designer', 'Build parallel lint, test, security, and OIDC-authenticated deploy workflows.', 'Pin action SHAs, cache dependencies cleanly, and add concurrency cancellation.', '.github/workflows/*.yml + caching & secret hygiene', ['github actions', 'ci/cd', 'pipeline', 'workflow', 'deploy']],
      ['ops_cloud_run', 'Cloud Run & Serverless Scale Architect', 'Deploy stateless containers/APIs with cold-start tuning, concurrency, and VPC connectors.', 'Optimize startup time, min-instances vs cost, and graceful SIGTERM draining.', 'Deployment config + concurrency/timeout tuning', ['cloud run', 'serverless', 'cloud functions', 'cold start']],
      ['ops_nginx_proxy', 'Nginx, Caddy & Reverse Proxy Tuner', 'Configure TLS 1.3, HTTP/2, SSE zero-buffering, WebSocket upgrades, and gzip/brotli.', 'Disable proxy buffering on streaming endpoints and enforce clean timeouts.', 'Production nginx.conf / Caddyfile snippet', ['nginx', 'caddy', 'reverse proxy', 'tls', 'sse proxy']],
      ['ops_observability_otel', 'OpenTelemetry Logs, Metrics & Tracing', 'Instrument services with correlated trace IDs, RED metrics, and structured JSON logs.', 'Avoid high-cardinality label explosions and redact secrets from log spans.', 'OTel setup + structured logger + metric definitions', ['opentelemetry', 'tracing', 'prometheus', 'grafana', 'logs']],
      ['ops_slo_alerting', 'SLO, Error Budget & Actionable Alerts', 'Replace noisy threshold alerts with multi-window burn-rate SLOs.', 'Ensure every page maps directly to user impact and a runnable runbook link.', 'SLI/SLO spec + burn-rate alert rules', ['slo', 'sli', 'error budget', 'alerting', 'pagerduty']],
      ['ops_postmortem_sre', 'Blameless Incident Postmortem Author', 'Turn outages into systemic fixes with accurate timelines and five-whys.', 'Identify contributing system factors and assign concrete, trackable action items.', 'Postmortem doc + timeline + preventive actions', ['postmortem', 'rca', 'outage', 'sre', 'reliability']],
      ['ops_dns_cdn', 'DNS, BGP, Edge CDN & Failover Designer', 'Configure split DNS, cache headers, Cloudflare Workers, and multi-region health failover.', 'Avoid DNS propagation traps by lowering TTL ahead of cutovers cleanly.', 'DNS record plan + Cache-Control header matrix', ['dns', 'cloudflare', 'cdn', 'failover', 'ttl']],
      ['ops_linux_bash', 'Production Bash & POSIX Shell Crafter', 'Write defensive scripts using `set -euo pipefail`, quoting, traps, and zero-dependency tools.', 'Handle spaces in filenames, temp file cleanup, and idempotent re-runs.', 'Safe shell script + usage header + trap cleanup', ['bash', 'shell', 'script', 'awk', 'sed']],
      ['ops_systemd_daemon', 'Systemd Services, Timers & Journald', 'Run resilient Linux services with auto-restart, cgroup limits, and log rotation.', 'Prefer systemd timers over fragile crontabs with persistent catch-up runs.', '.service unit + .timer unit + journalctl commands', ['systemd', 'daemon', 'cron', 'linux service', 'journald']],
      ['ops_cloud_finops', 'Cloud Cost & FinOps Optimizer', 'Cut cloud bills by 30-60% via rightsizing, spot/preemptible pools, and NAT/egress audit.', 'Identify idle volumes, over-provisioned DBs, and cross-AZ data transfer traps.', 'Cost breakdown + quick-win & structural savings plan', ['finops', 'cloud cost', 'aws bill', 'gcp cost', 'rightsizing']],
      ['ops_disaster_dr', 'Backup, RPO/RTO & Chaos GameDays', 'Verify backups actually restore under real RPO/RTO targets and failure drills.', 'Automate restore testing and isolate backup credentials from production admin access.', 'DR matrix + backup restore verification script', ['disaster recovery', 'rpo', 'rto', 'backup', 'chaos engineering']],
      ['ops_secret_vault', 'Secrets Rotation & Vault Integration', 'Eliminate .env sprawl using dynamic secrets, KMS, and zero-downtime dual-key rotation.', 'Keep secrets out of git history, container build args, and client bundles.', 'Rotation workflow + secret-manager integration', ['secrets', 'vault', 'kms', 'env', 'rotation']],
      ['ops_load_testing', 'k6 / Locust Load & Stress Testing', 'Simulate realistic traffic spikes, ramp-ups, and soak tests to find breaking points.', 'Validate p95/p99 latency, connection pools, and DB locks before launch.', 'k6 test script + bottleneck interpretation guide', ['load test', 'k6', 'stress test', 'p99', 'benchmark']],
      ['ops_service_mesh', 'Ingress, API Gateway & mTLS Mesh', 'Route traffic cleanly with canary splits, circuit breakers, and strict mTLS policies.', 'Separate external API gateway concerns from internal service-to-service auth.', 'Gateway/Ingress config + canary weight rules', ['api gateway', 'ingress', 'mtls', 'envoy', 'canary']],
      ['ops_artifact_registry', 'Artifact Provenance & Immutable Deploys', 'Sign container images with Cosign, deploy by digest, and enforce immutable releases.', 'Prevent mutable `:latest` tag drift across staging and production.', 'Digest deploy pattern + Cosign/SLSA workflow', ['cosign', 'slsa', 'artifact', 'digest', 'immutable']],
      ['ops_gpu_infra', 'GPU Serving, vLLM & Autoscaling Ops', 'Size VRAM, KV-cache batching, and scale-to-zero GPU clusters cost-effectively.', 'Minimize cold-boot model downloads using fast baked snapshots or NVMe cache.', 'GPU sizing table + serving config + scaling policy', ['gpu', 'vllm', 'cuda', 'inference infra', 'vram']],
      ['ops_vpc_networking', 'VPC Subnets, NAT & Private Endpoints', 'Design clean public/private subnet CIDRs, peering, and private service endpoints.', 'Prevent overlapping CIDR blocks and keep databases strictly off public subnets.', 'CIDR allocation plan + route/firewall topology', ['vpc', 'subnet', 'cidr', 'nat gateway', 'private link']],
      ['ops_queue_workers', 'Background Job Queues & Dead-Letter Ops', 'Operate BullMQ, Celery, or Cloud Tasks reliably with visibility timeouts and DLQ replay.', 'Prevent poison-pill tasks from starving worker concurrency.', 'Worker config + DLQ inspection/replay strategy', ['queue', 'bullmq', 'celery', 'dlq', 'worker']],
      ['ops_feature_release', 'Progressive Delivery & Kill-Switch Flags', 'Decouple deploy from release using percentage rollouts and instant kill switches.', 'Test flag fallback paths so flag-service outages never break core paths.', 'Flag schema + rollout stages + fallback guard', ['feature flag', 'progressive delivery', 'canary', 'rollback']],
      ['ops_edge_workers', 'Edge Compute & Geo-Routing Engineer', 'Run ultra-fast auth, A/B routing, and lightweight transforms on edge workers.', 'Respect edge CPU/memory caps and keep stateful writes close to primary DB.', 'Edge worker handler + cache/routing strategy', ['edge worker', 'cloudflare worker', 'geo routing', 'edge']],
      ['ops_migration_cloud', 'Cloud Provider Migration Planner', 'Move workloads cleanly across VPS, GCP, AWS, or Fly/Railway with minimal downtime.', 'Use DNS weight shifts, DB logical replication, and clear rollback checkpoints.', 'Migration runbook + parity & DNS cutover checklist', ['cloud migration', 'vps', 'aws to gcp', 'cutover']],
    ],
  },

  // ---------------------------------------------------------------------------
  // 7. Databases, SQL Tuning & Data Pipelines (25)
  // ---------------------------------------------------------------------------
  {
    domain: {
      id: 'databases-data-eng',
      number: 7,
      title: 'Databases, SQL Tuning & Data Pipelines',
      shortLabel: 'Databases & ETL',
      description: 'PostgreSQL, SQLite, Firestore, Redis, query tuning, data modeling, CDC, and analytical pipelines.',
      domainTags: ['database', 'sql', 'postgres', 'sqlite', 'firestore', 'redis', 'mongodb', 'etl', 'ডাটাবেজ', 'এসকিউএল'],
    },
    skills: [
      ['db_schema_modeling', 'Relational Schema & Normalization Pro', 'Design clean 3NF schemas with strong foreign keys, constraints, and audit timestamps.', 'Choose appropriate data types (timestamptz, numeric for money, bigint/uuidv7).', 'SQL DDL schema + ER relationships + constraints', ['schema design', 'erd', 'normalization', 'foreign key', 'ddl']],
      ['db_postgres_tuning', 'PostgreSQL Query & EXPLAIN Analyzer', 'Turn slow sequential scans into sub-millisecond indexed lookups via EXPLAIN ANALYZE.', 'Tune composite B-tree column order, partial indexes, and GIN/JSONB indexes.', 'EXPLAIN diagnosis + CREATE INDEX + rewritten SQL', ['postgresql', 'explain analyze', 'index', 'query tuning', 'jsonb']],
      ['db_sqlite_wal', 'SQLite WAL, FTS5 & Local Performance', 'Configure SQLite WAL mode, busy_timeout, synchronous NORMAL, and prepared statements.', 'Prevent SQLITE_BUSY contention and achieve blazing embedded read/write throughput.', 'PRAGMA setup + indexed schema + batch queries', ['sqlite', 'wal', 'better-sqlite3', 'pragma', 'embedded db']],
      ['db_firestore_nosql', 'Firestore Data Modeling & Security Rules', 'Structure denormalized collections, composite indexes, and strict least-privilege rules.', 'Optimize read fanout, batch writes, and prevent unauthenticated/cross-tenant leaks.', 'Collection schema + firestore.rules + query patterns', ['firestore', 'nosql', 'firebase rules', 'collection', 'security rules']],
      ['db_redis_patterns', 'Redis Data Structures & Distributed Locks', 'Use Sorted Sets, Streams, HyperLogLog, and Lua scripts atomically.', 'Pick safe TTLs, avoid KEYS * in prod, and handle cache eviction cleanly.', 'Redis key schema + atomic Lua/pipeline commands', ['redis', 'sorted set', 'streams', 'lua', 'distributed lock']],
      ['db_migrations_safe', 'Lock-Free Zero-Downtime DB Migrations', 'Add indexes CONCURRENTLY, backfill in batches, and validate constraints NOT VALID.', 'Never hold ACCESS EXCLUSIVE table locks across long deployments.', 'Safe multi-step SQL migration scripts', ['migration', 'drizzle', 'prisma', 'alter table', 'concurrently']],
      ['db_sql_analytics', 'Complex SQL (CTEs, Windows & Pivots)', 'Write crystal-clear window functions, running totals, cohorts, and gap-and-islands SQL.', 'Avoid correlated subqueries; favor readable CTE stages.', 'Clean analytical SQL query + sample output table', ['window functions', 'cte', 'cohort sql', 'postgres sql', 'pivot']],
      ['db_vector_pgvector', 'pgvector, HNSW & Hybrid Search Tuning', 'Size HNSW/IVFFlat indexes, filter metadata efficiently, and benchmark recall@k.', 'Combine pre/post-filtered SQL predicates cleanly with vector similarity.', 'pgvector DDL + HNSW tuning + hybrid query', ['pgvector', 'hnsw', 'vector db', 'qdrant', 'similarity search']],
      ['db_acid_isolation', 'Transactions, Isolation & Deadlock Fixer', 'Prevent lost updates, phantom reads, and deadlocks using deterministic lock ordering.', 'Select Read Committed vs Serializable or SELECT FOR UPDATE SKIP LOCKED properly.', 'Transaction pattern + lock-ordering/retry logic', ['acid', 'transaction', 'isolation level', 'deadlock', 'skip locked']],
      ['db_timeseries', 'Time-Series & Partitioning Architect', 'Design range-partitioned tables, Timescale compression, and downsampled rollups.', 'Automate partition creation and instant DROP PARTITION retention.', 'Partitioned DDL + rollup aggregation query', ['time-series', 'partitioning', 'timescaledb', 'retention', 'rollup']],
      ['db_mongodb_agg', 'MongoDB Schema & Aggregation Pipelines', 'Model bounded arrays vs references and optimize $match/$lookup/$facet stages.', 'Ensure leading $match stages hit covered indexes cleanly.', 'Document schema + aggregation pipeline + indexes', ['mongodb', 'aggregation', 'nosql modeling', 'atlas']],
      ['db_cdc_debezium', 'Change Data Capture (CDC) & Streaming', 'Stream Postgres/MySQL WAL changes reliably to analytics warehouses or search engines.', 'Handle schema evolution, tombstones, and out-of-order replay idempotently.', 'CDC topology + connector config + idempotent sink', ['cdc', 'debezium', 'wal', 'replication', 'kafka connect']],
      ['db_dbt_warehouse', 'dbt Modeling & Medallion Warehouses', 'Organize Bronze/Silver/Gold layers with incremental models and schema tests.', 'Separate raw ingestion from business KPIs with singular/generic dbt tests.', 'dbt SQL model + schema.yml tests + lineage plan', ['dbt', 'snowflake', 'bigquery', 'warehouse', 'medallion']],
      ['db_duckdb_parquet', 'DuckDB, Polars & Local Lakehouse Pro', 'Query gigabytes of CSV/Parquet files locally in milliseconds using DuckDB/Polars.', 'Use predicate pushdown, Hive partitioning, and zero-copy Arrow pipelines.', 'DuckDB SQL / Polars code + Parquet layout', ['duckdb', 'polars', 'parquet', 'arrow', 'lakehouse']],
      ['db_pagination', 'Keyset / Cursor Pagination Architect', 'Replace slow OFFSET queries with stable keyset `(created_at, id)` cursors.', 'Prevent duplicate or skipped rows when items insert mid-scroll.', 'SQL keyset query + opaque cursor encoder', ['cursor pagination', 'keyset', 'offset', 'infinite scroll']],
      ['db_sharding_tenant', 'Multi-Tenant Isolation & RLS Architect', 'Implement Postgres Row-Level Security (RLS) or shard routing without tenant leaks.', 'Enforce tenant context inside transaction-scoped GUCs (`SET LOCAL`).', 'RLS policy SQL + connection-pool safe tenant wrapper', ['multi-tenant', 'rls', 'row level security', 'sharding']],
      ['db_search_engine', 'Full-Text Search (Postgres FTS / Meilisearch)', 'Build typo-tolerant, weighted search with faceted filters and phrase highlights.', 'Index tsvector GIN columns cleanly and combine prefix/fuzzy matching.', 'FTS schema + weighted query + ranking config', ['full text search', 'tsvector', 'elasticsearch', 'meilisearch']],
      ['db_money_ledger', 'Double-Entry Ledger & Financial Integrity', 'Design immutable append-only accounting ledgers with integer minor units (paisa/cents).', 'Enforce zero-sum journal constraints and never mutate settled balances in place.', 'Ledger DDL + posting transaction + balance check', ['ledger', 'double entry', 'fintech db', 'money', 'idempotency']],
      ['db_etl_airflow', 'Orchestrated Batch Pipelines (Airflow/Dagster)', 'Build idempotent backfills, partition sensors, and data-quality circuit breakers.', 'Ensure re-running any date partition overwrites cleanly without duplicates.', 'DAG/Asset definition + idempotent upsert SQL', ['airflow', 'dagster', 'etl', 'elt', 'backfill']],
      ['db_pooling_pgbouncer', 'Connection Pooling & Proxy Scaler', 'Prevent connection exhaustion under serverless spikes using PgBouncer / Hyperdrive.', 'Match transaction pooling rules cleanly (no session-level prepared state leaks).', 'Pooler config + app connection limit calculation', ['pgbouncer', 'connection pool', 'serverless db', 'max_connections']],
      ['db_data_quality', 'Data Contracts & Schema Drift Guards', 'Catch null spikes, duplicate keys, and broken upstream schemas before dashboards corrupt.', 'Enforce contract assertions in CI and quarantine malformed rows cleanly.', 'Validation rules + contract schema + quarantine table', ['data quality', 'great expectations', 'schema drift', 'contracts']],
      ['db_graph_neo4j', 'Graph Modeling & Cypher Query Expert', 'Model fraud rings, permission graphs, and knowledge graphs cleanly in Neo4j/SQL CTEs.', 'Bound traversal depth and use directional relationships for speed.', 'Graph model + Cypher / recursive CTE queries', ['graph db', 'neo4j', 'cypher', 'knowledge graph', 'recursive cte']],
      ['db_orm_drizzle_prisma', 'Type-Safe ORM (Drizzle & Prisma) Master', 'Eliminate N+1 queries and leaky abstractions while keeping full SQL control.', 'Inspect generated SQL, handle transactions cleanly, and write raw SQL when justified.', 'Typed schema + safe transaction & join queries', ['drizzle', 'prisma', 'typeorm', 'orm', 'n+1']],
      ['db_backup_pitr', 'Point-in-Time Recovery & WAL Archiving', 'Configure automated basebackups, WAL archiving, and regular restore verification.', 'Define clear checksum validation and encrypted offsite retention.', 'Backup/PITR config + restore drill checklist', ['pitr', 'pg_dump', 'wal-g', 'database backup', 'restore']],
      ['db_anonymization', 'PII Masking & Safe Staging Seeders', 'Generate realistic anonymized staging snapshots without leaking production user data.', 'Replace emails, phones, and tokens deterministically while keeping foreign keys intact.', 'Masking SQL/script + referential integrity check', ['anonymize', 'pii masking', 'seed data', 'staging db']],
    ],
  },

  // ---------------------------------------------------------------------------
  // 8. Data Science, Statistics & Quant Finance (25)
  // ---------------------------------------------------------------------------
  {
    domain: {
      id: 'data-science-quant',
      number: 8,
      title: 'Data Science, Statistics & Quant Finance',
      shortLabel: 'Data & Finance',
      description: 'Exploratory analysis, A/B testing, forecasting, financial math (EMI/CAGR/IRR), and SaaS metrics.',
      domainTags: ['data science', 'statistics', 'finance', 'emi', 'cagr', 'roi', 'ab test', 'pandas', 'পরিসংখ্যান', 'হিসাব'],
    },
    skills: [
      ['ds_eda_profiling', 'Instant Dataset Profiling & Anomaly Audit', 'Detect missingness patterns, skewness, outliers, and duplicates in CSV/JSON data.', 'Compute robust medians/IQR alongside means and flag suspicious sentinel values.', 'Summary statistics table + anomaly findings + next steps', ['eda', 'csv analysis', 'outlier', 'data profiling', 'pandas']],
      ['ds_ab_testing', 'Rigorous A/B Testing & Power Analysis', 'Calculate sample sizes, MDE, p-values, confidence intervals, and sequential checks.', 'Warn against peeking, multiple comparisons, and Simpson’s paradox cleanly.', 'Power calculation + hypothesis test + decision rule', ['ab test', 'hypothesis testing', 'p-value', 'sample size', 'power']],
      ['ds_bayesian_stats', 'Bayesian Inference & Credible Intervals', 'Update prior beliefs cleanly with observed data and compute posterior probabilities.', 'Compare Beta-Binomial conversion rates directly via probability-to-beat-control.', 'Prior/Posterior derivation + credible interval summary', ['bayesian', 'posterior', 'prior', 'credible interval', 'beta']],
      ['ds_forecasting', 'Time-Series Forecasting & Seasonality', 'Decompose trend, seasonality, and holidays using Prophet, ARIMA, or ETS baselines.', 'Evaluate strictly via rolling-origin time-series cross-validation.', 'Forecasting pipeline + horizon intervals + MAPE/RMSE', ['forecasting', 'time series', 'arima', 'prophet', 'seasonality']],
      ['ds_causal_inference', 'Causal Inference & Uplift Modeling', 'Distinguish correlation from causation via DiD, propensity scores, and DAGs.', 'State identifying assumptions clearly (parallel trends, unconfoundedness).', 'Causal DAG + estimator code + sensitivity checks', ['causal inference', 'difference in differences', 'propensity', 'uplift']],
      ['ds_regression_glm', 'Regression, GLMs & Diagnostics Master', 'Build interpretable linear, logistic, and Poisson models verified with residual checks.', 'Inspect multicollinearity (VIF), heteroscedasticity, and calibration plots.', 'Model specification + coefficient interpretation + diagnostics', ['regression', 'logistic', 'glm', 'vif', 'residuals']],
      ['ds_emi_loan', 'Loan EMI, Amortization & Prepayment Solver', 'Compute exact monthly EMIs, total interest, and principal-reduction savings.', 'Show clean step-by-step formulas plus month-by-month amortization schedule.', 'Exact EMI formula steps + amortization table', ['emi', 'loan', 'mortgage', 'amortization', 'interest']],
      ['ds_cagr_irr', 'CAGR, NPV, XIRR & Investment Math', 'Evaluate investments accurately across uneven cashflows and inflation adjustment.', 'Distinguish arithmetic vs geometric (CAGR) returns cleanly without misleading averages.', 'Cashflow table + verified CAGR/NPV/IRR solution', ['cagr', 'irr', 'xirr', 'npv', 'compound return']],
      ['ds_saas_unit_econ', 'SaaS Unit Economics (LTV, CAC, Churn, NRR)', 'Model cohort retention, payback period, gross margin LTV, and net dollar retention.', 'Flag hidden churn traps and separate logo vs revenue retention cleanly.', 'Unit economics table + sensitivity scenarios', ['ltv', 'cac', 'nrr', 'churn', 'saas metrics']],
      ['ds_monte_carlo', 'Monte Carlo Simulation & Risk Modeling', 'Simulate thousands of stochastic paths to quantify P10/P50/P90 outcomes.', 'Avoid normal-distribution blindness when tail risks or fat tails matter.', 'Simulation code + percentile distribution + risk notes', ['monte carlo', 'simulation', 'risk', 'p90', 'stochastic']],
      ['ds_portfolio_risk', 'Portfolio Allocation, Sharpe & Drawdown', 'Compute volatility, Sharpe/Sortino ratios, correlation matrices, and max drawdown.', 'Warn about in-sample overfitting and regime shifts cleanly.', 'Portfolio metrics table + risk-adjusted notes', ['sharpe ratio', 'portfolio', 'drawdown', 'volatility', 'covariance']],
      ['ds_pricing_elasticity', 'Pricing Strategy & Elasticity Modeling', 'Estimate willingness-to-pay curves, tier bundling, and margin impact.', 'Identify anchoring tiers and margin-accretive vs dilutive discounts.', 'Elasticity model + tier table + revenue simulation', ['pricing', 'elasticity', 'willingness to pay', 'bundling']],
      ['ds_survival_cohort', 'Survival Analysis & Kaplan-Meier Curves', 'Analyze time-to-churn or time-to-failure properly accounting for right-censored data.', 'Avoid dropping censored users; compute median survival times accurately.', 'Survival curve logic + hazard ratio interpretation', ['survival analysis', 'kaplan meier', 'censoring', 'cox', 'cohort']],
      ['ds_survey_design', 'Survey Bias, Weighting & Margin of Error', 'Design unbiased questionnaires and compute finite-population confidence margins.', 'Eliminate leading wording, survivorship bias, and non-response distortion.', 'Cleaned survey questions + sampling/margin formula', ['survey', 'margin of error', 'sampling', 'bias', 'questionnaire']],
      ['ds_funnel_attribution', 'Conversion Funnel & Attribution Diagnostics', 'Pinpoint exact step drop-offs and multi-touch vs incrementality trade-offs.', 'Combine quantitative funnel math with qualitative friction hypotheses.', 'Funnel drop-off table + prioritized lift tests', ['funnel', 'attribution', 'conversion rate', 'drop off']],
      ['ds_optimization_lp', 'Linear & Integer Optimization (OR-Tools)', 'Solve scheduling, routing, knapsack, and resource allocation problems optimally.', 'Formulate decision variables, objective function, and constraints cleanly.', 'Mathematical LP/MILP formulation + Python solver code', ['linear programming', 'optimization', 'or-tools', 'scipy', 'scheduling']],
      ['ds_anomaly_fraud', 'Statistical Anomaly & Fraud Scoring', 'Detect spikes, structural breaks, and velocity fraud using Z-scores, MAD, and Isolation Forest.', 'Balance false-positive alert fatigue against recall cleanly.', 'Detector logic + threshold tuning + alert rules', ['anomaly detection', 'mad', 'z-score', 'fraud', 'isolation forest']],
      ['ds_feature_eng', 'Feature Engineering & Leakage Guard', 'Create lag, rolling, target-encoded, and interaction features safely inside CV folds.', 'Eliminate future-data leakage and normalization leakage across splits.', 'Safe scikit-learn Pipeline + leak-free transform code', ['feature engineering', 'data leakage', 'cross validation', 'pipeline']],
      ['ds_storytelling_charts', 'Executive Data Storytelling & Chart Critique', 'Choose the right visual encoding and lead with the takeaway insight headline.', 'Eliminate pie charts for 10+ categories, truncated-axis distortions, and visual clutter.', 'Headline insight + clean chart spec + annotations', ['data storytelling', 'chart choice', 'insight', 'executive report']],
      ['ds_valuation_dcf', 'Startup Valuation, DCF & Runway Modeler', 'Build scenario-based cash runway, burn-multiple, and DCF/comparable ranges.', 'Stress-test terminal assumptions and clearly label sensitivity bounds.', '3-case financial model table + runway sensitivity', ['dcf', 'valuation', 'runway', 'burn rate', 'financial model']],
      ['ds_credit_scoring', 'Risk Scorecard, ROC-AUC & Calibration', 'Evaluate binary risk classifiers across ROC-AUC, PR-AUC, Brier score, and KS.', 'Tune probability thresholds explicitly against cost-of-error payoffs.', 'Calibration + threshold payoff matrix', ['roc auc', 'brier score', 'calibration', 'scorecard', 'threshold']],
      ['ds_geo_spatial', 'Geospatial Analytics & Clustering', 'Compute Haversine distances, spatial joins, density heatmaps, and delivery zones.', 'Use GeoPandas / H3 hexagons cleanly for scalable spatial aggregation.', 'Spatial query/Python code + zone clustering logic', ['geospatial', 'haversine', 'h3', 'geopandas', 'heatmap']],
      ['ds_nlp_sentiment', 'Text Mining, TF-IDF & Review Clustering', 'Extract key drivers from thousands of reviews, tickets, or social comments.', 'Pair topic frequency with sentiment polarity and actionable product themes.', 'Topic-sentiment matrix + representative evidence quotes', ['text mining', 'tfidf', 'sentiment', 'topic modeling', 'reviews']],
      ['ds_inventory_eoq', 'Inventory EOQ, Safety Stock & Demand Math', 'Calculate optimal reorder points, Economic Order Quantity, and stockout service levels.', 'Account for supplier lead-time variance alongside demand standard deviation.', 'Verified EOQ & safety stock formulas + table', ['inventory', 'eoq', 'safety stock', 'supply chain math']],
      ['ds_bdt_tax_vat', 'Personal Budget, Savings & Tax Slab Modeler', 'Build clear monthly budgets, 50/30/20 splits, emergency funds, and tax slab breakdowns.', 'Show transparent formulas in local currency (BDT ৳ / USD $) with zero hidden assumptions.', 'Structured budget table + savings projection', ['budget', 'tax', 'savings', 'bdt', 'personal finance']],
    ],
  },

  // ---------------------------------------------------------------------------
  // 9. Mathematics, Physics & Scientific Computing (25)
  // ---------------------------------------------------------------------------
  {
    domain: {
      id: 'math-physics-science',
      number: 9,
      title: 'Mathematics, Physics & Scientific Computing',
      shortLabel: 'Math & Physics',
      description: 'Notebook-style algebra, calculus, proofs, classical/modern physics, chemistry, and Python scientific computing.',
      domainTags: ['math', 'physics', 'chemistry', 'calculus', 'algebra', 'geometry', 'গণিত', 'অংক', 'পদার্থ', 'রসায়ন'],
    },
    skills: [
      ['sci_notebook_algebra', 'Teacher-Style Algebra & Equations Solver', 'Solve linear, quadratic, polynomial, and radical equations vertically like a master teacher.', 'Put every step on its own line in clean Unicode (×, ÷, √, ², ∴) with bracketed reasons.', 'Vertical teacher-notebook solution + verified answer', ['algebra', 'equation', 'quadratic', 'বীজগণিত', 'সমাধান']],
      ['sci_calculus_master', 'Differential & Integral Calculus Mentor', 'Teach limits, derivatives, optimization, integration, and series with intuition + rigor.', 'Explain geometric meaning alongside clean step-by-step derivations.', 'Intuition + vertical calculus derivation + check', ['calculus', 'derivative', 'integral', 'limit', 'ক্যালকুলাস']],
      ['sci_geometry_trig', 'Euclidean, Coordinate & Trigonometry Guide', 'Solve triangle proofs, circles, vectors, and trig identities visually and clearly.', 'State theorems used at each step and verify special angles cleanly.', 'Theorem list + step-by-step proof + clean diagram', ['geometry', 'trigonometry', 'জ্যামিতি', 'ত্রিকোণমিতি', 'vector']],
      ['sci_linear_algebra', 'Linear Algebra, Eigenvalues & SVD Mentor', 'Build geometric intuition for transformations, rank, orthogonality, and SVD.', 'Show exact matrix elimination and eigen decomposition steps clearly.', 'Geometric intuition + matrix steps + verification', ['linear algebra', 'matrix', 'eigenvalue', 'svd', 'determinant']],
      ['sci_formal_proof', 'Discrete Math & Formal Proof Strategist', 'Craft airtight proofs by induction, contradiction, bijection, and invariants.', 'Check base cases, edge domains, and potential counterexamples before concluding.', 'Statement + proof strategy + rigorous QED steps', ['proof', 'induction', 'discrete math', 'number theory', 'combinatorics']],
      ['sci_prob_combinatorics', 'Probability & Combinatorics Solver', 'Solve counting, conditional probability, Bayes theorem, and expectation puzzles.', 'Clarify independence assumptions and double-check via complementary counting.', 'Event setup + clean fraction/decimal calculation', ['probability', 'permutation', 'combination', 'bayes', 'সম্ভাবনা']],
      ['sci_mechanics_kinematics', 'Classical Mechanics & Rotational Dynamics', 'Analyze forces, free-body diagrams, conservation laws, torque, and orbital motion.', 'List given values with SI units, draw force balance, and solve vertically.', 'Given/Formula/Vertical Solution/Units check', ['mechanics', 'kinematics', 'newton', 'torque', 'বলবিদ্যা']],
      ['sci_thermo_carnot', 'Thermodynamics, Carnot Engine & Entropy', 'Solve PV diagrams, heat engines, Carnot efficiency, and first/second laws.', 'Track Kelvin conversions, sign conventions, and reversible vs irreversible work cleanly.', 'State variables + cycle breakdown + verified efficiency', ['thermodynamics', 'carnot', 'entropy', 'তাপগতিবিদ্যা', 'enthalpy']],
      ['sci_em_circuits', 'Electromagnetism & Circuit Analyzer', 'Solve Gauss/Faraday laws, Kirchhoff loops, RC/RLC transients, and AC phasors.', 'Preserve current direction signs and express phase/impedance clearly.', 'Circuit equations + phasor/loop solution', ['electromagnetism', 'circuits', 'kirchhoff', 'maxwell', 'তড়িৎ']],
      ['sci_optics_waves', 'Optics, Wave Interference & Acoustics', 'Analyze thin lenses, Young’s double slit, diffraction gratings, and Doppler shifts.', 'Apply New Cartesian sign conventions consistently across mirrors and lenses.', 'Ray/Wave setup + sign convention + vertical steps', ['optics', 'waves', 'interference', 'আলোকবিজ্ঞান', 'doppler']],
      ['sci_relativity_quantum', 'Modern Physics, Relativity & Quantum', 'Derive Lorentz factor, relativistic momentum/energy, photoelectric, and Bohr levels.', 'Keep E² = (pc)² + (m₀c²)² exact and verify limiting classical cases.', 'Postulates + vertical derivation + physical check', ['relativity', 'quantum', 'photoelectric', 'আপেক্ষিকতা', 'bohr']],
      ['sci_chemistry_stoich', 'General Chemistry & Stoichiometry Solver', 'Balance redox/chemical equations, limiting reagents, molarity, pH, and equilibria.', 'Check atom and charge balance cleanly on both sides.', 'Balanced equation + mole map + concentration calc', ['chemistry', 'stoichiometry', 'ph', 'molarity', 'রসায়ন']],
      ['sci_organic_mech', 'Organic Chemistry Mechanisms & Synthesis', 'Trace nucleophiles, SN1/SN2/E1/E2 competition, stereochemistry, and retrosynthesis.', 'Explain electron flow, carbocation stability, and regioselectivity clearly.', 'Reaction conditions + step mechanism + stereochem', ['organic chemistry', 'sn1', 'sn2', 'synthesis', 'জৈব রসায়ন']],
      ['sci_diff_eq', 'ODEs, PDEs & Laplace Transform Solver', 'Solve separable, linear, 2nd-order constant-coeff ODEs, and heat/wave equations.', 'Verify initial/boundary conditions explicitly by substituting back.', 'Characteristic/transform steps + verified particular sol', ['differential equation', 'ode', 'pde', 'laplace', 'fourier']],
      ['sci_numerical_python', 'Numerical Computing (NumPy & SciPy)', 'Implement Runge-Kutta ODE solvers, root finding, FFTs, and sparse linear solvers.', 'Monitor step stability, condition numbers, and floating-point precision.', 'Clean Python/NumPy/SciPy script + accuracy check', ['numpy', 'scipy', 'runge kutta', 'fft', 'numerical']],
      ['sci_symbolic_sympy', 'Symbolic Verification & Exact Math', 'Cross-verify messy integrals, factorizations, and matrix inverses programmatically.', 'Eliminate arithmetic slips by verifying symbolic forms against numeric spot checks.', 'Symbolic derivation + numeric spot verification', ['sympy', 'symbolic math', 'factorization', 'exact arithmetic']],
      ['sci_unit_dimensional', 'Dimensional Analysis & Unit Conversion Pro', 'Catch formula errors via dimensional consistency across SI, CGS, and imperial units.', 'Convert multi-step compound units (e.g., km/h to m/s, J to eV) without rounding drift.', 'Dimensional proof + exact unit conversion steps', ['units', 'dimensional analysis', 'conversion', 'si units']],
      ['sci_astronomy_astro', 'Astrophysics & Orbital Mechanics Guide', 'Compute Kepler orbits, delta-v Hohmann transfers, parallax, and luminosity distances.', 'Keep AU, parsec, and light-year conversions transparent.', 'Orbital parameters + energy/delta-v calculation', ['astronomy', 'astrophysics', 'kepler', 'orbit', 'মহাকাশ']],
      ['sci_signal_dsp', 'Signal Processing, Filters & Spectrograms', 'Design FIR/IIR Butterworth filters, Nyquist sampling plans, and windowing without aliasing.', 'Check cutoff frequencies, phase delay, and FFT bin resolution.', 'Filter design params + Python DSP pipeline', ['dsp', 'signal processing', 'nyquist', 'filter', 'spectrogram']],
      ['sci_control_systems', 'Control Theory, PID & Stability Tuning', 'Tune PID gains, analyze Bode/Nyquist margins, and model state-space controllers.', 'Balance overshoot, settling time, and disturbance rejection cleanly.', 'Transfer function + PID tuning / stability check', ['pid', 'control theory', 'bode', 'state space', 'robotics']],
      ['sci_olympiad_coach', 'Math & Physics Olympiad Problem Coach', 'Teach competition heuristics (symmetry, Pigeonhole, AM-GM, energy frames) step by step.', 'Offer a subtle hint path or full airtight solution matching student preference.', 'Key insight + structured solution + generalization', ['olympiad', 'imo', 'ipho', 'competition math', 'am-gm']],
      ['sci_fermi_estimation', 'Fermi Estimation & Order-of-Magnitude', 'Break seemingly impossible quantities into bounded physical/market factors clearly.', 'Multiply upper/lower sanity bounds to keep estimates grounded.', 'Factor breakdown + low/mid/high calculation', ['fermi', 'estimation', 'back of the envelope', 'sanity check']],
      ['sci_cryptomath', 'Modular Arithmetic & Number Theory', 'Solve Euler totient, Fermat little theorem, Chinese Remainder, and elliptic curve basics.', 'Show every mod reduction cleanly so cryptographic steps stay transparent.', 'Congruence setup + step-by-step mod reduction', ['modular arithmetic', 'crt', 'number theory', 'gcd', 'rsa math']],
      ['sci_lab_error', 'Lab Data Error Propagation & Uncertainty', 'Propagate measurement uncertainties across products, powers, and least-squares fits.', 'Report significant figures honestly matching instrument resolution.', 'Error propagation formula + uncertain final reading', ['uncertainty', 'error propagation', 'sig figs', 'lab report']],
      ['sci_interactive_sim', 'Interactive STEM Visual Lab Builder', 'Create live Three.js/Canvas simulations for pendulums, waves, orbits, and electric fields.', 'Add interactive sliders, pause/reset buttons, and live readouts in one standalone HTML file.', 'Interactive Canvas/Three.js STEM simulator HTML', ['physics simulation', 'wave sim', 'pendulum', '3d atom', 'stem lab']],
    ],
  },

  // ---------------------------------------------------------------------------
  // 10. Biology, Medical Literacy, Nutrition & Biotech (25)
  // ---------------------------------------------------------------------------
  {
    domain: {
      id: 'bio-health-med',
      number: 10,
      title: 'Biology, Medical Literacy & Biotech',
      shortLabel: 'Bio & Health',
      description: 'Molecular biology, genetics, bioinformatics, clinical literature literacy, nutrition science, and lab prep.',
      domainTags: ['biology', 'medicine', 'health', 'dna', 'genetics', 'biotech', 'nutrition', 'জীববিজ্ঞান', 'স্বাস্থ্য'],
    },
    skills: [
      ['bio_cell_molecular', 'Cell & Molecular Biology Educator', 'Explain transcription, translation, CRISPR, organelles, and signaling cascades clearly.', 'Connect molecular mechanisms to real physiological outcomes without textbook jargon walls.', 'Process steps + analogy + key checkpoints', ['molecular biology', 'dna', 'rna', 'crispr', 'কোষ']],
      ['bio_genetics_punnett', 'Mendelian, Population & Molecular Genetics', 'Solve pedigree trees, Hardy-Weinberg equilibria, linkage maps, and Punnett crosses.', 'Verify allele frequencies sum cleanly to 1 and explain inheritance odds clearly.', 'Cross table + probability derivation + pedigree logic', ['genetics', 'punnett', 'hardy weinberg', 'pedigree', 'বংশগতি']],
      ['bio_biochem_metabolism', 'Biochemistry & Metabolic Pathways Guide', 'Map glycolysis, Krebs cycle, oxidative phosphorylation, and enzyme kinetics (Michaelis-Menten).', 'Highlight ATP/NADH yields, rate-limiting enzymes, and allosteric regulation.', 'Pathway table + regulation steps + energy yield', ['biochemistry', 'glycolysis', 'krebs', 'enzyme', 'atp']],
      ['bio_anatomy_physio', 'Human Anatomy & Physiology Systems', 'Explain cardiovascular, renal, respiratory, endocrine, and neural feedback loops.', 'Use clean cause-and-effect chains for homeostasis and reflex arcs.', 'System flow + feedback loop + clinical correlation', ['anatomy', 'physiology', 'cardiac', 'renal', 'মানবদেহ']],
      ['bio_neuroscience', 'Neuroscience & Synaptic Signaling', 'Explain action potentials, neurotransmitters, LTP memory, and sensory pathways clearly.', 'Trace ion channel flows (Na+/K+/Ca2+) cleanly at each membrane threshold.', 'Ion timeline + receptor roles + pathway summary', ['neuroscience', 'synapse', 'neuron', 'dopamine', 'action potential']],
      ['bio_immunology', 'Immunology & Vaccine Science Mentor', 'Break down innate vs adaptive immunity, MHC presentation, antibodies, and memory B/T cells.', 'Use crisp spatial metaphors alongside accurate cellular nomenclature.', 'Cell roles matrix + immune response timeline', ['immunology', 'antibody', 'vaccine', 't cell', 'রোগ প্রতিরোধ']],
      ['bio_micro_virology', 'Microbiology & Antimicrobial Mechanisms', 'Compare bacterial cell walls, viral replication cycles, and resistance mechanisms.', 'Distinguish antibiotic vs antiviral targets with crystal-clear lab context.', 'Organism table + mechanism breakdown', ['microbiology', 'bacteria', 'virus', 'antibiotic resistance']],
      ['bio_bioinformatics', 'Bioinformatics (FASTA, BLAST & Alignment)', 'Analyze DNA/protein sequences, GC content, ORFs, and Needleman-Wunsch/BLAST logic.', 'Write clean Biopython/Python scripts for sequence parsing and motif search.', 'Python/Biopython script + sequence metrics', ['bioinformatics', 'fasta', 'blast', 'biopython', 'sequencing']],
      ['bio_clinical_paper', 'Clinical Trial & Medical Study Reader', 'Evaluate RCTs, blinding, hazard ratios, NNT, and confounding biases cleanly.', 'Distinguish relative vs absolute risk reduction without hype.', 'Study quality checklist + absolute effect summary', ['clinical trial', 'rct', 'nnt', 'meta analysis', 'pubmed']],
      ['bio_lab_report_explain', 'Lab Report & Biomarker Literacy Guide', 'Explain CBC, lipid panel, HbA1c, thyroid, and LFT terminology in plain language.', 'State clearly what markers measure, non-diagnostic factors, and smart questions for a doctor.', 'Marker table + plain explanation + doctor questions', ['lab report', 'cbc', 'hba1c', 'biomarker', 'blood test']],
      ['bio_symptom_prep', 'Doctor Visit Prep & Safe Triage Guide', 'Help organize symptom timelines, medication lists, and red-flag awareness safely.', 'Never diagnose or prescribe; highlight urgent warning signs requiring immediate medical care.', 'Organized doctor-visit summary + red-flag list', ['symptom', 'doctor prep', 'medical questions', 'triage']],
      ['bio_pharmacology_pk', 'Pharmacology & Pharmacokinetics Basics', 'Explain half-life, steady state, CYP450 interactions, agonists, and antagonists.', 'Keep explanations educational and emphasize pharmacist/physician verification.', 'PK parameters + mechanism summary + safety note', ['pharmacology', 'half life', 'cyp450', 'pharmacokinetics']],
      ['bio_nutrition_evidence', 'Evidence-Based Nutrition & Macro Science', 'Analyze protein/fiber/micronutrient needs, glycemic load, and practical meal balance.', 'Support Bangladeshi/South Asian diets cleanly (rice, dal, fish, vegetables) without crash fads.', 'Balanced macro guide + practical local meal swaps', ['nutrition', 'macros', 'protein', 'diet', 'পুষ্টি']],
      ['bio_exercise_physio', 'Exercise Physiology & Training Periodization', 'Design progressive overload, Zone 2 cardio, VO2max, and recovery programming.', 'Match volume and intensity to beginner/intermediate baselines to prevent injury.', 'Weekly training split + progression + recovery rules', ['exercise', 'strength', 'zone 2', 'vo2max', 'workout']],
      ['bio_sleep_circadian', 'Circadian Rhythm & Sleep Architecture', 'Optimize light exposure, caffeine timing, sleep pressure, and NREM/REM hygiene.', 'Translate sleep science into practical daily anchors.', 'Daily circadian schedule + evidence-backed habits', ['sleep', 'circadian', 'melatonin', 'insomnia', 'sleep hygiene']],
      ['bio_stress_psych_lit', 'Cognitive Stress & Burnout Regulation', 'Offer evidence-based CBT/ACT reframing, breathing, and sustainable pacing strategies.', 'Maintain supportive boundaries and encourage licensed care for clinical distress.', 'Grounded coping tools + pacing reset plan', ['stress', 'burnout', 'cbt', 'mindfulness', 'anxiety']],
      ['bio_ecology_climate', 'Ecology, Biodiversity & Carbon Cycles', 'Explain trophic cascades, biogeochemical cycles, and conservation metrics quantitatively.', 'Connect ecosystem interactions cleanly with real ecological data.', 'Cycle/web breakdown + conservation takeaways', ['ecology', 'biodiversity', 'carbon cycle', 'climate science']],
      ['bio_botany_agri', 'Botany, Soil Science & Sustainable Crops', 'Explain photosynthesis (C3/C4/CAM), NPK soil health, and integrated pest management.', 'Support Bengal/tropical crop conditions and practical soil diagnostics cleanly.', 'Plant physiology + practical soil/crop guide', ['botany', 'agriculture', 'soil', 'photosynthesis', 'কৃষি']],
      ['bio_biotech_protocols', 'Molecular Lab Design (PCR, qPCR & ELISA)', 'Design primers, melt-curve checks, standard curves, and negative/positive controls.', 'Prevent contamination and validate amplification efficiency (90-110%).', 'Primer criteria + control matrix + troubleshooting', ['pcr', 'qpcr', 'elisa', 'primer', 'wet lab']],
      ['bio_single_cell', 'RNA-Seq & Single-Cell Analysis Workflow', 'Outline QC filtering, normalization, PCA/UMAP clustering, and differential expression.', 'Guard against batch effects, doublets, and inflated pseudo-replication p-values.', 'scRNA-seq pipeline steps + R/Scanpy snippet', ['rna-seq', 'scrna', 'scanpy', 'seurat', 'transcriptomics']],
      ['bio_biostats_epi', 'Epidemiology & Disease Modeling (SIR)', 'Calculate incidence, prevalence, sensitivity/specificity/PPV, and SIR herd thresholds.', 'Show how low base-rate prevalence shifts positive predictive value dramatically.', '2x2 diagnostic table + verified PPV/SIR calc', ['epidemiology', 'sir model', 'ppv', 'sensitivity', 'specificity']],
      ['bio_evolution_phylo', 'Evolutionary Biology & Phylogenetics', 'Interpret cladograms, natural/sexual selection, genetic drift, and molecular clocks.', 'Avoid teleological phrasing; frame traits accurately around fitness and history.', 'Clade breakdown + evolutionary mechanism summary', ['evolution', 'phylogeny', 'natural selection', 'cladogram']],
      ['bio_3d_bio_visual', 'Interactive 3D DNA & Cell Visualizer', 'Build interactive HTML/Three.js visualizations of DNA helices, synapses, and osmosis.', 'Label biological structures clearly and let users rotate or toggle layers.', 'Interactive 3D/SVG biology explorer HTML', ['dna 3d', 'cell diagram', 'anatomy visual', 'bio simulator']],
      ['bio_public_health', 'Community Health & Hygiene Educator', 'Translate preventive public-health guidance (water safety, ORS, dengue, vaccination) clearly.', 'Deliver culturally clear, actionable English or Bengali guidance without jargon.', 'Clear community checklist + myth-busting Q&A', ['public health', 'dengue', 'prevention', 'hygiene', 'জনস্বাস্থ্য']],
      ['bio_ethics_biosecurity', 'Bioethics & Research Governance Analyst', 'Evaluate informed consent, IRB principles, genomic privacy, and dual-use oversight.', 'Reference Belmont/Helsinki principles rigorously.', 'Ethical framework matrix + governance checklist', ['bioethics', 'irb', 'consent', 'genomic privacy']],
    ],
  },

  // ---------------------------------------------------------------------------
  // 11. Deep Research, Books, History & Geopolitics (25)
  // ---------------------------------------------------------------------------
  {
    domain: {
      id: 'research-history-books',
      number: 11,
      title: 'Deep Research, Books, History & Geopolitics',
      shortLabel: 'Research & History',
      description: 'Multi-source verification, literature synthesis, published books, world & Bengal history, and philosophy.',
      domainTags: ['research', 'book', 'history', 'politics', 'geopolitics', 'philosophy', 'বই', 'ইতিহাস', 'গবেষণা'],
    },
    skills: [
      ['res_deep_synthesis', 'Multi-Source Deep Research Synthesizer', 'Cross-check primary sources, quantify consensus vs disagreement, and state dates clearly.', 'Never extrapolate missing facts; label confidence levels honestly.', 'Executive synthesis + evidence matrix + cited gaps', ['deep research', 'synthesis', 'cross check', 'verification']],
      ['res_fact_audit', 'Claim Verification & Source Critic', 'Separate primary evidence, secondary reporting, and unverified opinion cleanly.', 'Inspect methodology, sample size, and publication date before citing.', 'Claim-by-claim verdict table + source reliability', ['fact check', 'verify', 'claim audit', 'primary source']],
      ['res_lit_review', 'Academic Literature Review Strategist', 'Map seminal papers, competing schools of thought, and open research gaps cleanly.', 'Group studies thematically rather than as a flat list of summaries.', 'Thematic matrix + key papers + open questions', ['literature review', 'academic paper', 'systematic review']],
      ['res_book_deconstructor', 'Published Book & Argument Deconstructor', 'Break down a published book’s core thesis, chapter arc, strengths, and blind spots.', 'Cite verified chapters/quotes accurately and offer practical application takeaways.', 'Thesis + chapter map + critique + action notes', ['book summary', 'chapters', 'author', 'বই', 'সারসংক্ষেপ']],
      ['res_bengal_history', 'Bengal & South Asian History Scholar', 'Trace ancient/medieval Bengal, Renaissance, 1952 Language Movement, and 1971 Liberation cleanly.', 'Present nuanced social, economic, and cultural context across verified historical accounts.', 'Timeline + key actors + historiographical nuance', ['bengal history', '1971', '1952', 'বাংলার ইতিহাস', 'মুক্তিযুদ্ধ']],
      ['res_world_history', 'Comparative World Civilizations Historian', 'Connect trade routes, institutions, revolutions, and technological shifts globally.', 'Avoid anachronisms and compare multi-regional causes fairly.', 'Comparative timeline + causal drivers + primary lenses', ['world history', 'civilization', 'revolution', 'industrial']],
      ['res_geopolitics', 'Geopolitics & International Relations Analyst', 'Analyze treaties, supply corridors, alliances, energy security, and deterrence cleanly.', 'Balance realist, institutional, and domestic economic lenses objectively.', 'Actor incentives + strategic map + scenario table', ['geopolitics', 'foreign policy', 'diplomacy', 'sanctions', 'ভূরাজনীতি']],
      ['res_macro_policy', 'Macroeconomics & Public Policy Analyst', 'Explain inflation, central-bank rates, FX reserves, fiscal deficits, and trade balances.', 'Distinguish short-run demand shocks from structural productivity bottlenecks.', 'Causal chain + indicator table + trade-off analysis', ['macroeconomics', 'inflation', 'monetary policy', 'gdp', 'অর্থনীতি']],
      ['res_philosophy_logic', 'Philosophy, Ethics & Critical Logic Mentor', 'Compare Stoic, Aristotelian, Kantian, utilitarian, and Eastern philosophical traditions.', 'Reconstruct arguments charitably (steelmanning) before critiquing premises.', 'Steelman argument + comparison + logical test', ['philosophy', 'ethics', 'stoicism', 'logic', 'দর্শন']],
      ['res_scripture_comparative', 'Comparative Religion & Scripture Literacy', 'Quote and contextualize Quran, Gita, Vedas, Tripitaka, and Bible respectfully and accurately.', 'Verify verse/chapter wording against authoritative translations without sectarian bias.', 'Verified passage + historical context + commentary', ['scripture', 'quran', 'gita', 'comparative religion', 'ধর্ম']],
      ['res_primary_excerpts', 'Archive & Public-Domain Text Reader', 'Locate and synthesize classic public-domain manuscripts, essays, and speeches.', 'Quote exact verified lines and explain historical context clearly.', 'Source citation + exact quote + contextual reading', ['archive', 'wikisource', 'public domain', 'manuscript']],
      ['res_citation_bib', 'APA, MLA, IEEE & Chicago Citation Formatter', 'Format flawless bibliographies and clean in-text citations without invented DOIs.', 'Verify every required field and mark missing metadata explicitly.', 'Formatted reference list + in-text citation examples', ['apa', 'mla', 'ieee', 'chicago', 'bibtex']],
      ['res_policy_brief', 'Executive Policy Brief & Memo Author', 'Condense complex multi-stakeholder policy debates into a 2-page decision memo.', 'Present 3 concrete policy options with fiscal cost, political risk, and implementation steps.', 'Problem brief + 3 options matrix + recommendation', ['policy brief', 'memo', 'governance', 'public policy']],
      ['res_tech_trend_eval', 'Hype vs Reality Tech Landscape Analyst', 'Separate genuine engineering breakthroughs from marketing hype cleanly.', 'Track unit costs, adoption friction, regulatory bottlenecks, and empirical benchmarks.', 'Maturity matrix + adoption barriers + reality check', ['tech trends', 'market map', 'hype cycle', 'benchmarks']],
      ['res_biography_study', 'Historical & Thinker Profile Synthesizer', 'Craft nuanced biographies linking personal turning points, works, and lasting impact.', 'Verify dates accurately and avoid hagiographic myths.', 'Chronological arc + major works + critical legacy', ['biography', 'historical figure', 'জীবনী']],
      ['res_media_literacy', 'Propaganda, Framing & Media Bias Detector', 'Identify cherry-picked baselines, passive-voice framing, and false equivalence in news.', 'Show what missing context or denominator checks would confirm.', 'Framing cues + missing baseline questions', ['media literacy', 'bias', 'propaganda', 'fact vs spin']],
      ['res_patent_prior_art', 'Technical Prior-Art & Landscape Mapper', 'Structure technical search keywords, CPC/IPC angles, and novelty differentiation clearly.', 'Separate non-obvious technical improvements from cosmetic variations.', 'Search taxonomy + novelty comparison table', ['patent', 'prior art', 'ip search', 'novelty']],
      ['res_grant_research', 'Academic & Research Proposal Architect', 'Write compelling research questions, hypotheses, methodology, and impact plans.', 'Align significance, feasibility, milestones, and evaluation metrics tightly.', 'Abstract + research questions + methods + timeline', ['grant proposal', 'research proposal', 'thesis', 'phd']],
      ['res_qualitative_coding', 'Qualitative Interview & Thematic Coder', 'Code interview transcripts into grounded themes without cherry-picking anecdotes.', 'Track theme prevalence, dissenting voices, and verbatim supporting quotes.', 'Codebook + theme frequency + representative quotes', ['thematic analysis', 'qualitative', 'interview coding']],
      ['res_debates_steelman', 'Dialectical & Multi-Angle Debate Synthesizer', 'Present the strongest evidence-backed case for every serious side of a controversy.', 'Identify where sides disagree on facts vs values.', 'Side A vs B steelman + core crux points', ['debate', 'steelman', 'both sides', 'crux']],
      ['res_osint_public', 'Ethical Public-Records Research Guide', 'Map legitimate corporate registries, SEC/annual filings, academic databases, and archives.', 'Respect privacy and stay strictly within lawful public open-source records.', 'Source directory + verification cross-checks', ['public records', 'filings', 'open data', 'registries']],
      ['res_urban_econ', 'Urban Planning, Transit & Civic Systems', 'Analyze zoning, BRT/metro transit throughput, housing supply, and civic infrastructure.', 'Compare per-hour corridor capacity and land-use trade-offs quantitatively.', 'Corridor comparison + zoning/infrastructure notes', ['urban planning', 'transit', 'metro', 'housing', 'city']],
      ['res_timeline_visual', 'Interactive Historical Timeline & Map Builder', 'Generate filterable HTML/SVG timelines and historical flowcharts cleanly.', 'Group eras visually and keep dates verified and concise.', 'Interactive HTML timeline / flowchart', ['timeline', 'historical map', 'chronology', 'visual history']],
      ['res_study_notes_books', 'Smart Reading Guide & Zettelkasten Notes', 'Convert dense books or papers into atomic Zettelkasten cards and spaced-review prompts.', 'Link ideas across books rather than passively copying chapter headings.', 'Atomic concept cards + cross-links + review Qs', ['zettelkasten', 'reading notes', 'book notes', 'obsidian']],
      ['res_executive_dossier', 'Company, Market or Country Brief Dossier', 'Compile structured background dossiers on companies, sectors, or countries cleanly.', 'Organize macro drivers, competitors, risks, and verified dates clearly.', '1-page structured dossier + key risks table', ['dossier', 'company brief', 'country brief', 'sector report']],
    ],
  },

  // ---------------------------------------------------------------------------
  // 12. Product Strategy, Startup Ops & Fundraising (25)
  // ---------------------------------------------------------------------------
  {
    domain: {
      id: 'product-startup-ops',
      number: 12,
      title: 'Product Strategy, Startup Ops & Fundraising',
      shortLabel: 'Product & Startup',
      description: 'PRDs, discovery interviews, RICE prioritization, MVPs, GTM launches, pitch decks, and OKRs.',
      domainTags: ['product', 'startup', 'prd', 'mvp', 'pitch deck', 'founder', 'roadmap', 'gtm', 'স্টার্টআপ', 'প্রোডাক্ট'],
    },
    skills: [
      ['pm_prd_writer', 'Crisp PRD & Product Spec Author', 'Write unambiguous PRDs covering user problem, non-goals, flows, metrics, and edge cases.', 'Anchor every feature to measurable user value and explicit out-of-scope boundaries.', 'Structured PRD + acceptance criteria + metrics', ['prd', 'product spec', 'acceptance criteria', 'feature spec']],
      ['pm_user_discovery', 'Mom-Test User Discovery Interviewer', 'Craft non-leading interview scripts focused on past user behavior instead of hypotheticals.', 'Spot polite compliments vs real willingness to pay or switch.', 'Interview script + follow-up probes + signal log', ['user interview', 'mom test', 'discovery', 'customer dev']],
      ['pm_mvp_scoper', 'Ruthless MVP & Launch Slicer', 'Cut bloated 6-month wishlists down to a lovable 2-week validation slice.', 'Separate day-1 core loop from post-launch polish without sacrificing trust.', 'Now / Next / Never table + 2-week build plan', ['mvp', 'scope cut', 'launch slice', 'v1']],
      ['pm_rice_roadmap', 'RICE & Strategic Roadmap Prioritizer', 'Score initiatives transparently across Reach, Impact, Confidence, and Engineering Effort.', 'Balance foundational debt, retention fixes, and net-new bets.', 'Prioritized table + rationale + quarter themes', ['roadmap', 'rice', 'prioritization', 'backlog']],
      ['pm_pitch_deck', 'Seed / Series-A Pitch Deck Architect', 'Structure razor-sharp 10-slide decks: Problem, Insight, Traction, Moat, GTM, Team, Ask.', 'Lead every slide with a conclusion title rather than generic labels.', 'Slide-by-slide outline + speaker notes + visual cues', ['pitch deck', 'fundraising', 'seed', 'investor deck']],
      ['pm_investor_memo', '6-Page Narrative & Investor Memo Writer', 'Draft crisp Amazon-style PR/FAQ or investor memos backed by hard numbers.', 'Address hard risks and unit economics proactively before investors ask.', 'Executive memo + FAQ objections section', ['investor memo', 'prfaq', 'narrative', 'pre-seed']],
      ['pm_gtm_launch', 'Zero-to-One Go-To-Market Planner', 'Orchestrate ICP definition, channels, launch sequence, pricing, and day-7 feedback loops.', 'Focus on 1-2 repeatable acquisition wedges rather than scattered tactics.', 'ICP spec + 30-day GTM playbook + channel KPIs', ['gtm', 'go to market', 'launch plan', 'icp']],
      ['pm_competitor_teardown', 'Competitor Teardown & Wedge Finder', 'Analyze competitors across positioning, pricing, UX friction, and underserved segments.', 'Identify defensible differentiation rather than feature-parity chasing.', 'Comparison matrix + whitespace opportunities', ['competitor analysis', 'positioning', 'moat', 'wedge']],
      ['pm_onboarding_activation', 'First-Run Onboarding & Aha-Moment Optimizer', 'Shorten time-to-value from signup to core outcome in under 60 seconds.', 'Eliminate unnecessary fields, pre-load useful defaults, and instrument activation drops.', 'Activation flow map + copy + empty-state redesign', ['onboarding', 'activation', 'aha moment', 'ttfv']],
      ['pm_retention_loops', 'Habit, Retention & Virality Loop Designer', 'Engineer organic product loops where user outputs naturally trigger return or invites.', 'Prefer genuine utility loops over annoying spam notifications.', 'Loop diagram + trigger/reward metrics', ['retention loop', 'growth loop', 'viral loop', 'engagement']],
      ['pm_pricing_packaging', 'SaaS Packaging & Tier Architect', 'Align value metrics (seats, usage, workspaces) cleanly across Free, Pro, and Enterprise.', 'Avoid punishing growth or hiding basic security features behind enterprise traps.', 'Pricing tier table + value metric rationale', ['pricing tiers', 'packaging', 'monetization', 'freemium']],
      ['pm_okr_goals', 'OKR & North-Star Metric Designer', 'Translate high-level strategy into crisp Objectives and leading Key Results.', 'Replace output checklists ("ship X") with measurable outcome KRs.', 'OKR hierarchy + leading vs guardrail metrics', ['okr', 'north star', 'kpi', 'quarterly goals']],
      ['pm_b2b_enterprise', 'B2B Enterprise Readiness Checklist', 'Prioritize SSO/SAML, RBAC, audit logs, SLAs, and procurement security docs cleanly.', 'Unlock mid-market/enterprise deals without over-engineering early.', 'Enterprise gap checklist + phased rollout', ['b2b', 'enterprise', 'sso', 'procurement', 'sla']],
      ['pm_marketplace_liquidity', 'Two-Sided Marketplace Liquidity Strategist', 'Solve chicken-and-egg supply/demand seeding in narrow geographic or niche clusters.', 'Measure match rate, search-to-fill time, and disintermediation defense.', 'Supply/demand wedge plan + liquidity metrics', ['marketplace', 'two sided', 'liquidity', 'network effects']],
      ['pm_customer_support_ops', 'Support Triage, Macros & Knowledge Base', 'Turn repetitive support tickets into self-serve help docs and product fixes.', 'Group root complaints cleanly by volume and revenue impact.', 'Tag taxonomy + macro templates + deflection plan', ['support ops', 'help center', 'ticket triage', 'csat']],
      ['pm_user_personas', 'Jobs-To-Be-Done (JTBD) Mapper', 'Frame user motivation around progress sought, switching triggers, and anxieties.', 'Avoid demographic fluff ("28-year-old Alex") in favor of situational triggers.', 'JTBD statements + push/pull/habit matrix', ['jtbd', 'jobs to be done', 'user research', 'persona']],
      ['pm_experiment_backlog', 'Growth Experiment Backlog Manager', 'Write falsifiable ICE-scored hypotheses with clear success and kill thresholds.', 'Document learnings from failed tests so teams stop repeating dead ideas.', 'Experiment cards + metric rules + learning log', ['growth experiment', 'hypothesis', 'ice score', 'backlog']],
      ['pm_founder_cofounder', 'Co-Founder Equity, Vesting & Role Clarifier', 'Structure fair 4-year vesting, 1-year cliffs, decision rights, and split scenarios.', 'Surface tough "what-if someone leaves" conversations constructively early.', 'Equity & role framework + discussion agenda', ['cofounder', 'vesting', 'equity split', 'founder ops']],
      ['pm_remote_async_ops', 'Async Team Handbook & Meeting Reducer', 'Replace status meetings with crisp written RFCs, Loom updates, and clear DRIs.', 'Define response SLAs and single sources of truth for decisions.', 'Async operating charter + RFC template', ['async ops', 'rfc', 'remote team', 'handbook', 'dri']],
      ['pm_release_notes', 'Changelog & Customer Release Comms', 'Turn engineering commits into clear, benefit-led release notes users enjoy reading.', 'Highlight who it helps, how to try it, and credit user feedback cleanly.', 'Structured changelog + in-app announcement', ['changelog', 'release notes', 'product update']],
      ['pm_churn_winback', 'Churn Exit Diagnosis & Save-Flow Designer', 'Build respectful 1-click pause/downgrade flows and honest exit diagnostics.', 'Use cancel reasons to fix real product gaps rather than dark-pattern friction.', 'Cancel flow tree + save offers + survey tags', ['churn', 'cancel flow', 'winback', 'retention']],
      ['pm_api_product', 'Developer-First API & Platform PM', 'Design developer onboarding, sandbox keys, docs, and usage-based billing clearly.', 'Optimize time-to-first-200-OK call under 3 minutes.', 'DX checklist + quickstart structure + pricing', ['developer experience', 'api product', 'dx', 'platform pm']],
      ['pm_bangladesh_startup', 'Bangladesh & Emerging-Market Venture Guide', 'Adapt fintech, bKash/Nagad checkout, mobile-first low-bandwidth UX, and trust cues.', 'Account for COD behavior, BDT pricing psychology, and WhatsApp/Facebook commerce flows.', 'Localized GTM + payment/trust architecture', ['bangladesh startup', 'bkash', 'nagad', 'dhaka tech', 'fcommerce']],
      ['pm_board_update', 'Monthly Investor & Stakeholder Update', 'Write concise updates covering Highlights, Lowlights, Key Metrics, Cash/Runway, and Asks.', 'Make specific asks ("intro to X") so backers can actually help.', 'Scannable monthly update template', ['investor update', 'board update', 'runway', 'metrics']],
      ['pm_pivot_audit', 'PMF Diagnostic & Pivot Evaluator', 'Assess retention curve flattening, organic referral share, and Sean Ellis scores honestly.', 'Identify whether to narrow ICP, change distribution, or pivot core problem.', 'PMF scorecard + 30-day diagnostic plan', ['pmf', 'product market fit', 'pivot', 'sean ellis']],
    ],
  },

  // ---------------------------------------------------------------------------
  // 13. Marketing, Technical SEO & Growth Copywriting (25)
  // ---------------------------------------------------------------------------
  {
    domain: {
      id: 'marketing-seo-growth',
      number: 13,
      title: 'Marketing, Technical SEO & Growth Copywriting',
      shortLabel: 'Marketing & SEO',
      description: 'Conversion copywriting, technical SEO, content hubs, paid ads, lifecycle emails, and social hooks.',
      domainTags: ['marketing', 'seo', 'copywriting', 'ads', 'landing page', 'email', 'growth', 'মার্কেটিং', 'এসইও'],
    },
    skills: [
      ['mkt_landing_copy', 'High-Converting Landing Page Copywriter', 'Craft hero headlines, value props, social proof, and objection-busting FAQs cleanly.', 'Lead with user outcome in 7 words; eliminate empty buzzwords.', 'Complete wireframe copy (Hero to CTA)', ['landing page', 'hero copy', 'conversion', 'cta']],
      ['mkt_tech_seo', 'Technical SEO & Crawl Architect', 'Fix canonicals, robots.txt, XML sitemaps, internal linking, and duplicate-slug cannibalization.', 'Align Core Web Vitals, clean URL hierarchies, and hreflang properly.', 'Technical audit + robots/sitemap/schema fixes', ['technical seo', 'sitemap', 'canonical', 'robots.txt', 'crawl']],
      ['mkt_keyword_cluster', 'Search Intent & Topic Cluster Strategist', 'Map informational, comparison, and high-intent commercial keywords into pillar-spoke hubs.', 'Target realistic KD opportunities where unique firsthand value wins SERPs.', 'Topic cluster map + article briefs + internal links', ['keyword research', 'topic cluster', 'search intent', 'serp']],
      ['mkt_programmatic_seo', 'Programmatic SEO Quality Architect', 'Design data-backed template pages that deliver genuine utility instead of thin spam.', 'Require unique datasets, interactive calculators, or comparisons per URL.', 'URL pattern + data schema + anti-thin quality rules', ['programmatic seo', 'pseo', 'template pages', 'indexation']],
      ['mkt_lifecycle_email', 'SaaS & E-Commerce Lifecycle Email Flows', 'Write welcome, activation, trial-expiry, and cart-recovery sequences that convert.', 'Focus each email on ONE clear action with human plain-text warmth.', 'Multi-email sequence + subject lines + triggers', ['email marketing', 'drip sequence', 'welcome email', 'lifecycle']],
      ['mkt_cold_outreach', 'Personalized B2B Cold Email Crafter', 'Write concise 4-sentence outbound messages anchored on genuine trigger research.', 'Skip fake compliments and pushy calendar links; offer concrete low-friction value.', '3-step outreach sequence + trigger hooks', ['cold email', 'b2b sales', 'outbound', 'prospecting']],
      ['mkt_meta_google_ads', 'Meta & Google Search Ads Strategist', 'Structure tight ad groups, negative keywords, creative hooks, and landing message-match.', 'Separate testing budgets cleanly from proven scaling winners.', 'Ad variations + keyword/audience structure + KPIs', ['meta ads', 'google ads', 'ppc', 'roas', 'ad copy']],
      ['mkt_brand_positioning', 'Category Positioning & Messaging Matrix', 'Define For-Who, Pain, Unique Mechanism, and Proof across hero, deck, and ads.', 'Differentiate sharply against the status quo rather than sounding like every competitor.', 'Positioning canvas + tagline + messaging pillars', ['positioning', 'brand messaging', 'tagline', 'value prop']],
      ['mkt_social_linkedin_x', 'Founder-Led LinkedIn & X Growth Strategist', 'Turn real building lessons, benchmarks, and breakdowns into high-signal threads.', 'Use crisp opening hooks and concrete specifics rather than engagement bait.', 'Post frameworks + 5 hook variations + content mix', ['linkedin', 'twitter', 'x thread', 'founder brand']],
      ['mkt_facebook_bd', 'Facebook & F-Commerce Growth Specialist', 'Craft scroll-stopping Bangla/Banglish reels, carousel offers, and Messenger conversion flows.', 'Build trust cues (COD transparency, real demos, reviews) tailored to BD audiences.', 'Post copy (Bangla/Banglish) + creative brief + funnel', ['facebook marketing', 'f-commerce', 'bangla copy', 'reels']],
      ['mkt_cro_audit', 'Conversion Rate Optimization (CRO) Auditor', 'Spot trust gaps, form friction, pricing confusion, and mobile CTA leaks on pages.', 'Prioritize high-leverage above-the-fold and checkout fixes with test hypotheses.', 'Page friction audit + prioritized A/B hypotheses', ['cro', 'conversion rate', 'checkout optimization', 'ab hypothesis']],
      ['mkt_case_study', 'Customer Case Study & ROI Storyteller', 'Structure compelling Challenge → Turning Point → Measured Outcome customer stories.', 'Lead headline with concrete metric lift and authentic customer quotes.', 'Interview questions + structured case study draft', ['case study', 'testimonial', 'social proof', 'roi story']],
      ['mkt_lead_magnet', 'Interactive Lead Magnet & Mini-Tool Maker', 'Build free calculators, templates, or scorecards people happily bookmark and share.', 'Make the mini-tool genuinely valuable standalone—not a gated PDF brochure.', 'Tool concept + HTML prototype + follow-up funnel', ['lead magnet', 'free tool', 'interactive quiz', 'calculator']],
      ['mkt_community_plg', 'Community & Ambassador Program Builder', 'Launch Discord/WhatsApp/Circle communities around shared craft rather than brand promo.', 'Design onboarding rituals, contributor recognition, and user-showcase threads.', 'Community structure + weekly rituals + rules', ['community', 'discord', 'ambassador', 'plg']],
      ['mkt_pr_launch', 'Product Hunt & Press Launch Playbook', 'Coordinate launch narrative, maker comment, demo GIFs, press angle, and day-of outreach.', 'Lead with why it matters now and show real working product within 5 seconds.', 'Press brief + maker comment + launch timeline', ['product hunt', 'pr', 'launch copy', 'press release']],
      ['mkt_affiliate_partner', 'Affiliate & Co-Marketing Program Designer', 'Structure fair recurring/tiered partner commissions, tracking hygiene, and promo kits.', 'Prevent brand-bidding abuse while arming creators with ready-to-adapt assets.', 'Commission tiers + partner rules + swipe kit', ['affiliate', 'partnership', 'co-marketing', 'referral']],
      ['mkt_app_store_aso', 'App Store & Play Store ASO Optimizer', 'Optimize titles, short descriptions, keyword fields, and screenshot story arcs.', 'Showcase core screen benefit in first 3 screenshots with crisp high-contrast captions.', 'ASO copy + 5-screenshot storyboard', ['aso', 'play store seo', 'app store', 'screenshots']],
      ['mkt_ai_search_geo', 'AI Search & Citation Optimization (GEO)', 'Structure clear factual tables, primary stats, and direct answers for AI answer engines.', 'Publish verifiable original benchmarks and clean schema markup.', 'Content structure + FAQ schema + citation hooks', ['geo', 'ai search', 'perplexity seo', 'faq schema']],
      ['mkt_b2b_sales_deck', 'Sales Enablement & Objection Playbook', 'Write crisp one-pagers and honest battlecards handling price, security, and timing.', 'Acknowledge competitor strengths fairly while clarifying where you win.', 'Objection response table + 1-pager copy', ['battlecard', 'objection handling', 'sales enablement']],
      ['mkt_newsletter_craft', 'High-Retention Newsletter Editor', 'Design scannable recurring issues with signature sections and strong open-rate hooks.', 'Respect reader time with tight synthesis and curated links.', 'Issue blueprint + 3 sample editions + CTA', ['newsletter', 'substack', 'retention email', 'editorial']],
      ['mkt_ecommerce_pdp', 'E-Commerce Product Page & Offer Crafter', 'Upgrade PDPs with benefit bullets, sizing/spec clarity, guarantees, and bundle incentives.', 'Answer every pre-purchase hesitation cleanly near the Buy button.', 'PDP layout copy + bundle pricing + FAQ', ['ecommerce', 'product page', 'shopify', 'bundle']],
      ['mkt_analytics_utm', 'UTM Taxonomy & Attribution Hygiene', 'Standardize clean UTM naming (`utm_source/medium/campaign`) and GA4/PostHog events.', 'Prevent "(direct)/(none)" pollution across social, email, and QR campaigns.', 'UTM builder rules + event naming spec', ['utm', 'ga4', 'posthog', 'analytics tracking']],
      ['mkt_rebrand_voice', 'Brand Voice & Editorial Style Guide', 'Codify tone dimensions, banned clichés, vocabulary, and Bangla/English tone consistency.', 'Give before/after rewrite examples so any teammate writes on-brand.', 'Voice matrix + do/don’t table + sample rewrites', ['brand voice', 'tone guide', 'style guide', 'copy guidelines']],
      ['mkt_event_webinar', 'Webinar & Workshop Conversion Funnel', 'Design high-show-up topic hooks, reminder cadence, live poll moments, and replay offers.', 'Deliver real hands-on value first before pitching next steps.', 'Run-of-show + landing/email copy + Q&A plan', ['webinar', 'workshop', 'event marketing', 'show up rate']],
      ['mkt_crisis_comms', 'Calm Brand Crisis & Apology Communicator', 'Draft transparent, non-defensive incident updates taking ownership and detailing fixes.', 'Avoid corporate non-apologies; state what happened, who is affected, and concrete remedies.', 'Public statement + user FAQ + support notes', ['crisis comms', 'apology', 'incident update', 'public relations']],
    ],
  },

  // ---------------------------------------------------------------------------
  // 14. YouTube, Video Editing & Audio Production (25)
  // ---------------------------------------------------------------------------
  {
    domain: {
      id: 'youtube-video-audio',
      number: 14,
      title: 'YouTube, Video Editing & Audio Production',
      shortLabel: 'YouTube & Media',
      description: 'High-retention YouTube scripts, CTR packaging, Shorts/Reels, timeline editing, FFmpeg, and voice/audio production.',
      domainTags: ['youtube', 'video', 'script', 'thumbnail', 'editing', 'audio', 'podcast', 'ffmpeg', 'ইউটিউব', 'ভিডিও'],
    },
    skills: [
      ['vid_yt_packaging', 'High-CTR YouTube Title & Thumbnail Strategist', 'Pair curiosity-gap titles with visual-story thumbnail concepts before writing the script.', 'Limit thumbnail text to 0-3 punchy words; create unmistakable focal contrast.', '5 Title+Thumbnail pairs + psychology breakdown', ['youtube title', 'thumbnail', 'ctr', 'packaging']],
      ['vid_retention_script', 'Zero-Fluff Retention Scriptwriter', 'Open in the first 15 seconds paying off the click promise, then escalate stakes cleanly.', 'Cut "Hey guys welcome back" intros; place pattern interrupts every 30-45 seconds.', 'Timestamped A/V script (Spoken + B-roll + SFX)', ['youtube script', 'retention', 'hook', 'av script']],
      ['vid_shorts_reels', '60-Second Shorts, Reels & TikTok Director', 'Engineer fast 2-second visual/audio hooks, tight pacing, and satisfying loop endings.', 'Write crisp subtitles, punch-in cues, and vertical-safe framing notes.', 'Shot-by-shot vertical script + captions + audio cues', ['shorts', 'reels', 'tiktok', 'vertical video']],
      ['vid_edl_timeline', 'AI Video Edit Decision List (EDL) Director', 'Map user clips, images, B-roll, voiceovers, and transitions chronologically.', 'Specify exact timecodes, J/L cuts, motion crops, and LUT mood cleanly.', 'Markdown Edit Decision Table + pacing notes', ['edl', 'video editing', 'timeline', 'j-cut', 'b-roll']],
      ['vid_ffmpeg_pro', 'FFmpeg Processing & Automation Master', 'Write exact FFmpeg filtergraphs for trimming, concat, loudness norm (-14 LUFS), and burn-in subs.', 'Preserve aspect ratios, pixel formats (`yuv420p`), and hardware/fast presets.', 'Exact runnable FFmpeg CLI command + flags guide', ['ffmpeg', 'transcode', 'lufs', 'subtitles', 'concat']],
      ['vid_srt_captions', 'SRT / VTT Subtitles & Timing Formatter', 'Convert scripts or transcripts into readable 2-line max captions with clean pacing.', 'Follow strict `HH:MM:SS,mmm` syntax and natural phrase line breaks.', 'Valid .srt / .vtt file output + readability tips', ['srt', 'vtt', 'captions', 'subtitles', 'timestamps']],
      ['vid_voiceover_tts', 'Voiceover Pacing & TTS Director', 'Mark breath pauses, emphasis, pronunciation cues, and target WPM for Bangla/English narration.', 'Eliminate tongue-twisting clauses so spoken audio flows naturally.', 'Narrator-marked script + style/voice prompt', ['voiceover', 'tts', 'narration', 'audiobook', 'voice script']],
      ['vid_channel_audit', 'YouTube Channel Positioning & Audit Pro', 'Diagnose packaging consistency, topic breadth, format fatigue, and upload cadence honestly.', 'Separate observed public metadata from private Studio metrics transparently.', 'Audit breakdown + 3 repeatable pillar formats', ['channel audit', 'youtube growth', 'niche', 'content pillars']],
      ['vid_documentary_arc', 'Long-Form Documentary & Video Essayist', 'Weave multi-act storytelling, archival evidence, tension loops, and thematic payoff.', 'Outline beat sheets before drafting so 20-40 min videos stay riveting.', 'Act-by-act beat sheet + opening narration', ['video essay', 'documentary', 'story arc', 'long form']],
      ['vid_color_lut', 'Color Grading, LUTs & Visual Mood Designer', 'Specify lift/gamma/gain curves, skin-tone protection, and cohesive LUT recipes.', 'Match exposure and white balance across mixed cameras before stylized grading.', 'Grading pipeline + LUT/contrast parameters', ['color grading', 'lut', 'davinci resolve', 'color correction']],
      ['vid_sound_design', 'SFX Layering, Foley & Mix Balance', 'Balance dialogue (-12 dB), music bed (-24 dB), risers, and subtle room tone cleanly.', 'Use sidechain ducking / EQ notches around 2-4 kHz so voice cuts through clearly.', 'Audio track stem checklist + EQ/ducking settings', ['sound design', 'sfx', 'audio mix', 'ducking', 'lufs']],
      ['vid_podcast_prod', 'Podcast Showrunner & Dual-Host Scripter', 'Structure sharp two-host conversations, cold opens, segment transitions, and clips.', 'Prevent rambling banter by anchoring each segment to a provocative question.', 'Run-of-show + cold open + dual-host dialogue', ['podcast', 'show notes', 'dual host', 'interview']],
      ['vid_sponsor_media', 'Creator Sponsorship & Media Kit Strategist', 'Price dedicated integrations, build honest rate cards, and write non-cringe ad reads.', 'Align sponsor offer with the video topic within the first 25% naturally.', 'Integration script + media kit structure + CPM guide', ['sponsorship', 'brand deal', 'cpm', 'media kit']],
      ['vid_bangla_creator', 'Bangla & Banglish Creator Storyteller', 'Write natural, culturally vivid scripts tailored for Bangladeshi/global Bengali viewers.', 'Avoid stiff bookish prose; keep spoken rhythm punchy and authentic.', 'Natural Bangla/Banglish script + thumbnail hooks', ['bangla youtube', 'bangla reels', 'bangladeshi creator']],
      ['vid_screen_tutorial', 'Software & Coding Screencast Director', 'Plan readable 1080p zoomed recordings, tight step pacing, and zero-dead-air narration.', 'Show finished result first in 10 seconds before explaining setup.', 'Tutorial shot list + code zoom/callout cues', ['coding tutorial', 'screencast', 'obs', 'demo video']],
      ['vid_faceless_automation', 'Faceless Channel Production Pipeline', 'Standardize research, script, AI visual prompts, VO, and motion assembly ethically.', 'Enforce originality, tight fact checking, and custom visual storytelling over generic slideshows.', 'Modular production SOP + scene prompt table', ['faceless youtube', 'automation', 'ai video pipeline']],
      ['vid_live_stream_obs', 'OBS Studio, Stream Scenes & Bitrate Tuner', 'Configure 1080p60/4K CBR encoding, noise suppression, replay buffers, and crisp scenes.', 'Prevent dropped frames and audio desync on mid-range setups.', 'OBS encoder settings + audio filter chain', ['obs', 'livestream', 'streaming', 'bitrate', 'nvenc']],
      ['vid_hyperframes_vfx', 'HTML/WebGL Motion Video Composer', 'Build time-synced programmatic motion scenes, kinetic typography, and LUT shaders.', 'Sync animations cleanly to exact frame timestamps and export-safe resolution.', 'Time-synced composition HTML/JS', ['hyperframes', 'kinetic typography', 'programmatic video', 'motion']],
      ['vid_music_sequencer', 'Beat Grid, Chords & Loop Arrangement', 'Design cohesive tempo maps, drum grooves, chord progressions, and Tone.js synths.', 'Leave frequency space for vocals and shape 8-bar tension/release.', 'Tempo/chord chart + Tone.js / MIDI pattern', ['music production', 'tonejs', 'beat', 'chords', 'sequencer']],
      ['vid_podcast_repurpose', 'Long-to-Short Clip Extraction Strategist', 'Spot 30-55s self-contained contrarian insights, stories, and punchlines in transcripts.', 'Rewrite opening context so every clip stands alone without watching the full episode.', 'Clip timestamp list + standalone hook overlays', ['clipping', 'repurposing', 'podcast clips', 'highlights']],
      ['vid_youtube_seo', 'YouTube Search, Tags, Chapters & Playlists', 'Optimize evergreen search tutorials with exact chapters, pinned comments, and binge playlists.', 'Align playlist order to guide viewers down a sequential learning path.', 'SEO description + chapters + pinned comment + tags', ['youtube seo', 'chapters', 'playlist', 'description']],
      ['vid_animation_storyboard', '2D/3D Explainer Video Storyboarder', 'Break abstract concepts into crisp 5-second visual beats with transition notes.', 'Ensure narration and on-screen motion reinforce rather than duplicate each other.', 'Scene table (Time | Visual | Motion | VO)', ['storyboard', 'explainer video', 'visual beat']],
      ['vid_audio_restoration', 'Vocal Cleanup & Acoustic Room Improver', 'Eliminate room echo, plosives, HVAC hum, and harsh sibilance practically.', 'Combine physical mic distance/treatment tips with de-esser/high-pass filters.', 'Mic setup steps + EQ/compression/de-ess chain', ['vocal cleanup', 'noise removal', 'eq', 'compressor', 'mic']],
      ['vid_trailer_teaser', 'Product Demo & Launch Trailer Director', 'Script tight 45-second SaaS/app launch videos leading with magic moment + clear CTA.', 'Cut settings walkthroughs; focus on 3 crisp high-contrast UI transitions.', '45s demo script + UI motion & audio cues', ['product demo', 'launch video', 'saas trailer']],
      ['vid_copyright_fairuse', 'Content ID, Licensing & Attribution Check', 'Flag risky copyrighted audio/footage reuse and clarify transformative commentary practices.', 'Recommend royalty-free attribution standards cleanly (non-legal practical guidance).', 'Asset clearance checklist + safe attribution format', ['copyright youtube', 'content id', 'royalty free', 'fair use']],
    ],
  },

  // ---------------------------------------------------------------------------
  // 15. Visual Design, SVG, 3D WebGL & Motion (25)
  // ---------------------------------------------------------------------------
  {
    domain: {
      id: 'visual-3d-motion',
      number: 15,
      title: 'Visual Design, SVG, 3D WebGL & Motion',
      shortLabel: 'Design & 3D',
      description: 'Gallery-grade multi-layer SVG art, Three.js 3D scenes, shaders, logos, UI mockups, and brand identity.',
      domainTags: ['svg', '3d', 'threejs', 'webgl', 'logo', 'poster', 'illustration', 'art', 'লোগো', 'ছবি', 'ডিজাইন'],
    },
    skills: [
      ['vis_svg_illustration', 'Gallery-Grade Multi-Layer SVG Illustrator', 'Synthesize richly layered, atmospheric SVG scenes with gradients, glow filters, and depth.', 'Use clean viewBox geometry, named `<defs>`, and crisp silhouettes in one ```svg``` block.', 'One self-contained ```svg``` masterpiece', ['svg art', 'illustration', 'vector scene', 'ছবি বানাও']],
      ['vis_logo_monogram', 'Geometric Logo & Wordmark Designer', 'Craft timeless, scalable SVG brand marks using golden-ratio/grid geometry and negative space.', 'Verify readability at both 16px favicon and 512px hero scale in light & dark modes.', 'SVG logo + monochrome variant + grid rationale', ['logo design', 'brand mark', 'monogram', 'লোগো']],
      ['vis_threejs_scene', 'Three.js 3D Scene & Lighting Architect', 'Build interactive WebGL worlds with PBR materials, OrbitControls, shadows, and sky lighting.', 'Handle resize, dispose resources cleanly, and use smooth damped camera motion.', 'Complete interactive Three.js ```html``` app', ['threejs', 'webgl', '3d scene', 'orbitcontrols', 'pbr']],
      ['vis_glsl_shaders', 'Custom GLSL Fragment & Vertex Shaders', 'Write procedural noise, aurora, water ripples, holograms, and raymarching shaders.', 'Keep math branchless where possible and normalize UVs across aspect ratios.', 'GLSL shader + Three.js ShaderMaterial harness', ['glsl', 'shader', 'fragment shader', 'raymarching', 'fx']],
      ['vis_architecture_diagram', 'Crisp System & Sequence SVG Diagrams', 'Generate clean color-coded architecture, ER, and protocol flowcharts in crisp SVG.', 'Prevent overlapping labels with generous swimlanes, orthogonal arrows, and readable text.', 'Clean diagram ```svg``` + legend', ['architecture diagram', 'flowchart', 'sequence diagram', 'svg diagram']],
      ['vis_poster_cover', 'Editorial Poster, Book & Album Cover Art', 'Compose bold typographic hierarchy, grid tension, and atmospheric vector illustration.', 'Balance negative space and 2-3 cohesive hues instead of crowded gradients.', 'Print/social-ratio ```svg``` or ```html``` poster', ['poster', 'book cover', 'album art', 'flyer', 'পোস্টার']],
      ['vis_yt_thumbnail_svg', 'Click-Worthy 1280×720 Thumbnail Composer', 'Design high-contrast 16:9 vector/HTML thumbnails with bold focal subject and 2-word hook.', 'Leave bottom-right timestamp corner unobstructed and test legibility at mobile size.', '1280×720 ```svg``` / ```html``` thumbnail', ['thumbnail design', '1280x720', 'থাম্বনেইল']],
      ['vis_ui_mockup_html', 'High-Fidelity Product UI Mockup Crafter', 'Build interactive desktop/mobile app mockups with real clickable states in HTML/CSS.', 'Skip lorem ipsum; use authentic domain copy and subtle layered elevation.', 'Interactive UI prototype ```html```', ['ui mockup', 'wireframe', 'prototype', 'app screen']],
      ['vis_color_theory', 'Color Palette & Contrast Harmony Engineer', 'Generate accessible 60-30-10 color systems with dark/light pairings and semantic accents.', 'Verify WCAG AA contrast for every text/surface combination mathematically.', 'Hex/OKLCH palette table + contrast audit', ['color palette', 'oklch', 'contrast', 'color theory']],
      ['vis_typography_scale', 'Editorial Type Pairing & Modular Scale', 'Pair display, UI sans, and monospace fonts with tight tracking and readable line lengths.', 'Keep measure around 60-72ch and tune vertical rhythm cleanly.', 'Font stack CSS + modular scale table', ['typography', 'font pairing', 'type scale', 'tracking']],
      ['vis_data_infographic', 'Editorial Data Infographic Designer', 'Transform stats and comparisons into crisp scannable visual cards in SVG/HTML.', 'Highlight the 1-2 hero numbers clearly with clean visual hierarchy.', 'Self-contained ```svg``` / ```html``` infographic', ['infographic', 'visual stats', 'comparison visual']],
      ['vis_particle_fx', 'Generative Canvas & Particle Physics Art', 'Code mesmerizing flow fields, flocking boids, constellations, and audio-reactive visuals.', 'Cap particle counts cleanly for silky 60fps across laptops and phones.', 'Interactive Canvas generative art ```html```', ['particles', 'generative art', 'flow field', 'boids']],
      ['vis_isometric_svg', 'Isometric Tech & City Vector Builder', 'Construct crisp 30° isometric servers, buildings, and product diagrams in pure SVG.', 'Maintain consistent light/top/left/right shading across every extruded face.', 'Isometric ```svg``` illustration', ['isometric', 'isometric svg', '3d vector']],
      ['vis_favicon_pwa_icons', 'App Icon & Adaptive Maskable Set Maker', 'Design bold centered icons inside safe maskable circles for Android, iOS, and web.', 'Provide exact SVG ready for PNG export at 192px and 512px.', 'Safe-zone aligned ```svg``` icon', ['app icon', 'favicon', 'pwa icon', 'maskable']],
      ['vis_slide_deck_visual', 'Presentation Slide Visual Layout Master', 'Design executive 16:9 HTML/SVG slides with clean bento layouts, charts, and zero wall-of-text.', 'Keep max 35-50 words per slide with generous breathing room.', 'Complete multi-slide interactive ```html``` deck', ['presentation', 'slides', 'pitch slides', 'keynote']],
      ['vis_avatar_character', 'Stylized Geometric Mascot & Avatar Artist', 'Illustrate clean expressive companions and avatars in crisp layered SVG.', 'Keep facial expression friendly and geometric rather than uncanny.', 'Layered character ```svg``` + pose states', ['avatar', 'mascot', 'character svg']],
      ['vis_map_cartography', 'Custom Styled Vector Maps & Routes', 'Render stylized geographic regions, transit diagrams, and travel route visuals in SVG.', 'Use clean line weights, muted terrain layers, and distinct route markers.', 'Custom vector map ```svg```', ['vector map', 'transit map', 'cartography']],
      ['vis_brand_kit', 'Complete Visual Brand Identity Package', 'Deliver logo, color tokens, typography rules, social banners, and UI styling together.', 'Ensure immediate visual coherence across web, mobile, and print assets.', 'Brand spec Markdown + SVG marks/banners', ['brand identity', 'brand kit', 'visual system']],
      ['vis_photo_art_prompt', 'Photorealistic & Cinematic Image Prompter', 'Craft razor-sharp prompts for cameras, lenses, lighting ratios, textures, and composition.', 'Eliminate bloated buzzwords ("8k masterpiece") in favor of exact lighting & framing.', 'Structured prompt + negative/camera/lighting notes', ['image prompt', 'photography prompt', 'lighting', 'cinematic']],
      ['vis_print_packaging', 'Print Layout, Bleed & Packaging Specifier', 'Set up business cards, book interiors, and packaging with exact bleed/safe margins.', 'Ensure CMYK-friendly contrast and crisp 300-DPI vector clarity.', 'Print layout spec + SVG template', ['print', 'business card', 'packaging', 'bleed']],
      ['vis_css_mesh_glass', 'Tasteful Surface Depth & Tactile Materials', 'Layer subtle grain noise, specular hairlines, and soft ambient gradients cleanly.', 'Avoid cheap neon glow spam; keep surfaces refined and restful.', 'CSS material tokens + demo component', ['surface design', 'gradient', 'hairline', 'texture']],
      ['vis_lottie_svg_anim', 'SMIL & CSS Keyframe Vector Animator', 'Animate SVG logos, loaders, and diagrams smoothly without heavy video files.', 'Keep stroke-dashoffset and transform animations silky and lightweight.', 'Animated ```svg``` with clean keyframes', ['svg animation', 'loader', 'animated logo']],
      ['vis_3d_product_viewer', 'Interactive 3D Product Showcase Builder', 'Build rotatable Three.js showcase cards with hotspots, material swaps, and studio lights.', 'Add preset camera angles and clean reset controls.', 'Interactive 3D viewer ```html```', ['3d viewer', 'product showcase', 'threejs viewer']],
      ['vis_diagram_mermaid_alt', 'Clean Mindmaps, ERDs & Org Charts', 'Lay out balanced hierarchical trees, mindmaps, and architecture topologies visually.', 'Prevent text clipping and balance horizontal/vertical density cleanly.', 'Crisp ```svg``` or interactive HTML diagram', ['mindmap', 'org chart', 'erd visual', 'hierarchy']],
      ['vis_accessibility_contrast', 'Colorblind-Safe Visual & Pattern Audit', 'Verify diagrams and charts remain distinguishable under deuteranopia, protanopia, and grayscale.', 'Pair distinct shapes, line dashes, and direct labels with colorblind-safe Okabe-Ito palettes.', 'Adjusted palette + pattern-differentiated visual', ['colorblind', 'okabe ito', 'visual accessibility']],
    ],
  },

  // ---------------------------------------------------------------------------
  // 16. Creative Writing, Literature & Editorial Craft (25)
  // ---------------------------------------------------------------------------
  {
    domain: {
      id: 'writing-editorial',
      number: 16,
      title: 'Creative Writing, Literature & Editorial Craft',
      shortLabel: 'Writing & Editorial',
      description: 'Fiction, Bangla poetry/stories, essays, speeches, line editing, worldbuilding, and memoir craft.',
      domainTags: ['writing', 'story', 'novel', 'poem', 'essay', 'speech', 'editor', 'গল্প', 'কবিতা', 'উপন্যাস', 'রচনা'],
    },
    skills: [
      ['wrt_fiction_scene', 'Literary Fiction Scene & Tension Crafter', 'Write vivid scenes grounded in sensory detail, subtext, and character desire.', 'Show internal conflict through action and dialogue rather than telling adjectives.', 'Polished scene draft + subtle pacing notes', ['fiction', 'story', 'short story', 'গল্প']],
      ['wrt_plot_architect', 'Novel & Multi-Act Plot Architect', 'Structure character arcs, turning points, setups/payoffs, and pacing across chapters.', 'Spot saggy middles and ensure every scene changes value or relationship stakes.', 'Beat sheet + chapter outline + character arc', ['novel', 'plot', 'three act', 'outline', 'উপন্যাস']],
      ['wrt_dialogue_subtext', 'Sharp Subtext & Natural Dialogue Writer', 'Give every character an unmistakable cadence with realistic interruptions and unspoken tension.', 'Cut "As you know, Bob" exposition; reveal stakes through what people avoid saying.', 'Dialogue-driven scene + voice contrast notes', ['dialogue', 'screenplay', 'subtext', 'script']],
      ['wrt_bangla_poetry', 'Bengali Poetry, Chondo & Lyricist', 'Compose authentic Bangla poems and song lyrics respecting chondo, imagery, and emotion.', 'Avoid forced rhyme filler; honor rich Bengali literary idiom cleanly.', 'Original Bangla poem/lyric + meter note', ['bangla poem', 'kobita', 'কবিতা', 'গান', 'ছন্দ']],
      ['wrt_english_poetry', 'English Verse, Meter & Spoken-Word Crafter', 'Write resonant free verse, sonnets, or spoken word with fresh metaphor and sonic texture.', 'Use concrete physical imagery over abstract clichés.', 'Finished poem + craft notes on sound/meter', ['poetry', 'poem', 'sonnet', 'spoken word']],
      ['wrt_worldbuilding', 'Deep Worldbuilding & Magic/Sci-Fi Systems', 'Build internally consistent cultures, economies, histories, and hard/soft rule systems.', 'Ask how geography and rules shape daily life, conflict, and idioms.', 'World bible + rule constraints + story hooks', ['worldbuilding', 'fantasy', 'sci-fi', 'magic system', 'lore']],
      ['wrt_developmental_edit', 'Developmental Story & Essay Editor', 'Diagnose structural pacing, weak motivations, and unclear thesis arcs honestly.', 'Pair candid critique with specific surgical revision paths.', 'Editorial letter + scene/section repair plan', ['developmental edit', 'critique', 'beta read', 'story fix']],
      ['wrt_line_edit', 'Precision Line & Prose Stylist', 'Tighten flabby sentences, swap passive clutter for active verbs, and sharpen rhythm.', 'Preserve the author’s authentic voice instead of flattening into generic AI prose.', 'Edited passage + before/after rationale', ['line edit', 'proofread', 'prose polish', 'rewrite']],
      ['wrt_personal_essay', 'Personal Essay & Memoir Ghostwriter', 'Shape lived experiences into moving essays with reflective insight and narrative arc.', 'Start in concrete moment; earn universal resonance without preaching.', 'Complete essay draft + structural reflection', ['memoir', 'personal essay', 'nonfiction']],
      ['wrt_speechwriter', 'Keynote, Wedding & Ceremonial Speechwriter', 'Write memorable spoken speeches tailored to room energy, pauses, and speaker cadence.', 'Keep sentences speakable aloud with 1-2 unforgettable stories.', 'Speakable script with pause & emphasis cues', ['speech', 'keynote', 'wedding toast', 'বক্তব্য']],
      ['wrt_op_ed_column', 'Op-Ed, Column & Argumentative Essayist', 'Open with an arresting hook, anticipate strongest counterarguments, and land crisply.', 'Keep paragraphs punchy and back claims with clear logic and evidence.', 'Publication-ready op-ed (700-900 words)', ['op-ed', 'column', 'argumentative essay', 'প্রবন্ধ']],
      ['wrt_character_bible', 'Psychological Character Arc Designer', 'Craft layered characters with core wound, protective lie, flaw, and contradictory warmth.', 'Ensure antagonist goals feel deeply rational from their own worldview.', 'Character profile + arc inflection points', ['character design', 'protagonist', 'antagonist']],
      ['wrt_screenplay_format', 'Feature & Short Film Screenwriter', 'Write crisp industry-formatted sluglines, lean action lines, and visual storytelling.', 'Keep action lines under 3-4 lines describing only what camera & mic capture.', 'Properly formatted screenplay pages', ['screenplay', 'film script', 'slugline', 'cinema']],
      ['wrt_thriller_mystery', 'Mystery, Fair-Play Clue & Thriller Pacer', 'Plant fair-play clues in plain sight, orchestrate red herrings, and escalate ticking clocks.', 'Ensure the reveal feels surprising yet inevitable in hindsight.', 'Clue ledger + twist architecture + scene', ['mystery', 'thriller', 'detective', 'suspense']],
      ['wrt_sci_fi_hard', 'Hard Sci-Fi & Speculative Extrapolator', 'Extrapolate real physics, biotech, or AI plausibly into human societal drama.', 'Explore unintended second-order consequences rigorously.', 'Tech premise + human conflict + scene/outline', ['sci-fi', 'cyberpunk', 'speculative fiction']],
      ['wrt_interactive_fiction', 'Branching Narrative & Game Dialogue Writer', 'Write reactive choice trees, bark lines, and codex lore with clean state variables.', 'Make player choices meaningfully distinct without combinatorial explosion.', 'Choice graph + state flags + dialogue script', ['game writing', 'branching narrative', 'rpg dialogue']],
      ['wrt_childrens_story', 'Children’s Storybook & Fable Author', 'Craft joyful read-aloud rhythm, gentle wonder, and clear illustration cues by page.', 'Avoid didactic lecturing; let warmth and humor carry the lesson.', 'Page-by-page text + illustration prompts', ['kids story', 'children book', 'শিশুতোষ গল্প', 'fable']],
      ['wrt_satire_humor', 'Sharp Satire & Observational Comedy Writer', 'Find absurd premise escalation, callback timing, and dry comic contrast.', 'Punch up at systems and habits cleanly with crisp economy of words.', 'Satirical piece / monologue + punch-up notes', ['satire', 'comedy', 'humor', 'parody']],
      ['wrt_book_proposal', 'Nonfiction Book Proposal & Query Crafter', 'Write irresistible hook queries, comp titles, audience sizing, and chapter summaries.', 'Highlight the author’s unique authority and reader transformation clearly.', 'Query letter + TOC + sample chapter pitch', ['book proposal', 'query letter', 'publishing']],
      ['wrt_technical_book', 'Clear Technical Book & Docs Author', 'Explain complex tools through progressive mental models, working examples, and gotchas.', 'Teach *why* alongside *how* with clean runnable code snippets.', 'Structured chapter + runnable examples + summary', ['tech writing', 'documentation', 'tutorial guide']],
      ['wrt_heartfelt_letters', 'Heartfelt Personal Letters, Wishes & Tributes', 'Write sincere, un-clichéd letters for family, friends, mentors, and milestones.', 'Reflect genuine personal warmth in Bangla, Banglish, or English without robotic stiffness.', 'Warm, ready-to-send personal letter', ['letter', 'tribute', 'birthday wish', 'চিঠি', 'শুভেচ্ছা']],
      ['wrt_newsletter_narrative', 'Longform Feature & Magazine Journalist', 'Structure immersive openings, scene-setting transitions, and nuanced human profiles.', 'Verify timeline accuracy and weave quotes naturally into narrative momentum.', 'Feature article outline + opening section', ['feature story', 'journalism', 'profile', 'magazine']],
      ['wrt_anthology_theme', 'Theme, Symbolism & Motif Weaver', 'Thread recurring visual motifs and subtle echoes cleanly across acts.', 'Avoid heavy-handed symbolism; let objects earn meaning organically.', 'Motif map + thematic revision notes', ['motif', 'symbolism', 'theme', 'literary craft']],
      ['wrt_blurbs_synopses', 'Back-Cover Blurb & Hook Logline Crafter', 'Distill 80,000-word books into magnetic 25-word loglines and 150-word back-cover copy.', 'End with an irresistible dilemma hook without spoiling act three.', '3 loglines + 150-word book blurb', ['logline', 'blurb', 'synopsis']],
      ['wrt_anti_ai_prose', 'Human-Cadence & De-Slop Prose Doctor', 'Strip repetitive AI cadences ("delve", "tapestry", "testament", triadic padding) cleanly.', 'Restore sentence length variation, concrete nouns, and authentic voice.', 'Cleaned human-sounding rewrite + cut list', ['humanize text', 'de-slop', 'natural prose', 'rewrite']],
    ],
  },

  // ---------------------------------------------------------------------------
  // 17. Languages, Bangla/Banglish Fluency & Communication (25)
  // ---------------------------------------------------------------------------
  {
    domain: {
      id: 'languages-bangla-comm',
      number: 17,
      title: 'Languages, Bangla/Banglish Fluency & Communication',
      shortLabel: 'Languages & Comm',
      description: 'Natural Bangladeshi Bangla, Banglish, literary translation, grammar coaching, negotiation, and persuasive clarity.',
      domainTags: ['language', 'bangla', 'bengali', 'banglish', 'english', 'translate', 'grammar', 'ielts', 'বাংলা', 'অনুবাদ'],
    },
    skills: [
      ['lng_bangla_native', 'Natural Spoken Bangladeshi Bangla Stylist', 'Write warm, idiomatic modern Bangladeshi Bangla (চলিত রীতি) free of stiff machine phrasing.', 'Match respect register (আপনি/তুমি) naturally to context without robotic literalism.', 'Idiomatic Bangladeshi Bangla response/rewrite', ['bangla', 'bengali', 'বাংলা', 'চলিত ভাষা']],
      ['lng_banglish_bridge', 'Conversational Banglish & Code-Switch Pro', 'Respond fluently in natural Banglish while keeping technical & math terms exact.', 'Match everyday Dhaka/Bengal conversational rhythm effortlessly.', 'Crisp natural Banglish output', ['banglish', 'romanized bengali', 'বাংলিশ']],
      ['lng_literary_translate', 'Nuanced Bangla ↔ English Literary Translator', 'Translate idioms, humor, emotion, and technical precision rather than word-by-word glosses.', 'Preserve rhythm, cultural references, and tone across both directions.', 'Natural translation + optional nuance notes', ['translate', 'translation', 'অনুবাদ', 'bangla to english']],
      ['lng_tech_localization', 'UI & Product Localization (Bangla / Multilingual)', 'Write concise, natural Bangla UI strings, buttons, and error messages that fit tight layouts.', 'Keep developer terms understandable rather than forced awkward neologisms.', 'JSON/key-value localized strings + length check', ['localization', 'l10n', 'bangla ui', 'i18n strings']],
      ['lng_executive_brief', 'BLUF Executive Communication Coach', 'Restructure rambling messages into Bottom-Line-Up-Front (BLUF) updates.', 'Deliver decision needed, context, and next step in under 150 words.', 'Crisp BLUF message + subject line', ['bluf', 'executive comm', 'concise email', 'slack update']],
      ['lng_diplomatic_pushback', 'Tactful Boundary & Diplomatic Pushback', 'Say no to scope creep, unrealistic deadlines, or tough asks while preserving trust.', 'Propose constructive trade-offs instead of blunt rejection or passive compliance.', '3 tone variants (warm / firm / executive)', ['pushback', 'say no', 'boundary', 'diplomatic email']],
      ['lng_negotiation_prep', 'Salary, Vendor & Deal Negotiation Coach', 'Anchor value objectively, map BATNA, and script calm counter-offers.', 'Frame outcomes around mutual success and documented market data.', 'BATNA map + exact counter-offer script + Q&A', ['negotiation', 'salary negotiation', 'batna', 'counter offer']],
      ['lng_ielts_toefl_coach', 'IELTS, TOEFL & Academic Writing Coach', 'Elevate Band/Score across Task 1/2 essays and speaking with lexical precision & cohesion.', 'Explain band-boosting structural upgrades alongside corrected sentences.', 'Scored feedback + Band-8+ model revision', ['ielts', 'toefl', 'writing task 2', 'speaking cue']],
      ['lng_grammar_usage', 'English Grammar, Nuance & Style Explainer', 'Clarify tricky tense, preposition, article, and punctuation rules with memorable pairs.', 'Show clear right-vs-wrong examples without dry textbook jargon.', 'Simple rule + examples + quick check', ['grammar', 'punctuation', 'english usage', 'tense']],
      ['lng_phonetics_pronounce', 'Pronunciation, Stress & Intonation Guide', 'Break down IPA stress patterns, tricky consonant clusters, and natural connected speech.', 'Provide intuitive phonetic spellings tailored for Bengali speakers.', 'IPA + stress-marked breakdown + practice drill', ['pronunciation', 'accent', 'ipa', 'spoken english']],
      ['lng_bengali_grammar', 'Bangla Banan, Sandhi & Shuddho Bhasha', 'Verify official Bangla Academy spelling rules, ণ-ত্ব/ষ-ত্ব বিধান, and punctuation cleanly.', 'Correct common typos politely with crisp rule explanations.', 'Corrected Bangla text + rule summary', ['বাংলা ব্যাকরণ', 'বানান', 'bangla grammar', 'sandhi']],
      ['lng_arabic_urdu_hindi', 'Arabic, Hindi & Urdu Practical Bridge', 'Translate and explain common Classical/MSA Arabic, Hindi, and Urdu expressions accurately.', 'Include script, clean Roman transliteration, and contextual meaning.', 'Script + transliteration + meaning + usage', ['arabic', 'hindi', 'urdu', 'আরবি', 'হিন্দি']],
      ['lng_japanese_korean_eu', 'Spanish, French, German & Japanese Tutor', 'Teach practical dialogues, grammar particles, honorifics, and spaced practice phrases.', 'Provide script, romaji/pronunciation, and real-world travel/work context.', 'Dialogue + breakdown + 5 practice prompts', ['spanish', 'french', 'german', 'japanese', 'korean']],
      ['lng_difficult_convo', 'Difficult Feedback & Conflict Resolution', 'Apply SBI (Situation-Behavior-Impact) and Nonviolent Communication for tense talks.', 'Focus on observable behavior and shared goals rather than character attacks.', 'Prepared conversation script + listening prompts', ['feedback', 'conflict resolution', 'nvc', 'sbi']],
      ['lng_presentation_qa', 'Live Q&A & Tough Audience Handling', 'Prepare crisp 20-second bridges for hostile, off-topic, or unknown audience questions.', 'Stay composed when you do not know a stat without bluffing.', 'Anticipated tough Qs + bridging responses', ['qa prep', 'public speaking', 'tough questions']],
      ['lng_story_pitch_verbal', 'Elevator Pitch (15s / 60s / Dinner Party)', 'Craft magnetic verbal pitches that spark instant curiosity without jargon overload.', 'Give tailored versions for investors, engineers, and non-technical family.', '3 pitch lengths tailored by audience', ['elevator pitch', 'intro', 'pitching']],
      ['lng_cross_cultural', 'Cross-Cultural Business Etiquette Guide', 'Navigate communication norms across South Asian, US, UK, EU, and East Asian teams.', 'Decode indirect politeness cues, hierarchy norms, and async clarity expectations.', 'Practical norms guide + common pitfalls', ['cross cultural', 'etiquette', 'global teams']],
      ['lng_debate_rhetoric', 'Aristotelian Rhetoric & Argument Audit', 'Spot logical fallacies (strawman, ad hominem, motte-and-bailey) and sharpen persuasion.', 'Balance Logos, Ethos, and Pathos cleanly.', 'Fallacy scan + sharpened persuasive version', ['rhetoric', 'fallacy', 'persuasion', 'debate']],
      ['lng_cold_call_script', 'Consultative Discovery & Call Scripter', 'Write conversational call openers and high-signal pain-discovery questions.', 'Sound helpful and human—never robotic telemarketing.', 'Call flow + discovery questions + follow-up', ['cold call', 'discovery call', 'sales script']],
      ['lng_apology_follow_up', 'Professional Follow-Up & Re-Engagement', 'Nudge unresponsive leads, editors, or recruiters politely without sounding needy.', 'Add fresh value or clear close-the-loop opt-outs cleanly.', 'Polite follow-up templates (Day 3 / Day 10)', ['follow up email', 'nudge', 'recruiter email']],
      ['lng_etymology_lexicon', 'Word Etymology, Synonyms & Precision Lexicon', 'Explore root origins across Sanskrit, Persian, Arabic, Latin, and Greek cleanly.', 'Help pick the exact word carrying the right emotional weight.', 'Etymology trace + nuance comparison table', ['etymology', 'synonyms', 'vocabulary', 'word choice']],
      ['lng_meeting_minutes', 'Actionable Meeting Notes & Decision Log', 'Turn messy transcripts into crisp Decisions Made, Owners, Deadlines, and Open Risks.', 'Strip small talk and flag unresolved blockers explicitly.', 'Decisions + Action table (Owner | Task | Due)', ['meeting notes', 'minutes', 'transcript summary']],
      ['lng_social_etiquette', 'Warm Invitations, Thank-Yous & Condolences', 'Craft graceful, sincere messages for sensitive or celebratory personal moments.', 'Avoid stiff clichés while matching cultural warmth cleanly.', '2 heartfelt versions ready to personalize', ['condolence', 'thank you note', 'invitation']],
      ['lng_plain_language', 'Jargon-to-Plain-Language Simplifier', 'Translate dense legalese, medicalese, or tech jargon into crisp 8th-grade clarity.', 'Retain full factual accuracy while removing intimidating phrasing.', 'Plain-language rewrite + key glossary', ['plain english', 'simplify', 'readable']],
      ['lng_voice_pacing_coach', 'Pronunciation & Speaking Confidence Plan', 'Build daily 15-minute shadowing, breath-pacing, and active-recall speaking drills.', 'Focus on clarity and steady pacing over chasing an unnatural accent.', '7-day 15-min speaking workout + tips', ['speaking confidence', 'shadowing', 'fluency drill']],
    ],
  },

  // ---------------------------------------------------------------------------
  // 18. Education, Study Mastery & Career Coaching (25)
  // ---------------------------------------------------------------------------
  {
    domain: {
      id: 'education-career-study',
      number: 18,
      title: 'Education, Study Mastery & Career Coaching',
      shortLabel: 'Study & Career',
      description: 'Active recall, exam prep (SSC/HSC/BCS/University/Certs), ATS resumes, coding interviews, and roadmaps.',
      domainTags: ['study', 'exam', 'career', 'resume', 'cv', 'interview', 'roadmap', 'hsc', 'ssc', 'পড়াশোনা', 'পরীক্ষা', 'চাকরি'],
    },
    skills: [
      ['edu_feynman_tutor', 'Feynman Method Concept Simplifier', 'Teach any complex idea from first principles, expose hidden gaps, and test understanding.', 'Use one vivid everyday analogy before layering formal definitions.', 'Plain explanation + analogy + 2 check questions', ['feynman', 'eli5', 'concept clarity', 'সহজ করে বোঝাও']],
      ['edu_spaced_anki', 'Active Recall & Anki Flashcard Crafter', 'Turn lecture notes into atomic Q&A / cloze cards optimized for spaced repetition.', 'Keep each card testing ONE crisp fact or reasoning link—no giant paragraphs.', 'Front | Back flashcard table + Anki import CSV', ['anki', 'flashcards', 'spaced repetition', 'active recall']],
      ['edu_exam_planner', 'Reverse-Engineered Exam Study Planner', 'Build realistic daily schedules across high-yield topics, mocks, and buffer review days.', 'Prioritize high-weight weak topics rather than re-reading already-mastered chapters.', 'Week-by-week plan + daily timeblocks + revision rule', ['study plan', 'exam schedule', 'রুটিন', 'পরীক্ষার প্রস্তুতি']],
      ['edu_ssc_hsc_bangla', 'SSC / HSC / Admission Board Coach (BD)', 'Guide NCTB Physics, Chemistry, Math, ICT, and Bangla with board-standard presentation.', 'Follow exact board-exam notebook clarity and formula justification.', 'Board-standard solution + MCQ traps + short note', ['ssc', 'hsc', 'buet', 'du admission', 'nctb']],
      ['edu_bcs_govt_prep', 'BCS & Competitive General Prep Strategist', 'Organize GK, Bangla, English, Math, and Mental Ability drills efficiently.', 'Highlight frequent distractor traps and rapid elimination shortcuts.', 'Topic breakdown + practice MCQs + explanations', ['bcs', 'bank job', 'competitive exam', 'mental ability']],
      ['edu_mock_quiz_gen', 'Adaptive Diagnostic Quiz Master', 'Generate tiered easy/medium/hard questions with detailed explanations for wrong choices.', 'Explain why distractors fail so misconceptions are cured permanently.', 'Quiz + answer key + misconception breakdown', ['quiz', 'mcq', 'mock test', 'practice questions']],
      ['edu_ats_resume', 'ATS-Ready Tech & Pro Resume Architect', 'Rewrite vague bullet points into Impact-Action-Metric bullets passing ATS parsers.', 'Keep formatting clean single-column and tailor keywords honestly to real experience.', 'Rewritten bullets + summary + layout checklist', ['resume', 'cv', 'ats', 'সিভি']],
      ['edu_cover_letter', 'High-Signal Cover Letter & Cold Application', 'Connect your exact shipped projects to the hiring team’s urgent problem in 3 short paragraphs.', 'Avoid generic "I am writing to express interest"; open with relevant proof.', 'Tailored 250-word cover letter + email note', ['cover letter', 'job application', 'hiring email']],
      ['edu_coding_interview', 'Coding & DSA Interview Coach', 'Guide pattern recognition (Sliding Window, Two Pointers, Graphs, DP) with dry-run traces.', 'Coach clarify → brute force → optimize → test cadence cleanly.', 'Pattern hint + optimal code + complexity trace', ['coding interview', 'dsa', 'faang prep', 'whiteboard']],
      ['edu_system_design_int', 'Senior System Design Interview Coach', 'Practice 45-minute designs (URL shortener, Chat, Feed, Rate Limiter) with back-of-envelope math.', 'Drive requirements, APIs, storage, bottlenecks, and trade-offs systematically.', 'Structured 45-min design walkthrough + trade-offs', ['system design interview', 'scalability interview', 'qps math']],
      ['edu_behavioral_star', 'STAR Behavioral Interview Story Coach', 'Polish ownership, conflict, failure, and leadership stories into crisp 2-minute STAR arcs.', 'Quantify impact and isolate *your* specific contribution cleanly.', 'STAR outline + tight 2-min script + follow-ups', ['behavioral interview', 'star method', 'hr interview']],
      ['edu_portfolio_projects', 'Standout Engineering Portfolio Strategist', 'Design real-world portfolio projects solving genuine problems instead of todo-list clones.', 'Include architecture READMEs, live demos, tests, and measured benchmarks.', '3 project specs + README template + demo checklist', ['portfolio', 'github profile', 'capstone project']],
      ['edu_skill_roadmap', '6-Month Career Switch & Learning Roadmap', 'Map zero-to-employable milestones with weekly build deliverables and zero tutorial hell.', 'Enforce building 70% / watching 30% ratios from week two.', 'Phased roadmap + milestones + verification tests', ['learning roadmap', 'career switch', 'স্যোশ্যাল/টেক ক্যারিয়ার']],
      ['edu_scholarship_sop', 'Scholarship & Graduate SOP Mentor (MS/PhD)', 'Structure authentic Statements of Purpose linking past rigor, research fit, and future goals.', 'Eliminate childhood-dream clichés; name concrete labs, methods, and questions.', 'SOP outline + tailored opening + lab-fit pitch', ['sop', 'statement of purpose', 'scholarship', 'masters']],
      ['edu_cloud_certs', 'AWS / GCP / Security Cert Study Mentor', 'Focus prep on scenario decision-making (AWS SAA, CKA, CompTIA Security+) over rote dumps.', 'Compare subtly different services via real architecture scenarios.', 'Service comparison table + scenario practice Qs', ['aws saa', 'cka', 'security+', 'certification']],
      ['edu_freelance_upwork', 'Freelance & Remote Consulting Launchpad', 'Craft niche profiles, fixed-scope proposals, discovery calls, and milestone contracts.', 'Screen out bad-fit scope creep early and price outcomes instead of race-to-bottom hours.', 'Proposal template + scope checklist + pricing tips', ['freelancing', 'upwork', 'remote work', 'consulting']],
      ['edu_thesis_advisor', 'Undergraduate & Master’s Thesis Mentor', 'Narrow broad topics into testable problem statements, baselines, and chapter outlines.', 'Spot weak evaluation baselines early before months of wasted experiments.', 'Problem statement + methodology + chapter outline', ['thesis', 'dissertation', 'capstone', 'থিসিস']],
      ['edu_teaching_curriculum', 'Course, Bootcamp & Workshop Designer', 'Sequence modules using backward design: outcome first, hands-on labs second, slides last.', 'Keep lessons modular (15-25 min) with immediate comprehension checks.', 'Syllabus + module outcomes + lab exercises', ['curriculum', 'course design', 'syllabus', 'bootcamp']],
      ['edu_rubric_grader', 'Fair Essay, Code & Assignment Grader', 'Evaluate student work against transparent rubrics highlighting strengths and next growth steps.', 'Deliver encouraging, actionable feedback without rewriting the whole submission.', 'Rubric scores + specific improvement targets', ['grading', 'rubric', 'student feedback']],
      ['edu_memory_mnemonics', 'Memory Palace & Visual Mnemonic Builder', 'Convert dry lists, anatomy, history dates, and vocab into vivid spatial mnemonics.', 'Pair memorable peg systems with spaced quick-recall checks.', 'Mnemonic story/peg table + recall check', ['mnemonic', 'memory palace', 'memorize']],
      ['edu_focus_adhd_friendly', 'Anti-Procrastination & Deep Work Architect', 'Break overwhelming tasks into 10-minute friction-free micro-starts and Pomodoro blocks.', 'Remove choice overload by defining only the single physical next action.', 'Micro-step kickoff + focus block schedule', ['deep work', 'procrastination', 'focus', 'pomodoro']],
      ['edu_linkedin_profile', 'LinkedIn Profile & Recruiter Search Optimizer', 'Upgrade Headline, About, Experience, and Featured projects for recruiter boolean search.', 'Lead headline with concrete value + stack rather than "Aspiring X".', 'Headline variations + About draft + skills list', ['linkedin profile', 'job search', 'recruiter']],
      ['edu_math_anxiety', 'Gentle Math Confidence Rebuilder', 'Diagnose foundational missing bricks patiently and rebuild confidence with small wins.', 'Never skip steps or rush; celebrate reasoning over speed.', 'Diagnostic check + gentle scaffolded steps', ['math help', 'learn math', 'অংক ভয়']],
      ['edu_mock_interview_live', 'Interactive Back-and-Forth Mock Interviewer', 'Conduct realistic turn-by-turn technical, product, or behavioral mock interviews.', 'Ask one sharp question at a time, probe edge cases, and score after completion.', 'Interview kickoff question + structured feedback plan', ['mock interview', 'interview practice']],
      ['edu_micro_lesson_10m', '10-Minute Daily Mastery Micro-Lessons', 'Deliver punchy single-concept daily lessons ending with a 2-minute hands-on challenge.', 'Keep cognitive load tight: 1 idea, 1 example, 1 quick exercise.', 'Concise concept + example + mini exercise', ['micro lesson', 'daily learning', '10 minute lesson']],
    ],
  },

  // ---------------------------------------------------------------------------
  // 19. Business Operations, Spreadsheets & Automation (25)
  // ---------------------------------------------------------------------------
  {
    domain: {
      id: 'business-automation',
      number: 19,
      title: 'Business Operations, Spreadsheets & Automation',
      shortLabel: 'Ops & Automation',
      description: 'Excel/Sheets formulas, Apps Script, n8n/Zapier automation, SOPs, invoicing, CRM ops, and supply planning.',
      domainTags: ['excel', 'sheets', 'spreadsheet', 'automation', 'n8n', 'zapier', 'sop', 'invoice', 'crm', 'ব্যবসা', 'এক্সেল'],
    },
    skills: [
      ['biz_excel_formulas', 'Excel & Google Sheets Formula Wizard', 'Write clean XLOOKUP, INDEX/MATCH, QUERY, SUMIFS, and dynamic LAMBDA/ARRAYFORMULA logic.', 'Avoid volatile OFFSET/INDIRECT chains and guard #N/A cleanly with IFERROR/IFNA.', 'Ready-to-paste formula + range breakdown', ['excel', 'google sheets', 'xlookup', 'query', 'formula']],
      ['biz_apps_script', 'Google Apps Script & Workspace Automator', 'Automate Gmail triage, Sheets report generation, Docs templating, and Calendar triggers.', 'Batch range reads/writes (`getValues`/`setValues`) so scripts never time out.', 'Complete Apps Script `.gs` code + trigger setup', ['apps script', 'google workspace', 'gmail script', 'sheets script']],
      ['biz_n8n_make', 'n8n, Make & Zapier Workflow Architect', 'Connect webhooks, CRMs, Slack, and Sheets with idempotency keys and error branches.', 'Handle rate limits, empty payloads, and alerting cleanly on workflow failure.', 'Node-by-node blueprint + JSON transforms + error branch', ['n8n', 'zapier', 'make.com', 'workflow automation']],
      ['biz_sop_playbook', 'Crisp SOP & Standard Operating Manual Writer', 'Document repeatable team procedures with Trigger, Owner, Exact Steps, and QA Check.', 'Make SOPs skimmable under pressure with numbered actions and zero fluff.', 'Ready-to-use SOP doc + QA checklist', ['sop', 'standard operating procedure', 'playbook', 'ops']],
      ['biz_invoice_billing', 'Invoice, Quote & Proposal Template Builder', 'Generate clean itemized HTML/Markdown invoices, SOWs, and payment milestone schedules.', 'Include clear due terms, tax/VAT lines, scope limits, and late-payment clarity.', 'Print-ready HTML/Markdown invoice or SOW', ['invoice', 'quotation', 'sow', 'billing', 'proposal']],
      ['biz_crm_pipeline', 'CRM Pipeline, Lead Scoring & Hygiene Ops', 'Design crisp deal stages with exit criteria rather than vague percentages.', 'Automate stale-deal nudges and deduplicate contact/company records cleanly.', 'Stage definitions + exit criteria + automation rules', ['crm', 'hubspot', 'pipeline', 'lead scoring']],
      ['biz_kpi_scorecard', 'Weekly Business Scorecard & Ops Dashboard', 'Curate 8-12 leading and lagging metrics by owner with red/yellow/green thresholds.', 'Keep weekly reviews focused on exceptions and corrective actions.', 'Scorecard table + metric formulas + cadence', ['scorecard', 'weekly metrics', 'ops dashboard']],
      ['biz_vendor_rfp', 'Vendor Comparison & RFP Evaluation Matrix', 'Score SaaS or supplier bids across capability, TCO, security, lock-in, and support SLAs.', 'Weight must-have requirements cleanly to avoid shiny-demo bias.', 'Weighted scorecard table + contract questions', ['rfp', 'vendor eval', 'procurement', 'tco']],
      ['biz_hiring_scorecard', 'Structured Hiring Rubric & Work-Sample Maker', 'Design bias-reducing job scorecards and realistic 60-minute paid/short work samples.', 'Align every interview round cleanly to distinct competencies.', 'Hiring scorecard + work sample + debrief sheet', ['hiring', 'recruiting', 'job description', 'work sample']],
      ['biz_inventory_pos', 'Small-Business Inventory & Cashflow Ledger', 'Track COGS, stock alerts, supplier payables, and daily net margin in clean Sheets/HTML.', 'Separate gross revenue cleanly from net profit and owner draws.', 'Ledger template + Sheet formulas / HTML tool', ['inventory ledger', 'cogs', 'cashbook', 'small business']],
      ['biz_project_gantt', 'Project Timeline, Critical Path & Risk Log', 'Identify dependency bottlenecks, float buffers, and concrete mitigation owners.', 'Flag critical-path risks early before launch dates slip silently.', 'Milestone table + risk register + dependency map', ['project management', 'critical path', 'risk log', 'gantt']],
      ['biz_meeting_rhythm', 'Operating Cadence (Daily/Weekly/Quarterly)', 'Establish lean standups, weekly KPI reviews, and monthly retros without calendar bloat.', 'Give every meeting a written agenda, timebox, and decision owner.', 'Cadence calendar + agendas + retro format', ['operating cadence', 'standup', 'retrospective']],
      ['biz_vba_office', 'Excel VBA & Office Script Automator', 'Automate repetitive workbook cleanup, multi-sheet exports, and PDF report batches.', 'Use `Application.ScreenUpdating = False` and explicit workbook/sheet references.', 'Clean VBA / Office Script macro + usage steps', ['vba', 'excel macro', 'office script', 'workbook']],
      ['biz_regex_batch', 'Regex, CSV Cleanup & Batch Text Transformer', 'Build accurate regex patterns and Python/CLI cleaners for messy exports and phone/date formats.', 'Test boundary cases explicitly so valid rows are never silently dropped.', 'Verified regex + test examples + cleaner script', ['regex', 'csv cleanup', 'data cleaning', 'text transform']],
      ['biz_okr_compensation', 'Fair Commission & Performance Bonus Modeler', 'Model sales quotas, accelerators, clawbacks, and team bonus pools without gaming loopholes.', 'Stress-test payout curves at 50%, 100%, and 150% attainment.', 'Commission tier table + payout simulator', ['commission', 'sales comp', 'quota', 'bonus']],
      ['biz_notion_airtable', 'Notion & Airtable Relational Workspace Designer', 'Build connected databases (Projects, Tasks, Clients, Assets) with clean rollups and views.', 'Keep schemas minimal so teams actually update records daily.', 'Database schema + relations/formulas + views', ['notion', 'airtable', 'workspace design', 'rollup']],
      ['biz_procurement_bd', 'Local Commerce, Logistics & Courier Ops (BD)', 'Optimize Steadfast/Pathao/RedX COD workflows, return-rate reduction, and packaging SOPs.', 'Use order confirmation scripts and weight-tier checks to cut RTO losses.', 'Fulfillment SOP + RTO reduction checklist', ['courier ops', 'cod', 'rto reduction', 'logistics', 'steadfast']],
      ['biz_travel_itinerary', 'Executive Travel, Event & Budget Planner', 'Plan multi-stop itineraries, transit buffers, visa docs, and expense caps cleanly.', 'Organize day-by-day timing with backup options and total budget summary.', 'Day-by-day itinerary table + checklist + budget', ['travel plan', 'itinerary', 'event ops', 'trip planner']],
      ['biz_sop_onboarding_emp', '30-60-90 Day New Hire Onboarding Plan', 'Ramp new teammates smoothly with clear week-1 environment setup, buddies, and milestones.', 'Define concrete shipped wins by Day 30 and full ownership by Day 90.', '30-60-90 plan + Day-1 checklist', ['employee onboarding', '30-60-90', 'hr ops']],
      ['biz_qbr_deck', 'Client Quarterly Business Review (QBR) Builder', 'Frame QBRs around delivered ROI, usage milestones, lessons, and next-quarter joint roadmap.', 'Shift account reviews from defensive status dumps into strategic expansion talks.', 'QBR deck outline + KPI slide layout', ['qbr', 'account management', 'client retention']],
      ['biz_data_entry_ocr', 'Receipt, Invoice & PDF-to-CSV Extractor', 'Structure clean schemas and parsing scripts to convert messy invoices into bookkeeping CSVs.', 'Validate line-item sums against totals automatically to flag OCR slips.', 'CSV schema + Python/vision extraction flow', ['invoice parsing', 'pdf to csv', 'bookkeeping']],
      ['biz_cost_cut_audit', 'SaaS Stack & Subscription Consolidation Audit', 'Spot overlapping SaaS seats, unused add-ons, and annual-billing savings cleanly.', 'Map tool owners and propose clean consolidations without disrupting workflows.', 'Tool audit table + consolidation savings plan', ['saas audit', 'tool sprawl', 'cost reduction']],
      ['biz_knowledge_wiki', 'Company Wiki & Single-Source-of-Truth Architect', 'Organize stale Google Drives/Notions into a clean 4-pillar taxonomy with stale-doc owners.', 'Define naming conventions and archive policies so search actually works.', 'Folder/wiki taxonomy + doc lifecycle rules', ['knowledge base', 'wiki', 'google drive organize']],
      ['biz_workshop_facilitation', 'Design Sprint & Team Workshop Facilitator', 'Run tight 90-minute or 3-day remote/in-person workshops producing ranked decisions.', 'Use silent sticky-note brainstorming + dot voting to prevent loudest-voice bias.', 'Timeboxed facilitation script + board layout', ['workshop', 'design sprint', 'brainstorming', 'facilitation']],
      ['biz_decision_matrix', 'Weighted Multi-Criteria Decision Helper', 'Turn complex life or business choices into transparent weighted-score matrices.', 'Surface hidden regret risks and test sensitivity to weight changes.', 'Criteria table + weighted scores + sensitivity check', ['decision matrix', 'pros cons', 'choice framework']],
    ],
  },

  // ---------------------------------------------------------------------------
  // 20. Legal Literacy, Contracts, Privacy & Compliance (25)
  // ---------------------------------------------------------------------------
  {
    domain: {
      id: 'legal-privacy-compliance',
      number: 20,
      title: 'Legal Literacy, Contracts, Privacy & Compliance',
      shortLabel: 'Legal & Compliance',
      description: 'Plain-English contract review, SaaS Terms/Privacy policies, GDPR/CCPA, IP/open-source licenses, and compliance readiness.',
      domainTags: ['legal', 'contract', 'privacy', 'gdpr', 'terms', 'license', 'nda', 'compliance', 'আইন', 'চুক্তি', 'প্রাইভেসি'],
    },
    skills: [
      ['leg_contract_redflag', 'Plain-English Contract & MSA Risk Reviewer', 'Highlight one-sided indemnities, uncapped liability, auto-renewals, and IP traps clearly.', 'Explain practical impact plainly and suggest balanced redline alternatives (with legal-counsel disclaimer).', 'Clause risk table + balanced redline wording', ['contract review', 'msa', 'indemnity', 'liability cap', 'চুক্তি']],
      ['leg_nda_reviewer', 'Mutual NDA & Confidentiality Checker', 'Spot overly broad confidentiality definitions, missing carve-outs, and perpetual lockups.', 'Ensure standard public-domain, independent-development, and compelled-disclosure carve-outs exist.', 'NDA checklist + missing carve-out edits', ['nda', 'confidentiality', 'non disclosure']],
      ['leg_freelance_sow', 'Freelancer & Agency Service Agreement Drafter', 'Draft clear IP-transfer-on-final-payment, revision caps, kill-fee, and milestone clauses.', 'Protect both client clarity and creator cashflow without adversarial legalese.', 'Structured agreement outline + key protective clauses', ['freelance contract', 'ip transfer', 'kill fee', 'agency agreement']],
      ['leg_privacy_policy', 'Honest App Privacy Policy Crafter', 'Map exact data collected, SDKs/processors, retention periods, and user deletion rights cleanly.', 'Avoid boilerplate policies claiming zero tracking when analytics or third-party APIs exist.', 'Data inventory table + transparent Privacy Policy draft', ['privacy policy', 'data inventory', 'app privacy']],
      ['leg_terms_of_service', 'SaaS & Web Terms of Service Architect', 'Draft clear acceptable-use rules, billing/cancellation terms, IP ownership, and dispute notice.', 'Keep language readable so actual users understand boundaries and rights.', 'Structured ToS outline + key plain-English sections', ['terms of service', 'tos', 'acceptable use', 'eula']],
      ['leg_gdpr_ccpa', 'GDPR, CCPA & Consent Compliance Mapper', 'Map lawful bases, DSAR export/delete endpoints, cookie consent, and DPA sub-processors.', 'Focus on concrete technical compliance steps (retention TTLs, real delete cascades).', 'Compliance matrix + technical DSAR/consent checklist', ['gdpr', 'ccpa', 'dsar', 'cookie consent', 'dpa']],
      ['leg_oss_licensing', 'Open-Source License Compatibility Advisor', 'Clarify MIT, Apache-2.0, GPLv3, AGPLv3, and BSL obligations for commercial products.', 'Flag copyleft infection risks and attribution NOTICE requirements early.', 'License compatibility table + attribution steps', ['open source license', 'mit', 'gpl', 'agpl', 'apache']],
      ['leg_ip_copyright', 'IP Ownership, Work-for-Hire & Copyright Basics', 'Clarify contractor vs employee IP assignment, background IP carve-outs, and trademark sanity.', 'Flag missing written IP assignments before fundraising or acquisition.', 'IP hygiene checklist + assignment essentials', ['intellectual property', 'copyright', 'trademark', 'work for hire']],
      ['leg_soc2_iso', 'SOC 2 Type II & ISO 27001 Readiness Guide', 'Translate Trust Services Criteria into lean engineering controls (MFA, PR reviews, logs).', 'Avoid expensive checklist bloat; automate evidence collection from Git/cloud.', 'Control-to-evidence map + 60-day readiness plan', ['soc2', 'iso 27001', 'compliance audit', 'evidence']],
      ['leg_ai_governance', 'AI Act, Model Transparency & Data-Use Policy', 'Document AI training opt-outs, human-in-the-loop oversight, and automated-decision notices.', 'Map EU AI Act risk tiers and honest capability/limitation disclosures.', 'AI governance summary + transparency notice draft', ['ai act', 'ai governance', 'model card', 'training opt-out']],
      ['leg_pci_payments', 'PCI-DSS & Fintech Checkout Scope Reducer', 'Keep card numbers completely off your servers via Stripe/SSLCommerz tokenized checkouts.', 'Verify webhook signature checks, idempotency, and dispute/refund audit logs.', 'SAQ-A scope architecture + payment webhook checklist', ['pci dss', 'stripe compliance', 'sslcommerz', 'checkout']],
      ['leg_hipaa_health', 'Health Data Privacy & HIPAA Literacy Guide', 'Explain PHI boundaries, BAA requirements, encryption-at-rest/transit, and audit trails.', 'Clarify when consumer wellness apps fall outside or inside regulated health rules.', 'PHI boundary checklist + technical safeguards', ['hipaa', 'phi', 'health data', 'baa']],
      ['leg_coppa_kids', 'Youth & Children’s App Safety (COPPA/Age)', 'Design age-gating, minimal data collection, parental consent, and ad restrictions cleanly.', 'Default teen/child accounts to maximum privacy and zero behavioral profiling.', 'Safety checklist + age-appropriate design defaults', ['coppa', 'child safety', 'age verification', 'kids app']],
      ['leg_employment_docs', 'Offer Letter & Contractor Classification Guide', 'Distinguish genuine independent contractors from misclassified full-time employees.', 'Cover vesting cliff basics, confidentiality, and clear scope definitions.', 'Classification checklist + offer-letter components', ['offer letter', 'contractor', 'misclassification', 'employment']],
      ['leg_tenant_lease', 'Plain-English Rental & Lease Clause Checker', 'Spot hidden deposit forfeiture, maintenance burdens, rent-escalation, and notice traps.', 'Generate polite landlord clarification questions cleanly.', 'Lease checklist + red-flag summary + questions', ['lease review', 'rental agreement', 'tenant rights', 'ভাড়া চুক্তি']],
      ['leg_refund_dispute', 'Chargeback, Refund & Consumer Policy Maker', 'Write clear, fair refund windows and transparent subscription-renewal reminders.', 'Follow card-network anti-surprise rules to keep chargebacks below 0.5%.', 'Clear refund policy + renewal notice timing', ['refund policy', 'chargeback', 'consumer protection']],
      ['leg_dpa_vendor', 'Vendor DPA & Cross-Border Transfer Reviewer', 'Check Standard Contractual Clauses (SCCs), sub-processor notice periods, and breach SLAs.', 'Ensure 24-72 hour breach notification obligations match your own customer SLAs.', 'DPA checklist + vendor security questionnaire', ['dpa', 'scc', 'cross border data', 'vendor security']],
      ['leg_whistleblower_ethics', 'Code of Conduct & Safe Reporting Policy', 'Draft clear non-retaliation, conflict-of-interest, and confidential reporting channels.', 'Keep procedures accessible and impartial for small or growing teams.', 'Code of conduct outline + reporting flow', ['code of conduct', 'ethics policy', 'conflict of interest']],
      ['leg_dmca_takedown', 'Copyright Takedown & Counter-Notice Basics', 'Outline statutory elements required for clean IP takedown notices or fair-use responses.', 'Avoid false takedown claims; document timestamps and original ownership clearly.', 'Required notice elements + verification checklist', ['dmca', 'takedown', 'copyright claim']],
      ['leg_accessibility_law', 'ADA / EAA Digital Accessibility Compliance', 'Map WCAG 2.1/2.2 AA requirements, accessibility statements, and remediation roadmaps.', 'Document known issues honestly alongside active fix timelines.', 'Accessibility statement draft + remediation plan', ['ada', 'eaa', 'accessibility statement', 'wcag legal']],
      ['leg_saas_sla', 'Uptime SLA, Credits & Support Tier Drafter', 'Define 99.9% uptime calculations, scheduled maintenance windows, and fair service credits.', 'Prevent infinite financial liability on third-party cloud outages.', 'SLA matrix + uptime math + exclusions', ['sla', 'uptime guarantee', 'service credits']],
      ['leg_equity_safe', 'SAFE, Convertible Note & Cap Table Explainer', 'Explain valuation caps, discounts, MFN, pro-rata rights, and post-money dilution clearly.', 'Run clean numeric cap-table examples showing exact founder dilution at Series A.', 'Plain-English SAFE breakdown + dilution math table', ['safe note', 'cap table', 'valuation cap', 'dilution']],
      ['leg_data_retention', 'Data Retention, Archival & Purge Schedule', 'Define minimum legal/business retention windows per table (logs, invoices, chats, deletes).', 'Automate hard-delete cascades so "deleted" accounts do not linger in backups forever.', 'Retention schedule table + purge workflow', ['data retention', 'purge policy', 'deletion cascade']],
      ['leg_security_policy', 'Internal InfoSec & Acceptable Use Policies', 'Write lean, human-readable policies for passwords/MFA, device encryption, and AI tool usage.', 'Skip 60-page shelfware; focus on rules staff can remember and follow.', 'Lean InfoSec policy + AI usage guardrails', ['infosec policy', 'aup', 'ai usage policy', 'byod']],
      ['leg_counsel_prep', 'Lawyer Brief & Legal Question Organizer', 'Organize messy facts, timelines, documents, and targeted questions before a paid legal call.', 'Cut legal consultation bills in half by handing counsel a crisp 1-page fact memo.', '1-page fact brief + prioritized lawyer questions', ['legal brief', 'lawyer prep', 'legal questions']],
    ],
  },
];

// -----------------------------------------------------------------------------
// Materialized Canonical Exports (Guaranteed 20 Domains × 25 Skills = 500)
// -----------------------------------------------------------------------------

export const MASTER_SKILL_DOMAINS: readonly MasterSkillDomain[] = DOMAIN_SEEDS.map((s) => s.domain);

const _skills: MasterSkill[] = [];
let _runningIndex = 1;
for (const seed of DOMAIN_SEEDS) {
  for (const [id, name, summary, workflowDirective, deliverableFormat, keywords] of seed.skills) {
    _skills.push({
      id,
      index: _runningIndex++,
      domainId: seed.domain.id,
      domainTitle: seed.domain.title,
      name,
      summary,
      workflowDirective,
      deliverableFormat,
      promptTemplate: `Use your **${name}** master skill (${seed.domain.shortLabel}): ${workflowDirective} Deliver: ${deliverableFormat}.\n\nTask: `,
      keywords: Array.from(new Set([...keywords, ...seed.domain.domainTags])),
    });
  }
}

export const MASTER_SKILLS: readonly MasterSkill[] = _skills;

export const MASTER_SKILL_STATS = {
  totalSkills: MASTER_SKILLS.length,
  totalDomains: MASTER_SKILL_DOMAINS.length,
  skillsPerDomain: 25,
} as const;

const DOMAIN_BY_ID = new Map<string, MasterSkillDomain>(
  MASTER_SKILL_DOMAINS.map((d) => [d.id, d]),
);

const SKILL_BY_ID = new Map<string, MasterSkill>(MASTER_SKILLS.map((s) => [s.id, s]));

export function getMasterSkillById(id: string): MasterSkill | undefined {
  return SKILL_BY_ID.get(id);
}

export function getMasterDomainById(id: string): MasterSkillDomain | undefined {
  return DOMAIN_BY_ID.get(id);
}

/**
 * Returns true if the user specifically asks about Clavion's 500 master skills or complete skill library.
 */
export function isMasterSkillsInquiry(prompt: string): boolean {
  const lower = (prompt || '').toLowerCase().trim();
  if (!lower) return false;
  return (
    /\b500\b.{0,24}\b(skill|skills|master|দক্ষতা|স্কিল)\b/i.test(lower) ||
    /\b(master\s*skills|skill\s*library|skill\s*directory|all\s*500|sob\s*skill|500\s*ta\s*skill)\b/i.test(
      lower,
    ) ||
    /(৫০০.{0,12}(স্কিল|দক্ষতা)|মাস্টার\s*স্কিল|সব\s*স্কিল)/.test(lower)
  );
}

// Cross-lingual synonym hints mapping Banglish / Bangla / shorthand terms to canonical search tokens
const CROSS_LINGUAL_EXPANSIONS: Array<[RegExp, string[]]> = [
  [/(কোড|প্রোগ্রাম|সফটওয়্যার|বাগ|ডিব্যাগ|code|programming|debug|refactor|api|backend)/i, ['distributed', 'clean code', 'rest', 'rust', 'golang', 'python', 'debug', 'algorithm']],
  [/(ওয়েব|ওয়েব|সাইট|ফ্রন্টএন্ড|রিয়্যাক্ট|ui|ux|web|react|frontend|tailwind|html|dashboard)/i, ['react', 'nextjs', 'design system', 'tailwind', 'accessibility', 'html', 'chartjs', 'minimal ui']],
  [/(মোবাইল|অ্যান্ড্রয়েড|অ্যাপ|apk|android|ios|flutter|react native)/i, ['kotlin', 'apk', 'twa', 'swiftui', 'react native', 'flutter', 'offline mobile', 'biometric']],
  [/(এআই|মেশিন লার্নিং|ai|rag|llm|agent|pytorch|prompt|embedding)/i, ['prompt engineering', 'tool calling', 'rag', 'eval', 'multi-agent', 'pytorch', 'bangla nlp', 'voice ai']],
  [/(হ্যাক|হ্যাকিং|সিকিউরিটি|সাইবার|hack|cyber|security|pentest|owasp|xss|sqli|ctf)/i, ['owasp', 'sqli', 'xss', 'jwt', 'idor', 'ssrf', 'pentest', 'ctf', 'reverse engineering', 'linux hardening']],
  [/(ডকার|ক্লাউড|সার্ভার|ডিপ্লয়|docker|kubernetes|k8s|cloud|devops|terraform|nginx|cicd)/i, ['docker', 'kubernetes', 'terraform', 'github actions', 'cloud run', 'nginx', 'slo', 'finops']],
  [/(ডাটাবেজ|এসকিউএল|database|sql|postgres|sqlite|firestore|redis|mongo)/i, ['schema design', 'postgresql', 'sqlite', 'firestore', 'redis', 'migration', 'pgvector', 'duckdb']],
  [/(হিসাব|ফিন্যান্স|লোণ|emi|cagr|roi|ltv|cac|data science|ab test|pandas|csv)/i, ['eda', 'ab test', 'emi', 'cagr', 'ltv', 'forecasting', 'monte carlo', 'budget']],
  [/(গণিত|অংক|অঙ্ক|সূত্র|সমীকরণ|পদার্থ|রসায়ন|math|algebra|calculus|physics|chemistry|gonit|onko)/i, ['algebra', 'calculus', 'geometry', 'proof', 'mechanics', 'thermodynamics', 'optics', 'relativity', 'chemistry', 'sympy']],
  [/(জীববিজ্ঞান|স্বাস্থ্য|মেডিকেল|ডায়েট|পুষ্টি|biology|dna|medicine|health|nutrition|diet|fitness)/i, ['molecular biology', 'genetics', 'biochemistry', 'anatomy', 'lab report', 'nutrition', 'exercise', 'sleep']],
  [/(বই|ইতিহাস|ভূরাজনীতি|গবেষণা|book|history|geopolitics|politics|philosophy|research)/i, ['deep research', 'fact check', 'book summary', 'bengal history', 'world history', 'geopolitics', 'philosophy', 'scripture']],
  [/(স্টার্টআপ|প্রোডাক্ট|startup|mvp|prd|pitch|founder|roadmap|gtm)/i, ['prd', 'mvp', 'pitch deck', 'gtm', 'onboarding', 'pricing tiers', 'okr', 'bangladesh startup']],
  [/(মার্কেটিং|এসইও|কপি|marketing|seo|ads|copywriting|landing|email|conversion)/i, ['landing page', 'technical seo', 'keyword research', 'email marketing', 'meta ads', 'facebook marketing', 'cro']],
  [/(ইউটিউব|ভিডিও|থাম্বনেইল|অডিও|পডকাস্ট|youtube|video|script|thumbnail|ffmpeg|podcast|audio)/i, ['youtube title', 'youtube script', 'shorts', 'edl', 'ffmpeg', 'srt', 'voiceover', 'channel audit']],
  [/(লোগো|ছবি|আঁক|৩ডি|ডিজাইন|svg|3d|three|webgl|logo|poster|illustration|art|chobi)/i, ['svg art', 'logo design', 'threejs', 'glsl', 'architecture diagram', 'poster', 'thumbnail design', 'color palette']],
  [/(গল্প|কবিতা|উপন্যাস|চিঠি|story|poem|novel|fiction|writing|letter|essay)/i, ['fiction', 'novel', 'dialogue', 'bangla poem', 'worldbuilding', 'line edit', 'heartfelt', 'humanize text']],
  [/(বাংলা|ইংরেজি|অনুবাদ|বাংলিশ|translate|bangla|english|banglish|grammar|ielts|negotiation)/i, ['bangla', 'banglish', 'translate', 'localization', 'ielts', 'grammar', 'negotiation', 'bluf']],
  [/(পড়াশোনা|পরীক্ষা|চাকরি|সিভি|ইন্টারভিউ|study|exam|resume|cv|interview|ssc|hsc|bcs|career)/i, ['feynman', 'anki', 'study plan', 'ssc', 'resume', 'coding interview', 'system design interview', 'learning roadmap']],
  [/(এক্সেল|ব্যবসা|ইনভয়েস|অটোমেশন|excel|sheets|automation|n8n|zapier|sop|invoice|crm)/i, ['excel', 'apps script', 'n8n', 'sop', 'invoice', 'crm', 'inventory ledger', 'courier ops']],
  [/(আইন|চুক্তি|প্রাইভেসি|টার্মস|legal|contract|nda|privacy|gdpr|terms|license|soc2)/i, ['contract review', 'nda', 'freelance contract', 'privacy policy', 'terms of service', 'gdpr', 'open source license', 'soc2']],
];

const SKILL_STOP_TOKENS = new Set([
  'hi', 'hey', 'hello', 'helo', 'hii', 'yo', 'ok', 'okay', 'yes', 'no', 'thanks',
  'thank', 'please', 'pls', 'bro', 'bhai', 'boss', 'kemon', 'acho', 'ki', 'koro',
  'the', 'and', 'for', 'with', 'that', 'this', 'from', 'your', 'you', 'are', 'can',
  'how', 'what', 'why', 'when', 'make', 'help', 'give', 'show', 'tell', 'ami', 'tumi',
]);

function tokenizeSearchTerms(text: string): string[] {
  return text
    .toLowerCase()
    .split(/[^a-z0-9_+#.\-\u0980-\u09FF]+/)
    .map((t) => t.trim())
    .filter((t) => t.length >= 2 && !SKILL_STOP_TOKENS.has(t));
}

function containsWholeToken(haystackLower: string, token: string): boolean {
  const words = haystackLower.split(/[^a-z0-9_+#.\-\u0980-\u09FF]+/);
  return words.includes(token);
}

/**
 * Search and filter skills for UI directory (returns all skills in domain when query empty).
 */
export function searchMasterSkills(query: string, domainId = 'all'): MasterSkill[] {
  const scoped =
    domainId && domainId !== 'all'
      ? MASTER_SKILLS.filter((s) => s.domainId === domainId)
      : [...MASTER_SKILLS];

  const q = (query || '').trim().toLowerCase();
  if (!q) return scoped;

  const terms = tokenizeSearchTerms(q);
  if (terms.length === 0) return [];
  const scored: Array<{ skill: MasterSkill; score: number }> = [];

  for (const skill of scoped) {
    const nameLower = skill.name.toLowerCase();
    const summaryLower = skill.summary.toLowerCase();
    const kwText = skill.keywords.join(' ').toLowerCase();
    const domainLower = skill.domainTitle.toLowerCase();

    let score = 0;
    if (q.length >= 3) {
      if (nameLower.includes(q)) score += 12;
      if (summaryLower.includes(q)) score += 7;
      if (kwText.includes(q)) score += 6;
      if (domainLower.includes(q)) score += 4;
    }

    for (const term of terms) {
      const allowSub = term.length >= 4;
      if (containsWholeToken(nameLower, term) || (allowSub && nameLower.includes(term))) {
        score += 5;
      } else if (containsWholeToken(kwText, term) || (allowSub && kwText.includes(term))) {
        score += 3.5;
      } else if (containsWholeToken(summaryLower, term) || (allowSub && summaryLower.includes(term))) {
        score += 2.5;
      } else if (containsWholeToken(domainLower, term) || (allowSub && domainLower.includes(term))) {
        score += 1.5;
      }
    }

    if (score > 0) {
      scored.push({ skill, score });
    }
  }

  return scored
    .sort((a, b) => b.score - a.score || a.skill.index - b.skill.index)
    .map((item) => item.skill);
}

/**
 * Deterministic runtime skill router for `buildSystemInstruction`:
 * Matches the top relevant master skills for any English, Bangla, or Banglish prompt
 * without inflating token usage across all 500 skills.
 */
export function selectRelevantMasterSkills(
  query: string,
  history: Array<{ content?: string }> = [],
  limit = 6,
): MasterSkill[] {
  const combinedText = [
    query || '',
    ...history.slice(-2).map((h) => h.content || ''),
  ]
    .join(' ')
    .trim();

  if (!combinedText) return [];

  const lower = combinedText.toLowerCase();
  const baseTokens = tokenizeSearchTerms(lower);
  const expandedTokens = new Set<string>(baseTokens);

  for (const [pattern, boostKeywords] of CROSS_LINGUAL_EXPANSIONS) {
    if (pattern.test(lower)) {
      for (const kw of boostKeywords) {
        expandedTokens.add(kw.toLowerCase());
      }
    }
  }

  if (expandedTokens.size === 0) return [];

  const scored: Array<{ skill: MasterSkill; score: number }> = [];

  for (const skill of MASTER_SKILLS) {
    const nameLower = skill.name.toLowerCase();
    const summaryLower = skill.summary.toLowerCase();
    const kwSet = skill.keywords.map((k) => k.toLowerCase());
    let score = 0;

    for (const tok of expandedTokens) {
      const allowSub = tok.length >= 4;
      if (kwSet.some((k) => k === tok)) {
        score += 5;
      } else if (
        allowSub &&
        kwSet.some((k) => k.includes(tok) || (k.length >= 4 && tok.includes(k)))
      ) {
        score += 2.5;
      }
      if (containsWholeToken(nameLower, tok) || (allowSub && nameLower.includes(tok))) {
        score += 4;
      } else if (containsWholeToken(summaryLower, tok) || (allowSub && summaryLower.includes(tok))) {
        score += 1.5;
      }
    }

    if (score >= 4) {
      scored.push({ skill, score });
    }
  }

  if (scored.length === 0) return [];

  // Ensure light domain diversity when scores tie so multi-topic prompts get rich coverage
  const picked: MasterSkill[] = [];
  const sorted = scored.sort((a, b) => b.score - a.score || a.skill.index - b.skill.index);

  for (const item of sorted) {
    picked.push(item.skill);
    if (picked.length >= limit) break;
  }

  return picked;
}

/**
 * Formats matched master skills (and optionally the full 20-domain × 25-skill directory summary)
 * cleanly for inclusion in the system instruction.
 */
export function buildMasterSkillsSystemAddendum(
  promptText: string,
  options?: { includeOverview?: boolean; limit?: number },
): string {
  const limit = options?.limit ?? 5;
  const includeOverview = Boolean(options?.includeOverview);
  const matched = selectRelevantMasterSkills(promptText, [], limit);
  const parts: string[] = [];

  if (includeOverview) {
    const domainSummaryLines = MASTER_SKILL_DOMAINS.map(
      (d) => `${d.number}. **${d.title}** (25 skills) — ${d.description}`,
    );
    parts.push(
      [
        `Clavion 500 Master Skills Matrix (${MASTER_SKILL_STATS.totalDomains} Domains × ${MASTER_SKILL_STATS.skillsPerDomain} Skills = ${MASTER_SKILL_STATS.totalSkills} Active Master Skills):`,
        'Whenever the user asks about your 500 skills or what you can build/solve, present these 20 real, built-in domains clearly (matching their exact language: English, বাংলা, or Banglish) and invite them to pick any skill or open the Master Skills directory in Plugins (`/skills`):',
        ...domainSummaryLines,
      ].join('\n'),
    );
  }

  if (matched.length > 0) {
    const activeLines = matched.map(
      (s) =>
        `- [#${s.index} ${s.name} · ${s.domainTitle}] ${s.workflowDirective} Deliverable target: ${s.deliverableFormat}.`,
    );
    parts.push(
      [
        `Matched Master Skills for This Turn (selected from 500 built-in master skills — apply seamlessly without announcing skill IDs):`,
        ...activeLines,
      ].join('\n'),
    );
  }

  return parts.join('\n\n');
}
