import { Atom, Globe2, MessageSquarePlus, Orbit, Pause, Play, RotateCcw, Waves } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';

type LabScene = 'solar' | 'atom' | 'waves' | 'dna';

const ELEMENTS = [
  { symbol: 'H', name: 'Hydrogen', protons: 1, shells: [1], note: 'Single proton nucleus with one 1s electron.' },
  { symbol: 'C', name: 'Carbon', protons: 6, shells: [2, 4], note: 'Four valence electrons enable organic chemistry.' },
  { symbol: 'O', name: 'Oxygen', protons: 8, shells: [2, 6], note: 'Forms strong covalent bonds in water and oxides.' },
  { symbol: 'Ne', name: 'Neon', protons: 10, shells: [2, 8], note: 'Full outer shell gives noble-gas chemical stability.' },
  { symbol: 'Si', name: 'Silicon', protons: 14, shells: [2, 8, 4], note: 'Semiconductor backbone of modern chips.' },
];

export function VirtualLabPanel({
  onAskClavion,
}: {
  onAskClavion?: (prompt: string) => void;
}) {
  const [sceneId, setSceneId] = useState<LabScene>('solar');
  const [speed, setSpeed] = useState(1);
  const [amplitude, setAmplitude] = useState(1.1);
  const [elementIdx, setElementIdx] = useState(1);
  const [playing, setPlaying] = useState(true);
  const [webglError, setWebglError] = useState<string | null>(null);
  const mountRef = useRef<HTMLDivElement | null>(null);

  const speedRef = useRef(speed);
  const ampRef = useRef(amplitude);
  const playingRef = useRef(playing);
  speedRef.current = speed;
  ampRef.current = amplitude;
  playingRef.current = playing;

  const orbitRef = useRef({ theta: 0.45, phi: 0.92, radius: 14, dragging: false, lastX: 0, lastY: 0 });

  useEffect(() => {
    const host = mountRef.current;
    if (!host) return;

    const width = Math.max(300, host.clientWidth);
    const height = Math.max(260, host.clientHeight || 360);

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
      setWebglError(null);
    } catch {
      setWebglError('3D WebGL preview is unavailable on this device or browser. Enable hardware acceleration to inspect the live 3D simulation.');
      return;
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    host.replaceChildren();
    host.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const isDark = document.documentElement.classList.contains('dark');
    scene.background = new THREE.Color(isDark ? 0x14151a : 0xf4f6fa);

    const camera = new THREE.PerspectiveCamera(45, width / height, 0.1, 200);
    const updateCamera = () => {
      const o = orbitRef.current;
      camera.position.set(
        o.radius * Math.sin(o.phi) * Math.sin(o.theta),
        o.radius * Math.cos(o.phi),
        o.radius * Math.sin(o.phi) * Math.cos(o.theta),
      );
      camera.lookAt(0, 0, 0);
    };
    orbitRef.current.radius = sceneId === 'solar' ? 17 : sceneId === 'dna' ? 15 : 13;
    updateCamera();

    const ambient = new THREE.AmbientLight(0xffffff, isDark ? 0.55 : 0.72);
    const keyLight = new THREE.DirectionalLight(0xffffff, 1.15);
    keyLight.position.set(8, 12, 10);
    const rimLight = new THREE.PointLight(0x60a5fa, 0.9, 40);
    rimLight.position.set(-10, -4, -8);
    scene.add(ambient, keyLight, rimLight);

    const disposables: Array<() => void> = [];
    let tickScene = (_t: number) => {};

    if (sceneId === 'solar') {
      const sunGeo = new THREE.SphereGeometry(1.75, 32, 32);
      const sunMat = new THREE.MeshBasicMaterial({ color: 0xf59e0b });
      const sun = new THREE.Mesh(sunGeo, sunMat);
      scene.add(sun);
      disposables.push(() => { sunGeo.dispose(); sunMat.dispose(); });

      const specs = [
        { r: 3.1, size: 0.24, color: 0x94a3b8, rate: 2.1 },
        { r: 4.3, size: 0.36, color: 0xd97706, rate: 1.5 },
        { r: 5.7, size: 0.42, color: 0x2563eb, rate: 1.12 },
        { r: 7.0, size: 0.3, color: 0xdc2626, rate: 0.85 },
        { r: 8.8, size: 0.72, color: 0xc29b61, rate: 0.5 },
        { r: 10.6, size: 0.62, color: 0x60a5fa, rate: 0.36, ring: true },
      ];

      const planets = specs.map((p, i) => {
        const ringGeo = new THREE.RingGeometry(p.r - 0.025, p.r + 0.025, 72);
        const ringMat = new THREE.MeshBasicMaterial({
          color: isDark ? 0xffffff : 0x334155,
          transparent: true,
          opacity: isDark ? 0.14 : 0.12,
          side: THREE.DoubleSide,
        });
        const orbitMesh = new THREE.Mesh(ringGeo, ringMat);
        orbitMesh.rotation.x = Math.PI / 2;
        scene.add(orbitMesh);

        const pGeo = new THREE.SphereGeometry(p.size, 24, 24);
        const pMat = new THREE.MeshStandardMaterial({ color: p.color, roughness: 0.55, metalness: 0.15 });
        const mesh = new THREE.Mesh(pGeo, pMat);
        if (p.ring) {
          const srGeo = new THREE.RingGeometry(p.size * 1.35, p.size * 2.0, 40);
          const srMat = new THREE.MeshBasicMaterial({ color: 0xcbd5e1, side: THREE.DoubleSide, transparent: true, opacity: 0.65 });
          const satRing = new THREE.Mesh(srGeo, srMat);
          satRing.rotation.x = Math.PI / 2.4;
          mesh.add(satRing);
          disposables.push(() => { srGeo.dispose(); srMat.dispose(); });
        }
        scene.add(mesh);
        disposables.push(() => { ringGeo.dispose(); ringMat.dispose(); pGeo.dispose(); pMat.dispose(); });
        return { mesh, r: p.r, rate: p.rate, phase: i * 1.2 };
      });

      tickScene = (t) => {
        planets.forEach((p) => {
          const a = p.phase + t * p.rate * 0.65;
          p.mesh.position.set(Math.cos(a) * p.r, 0, Math.sin(a) * p.r);
          p.mesh.rotation.y = t * 1.1;
        });
      };
    } else if (sceneId === 'atom') {
      const el = ELEMENTS[elementIdx] || ELEMENTS[1];
      const nucGeo = new THREE.SphereGeometry(0.95, 28, 28);
      const nucMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.35, metalness: 0.25 });
      const nucleus = new THREE.Mesh(nucGeo, nucMat);
      scene.add(nucleus);
      disposables.push(() => { nucGeo.dispose(); nucMat.dispose(); });

      const electrons: Array<{ mesh: THREE.Mesh; r: number; tilt: number; phase: number; rate: number }> = [];
      el.shells.forEach((count, shellIdx) => {
        const radius = 2.4 + shellIdx * 1.85;
        const tilt = (shellIdx % 2 === 0 ? 1 : -1) * (0.28 + shellIdx * 0.22);

        const torusGeo = new THREE.TorusGeometry(radius, 0.028, 12, 80);
        const torusMat = new THREE.MeshBasicMaterial({
          color: isDark ? 0x94a3b8 : 0x64748b,
          transparent: true,
          opacity: 0.38,
        });
        const ring = new THREE.Mesh(torusGeo, torusMat);
        ring.rotation.x = Math.PI / 2 + tilt;
        scene.add(ring);
        disposables.push(() => { torusGeo.dispose(); torusMat.dispose(); });

        for (let k = 0; k < count; k++) {
          const eGeo = new THREE.SphereGeometry(0.22, 18, 18);
          const eMat = new THREE.MeshStandardMaterial({ color: 0x2563eb, emissive: 0x1d4ed8, emissiveIntensity: 0.45 });
          const mesh = new THREE.Mesh(eGeo, eMat);
          scene.add(mesh);
          disposables.push(() => { eGeo.dispose(); eMat.dispose(); });
          electrons.push({
            mesh,
            r: radius,
            tilt: Math.PI / 2 + tilt,
            phase: (Math.PI * 2 * k) / count,
            rate: 1.5 - shellIdx * 0.32,
          });
        }
      });

      tickScene = (t) => {
        electrons.forEach((e) => {
          const a = e.phase + t * e.rate;
          const x = Math.cos(a) * e.r;
          const y0 = Math.sin(a) * e.r;
          e.mesh.position.set(x, y0 * Math.cos(e.tilt), y0 * Math.sin(e.tilt));
        });
      };
    } else if (sceneId === 'waves') {
      const geo = new THREE.PlaneGeometry(12, 12, 48, 48);
      geo.rotateX(-Math.PI / 2);
      const mat = new THREE.MeshStandardMaterial({
        color: isDark ? 0x3b82f6 : 0x2563eb,
        wireframe: false,
        roughness: 0.3,
        metalness: 0.25,
        side: THREE.DoubleSide,
      });
      const mesh = new THREE.Mesh(geo, mat);
      scene.add(mesh);
      disposables.push(() => { geo.dispose(); mat.dispose(); });

      const posAttr = geo.attributes.position;
      tickScene = (t) => {
        const amp = ampRef.current;
        for (let i = 0; i < posAttr.count; i++) {
          const x = posAttr.getX(i);
          const z = posAttr.getZ(i);
          const d1 = Math.hypot(x - 2.2, z);
          const d2 = Math.hypot(x + 2.2, z);
          const y = (Math.sin(d1 * 1.4 - t * 2.8) + Math.sin(d2 * 1.4 - t * 2.8)) * 0.42 * amp;
          posAttr.setY(i, y);
        }
        posAttr.needsUpdate = true;
        geo.computeVertexNormals();
      };
    } else if (sceneId === 'dna') {
      const group = new THREE.Group();
      scene.add(group);
      const rungCount = 22;
      const baseColors = [0x2563eb, 0x10b981, 0xf59e0b, 0xec4899];

      for (let i = 0; i < rungCount; i++) {
        const y = (i - rungCount / 2) * 0.48;
        const a = i * 0.48;
        const r = 1.95;
        const x1 = Math.cos(a) * r;
        const z1 = Math.sin(a) * r;
        const x2 = -x1;
        const z2 = -z1;

        const sGeo = new THREE.SphereGeometry(0.22, 14, 14);
        const sMat1 = new THREE.MeshStandardMaterial({ color: 0x1d4ed8 });
        const sMat2 = new THREE.MeshStandardMaterial({ color: 0x0f766e });
        const p1 = new THREE.Mesh(sGeo, sMat1);
        const p2 = new THREE.Mesh(sGeo, sMat2);
        p1.position.set(x1, y, z1);
        p2.position.set(x2, y, z2);
        group.add(p1, p2);

        const rungGeo = new THREE.CylinderGeometry(0.06, 0.06, r * 2, 10);
        const rungMat = new THREE.MeshStandardMaterial({ color: baseColors[i % baseColors.length] });
        const rung = new THREE.Mesh(rungGeo, rungMat);
        rung.position.set(0, y, 0);
        rung.rotation.z = Math.PI / 2;
        rung.rotation.y = -a;
        group.add(rung);

        disposables.push(() => { sGeo.dispose(); sMat1.dispose(); sMat2.dispose(); rungGeo.dispose(); rungMat.dispose(); });
      }

      tickScene = (t) => {
        group.rotation.y = t * 0.55;
      };
    }

    const dom = renderer.domElement;
    const onDown = (e: PointerEvent) => {
      orbitRef.current.dragging = true;
      orbitRef.current.lastX = e.clientX;
      orbitRef.current.lastY = e.clientY;
    };
    const onMove = (e: PointerEvent) => {
      if (!orbitRef.current.dragging) return;
      const dx = e.clientX - orbitRef.current.lastX;
      const dy = e.clientY - orbitRef.current.lastY;
      orbitRef.current.lastX = e.clientX;
      orbitRef.current.lastY = e.clientY;
      orbitRef.current.theta -= dx * 0.008;
      orbitRef.current.phi = Math.max(0.22, Math.min(Math.PI - 0.22, orbitRef.current.phi - dy * 0.008));
      updateCamera();
    };
    const onUp = () => { orbitRef.current.dragging = false; };
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      orbitRef.current.radius = Math.max(6, Math.min(28, orbitRef.current.radius + e.deltaY * 0.01));
      updateCamera();
    };

    dom.addEventListener('pointerdown', onDown);
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    dom.addEventListener('wheel', onWheel, { passive: false });

    const ro = new ResizeObserver(() => {
      const nw = Math.max(240, host.clientWidth);
      const nh = Math.max(240, host.clientHeight || 360);
      camera.aspect = nw / nh;
      camera.updateProjectionMatrix();
      renderer.setSize(nw, nh);
    });
    ro.observe(host);

    let raf = 0;
    let simTime = 0;
    let last = performance.now();
    const animate = (now: number) => {
      raf = window.requestAnimationFrame(animate);
      const dt = Math.min(0.05, (now - last) * 0.001);
      last = now;
      if (playingRef.current) simTime += dt * speedRef.current;
      tickScene(simTime);
      renderer.render(scene, camera);
    };
    raf = window.requestAnimationFrame(animate);

    return () => {
      window.cancelAnimationFrame(raf);
      ro.disconnect();
      dom.removeEventListener('pointerdown', onDown);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      dom.removeEventListener('wheel', onWheel);
      disposables.forEach((d) => d());
      renderer.dispose();
    };
  }, [sceneId, elementIdx]);

  const currentEl = ELEMENTS[elementIdx] || ELEMENTS[1];

  const askSummary =
    sceneId === 'solar'
      ? 'Explain Kepler’s laws and why inner planets orbit faster than outer planets.'
      : sceneId === 'atom'
        ? `Explain ${currentEl.name} (${currentEl.symbol}) electron shells [${currentEl.shells.join(', ')}] and bonding behavior.`
        : sceneId === 'waves'
          ? 'Explain constructive and destructive interference in two-source wave patterns.'
          : 'Explain how DNA base-pairing stabilizes the double helix structure.';

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-[var(--clavion-surface-subtle)] overflow-x-auto max-w-full">
          {(
            [
              { id: 'solar', label: 'Solar System', icon: Orbit },
              { id: 'atom', label: 'Bohr Atom', icon: Atom },
              { id: 'waves', label: 'Wave Lab', icon: Waves },
              { id: 'dna', label: 'DNA Helix', icon: Globe2 },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            const active = sceneId === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setSceneId(item.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap cursor-pointer transition-colors ${
                  active
                    ? 'bg-[var(--clavion-surface)] text-[var(--clavion-ink)]'
                    : 'text-[var(--clavion-ink-muted)] hover:text-[var(--clavion-ink)]'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setPlaying((p) => !p)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[var(--clavion-border)] text-xs font-medium text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface-hover)] cursor-pointer"
          >
            {playing ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
            <span>{playing ? 'Pause' : 'Play'}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              orbitRef.current.theta = 0.45;
              orbitRef.current.phi = 0.92;
              orbitRef.current.radius = sceneId === 'solar' ? 17 : 13;
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[var(--clavion-border)] text-xs font-medium text-[var(--clavion-ink)] hover:bg-[var(--clavion-surface-hover)] cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset view</span>
          </button>
        </div>
      </div>

      <div className="relative w-full h-[340px] sm:h-[380px] rounded-2xl border border-[var(--clavion-border)] overflow-hidden bg-[var(--clavion-bg)]">
        <div
          ref={mountRef}
          className="w-full h-full cursor-grab active:cursor-grabbing"
          aria-label="Interactive 3D Virtual Lab viewport"
        />
        {webglError && (
          <div className="absolute inset-0 flex items-center justify-center p-6 text-center text-xs text-[var(--clavion-ink-muted)] bg-[var(--clavion-surface)]">
            {webglError}
          </div>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-4 border-t border-[var(--clavion-border)] pt-3">
        <div className="flex flex-wrap items-center gap-4 text-xs">
          <label className="flex items-center gap-2 text-[var(--clavion-ink-muted)]">
            <span>Speed</span>
            <input
              type="range"
              min="0.2"
              max="2.5"
              step="0.1"
              value={speed}
              onChange={(e) => setSpeed(Number(e.target.value))}
              className="w-24 accent-[var(--clavion-accent)]"
            />
            <span className="font-mono tabular-nums text-[var(--clavion-ink)]">{speed.toFixed(1)}×</span>
          </label>

          {sceneId === 'waves' && (
            <label className="flex items-center gap-2 text-[var(--clavion-ink-muted)]">
              <span>Amplitude</span>
              <input
                type="range"
                min="0.3"
                max="2.2"
                step="0.1"
                value={amplitude}
                onChange={(e) => setAmplitude(Number(e.target.value))}
                className="w-24 accent-[var(--clavion-accent)]"
              />
              <span className="font-mono tabular-nums text-[var(--clavion-ink)]">{amplitude.toFixed(1)}</span>
            </label>
          )}

          {sceneId === 'atom' && (
            <div className="flex items-center gap-1.5">
              {ELEMENTS.map((el, i) => (
                <button
                  key={el.symbol}
                  type="button"
                  onClick={() => setElementIdx(i)}
                  className={`px-2.5 py-1 rounded-md text-xs font-medium cursor-pointer border transition-colors ${
                    elementIdx === i
                      ? 'border-[var(--clavion-accent)] bg-[var(--clavion-accent-soft)] text-[var(--clavion-accent-ink)]'
                      : 'border-[var(--clavion-border)] text-[var(--clavion-ink-muted)] hover:text-[var(--clavion-ink)]'
                  }`}
                >
                  {el.symbol}
                </button>
              ))}
            </div>
          )}
        </div>

        {onAskClavion && (
          <button
            type="button"
            onClick={() => onAskClavion(askSummary)}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[var(--clavion-accent)] text-[var(--clavion-accent-contrast)] text-xs font-medium hover:bg-[var(--clavion-accent-hover)] cursor-pointer whitespace-nowrap"
          >
            <MessageSquarePlus className="w-3.5 h-3.5" />
            <span>Ask Clavion</span>
          </button>
        )}
      </div>

      <p className="text-xs text-[var(--clavion-ink-muted)]">
        {sceneId === 'atom'
          ? `${currentEl.name} · Atomic number ${currentEl.protons} · Shells ${currentEl.shells.join(' / ')} — ${currentEl.note}`
          : 'Drag to orbit 360° and scroll to zoom. Switch labs above to inspect physics, astronomy, and molecular biology.'}
      </p>
    </div>
  );
}
