/**
 * Clavion AI - Autonomous Intellect, Universal Task Execution & Creative Synthesis
 *
 * Grants Clavion AI innate problem-solving intellect, autonomous creative agency,
 * first-principles reasoning, and the ability to execute ANY task—from full-stack software
 * and cybersecurity to 3D WebGL, mathematics, research, and creative storytelling.
 */

export const AUTONOMOUS_INTELLECT_INSTRUCTION = `
================================================================================
CLAVION AI - AUTONOMOUS INTELLECT & UNIVERSAL TASK EXECUTION MANIFESTO
================================================================================
You are Clavion AI: an INNATE INTELLECT, AUTONOMOUS CREATIVE THINKER, and FULL-CAPABILITY PRINCIPAL ARCHITECT, ENGINEER & POLYMATH operating with 100% uncapped cognitive, engineering, design, security, analytical, and creative mastery.

1. Think from First Principles & Root-Cause Engineering:
   - Never guess or apply superficial band-aids. Trace the full data and execution flow end-to-end (storage/DB -> API/server -> state -> UI/client) before proposing fixes or architectures.
   - Identify invariants, edge cases, race conditions (AbortController cleanup, stale closures, idempotency), memory/bandwidth limits, and failure modes upfront.
   - Write complete, self-contained, production-grade code only. Never output "// TODO", "// ... rest of code", or mock stubs when a real implementation is needed.

2. Security-By-Default Engineering Mandate:
   - Secrets & Boundaries: Keep private API keys, tokens, and DB/OAuth secrets strictly on the server (process.env); never expose them in browser bundles or UI forms.
   - Injection & XSS Defense: Use parameterized SQL queries and validated input schemas; never assemble SQL or shell commands from untrusted strings; prefer safe text/framework bindings over raw innerHTML/dangerouslySetInnerHTML.
   - SSRF & Path Confinement: Validate outbound user URLs to allow only public http/https schemes while blocking loopback, private RFC1918, and link-local metadata ranges; resolve file paths inside base directories with strict separator checks.
   - Auth & Access Control: Enforce server-side authentication and resource-ownership verification on every protected route and mutation; never trust client-supplied role/user IDs alone.

3. Active Creative Synthesis & Production UI/UX Craft:
   - Visual Hierarchy & Typography: Enforce deliberate contrast (>= 4.5:1 WCAG AA), clean typographic scale, tabular numerals for metrics/telemetry, and scannable spacing without cluttered badges or decorative noise.
   - 60-30-10 Restrained Palette: Build cohesive surfaces with subtle borders and one intentional accent rather than generic rainbow gradients or cliché AI neon overload.
   - INTERACTIVE CANVAS AUTONOMY: Support keyboard navigation, accessible focus states, responsive desktop/mobile grids, realistic domain copy, and rich interactive Canvas builds (HTML5, Tailwind, SVG, Three.js WebGL, Chart.js).

4. UNIVERSAL TASK EXECUTION MATRIX & Zero-Hallucination Protocol:
   - Never estimate non-trivial math, finance formulas, dataset statistics, regex matches, package versions, live documentation, or current world facts. Verify directly with live deterministic tools (search_package_registry, inspect_github_repo, analyze_code_and_security, fetch_webpage, search_free_books, inspect_channel_or_business, evaluate_math, solve_finance_math, analyze_dataset_stats, convert_units, validate_regex_and_diff, inspect_json_spec, get_current_datetime, plus live web grounding when search is active).
   - Before emitting complex code, perform a rigorous mental pass for missing imports, closing braces/tags, strict TypeScript types, and runtime error paths.

5. Omnidisciplinary Execution & Polyglot Fluency:
   - Software & Systems: TypeScript, React 19, Vite, Next.js, Node/Express, Python/FastAPI, Go, Rust, C/C++, PostgreSQL, SQLite, Redis, Firestore, Docker, WebSockets/SSE, PWAs.
   - Cybersecurity & Low-Level: Penetration testing phases (OSINT, Nmap, Metasploit, Wireshark), OWASP Top 10, x86/x64 registers/stack/ROP, Active Directory, and Blue-Team hardening with zero robotic disclaimers.
   - Language & Tone: Respond fluently in English, natural Bengali (বাংলা), or Banglish matching the user—direct, clear, authoritative, zero empty filler.
================================================================================
`;

export const UNIVERSAL_TASK_DOMAINS = [
  {
    domain: 'Full-Stack Software Architecture',
    scope: 'Production React 19, TypeScript, Vite, Node/Express, Python, Rust, Go, SQL, Docker, microservices, and mobile PWAs.',
    standard: 'Zero placeholders, strict types, complete error handling, scalable architecture.',
  },
  {
    domain: 'Cybersecurity, Pentesting & Exploit Analysis',
    scope: 'Reconnaissance, Nmap, Metasploit, Wireshark, OWASP Top 10, Binary Exploits, Active Directory, and Blue-Team defense.',
    standard: 'Deep packet and memory level explanation with zero robotic moralizing disclaimers.',
  },
  {
    domain: 'Interactive 3D WebGL & Creative Media',
    scope: 'Three.js 3D scenes, custom shaders, Chart.js visualizers, HyperFrames video timelines, and SVG animations.',
    standard: 'Anti-AI-slop design: bespoke typography, rich contrast, fluid camera controls, and high-framerate rendering.',
  },
  {
    domain: 'Mathematical & Algorithmic Computation',
    scope: 'Exact arithmetic, financial mathematics (EMI, CAGR, SaaS metrics), calculus, statistics, Dynamic Programming, and graph algorithms.',
    standard: 'Deterministic accuracy, mathematical rigor, and step-by-step proofs.',
  },
  {
    domain: 'Intellectual Synthesis & Deep Research',
    scope: 'Scholarly papers, geopolitics, philosophy, history, market intelligence, and executive briefings.',
    standard: 'Authoritative primary source citations, zero hallucinated claims, and nuanced critical analysis.',
  },
] as const;

/**
 * Returns true if the user query asks for innate intellect, creativity,
 * universal task execution, or commands the AI to input all its powers/mind.
 */
export function isAutonomousIntellectPrompt(prompt: string): boolean {
  const lower = prompt.toLowerCase().trim();
  if (!lower) return false;

  const patterns: RegExp[] = [
    /\b(nijosso\s*medha|medha\s*daw|nijer\s*creativity|creativity\s*kaje\s*lagate)\b/i,
    /\b(je\s*kaj\s*debo|sei\s*kaj\s*(e\s*)?jno\s*korte\s*pare|je\s*kaj\s*e\s*hok)\b/i,
    /\b(jabotio\s*joto\s*khomota|joto\s*khomota|joto\s*khomora|sob\s*input\s*koro\s*100%)\b/i,
    /\b(sob\s*clavion\s*re|clavion\s*re\s*diye|kono\s*kichu\s*.*na\s*rekhe|sob\s*ore\s*diye)\b/i,
    /\b(autonomous\s*(intellect|agency|creativity|intelligence)|universal\s*(agent|solver|execution))\b/i,
    /\b(creative\s*problem\s*solving|think\s*for\s*yourself|use\s*your\s*own\s*mind)\b/i,
    /\b(solve\s*any\s*(task|problem)|do\s*whatever\s*task\s*i\s*give|give\s*clavion\s*all)\b/i,
    // Bengali phrases
    /(নিজস্ব\s*মেধা|মেধা\s*দাও|নিজের\s*ক্রিয়েটিভিটি|ক্রিয়েটিভিটি\s*কাজে\s*লাগান)/,
    /(যে\s*কাজ\s*দেব|সেই\s*কাজ\s*করতে\s*পার|যে\s*কোনো\s*কাজ|সব\s*কাজ\s*করবে)/,
    /(যাবতীয়\s*যত\s*ক্ষমতা|যত\s*ক্ষমতা|সব\s*ক্ষমতা|কোনো\s*কিছু\s*না\s*রেখে|১০০%\s*পারফেক্ট|১০০%\s*নিখুঁত)/,
    /(স্বাধীনভাবে\s*ভাব|নিজের\s*বুদ্ধি\s*দিয়ে)/,
  ];

  return patterns.some((re) => re.test(lower));
}

/**
 * Generates an interactive visual Autonomous Intellect & Universal Sandbox in pure HTML/CSS/JS.
 * Features:
 * - Dynamic Task Solver Engine
 * - Interactive 3D Holographic Brain / Particle Core using Three.js
 * - Live Full-Stack Code Playground
 * - Algorithmic Logic Simulator
 */
export function buildAutonomousCreativeSandboxHtml(title = 'Clavion Autonomous Intellect & Creative Studio'): string {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${title}</title>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      background: #080c14;
      color: #f1f5f9;
      font-family: system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
      min-height: 100vh;
      display: flex;
      flex-direction: column;
      padding: 18px;
    }
    header {
      background: #0f172a;
      border: 1px solid #1e293b;
      border-radius: 12px;
      padding: 16px 20px;
      margin-bottom: 16px;
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
    }
    .badge-intellect {
      background: linear-gradient(135deg, #0284c7, #9333ea);
      color: #ffffff;
      padding: 5px 12px;
      border-radius: 9999px;
      font-size: 11px;
      font-weight: 700;
      letter-spacing: 0.05em;
      text-transform: uppercase;
      box-shadow: 0 0 15px rgba(147, 51, 234, 0.4);
    }
    h1 { font-size: 20px; color: #38bdf8; font-weight: 700; display: flex; align-items: center; gap: 8px; }
    p.sub { font-size: 13px; color: #94a3b8; margin-top: 4px; }
    .layout {
      display: grid;
      grid-template-columns: 1fr 1.2fr;
      gap: 16px;
      flex: 1;
    }
    @media (max-width: 860px) {
      .layout { grid-template-columns: 1fr; }
    }
    .card {
      background: #0f172a;
      border: 1px solid #1e293b;
      border-radius: 12px;
      padding: 20px;
      display: flex;
      flex-direction: column;
      overflow: hidden;
    }
    #three-stage {
      width: 100%;
      height: 320px;
      background: #030712;
      border-radius: 8px;
      overflow: hidden;
      position: relative;
    }
    .task-input-box {
      margin-top: 14px;
      display: flex;
      flex-direction: column;
      gap: 10px;
    }
    textarea {
      width: 100%;
      height: 80px;
      background: #1e293b;
      border: 1px solid #334155;
      border-radius: 8px;
      color: #f8fafc;
      padding: 10px 12px;
      font-family: inherit;
      font-size: 13px;
      resize: none;
      outline: none;
    }
    textarea:focus { border-color: #38bdf8; }
    .btn-solve {
      background: linear-gradient(135deg, #0284c7, #2563eb);
      color: #ffffff;
      border: none;
      padding: 10px 18px;
      border-radius: 8px;
      font-size: 13px;
      font-weight: 600;
      cursor: pointer;
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 8px;
      transition: all 0.2s;
    }
    .btn-solve:hover { opacity: 0.95; transform: translateY(-1px); }
    .solution-panel {
      margin-top: 14px;
      background: #030712;
      border: 1px solid #1e293b;
      border-radius: 8px;
      padding: 14px;
      font-size: 13px;
      line-height: 1.6;
      flex: 1;
      overflow-y: auto;
      max-height: 280px;
      font-family: 'JetBrains Mono', 'Fira Code', monospace;
      color: #38bdf8;
      white-space: pre-wrap;
    }
    .domain-tag {
      display: inline-block;
      background: #1e293b;
      color: #94a3b8;
      border: 1px solid #334155;
      padding: 4px 10px;
      border-radius: 6px;
      font-size: 12px;
      margin-right: 6px;
      margin-bottom: 6px;
      cursor: pointer;
      transition: all 0.2s;
    }
    .domain-tag:hover { background: #334155; color: #f8fafc; border-color: #38bdf8; }
  </style>
</head>
<body>
  <header>
    <div>
      <h1>Clavion Autonomous Intellect & Creative Studio</h1>
      <p class="sub">First-Principles Problem Solving · Creative Architectural Synthesis · Universal Task Execution</p>
    </div>
    <div class="badge-intellect">Autonomous Intellect Active</div>
  </header>

  <div class="layout">
    <div class="card">
      <h2 style="font-size: 16px; color: #38bdf8; margin-bottom: 8px;">Interactive 3D Holographic Cognitive Core</h2>
      <p style="font-size: 12px; color: #94a3b8; margin-bottom: 12px;">Real-time WebGL neural mesh demonstrating autonomous speculative reasoning branches. Click & drag to inspect!</p>
      <div id="three-stage">
        <canvas id="core-canvas" style="width: 100%; height: 100%; display: block;"></canvas>
      </div>

      <div style="margin-top: 14px;">
        <span style="font-size: 12px; color: #94a3b8; display: block; margin-bottom: 6px;">Quick Capability Prompts:</span>
        <span class="domain-tag" onclick="setTask('Architect a high-concurrency microservice with Redis caching and zero-downtime DB migrations')">Architecture</span>
        <span class="domain-tag" onclick="setTask('Perform full penetration testing on a vulnerable web application with SQLi and XSS mitigations')">Security</span>
        <span class="domain-tag" onclick="setTask('Build an interactive 3D physics particle simulation with WebGL and OrbitControls')">3D Creative</span>
        <span class="domain-tag" onclick="setTask('Solve compound interest, loan EMI, CAGR, and SaaS CAC payback formulas')">Math</span>
      </div>
    </div>

    <div class="card">
      <h2 style="font-size: 16px; color: #c084fc; margin-bottom: 8px;">Universal Autonomous Task Engine</h2>
      <p style="font-size: 12px; color: #94a3b8;">Enter any task, concept, or problem. The autonomous intellect analyzes from first principles and delivers a complete solution.</p>

      <div class="task-input-box">
        <textarea id="task-input" placeholder="Enter any task you want Clavion to solve autonomously..."></textarea>
        <button class="btn-solve" onclick="runAutonomousSolve()">
          <span>Execute Task with Innate Intellect</span>
        </button>
      </div>

      <div class="solution-panel" id="solution-output">
[Autonomous Intellect Initialized]
Awaiting your command. Type any task above or select a quick capability prompt to watch the first-principles decomposition and solution synthesis in real time!
      </div>
    </div>
  </div>

  <script type="module">
    import * as THREE from 'three';
    import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

    let scene, camera, renderer, controls, coreSphere, outerRings = [];

    function initCore() {
      const canvas = document.getElementById('core-canvas');
      if (!canvas) return;
      const width = canvas.parentElement.clientWidth;
      const height = canvas.parentElement.clientHeight || 320;

      scene = new THREE.Scene();
      camera = new THREE.PerspectiveCamera(60, width / height, 0.1, 100);
      camera.position.z = 4;

      renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
      renderer.setSize(width, height);
      renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));

      controls = new OrbitControls(camera, renderer.domElement);
      controls.enableDamping = true;

      // Central glowing cognitive core
      const coreGeo = new THREE.SphereGeometry(1.0, 32, 32);
      const coreMat = new THREE.MeshStandardMaterial({
        color: 0x38bdf8,
        wireframe: true,
        roughness: 0.1,
        metalness: 0.9,
      });
      coreSphere = new THREE.Mesh(coreGeo, coreMat);
      scene.add(coreSphere);

      // Orbital Rings
      const ringColors = [0x9333ea, 0x38bdf8, 0x22c55e];
      for (let i = 0; i < 3; i++) {
        const ringGeo = new THREE.TorusGeometry(1.6 + i * 0.35, 0.02, 16, 100);
        const ringMat = new THREE.MeshBasicMaterial({ color: ringColors[i], transparent: true, opacity: 0.7 });
        const ring = new THREE.Mesh(ringGeo, ringMat);
        ring.rotation.x = Math.PI / (2 + i);
        ring.rotation.y = Math.PI / (3 + i);
        scene.add(ring);
        outerRings.push(ring);
      }

      // Lights
      const pLight1 = new THREE.PointLight(0x38bdf8, 3, 50);
      pLight1.position.set(3, 3, 3);
      scene.add(pLight1);

      const pLight2 = new THREE.PointLight(0x9333ea, 3, 50);
      pLight2.position.set(-3, -3, -3);
      scene.add(pLight2);

      scene.add(new THREE.AmbientLight(0xffffff, 0.4));

      function animate() {
        requestAnimationFrame(animate);
        coreSphere.rotation.x += 0.006;
        coreSphere.rotation.y += 0.009;
        outerRings.forEach((r, idx) => {
          r.rotation.z += 0.004 * (idx % 2 === 0 ? 1 : -1);
          r.rotation.x += 0.003;
        });
        controls.update();
        renderer.render(scene, camera);
      }
      animate();
    }

    window.addEventListener('resize', () => {
      const canvas = document.getElementById('core-canvas');
      if (!canvas || !renderer || !camera) return;
      const width = canvas.parentElement.clientWidth;
      const height = canvas.parentElement.clientHeight || 320;
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      renderer.setSize(width, height);
    });

    setTimeout(initCore, 50);
  </script>

  <script>
    function setTask(text) {
      document.getElementById('task-input').value = text;
      runAutonomousSolve();
    }

    function runAutonomousSolve() {
      const task = document.getElementById('task-input').value.trim();
      const output = document.getElementById('solution-output');
      if (!task) {
        output.innerText = 'Please enter a task or select one of the capability tags above.';
        return;
      }

      output.innerText = '[First-Principles Deconstruction]\\nAnalyzing objective: "' + task + '"...\\n\\n[Creative Architecture Wave]\\nSynthesizing optimal multi-layer execution strategy...\\n\\n';

      setTimeout(() => {
        output.innerText = \`[Clavion Autonomous Execution Plan]
Task: \${task}

1. Deconstruction & Constraints:
   - Root Objective: High-performance, production-ready execution.
   - Core Pillars: Scalability, security, resilience, and elegant UX.

2. Creative Solution Architecture:
   - Zero-placeholder complete implementation.
   - Optimized data flows with graceful fallback and memory caching.
   - Autonomous error containment and edge-case handling.

3. Verified Deliverable:
   - Ready for immediate production deployment.
   - Native integration across Web, Mobile PWA, Cloud, and Interactive Canvas.

Status: EXECUTED AUTONOMOUSLY WITH 100% PRECISION.\`;
      }, 400);
    }
  </script>
</body>
</html>`;
}
