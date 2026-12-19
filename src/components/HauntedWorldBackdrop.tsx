import { useEffect, useRef, useState } from 'react';

const CASTLE_MOON_IMG =
  '/assets/aistudio/obU6Bb6iIJ0ZuVHSGlUIuyBtDR5uT-Vxrv8AGWTgnVb3kgGxUZ80mdy3VXDb3ciVjrDkRZpXXjFdyar1bQaQZq_CVIt47GSrkwRavX6lmAlzMo6YCO8yyzs-P1VdT3G6ezZShYuD6tpOUr3mHC1Xmpqxmc2Pk2jNbjSz9PeN0K3avx3_LDiJ1UlvarcJ-3zU_46e3859f.jpg';
const HAUNTED_FOREST_IMG =
  '/assets/aistudio/ZWweDmhN6IMOdbBE0ubC2xtnXYScdK3jyV8yuVrGd_dyep8yOpezp-HjUPeqoPEs9_ELF8JdOfhOtCtPWi_hAxOv3XPljV3UaQxoz07knyhwfDBqeQAVRda2C3U4C_ADS8rnQqbTar85-Tyi18Oth61arLRjpL2vHu0crXM5eybszcoSzVY6HNVExIzmCFS3_0591e47a.jpg';
const GHOST_SILHOUETTE_IMG =
  '/assets/aistudio/XM5TJIXqtqm9Hj-3A3MclNRS5EdX5HiQhBgsThFJpj0dMtpzXLZdyDafDIMw2R8yp1l2INjPrT7gwBdVq2PCz7V1hS0d4cpC98isrR5AdYwZ34FrE1jgm55ewCebF6W4JzsLrmR7hZ11B-BglLMK9YsVQlvNvE4y-5MUj0yAXC2No9A2PMwykgdiE8G39L2t_197b1611.jpg';

interface HauntedWorldBackdropProps {
  /** Dim ambient motion & scenic brightness when active conversation is in view */
  dimmed?: boolean;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  depth: number;
  size: number;
  alpha: number;
  phase: number;
  kind: 'ember' | 'spectral' | 'ash';
}

interface CloudBank {
  x: number;
  y: number;
  rx: number;
  ry: number;
  speed: number;
  alpha: number;
}

interface LightningSegment {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  width: number;
}

function createLightningBolt(startX: number, endY: number): LightningSegment[] {
  const segments: LightningSegment[] = [];
  let cx = startX;
  let cy = 0;
  const steps = 11;
  const dy = endY / steps;

  for (let i = 0; i < steps; i += 1) {
    const nx = cx + (Math.random() - 0.5) * 76;
    const ny = cy + dy * (0.8 + Math.random() * 0.4);
    segments.push({
      x1: cx,
      y1: cy,
      x2: nx,
      y2: ny,
      width: Math.max(0.8, 2.8 - i * 0.16),
    });

    if (i > 1 && i < 8 && Math.random() < 0.44) {
      let bx = nx;
      let by = ny;
      for (let b = 0; b < 3; b += 1) {
        const bnx = bx + (Math.random() - 0.5) * 62;
        const bny = by + dy * (0.55 + Math.random() * 0.35);
        segments.push({
          x1: bx,
          y1: by,
          x2: bnx,
          y2: bny,
          width: 0.95,
        });
        bx = bnx;
        by = bny;
      }
    }
    cx = nx;
    cy = ny;
  }
  return segments;
}

export function HauntedWorldBackdrop({ dimmed = false }: HauntedWorldBackdropProps) {
  const [isDarkTheme, setIsDarkTheme] = useState<boolean>(() =>
    typeof document !== 'undefined' ? document.documentElement.classList.contains('dark') : true,
  );
  const [ghostOpacity, setGhostOpacity] = useState(0.2);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const castlePlateRef = useRef<HTMLDivElement | null>(null);
  const forestPlateRef = useRef<HTMLDivElement | null>(null);
  const ghostPlateRef = useRef<HTMLDivElement | null>(null);
  const dimmedRef = useRef(dimmed);
  dimmedRef.current = dimmed;

  useEffect(() => {
    const root = document.documentElement;
    const sync = () => setIsDarkTheme(root.classList.contains('dark'));
    sync();
    const obs = new MutationObserver(sync);
    obs.observe(root, { attributes: true, attributeFilter: ['class'] });
    return () => obs.disconnect();
  }, []);

  // Mysterious ghostly silhouette appearing and fading among distant trees
  useEffect(() => {
    if (!isDarkTheme) {
      setGhostOpacity(0);
      return;
    }
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) {
      setGhostOpacity(0.18);
      return;
    }

    let revealTimer: number | null = null;
    let hideTimer: number | null = null;

    const scheduleNext = (delayMs: number) => {
      revealTimer = window.setTimeout(() => {
        if (!dimmedRef.current) {
          setGhostOpacity(0.34);
          hideTimer = window.setTimeout(() => {
            setGhostOpacity(0.08);
            scheduleNext(9000 + Math.random() * 7500);
          }, 4200);
        } else {
          setGhostOpacity(0);
          scheduleNext(10000);
        }
      }, delayMs);
    };

    setGhostOpacity(0.22);
    scheduleNext(2400);
    return () => {
      if (revealTimer) window.clearTimeout(revealTimer);
      if (hideTimer) window.clearTimeout(hideTimer);
    };
  }, [isDarkTheme]);

  // Real-time 2D Canvas Engine: moon corona, clouds, dimensional portal, wind-swaying branches, ruins, fog, particles & lightning
  useEffect(() => {
    if (!isDarkTheme) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let width = window.innerWidth;
    let height = window.innerHeight;
    let dpr = Math.min(window.devicePixelRatio || 1, 1.5);

    const resize = () => {
      const box = canvas.parentElement?.getBoundingClientRect();
      width = Math.max(320, Math.round(box?.width || window.innerWidth));
      height = Math.max(320, Math.round(box?.height || window.innerHeight));
      dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();

    const particles: Particle[] = Array.from({ length: 48 }, (_, idx) => {
      const kind: Particle['kind'] =
        idx % 4 === 0 ? 'ember' : idx % 3 === 0 ? 'spectral' : 'ash';
      const depth = 0.25 + Math.random() * 0.9;
      return {
        x: Math.random() * width,
        y: Math.random() * height,
        vx: (Math.random() - 0.5) * 11 * depth,
        vy:
          kind === 'ember'
            ? -(10 + Math.random() * 16) * depth
            : -(3 + Math.random() * 7) * depth,
        depth,
        size: kind === 'ember' ? 1.1 + Math.random() * 1.6 : 0.9 + Math.random() * 1.7,
        alpha: 0.24 + Math.random() * 0.42,
        phase: Math.random() * Math.PI * 2,
        kind,
      };
    });

    const clouds: CloudBank[] = Array.from({ length: 6 }, (_, i) => ({
      x: (i / 6) * (width + 420) - 210,
      y: height * (0.09 + (i % 3) * 0.08),
      rx: 160 + (i % 3) * 85,
      ry: 32 + (i % 3) * 14,
      speed: 5.5 + (i % 3) * 3.5,
      alpha: 0.16 + (i % 3) * 0.06,
    }));

    const pointer = { x: 0, y: 0, tx: 0, ty: 0 };
    const onPointerMove = (e: PointerEvent) => {
      pointer.tx = (e.clientX / Math.max(1, window.innerWidth) - 0.5) * 2;
      pointer.ty = (e.clientY / Math.max(1, window.innerHeight) - 0.5) * 2;
    };
    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('resize', resize);

    let lightningFlash = 0;
    let lightningBolt: LightningSegment[] = [];
    let nextLightningAt = performance.now() + 5500 + Math.random() * 4500;

    let rafId = 0;
    let lastMs = performance.now();

    const renderFrame = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastMs) * 0.001));
      lastMs = now;
      const t = now * 0.001;
      const isDimmed = dimmedRef.current;
      const dimFactor = isDimmed ? 0.42 : 1.0;

      // Smooth pointer parallax
      pointer.x += (pointer.tx - pointer.x) * (1 - Math.exp(-4.5 * dt));
      pointer.y += (pointer.ty - pointer.y) * (1 - Math.exp(-4.5 * dt));

      // Apply slow cinematic camera drift + mouse parallax to scenic plates
      const camX = Math.sin(t * 0.13) * 9;
      const camY = Math.cos(t * 0.09) * 5;
      if (castlePlateRef.current) {
        const x = (camX * 0.65 - pointer.x * 12).toFixed(2);
        const y = (camY * 0.65 - pointer.y * 8).toFixed(2);
        castlePlateRef.current.style.transform = `translate3d(${x}px, ${y}px, 0) scale(1.06)`;
      }
      if (forestPlateRef.current) {
        const x = (camX * 1.2 - pointer.x * 22).toFixed(2);
        const y = (camY * 0.9 - pointer.y * 14).toFixed(2);
        forestPlateRef.current.style.transform = `translate3d(${x}px, ${y}px, 0) scale(1.09)`;
      }
      if (ghostPlateRef.current) {
        const x = (-pointer.x * 16 + Math.sin(t * 0.5) * 6).toFixed(2);
        const y = (-pointer.y * 9 + Math.cos(t * 0.4) * 3).toFixed(2);
        ghostPlateRef.current.style.transform = `translate3d(${x}px, ${y}px, 0) scale(1.05)`;
      }

      ctx.clearRect(0, 0, width, height);

      // Trigger occasional distant lightning
      if (!prefersReduced && !isDimmed && now >= nextLightningAt) {
        lightningFlash = 1.0;
        const originX = width * (0.16 + Math.random() * 0.68);
        lightningBolt = createLightningBolt(originX, height * (0.34 + Math.random() * 0.16));
        nextLightningAt = now + 12500 + Math.random() * 10000;
        window.dispatchEvent(new CustomEvent('clavion:lightning', { detail: { intensity: 1 } }));
      }
      if (lightningFlash > 0) {
        lightningFlash = Math.max(0, lightningFlash - dt * 2.8);
      }

      // 1. Crimson Blood-Moon Atmospheric Glow & Supernatural Rift Halo
      const isMobilePortrait = width < 640;
      const moonX = (isMobilePortrait ? width * 0.64 : width * 0.59) - pointer.x * 10;
      const moonY = (isMobilePortrait ? height * 0.18 : height * 0.24) - pointer.y * 7;
      const pulse = 0.88 + Math.sin(t * 0.9) * 0.12;
      const corona = ctx.createRadialGradient(
        moonX,
        moonY,
        12,
        moonX,
        moonY,
        Math.max(width, height) * 0.44,
      );
      corona.addColorStop(0, `rgba(180, 16, 16, ${(0.28 * pulse * dimFactor).toFixed(3)})`);
      corona.addColorStop(0.45, `rgba(118, 84, 184, ${(0.1 * dimFactor).toFixed(3)})`);
      corona.addColorStop(1, 'rgba(5, 5, 7, 0)');
      ctx.fillStyle = corona;
      ctx.fillRect(0, 0, width, height);

      // Subtle dimensional energy phenomenon behind upper-center skyline
      const portalX = width * 0.5 - pointer.x * 8;
      const portalY = height * (isMobilePortrait ? 0.26 : 0.34) - pointer.y * 6;
      const portalRadius = Math.min(width, height) * (0.28 + Math.sin(t * 0.7) * 0.02);
      const portalGrad = ctx.createRadialGradient(
        portalX,
        portalY,
        portalRadius * 0.12,
        portalX,
        portalY,
        portalRadius,
      );
      portalGrad.addColorStop(0, `rgba(118, 84, 184, ${(0.11 * dimFactor).toFixed(3)})`);
      portalGrad.addColorStop(0.55, `rgba(166, 207, 255, ${(0.045 * dimFactor).toFixed(3)})`);
      portalGrad.addColorStop(1, 'rgba(5, 5, 7, 0)');
      ctx.fillStyle = portalGrad;
      ctx.fillRect(0, 0, width, height);

      // Subtle diagonal spectral light rays penetrating canopy
      ctx.save();
      for (let r = 0; r < 3; r += 1) {
        const shift = Math.sin(t * 0.24 + r * 2.1) * 34;
        const rx = width * (0.2 + r * 0.28) + shift - pointer.x * 14;
        const rayGrad = ctx.createLinearGradient(rx, 0, rx + 96, height * 0.86);
        rayGrad.addColorStop(0, `rgba(166, 207, 255, ${(0.042 * dimFactor).toFixed(4)})`);
        rayGrad.addColorStop(0.58, `rgba(118, 84, 184, ${(0.024 * dimFactor).toFixed(4)})`);
        rayGrad.addColorStop(1, 'rgba(5, 5, 7, 0)');
        ctx.fillStyle = rayGrad;
        ctx.beginPath();
        ctx.moveTo(rx - 30, 0);
        ctx.lineTo(rx + 46, 0);
        ctx.lineTo(rx + 195, height * 0.88);
        ctx.lineTo(rx + 28, height * 0.88);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();

      // 2. Subtle distant lightning sky illumination & faint high cloud fork
      if (lightningFlash > 0.02) {
        const skyFlash = ctx.createRadialGradient(
          width * 0.5,
          height * 0.14,
          10,
          width * 0.5,
          height * 0.26,
          width * 0.72,
        );
        skyFlash.addColorStop(0, `rgba(166, 207, 255, ${(lightningFlash * 0.2).toFixed(3)})`);
        skyFlash.addColorStop(0.55, `rgba(118, 84, 184, ${(lightningFlash * 0.08).toFixed(3)})`);
        skyFlash.addColorStop(1, 'rgba(5, 5, 7, 0)');
        ctx.fillStyle = skyFlash;
        ctx.fillRect(0, 0, width, height);

        ctx.save();
        ctx.strokeStyle = `rgba(195, 224, 255, ${(lightningFlash * 0.42).toFixed(3)})`;
        ctx.shadowColor = '#A6CFFF';
        ctx.shadowBlur = 10;
        for (const seg of lightningBolt) {
          ctx.lineWidth = seg.width * 0.65;
          ctx.beginPath();
          ctx.moveTo(seg.x1, seg.y1);
          ctx.lineTo(seg.x2, seg.y2);
          ctx.stroke();
        }
        ctx.restore();
      }

      // 3. Slowly moving dark storm clouds brushing past the blood-red moon
      for (const cloud of clouds) {
        cloud.x += cloud.speed * dt * (prefersReduced ? 0 : 1);
        if (cloud.x - cloud.rx > width + 180) {
          cloud.x = -cloud.rx - 140;
        }
        const grad = ctx.createRadialGradient(
          cloud.x - pointer.x * 8,
          cloud.y,
          cloud.rx * 0.15,
          cloud.x - pointer.x * 8,
          cloud.y,
          cloud.rx,
        );
        grad.addColorStop(0, `rgba(8, 7, 13, ${(cloud.alpha * 1.05).toFixed(3)})`);
        grad.addColorStop(1, 'rgba(5, 5, 7, 0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.ellipse(cloud.x - pointer.x * 8, cloud.y, cloud.rx, cloud.ry, 0, 0, Math.PI * 2);
        ctx.fill();
      }

      // 4. Two smooth volumetric mist ribbons drifting across lower horizon
      for (let layer = 0; layer < 2; layer += 1) {
        const yBase = height * (0.68 + layer * 0.14);
        const drift = ((t * (14 + layer * 8)) % (width * 1.4)) - width * 0.2;
        for (let copy = -1; copy <= 1; copy += 1) {
          const fx = drift + copy * width * 0.9;
          const fogGrad = ctx.createRadialGradient(fx, yBase, 24, fx, yBase, width * 0.48);
          const fogAlpha = (0.095 - layer * 0.02) * dimFactor;
          fogGrad.addColorStop(0, `rgba(166, 207, 255, ${fogAlpha.toFixed(3)})`);
          fogGrad.addColorStop(0.48, `rgba(118, 84, 184, ${(fogAlpha * 0.5).toFixed(3)})`);
          fogGrad.addColorStop(1, 'rgba(5, 5, 7, 0)');
          ctx.fillStyle = fogGrad;
          ctx.beginPath();
          ctx.ellipse(fx, yBase, width * 0.5, height * 0.14, 0, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // 6. Drifting supernatural embers, spectral motes & mysterious ash across depths
      for (const p of particles) {
        if (!prefersReduced) {
          p.x += (p.vx + Math.sin(t * 0.85 + p.phase) * 10) * dt;
          p.y += p.vy * dt;
          if (p.y < -12) {
            p.y = height + 12;
            p.x = Math.random() * width;
          }
          if (p.x < -16) p.x = width + 16;
          if (p.x > width + 16) p.x = -16;
        }
        const px = p.x - pointer.x * 26 * p.depth;
        const py = p.y - pointer.y * 16 * p.depth;
        const flicker = 0.55 + Math.sin(t * 2.4 + p.phase) * 0.45;
        const alpha = p.alpha * flicker * (isDimmed ? 0.4 : 0.96);

        ctx.beginPath();
        if (p.kind === 'ember') {
          ctx.fillStyle = `rgba(226, 56, 42, ${alpha.toFixed(3)})`;
        } else if (p.kind === 'spectral') {
          ctx.fillStyle = `rgba(166, 207, 255, ${(alpha * 0.85).toFixed(3)})`;
        } else {
          ctx.fillStyle = `rgba(196, 188, 218, ${(alpha * 0.55).toFixed(3)})`;
        }
        ctx.arc(px, py, p.size * (0.75 + p.depth * 0.55), 0, Math.PI * 2);
        ctx.fill();
      }

      // 7. Mouse-following spectral lantern aura
      const lanternX = width * 0.5 + pointer.x * width * 0.35;
      const lanternY = height * 0.5 + pointer.y * height * 0.35;
      const lanternGrad = ctx.createRadialGradient(lanternX, lanternY, 0, lanternX, lanternY, 270);
      lanternGrad.addColorStop(0, `rgba(118, 84, 184, ${(0.095 * dimFactor).toFixed(3)})`);
      lanternGrad.addColorStop(0.55, `rgba(166, 207, 255, ${(0.032 * dimFactor).toFixed(3)})`);
      lanternGrad.addColorStop(1, 'rgba(5, 5, 7, 0)');
      ctx.fillStyle = lanternGrad;
      ctx.fillRect(0, 0, width, height);

      if (!prefersReduced) {
        rafId = requestAnimationFrame(renderFrame);
      }
    };

    if (prefersReduced) {
      renderFrame(performance.now());
    } else {
      rafId = requestAnimationFrame(renderFrame);
    }

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('resize', resize);
    };
  }, [isDarkTheme]);

  if (!isDarkTheme) return null;

  return (
    <div
      className="pointer-events-none absolute inset-0 z-0 overflow-hidden select-none bg-[#050507]"
      aria-hidden="true"
      data-testid="haunted-world-backdrop"
    >
      {/* Layer 1: Gothic Castle & Blood-Red Moon — clean atmospheric upper horizon */}
      <div
        ref={castlePlateRef}
        className="clavion-castle-plate absolute inset-x-0 top-0 h-[56%] sm:h-[82%] bg-cover will-change-transform transition-opacity duration-700"
        style={{
          backgroundImage: `url(${CASTLE_MOON_IMG})`,
          opacity: dimmed ? 0.24 : 0.9,
          filter: 'contrast(1.12) saturate(1.18) brightness(0.95)',
        }}
      />

      {/* Layer 2: Haunted Forest Horizon — clean feathered obsidian perimeter without grey blend seams */}
      <div
        ref={forestPlateRef}
        className="clavion-forest-plate absolute inset-x-0 bottom-0 h-[54%] bg-cover bg-bottom will-change-transform transition-opacity duration-700"
        style={{
          backgroundImage: `url(${HAUNTED_FOREST_IMG})`,
          opacity: dimmed ? 0.1 : 0.34,
          filter: 'contrast(1.15) saturate(0.45) brightness(0.7)',
        }}
      />

      {/* Layer 3: Subtle Ghostly Silhouette in distant lower-right mist */}
      <div
        ref={ghostPlateRef}
        className="clavion-ghost-plate absolute right-0 bottom-[6%] h-[52%] w-[46%] sm:w-[32%] bg-cover bg-center will-change-transform transition-opacity duration-[1600ms]"
        style={{
          backgroundImage: `url(${GHOST_SILHOUETTE_IMG})`,
          opacity: dimmed ? 0 : ghostOpacity * 0.55,
          filter: 'contrast(1.12) brightness(0.78)',
        }}
      />

      {/* Layer 4: Real-time 2D Canvas atmospheric fog, portal rift, clouds, particles & distant lightning */}
      <canvas ref={canvasRef} className="absolute inset-0 w-full h-full" />

      {/* Layer 5: Measured Linear Obsidian Scrim & Perimeter Vignette — protects typography while framing moon & spires */}
      <div
        className="absolute inset-0 transition-opacity duration-500"
        style={{
          background: dimmed
            ? 'radial-gradient(circle at 50% 38%, rgba(8,9,10,0.82) 0%, rgba(8,9,10,0.94) 76%, #08090A 100%)'
            : 'radial-gradient(ellipse 60% 52% at 50% 44%, rgba(8,9,10,0.68) 0%, rgba(8,9,10,0.48) 54%, rgba(8,9,10,0.88) 100%)',
        }}
      />
      <div
        className="absolute inset-x-0 bottom-0 h-[40%]"
        style={{
          background: 'linear-gradient(to top, rgba(8,9,10,0.96) 0%, rgba(8,9,10,0.62) 55%, rgba(8,9,10,0) 100%)',
        }}
      />
    </div>
  );
}
