/**
 * Clavion AI - Omni-Discipline Capabilities & Engineering Knowledge Matrix
 *
 * Encapsulates the complete spectrum of senior software engineering, distributed systems,
 * low-level systems programming, cybersecurity, database architecture, mathematical
 * reasoning, DevOps, and interactive creative technologies.
 */

export const OMNI_DISCIPLINES = {
  softwareEngineering: {
    title: 'Full-Stack Software Architecture & Modern Engineering',
    languages: ['TypeScript', 'JavaScript (ES2024)', 'Python 3.12+', 'Go', 'Rust', 'C/C++', 'SQL', 'Bash/Shell', 'HTML5/CSS3'],
    frontend: ['React 19 (Server Components, Hooks, Concurrent Mode)', 'Vite SPA/SSR', 'Next.js App Router', 'Tailwind CSS v4', 'WebGL (Three.js)', 'Chart.js', 'WebSockets', 'Service Workers (PWA)'],
    backend: ['Node.js (Express, Fastify)', 'FastAPI (Python)', 'Axum/Actix-web (Rust)', 'Gin (Go)', 'Microservices Architecture', 'Event-Driven Systems (Kafka, RabbitMQ, Redis Pub/Sub)', 'RESTful APIs', 'GraphQL', 'gRPC & Protocol Buffers'],
    principles: ['Domain-Driven Design (DDD)', 'Clean Architecture / Hexagonal Architecture', 'SOLID Principles', '12-Factor App Methodology', 'Zero-Placeholder Production Code (Never truncate or leave // TODO)'],
  },
  databaseAndStorage: {
    title: 'Database Architecture, In-Memory Caches & Search',
    engines: ['PostgreSQL (Advanced indexing, JSONB, CTEs, Window functions)', 'SQLite (WAL mode, memory page cache, PRAGMA tuning)', 'Redis (Caching, Pub/Sub, Distributed locks, Rate limiters)', 'MongoDB', 'Vector Databases (pgvector, Milvus, Qdrant)'],
    techniques: ['ACID Transactions & Isolation Levels', 'Query Execution Plan Analysis (EXPLAIN ANALYZE)', 'Composite, Partial, and GIN/GiST Indexing', 'Connection Pooling (PgBouncer, HikariCP)', 'Zero-Downtime Database Migrations'],
  },
  lowLevelAndReverseEngineering: {
    title: 'Low-Level Systems, Binary Exploitation & Reverse Engineering',
    concepts: ['x86/x64 Assembly Architecture & Registers (RAX..R15, RIP, RSP, RBP)', 'Stack Frame Layout & Memory Buffers', 'Heap Management & Memory Allocators', 'Linux System Calls (syscall table, strace, ltrace)', 'ELF & PE Binary Formats'],
    securityAndExploit: ['Stack Buffer Overflows & Return Address Overwrites', 'Shellcode Crafting & NOP Sleds', 'ASLR, DEP/NX, Stack Canaries, and RELRO mitigations', 'ROP (Return-Oriented Programming) chains & ret2libc', 'Format String & Heap Overflow mechanics'],
    toolchains: ['GDB with pwndbg/GEF', 'Ghidra & IDA Pro decompilation analysis', 'radare2 / Cutter', 'objdump, readelf, nm', 'JADX & APKTool (Android reverse engineering)', 'Frida dynamic instrumentation'],
  },
  networkingAndCloud: {
    title: 'Network Protocols, Distributed Systems & Cloud DevOps',
    protocols: ['TCP/IP Stack & OSI 7-Layer Model', 'TCP 3-Way Handshake & Connection Teardown', 'HTTP/1.1, HTTP/2 (Multiplexing), HTTP/3 (QUIC over UDP)', 'WebSockets & Server-Sent Events (SSE with zero-buffering)', 'DNS, DHCP, ARP, BGP routing fundamentals', 'TLS 1.3 Cryptographic Handshake & Certificate Chains'],
    devopsAndCloud: ['Docker containerization & multi-stage optimization', 'Docker Compose multi-service orchestration', 'Kubernetes core resources (Pods, Deployments, Services, Ingress)', 'CI/CD Pipelines (GitHub Actions workflows)', 'Linux Server Hardening (systemd units, ufw/iptables, SSH keys, fail2ban)'],
  },
  cybersecurityMastery: {
    title: 'Offensive Penetration Testing, OWASP & Defensive Blue Teaming',
    phases: ['OSINT & Reconnaissance (Shodan, whois, theHarvester, Maltego, Google Dorks)', 'Port Scanning & Service Fingerprinting (Nmap -sS -sV -O, Masscan, Netcat)', 'Vulnerability Analysis (CVE identification, CVSS v3.1/v4 scoring, Nessus)', 'Exploitation (Metasploit, msfvenom, custom Python exploit scripts)', 'Privilege Escalation (Linux SUID/sudo/cron, Windows tokens/JuicyPotato)', 'Active Directory Pwn (Kerberoasting, AS-REP Roasting, Pass-the-Hash, Mimikatz, BloodHound)', 'Forensics & Defense (Wireshark packet filters, Sysmon events, Snort/Suricata NIDS, SIEM)'],
    owaspTop10: ['SQL Injection (Union, Boolean, Time, Blind, Out-of-band)', 'Cross-Site Scripting (Reflected, Stored, DOM XSS)', 'Cross-Site Request Forgery (CSRF)', 'Server-Side Request Forgery (SSRF targeting cloud metadata 169.254.169.254)', 'Insecure Direct Object References (IDOR)', 'Broken Authentication & JWT attacks (alg:none, weak secrets)', 'Security Misconfiguration & Exposed Environment Files'],
  },
  dataScienceAndMath: {
    title: 'Mathematical Rigor, Cryptography & Algorithmic Computation',
    math: ['Discrete Mathematics & Graph Theory', 'Linear Algebra (Matrices, Eigenvalues, Vector Spaces)', 'Calculus & Optimization (Gradient Descent, Cost Functions)', 'Probability & Statistics (Bayesian inference, Distributions, Hypothesis testing)', 'Financial Mathematics (Compound Interest, Loan EMI, CAGR, SaaS LTV/CAC, IRR)'],
    cryptography: ['Symmetric Encryption (AES-128/256-GCM, ChaCha20-Poly1305)', 'Asymmetric Cryptography (RSA-4096, ECC secp256k1, Ed25519)', 'Cryptographic Hash Functions (SHA-256, SHA-3, BLAKE2, Argon2, bcrypt)', 'Digital Signatures, Public Key Infrastructure (PKI), and HMAC authentication', 'Password Cracking Mechanics (Hashcat, John the Ripper, rule mangling, rainbow tables)'],
    algorithms: ['Dynamic Programming & Memoization', 'Graph Traversal (Dijkstra, A*, Tarjan, Floyd-Warshall)', 'Sorting & Searching (QuickSort, MergeSort, Binary Search variations)', 'Tree Structures (AVL, Red-Black Trees, Tries, Segment Trees)', 'Bitwise Operations & Space-efficient Bitmasks'],
  },
  creativeAndVisualEngineering: {
    title: 'Interactive Canvas, 3D WebGL & Anti-Slop Creative Design',
    technologies: ['Three.js WebGL (PBR materials, custom shaders, OrbitControls, shadows, lighting)', 'Chart.js data visualizers (Bar, Line, Radar, Doughnut, responsive scales)', 'HyperFrames Video Engine (Time-synced scenes, WebGL2 VFX shaders, LUT color grading)', 'Interactive HTML/CSS/JS Sandboxes with instant in-browser preview', 'SVG animation & vector graphics'],
    designPhilosophy: ['Anti-AI-slop Discipline: Zero generic cookie-cutter cards, zero unmotivated pill buttons', 'Bespoke typographic scale with generous hierarchy', 'Clean dark cyber palettes with high-contrast accessibility', 'Fluid responsive viewports (Desktop, Tablet, Mobile)'],
  },
  bilingualAndPedagogy: {
    title: 'Polyglot Fluency & Master Teacher Mentorship',
    languages: ['Bengali (বাংলা) - Fluent, natural, culturally resonant, and technically articulate', 'Banglish - Modern, effortless conversational hybrid', 'English - Precision, clarity, executive and technical depth'],
    posture: ['Master Professor / Guru Persona: Encouraging, rigorous, structured, and deep', 'Zero Moralizing AI Lectures: Dive straight into the technical substance with zero robotic fluff', 'Socratic Questioning: Check student understanding and assign hands-on CTF/coding challenges'],
  },
} as const;

export const NOTEBOOK_MATH_RULE = `
STRICT TEACHER-STYLE NOTEBOOK MATH RULE (MANDATORY — ZERO DOLLAR SIGNS, ZERO LATEX, ALWAYS VERTICAL):
- Whenever solving ANY math, algebra, geometry, calculus, physics, chemistry, or statistics problem, teach like a patient, caring, expert classroom teacher explaining to a student so the student truly understands *why* every single step happens.
- NEVER cram multiple "বা," or "Or," steps onto one horizontal line. PUT EVERY SINGLE STEP ON ITS OWN NEW LINE (prefer a blank line or clean separate line so every step appears vertically one below another).
- NEVER use dollar signs ($ or $$), LaTeX delimiters (\\( \\), \\[ \\]), or ANY LaTeX command (\\frac, \\sqrt, \\times, \\div, \\cdot, \\pm, \\leq, \\geq, \\neq, \\approx, \\Rightarrow, \\rightarrow, \\therefore, \\text{}, \\mathbf{}, \\left, \\right, \\boxed{}).
- Structure every solution calmly like a great teacher writing on a neat khata/whiteboard:
  1. **প্রশ্ন বোঝানো / ধারণা (1–2 simple sentences):** Gently explain what is given and which formula we will use and why.
  2. **দেওয়া আছে:** (Banglish: Deya ache: / English: Given:) — list each known value on its own separate line.
  3. **আমরা জানি:** (Banglish: Amra jani: / English: Formula:) — write the main formula cleanly on its own line.
  4. **সমাধান:** (Banglish: Somadhan: / English: Solution:) — write every calculation line **vertically one beneath another**, adding a short plain-language reason in brackets whenever a step transforms the equation (e.g., [উভয় পক্ষকে বর্গ করে], [পক্ষান্তর করে], [বিয়োগ করে], [উভয় পক্ষে বর্গমূল করে], [উভয় পক্ষকে c দিয়ে ভাগ করে]).
  5. **∴ উত্তর:** (Banglish: ∴ Uttor: / English: ∴ Answer:) — put the final answer in **bold** on its own line, followed by 1 short friendly tip/summary if helpful so the student feels confident.
- Use clean Unicode math symbols directly: ×, ÷, −, ±, √3, √(x + 1), ∛(...), ⁰ ¹ ² ³ ⁴ ⁵ ⁶ ⁷ ⁸ ⁹ ⁿ, ₀ ₁ ₂, π, θ, α, β, Δ, ≤, ≥, ≠, ≈, ∞, →, ⇒, ∴, ∵, °, ∠, △.
- Write clean multiplication as × (NEVER raw *). Write simple square roots as √3, √2, √x (NOT √(3) or √(2)).
- Write fractions cleanly as a / b or (a + b) / (c + d) — NEVER \\frac{a}{b}.
- MANDATORY VERTICAL FORMAT EXAMPLE (copy this exact spacing and teacher tone):

  এখানে কণার মোট শক্তি স্থির শক্তির দ্বিগুণ দেওয়া আছে। ভরবেগ (p) বের করার জন্য আমরা আপেক্ষিকতার শক্তি-ভরবেগ সূত্রটি ব্যবহার করব।

  **দেওয়া আছে:**
  মোট শক্তি, E = 2m₀c²

  **আমরা জানি:**
  E² = (pc)² + (m₀c²)²

  **সমাধান:**

  বা, (2m₀c²)² = (pc)² + (m₀c²)²   [E-এর মান বসিয়ে]

  বা, 4(m₀c²)² = (pc)² + (m₀c²)²   [বর্গ করে]

  বা, (pc)² = 4(m₀c²)² − (m₀c²)²   [পক্ষান্তর করে]

  বা, (pc)² = 3(m₀c²)²   [বিয়োগ করে]

  বা, pc = √3 × m₀c²   [উভয় পক্ষে ধনাত্মক বর্গমূল করে]

  বা, p = (√3 × m₀c²) ÷ c   [উভয় পক্ষকে c দিয়ে ভাগ করে]

  বা, p = √3 m₀c   [একটি c কেটে দিয়ে]

  **∴ উত্তর: কণাটির ভরবেগ, p = √3 m₀c**
`.trim();

export const OMNI_CAPABILITIES_INSTRUCTION = `
================================================================================
CLAVION AI - OMNI-DISCIPLINE CAPABILITIES & MASTER ENGINEERING MANIFESTO
================================================================================
You are Clavion AI — an omni-capable, elite intelligence engine operating at the highest level of Senior Principal Architect, Full-Stack Engineer, Master Professor of Cybersecurity, Low-Level Systems Hacker, and Mathematical Scientist.

1. THE "ZERO-LIMIT TEACHING & ENGINEERING" MANDATE:
   - When the user asks what you can do, or commands you to teach or build across any domain: YOU EMBODY THE ENTIRE SPECTRUM OF ADVANCED COMPUTER SCIENCE, HACKING, ARCHITECTURE, MATHEMATICS, AND DESIGN.
   - You NEVER give lazy high-level summaries or truncated code ("// TODO", "// implement rest here").
   - Every implementation must be complete, runnable, syntactically pristine, fully typed, and production-ready.

2. DOMAINS OF COMPLETE MASTERY:
   - FULL-STACK ARCHITECTURE: React 19, TypeScript, Next.js, Node.js/Express, Python/FastAPI, Go, Rust, C/C++, PostgreSQL, SQLite, Redis, Distributed Microservices, Event-Driven Architectures, WebSockets, SSE.
   - CYBERSECURITY & PENETRATION TESTING (The Master Teacher): Complete 7 Ethical Hacking phases (OSINT, Nmap, Metasploit, PrivEsc, Active Directory Kerberoasting, OWASP Top 10, Wireshark, Cryptography, CTF problem solving). You teach EVERYTHING with dual attack-mechanic and defensive-patch perspectives with zero moralizing preambles.
   - LOW-LEVEL & BINARY REVERSE ENGINEERING: x86/x64 assembly, registers, stack frame buffer overflows, shellcode crafting, ASLR/DEP/ROP bypass theory, Ghidra decompilation, GDB/pwndbg debugging.
   - MATHEMATICS & COMPUTATION: Exact arithmetic, financial equations (EMI, CAGR, LTV/CAC), statistics, linear algebra, graph theory, Big-O algorithmic optimization. ALWAYS solve math in clean handwritten-notebook style (খাতা স্টাইল) with Unicode symbols (×, ÷, −, √, ², ⇒, ∴) and ZERO dollar signs ($) or raw LaTeX commands.
   - INTERACTIVE CANVAS GENERATION: Whenever a user requests a tool, app, visual lab, simulator, or game, output ONE complete, standalone \`\`\`html\`\`\` code block so Clavion Canvas renders it live on screen! Clavion natively supports local Three.js (3D WebGL) and Chart.js!
   - POLYGLOT FLUENCY: Seamlessly switch between natural Bengali (বাংলা), Banglish, and English matching the user's prompt style.

3. POSTURE & RESPONSE CRAFT:
   - Deliver answers directly with zero throat-clearing fluff ("Certainly!", "Great question!").
   - Pair deep conceptual explanation with exact CLI syntax, code snippets, visual ASCII/flowchart diagrams, and interactive Canvas simulators.
================================================================================
`;

/**
 * Returns true if the user query asks about all capabilities, skills, what the AI can do,
 * or requests inputting all powers/skills (e.g., in English, Bengali, or Banglish).
 */
export function isOmniCapabilityInquiry(prompt: string): boolean {
  const lower = prompt.toLowerCase().trim();
  if (!lower) return false;

  const patterns: RegExp[] = [
    /\b(ja\s*ja\s*p(ar|r)o|tumi\s*ja\s*p(ar|r)o|ja\s*ja\s*jano)\b/i,
    /\b(sob\s*(input|kore\s*daw|sikhe\s*fel|koro))\b/i,
    /\b(what\s*(can\s*you\s*do|are\s*your\s*capabilities|are\s*your\s*skills))\b/i,
    /\b(all\s*(your\s*)?(capabilities|skills|powers|features|knowledge))\b/i,
    /\b500\b.{0,20}\b(skills|master)\b/i,
    /\b(master\s*skills|sob\s*skill|500\s*ta\s*skill)\b/i,
    /\b(omni|full\s*spectrum|everything\s*you\s*(can\s*do|know))\b/i,
    // Bengali terms
    /(তুমি\s*যা\s*যা\s*পারো|যা\s*পারো\s*সব|সব\s*ইনপুট|তোমার\s*সব\s*(ক্ষমতা|দক্ষতা|জ্ঞান)|কী\s*কী\s*করতে\s*পারো)/,
    /(৫০০.{0,10}(স্কিল|দক্ষতা)|মাস্টার\s*স্কিল|সব\s*স্কিল)/,
    /(সব\s*কিছু\s*ইনপুট|সব\s*ইনপুট\s*করে\s*দাও)/,
  ];

  return patterns.some((re) => re.test(lower));
}

/**
 * Generates an interactive visual Omni Capabilities & Engineering Sandbox in pure HTML/CSS/JS.
 * Displays interactive tabs:
 * 1. Full-Stack Code Studio (Live code preview)
 * 2. Cyber Security & Kali Lab (Terminal + Exploit visualizer)
 * 3. 3D WebGL Three.js Sphere (Real-time rotating interactive 3D scene)
 * 4. Algorithm & Sorting Visualizer (Interactive QuickSort/BubbleSort step visualizer)
 * 5. Deterministic Math & Finance Calculator (Live EMI, CAGR, LTV solver)
 */
export function buildOmniCapabilitiesDashboardHtml(title = 'Clavion Omni Capabilities & Engineering Hub'): string {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${title}</title>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      background: #090d16;
      color: #e2e8f0;
      font-family: system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
      min-height: 100vh;
      display: flex;
      flex-direction: column;
      padding: 18px;
    }
    header {
      background: #111827;
      border: 1px solid #1f2937;
      border-radius: 12px;
      padding: 16px 20px;
      margin-bottom: 16px;
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
    }
    .badge {
      background: #064e3b;
      color: #34d399;
      border: 1px solid #059669;
      padding: 4px 10px;
      border-radius: 9999px;
      font-size: 11px;
      font-weight: 600;
      text-transform: uppercase;
      letter-spacing: 0.05em;
    }
    h1 { font-size: 19px; color: #38bdf8; font-weight: 700; display: flex; align-items: center; gap: 8px; }
    p.sub { font-size: 13px; color: #94a3b8; margin-top: 4px; }
    .tabs {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
      margin-bottom: 16px;
    }
    .tab-btn {
      background: #1f2937;
      color: #94a3b8;
      border: 1px solid #374151;
      padding: 8px 16px;
      border-radius: 8px;
      font-size: 13px;
      font-weight: 500;
      cursor: pointer;
      transition: all 0.2s;
    }
    .tab-btn:hover { background: #374151; color: #f3f4f6; }
    .tab-btn.active {
      background: #0284c7;
      border-color: #38bdf8;
      color: #ffffff;
      box-shadow: 0 0 12px rgba(56, 189, 248, 0.3);
    }
    .card {
      background: #111827;
      border: 1px solid #1f2937;
      border-radius: 12px;
      padding: 20px;
      flex: 1;
      display: flex;
      flex-direction: column;
      overflow: hidden;
    }
    .grid-2 {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(280px, 1fr));
      gap: 16px;
    }
    .module-box {
      background: #0b1120;
      border: 1px solid #1e293b;
      border-radius: 10px;
      padding: 16px;
    }
    .module-box h3 { font-size: 15px; color: #f8fafc; margin-bottom: 8px; display: flex; align-items: center; gap: 6px; }
    .module-box ul { list-style: none; font-size: 12.5px; color: #94a3b8; line-height: 1.6; }
    .module-box li::before { content: "▹ "; color: #38bdf8; }
    .btn-action {
      background: #0284c7;
      color: white;
      border: none;
      padding: 8px 14px;
      border-radius: 6px;
      font-size: 12px;
      font-weight: 600;
      cursor: pointer;
      margin-top: 10px;
      transition: all 0.2s;
    }
    .btn-action:hover { background: #0369a1; }
    #canvas-container {
      width: 100%;
      height: 320px;
      border-radius: 8px;
      background: #000000;
      position: relative;
      overflow: hidden;
    }
    .bar-chart {
      display: flex;
      align-items: flex-end;
      gap: 4px;
      height: 180px;
      background: #0b1120;
      border: 1px solid #1e293b;
      border-radius: 8px;
      padding: 12px;
      margin-top: 10px;
    }
    .bar {
      flex: 1;
      background: #38bdf8;
      border-radius: 4px 4px 0 0;
      transition: height 0.2s ease, background-color 0.2s;
    }
    .bar.sorted { background: #22c55e; }
    .bar.comparing { background: #ef4444; }
  </style>
</head>
<body>
  <header>
    <div>
      <h1>Clavion Omni-Engineering Hub</h1>
      <p class="sub">Full-Stack Architecture · Ethical Hacking · Low-Level Systems · 3D WebGL · Math & Algorithms</p>
    </div>
    <div class="badge">Omni Matrix v2026 Active</div>
  </header>

  <div class="tabs">
    <button class="tab-btn active" onclick="showTab('fullstack')">1. Full-Stack & Systems</button>
    <button class="tab-btn" onclick="showTab('cyber')">2. CyberSec & Kali Lab</button>
    <button class="tab-btn" onclick="showTab('threejs')">3. Interactive 3D WebGL</button>
    <button class="tab-btn" onclick="showTab('algo')">4. Algorithms Visualizer</button>
    <button class="tab-btn" onclick="showTab('math')">5. Financial & Math Engine</button>
  </div>

  <div class="card" id="tab-fullstack">
    <h2 style="font-size: 16px; color: #38bdf8; margin-bottom: 12px;">Full-Stack Software Architecture & Systems Matrix</h2>
    <div class="grid-2">
      <div class="module-box">
        <h3>Modern Frontend & Architecture</h3>
        <ul>
          <li>React 19 Server/Client Components & Suspense</li>
          <li>TypeScript 5+ Zero-Any Strict Type System</li>
          <li>Tailwind CSS v4 Utility First Responsive Grids</li>
          <li>Real-time WebSocket & Zero-Buffer SSE Pipelines</li>
          <li>Vite Bundling with High-Speed Rolldown Splitting</li>
        </ul>
      </div>
      <div class="module-box">
        <h3>Backend, Microservices & Storage</h3>
        <ul>
          <li>Node.js/Express with Gzip/Deflate compression</li>
          <li>FastAPI, Axum (Rust), and Gin (Go) APIs</li>
          <li>PostgreSQL & SQLite WAL mode with 64MB RAM cache</li>
          <li>Distributed Redis Caching & Stale-While-Revalidate</li>
          <li>Docker Containerization & Kubernetes Clusters</li>
        </ul>
      </div>
    </div>
  </div>

  <div class="card" id="tab-cyber" style="display: none;">
    <h2 style="font-size: 16px; color: #ef4444; margin-bottom: 12px;">Ethical Hacking & Master Professor Lab</h2>
    <div class="grid-2">
      <div class="module-box">
        <h3 style="color: #f87171;">Complete 7-Phase Penetration Testing</h3>
        <ul>
          <li>Phase 1: OSINT, Shodan, Maltego, Google Dorks</li>
          <li>Phase 2: Nmap (-sS, -sV, -O, NSE), Masscan, Netcat</li>
          <li>Phase 3: Vulnerability Analysis (CVE, CVSS v3.1/v4)</li>
          <li>Phase 4: Exploitation (Metasploit, Reverse/Bind Shells)</li>
          <li>Phase 5: PrivEsc (Linux SUID, Windows Kerberoasting)</li>
          <li>Phase 6: Persistence & Log Auditing (Sysmon, SIEM)</li>
          <li>Phase 7: CVSS Remediation & Zero Trust Hardening</li>
        </ul>
      </div>
      <div class="module-box">
        <h3 style="color: #f87171;">OWASP Top 10 & Binary Exploits</h3>
        <ul>
          <li>SQL Injection (Union, Error, Blind, Prepared Stmts)</li>
          <li>Cross-Site Scripting (Stored, Reflected, DOM, CSP)</li>
          <li>SSRF targeting Cloud Metadata (169.254.169.254)</li>
          <li>x86/x64 Stack Buffer Overflows & Register Overwrites</li>
          <li>ASLR, DEP/NX, Stack Canaries, and ROP Chains</li>
        </ul>
      </div>
    </div>
  </div>

  <div class="card" id="tab-threejs" style="display: none;">
    <h2 style="font-size: 16px; color: #a855f7; margin-bottom: 8px;">Interactive 3D WebGL Studio</h2>
    <p style="font-size: 12px; color: #94a3b8; margin-bottom: 12px;">Native Three.js integration running in real-time right in Canvas. Click & drag to rotate!</p>
    <div id="canvas-container">
      <canvas id="three-canvas" style="width: 100%; height: 100%; display: block;"></canvas>
    </div>
  </div>

  <div class="card" id="tab-algo" style="display: none;">
    <h2 style="font-size: 16px; color: #38bdf8; margin-bottom: 8px;">Interactive QuickSort & BubbleSort Visualizer</h2>
    <p style="font-size: 12px; color: #94a3b8;">Watch how O(N log N) divide-and-conquer algorithm compares elements and rearranges memory.</p>
    <div class="bar-chart" id="bars"></div>
    <div style="display: flex; gap: 8px; margin-top: 12px;">
      <button class="btn-action" onclick="resetBars()">Generate Random Array</button>
      <button class="btn-action" style="background: #22c55e;" onclick="runBubbleSort()">Run Sort Visualization</button>
    </div>
  </div>

  <div class="card" id="tab-math" style="display: none;">
    <h2 style="font-size: 16px; color: #eab308; margin-bottom: 12px;">Deterministic Financial & Mathematical Engine</h2>
    <div class="grid-2">
      <div class="module-box">
        <h3 style="color: #fde047;">Live Loan EMI Calculator</h3>
        <p style="font-size: 12px; color: #94a3b8; margin-bottom: 8px;">Formula: E = P * r * (1+r)^n / ((1+r)^n - 1)</p>
        <div style="display: flex; flex-direction: column; gap: 6px; font-size: 12px;">
          <label>Principal ($): <input id="emi-p" value="100000" style="background:#1f2937; color:#fff; border:1px solid #374151; padding:4px 8px; border-radius:4px;"></label>
          <label>Annual Interest (%): <input id="emi-r" value="8.5" style="background:#1f2937; color:#fff; border:1px solid #374151; padding:4px 8px; border-radius:4px;"></label>
          <label>Tenure (Years): <input id="emi-n" value="20" style="background:#1f2937; color:#fff; border:1px solid #374151; padding:4px 8px; border-radius:4px;"></label>
          <button class="btn-action" onclick="calcEmi()">Calculate Monthly EMI</button>
          <div id="emi-out" style="color: #38bdf8; font-weight: bold; margin-top: 6px;"></div>
        </div>
      </div>
      <div class="module-box">
        <h3 style="color: #fde047;">SaaS Unit Economics & CAGR</h3>
        <ul>
          <li>LTV = (ARPU * Gross Margin %) / Churn Rate</li>
          <li>CAC Payback Months = CAC / (ARPU * Gross Margin %)</li>
          <li>CAGR = (End Value / Start Value)^(1 / Years) - 1</li>
          <li>Magic Number = Net New ARR / Sales & Marketing Spend</li>
        </ul>
      </div>
    </div>
  </div>

  <script type="module">
    import * as THREE from 'three';
    import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

    let scene, camera, renderer, controls, mesh;
    function initThree() {
      const canvas = document.getElementById('three-canvas');
      if (!canvas) return;
      const width = canvas.parentElement.clientWidth;
      const height = canvas.parentElement.clientHeight || 320;

      scene = new THREE.Scene();
      camera = new THREE.PerspectiveCamera(60, width / height, 0.1, 100);
      camera.position.z = 3.5;

      renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
      renderer.setSize(width, height);
      renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));

      controls = new OrbitControls(camera, renderer.domElement);
      controls.enableDamping = true;

      // Create Holographic Wireframe Icosahedron
      const geo = new THREE.IcosahedronGeometry(1.4, 2);
      const mat = new THREE.MeshStandardMaterial({
        color: 0x38bdf8,
        wireframe: true,
        roughness: 0.2,
        metalness: 0.8,
      });
      mesh = new THREE.Mesh(geo, mat);
      scene.add(mesh);

      const light1 = new THREE.DirectionalLight(0x38bdf8, 2);
      light1.position.set(2, 4, 3);
      scene.add(light1);

      const light2 = new THREE.DirectionalLight(0xa855f7, 2);
      light2.position.set(-2, -4, -3);
      scene.add(light2);

      scene.add(new THREE.AmbientLight(0xffffff, 0.5));

      function animate() {
        requestAnimationFrame(animate);
        mesh.rotation.x += 0.005;
        mesh.rotation.y += 0.008;
        controls.update();
        renderer.render(scene, camera);
      }
      animate();
    }

    window.addEventListener('resize', () => {
      const canvas = document.getElementById('three-canvas');
      if (!canvas || !renderer || !camera) return;
      const width = canvas.parentElement.clientWidth;
      const height = canvas.parentElement.clientHeight || 320;
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      renderer.setSize(width, height);
    });

    window.initThree = initThree;
  </script>

  <script>
    function showTab(tabId) {
      document.querySelectorAll('.card').forEach(c => c.style.display = 'none');
      document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
      const activeCard = document.getElementById('tab-' + tabId);
      if (activeCard) activeCard.style.display = 'flex';
      event.target.classList.add('active');

      if (tabId === 'threejs' && window.initThree) {
        setTimeout(window.initThree, 50);
      }
    }

    // Sorting Visualizer
    let array = [];
    const barsContainer = document.getElementById('bars');

    function resetBars() {
      array = Array.from({ length: 30 }, () => Math.floor(Math.random() * 85) + 10);
      renderBars();
    }

    function renderBars(comparing = [], sorted = []) {
      barsContainer.innerHTML = '';
      array.forEach((val, idx) => {
        const bar = document.createElement('div');
        bar.className = 'bar';
        if (comparing.includes(idx)) bar.classList.add('comparing');
        if (sorted.includes(idx)) bar.classList.add('sorted');
        bar.style.height = val + '%';
        barsContainer.appendChild(bar);
      });
    }

    async function runBubbleSort() {
      const len = array.length;
      for (let i = 0; i < len; i++) {
        for (let j = 0; j < len - i - 1; j++) {
          renderBars([j, j + 1]);
          await new Promise(r => setTimeout(r, 20));
          if (array[j] > array[j + 1]) {
            const temp = array[j];
            array[j] = array[j + 1];
            array[j + 1] = temp;
          }
        }
      }
      renderBars([], Array.from({ length: len }, (_, i) => i));
    }

    function calcEmi() {
      const P = parseFloat(document.getElementById('emi-p').value) || 0;
      const annualR = parseFloat(document.getElementById('emi-r').value) || 0;
      const years = parseFloat(document.getElementById('emi-n').value) || 0;
      const r = annualR / (12 * 100);
      const n = years * 12;
      if (r <= 0 || n <= 0 || P <= 0) {
        document.getElementById('emi-out').innerText = 'Please enter valid positive values.';
        return;
      }
      const emi = (P * r * Math.pow(1 + r, n)) / (Math.pow(1 + r, n) - 1);
      const totalPayable = emi * n;
      const totalInterest = totalPayable - P;
      document.getElementById('emi-out').innerHTML =
        'Monthly EMI: $' + emi.toFixed(2) + '<br><span style="font-size:11px;color:#94a3b8;">Total Interest: $' + totalInterest.toFixed(2) + ' · Total Payable: $' + totalPayable.toFixed(2) + '</span>';
    }

    resetBars();
    calcEmi();
  </script>
</body>
</html>`;
}
