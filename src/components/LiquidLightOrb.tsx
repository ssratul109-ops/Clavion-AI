import { useEffect, useRef } from 'react';
import { COSMIC_MOOD_STYLES, lerpRgb, type CosmicMood } from '../lib/cosmicEngine';

interface LiquidLightOrbProps {
  mood: CosmicMood;
  isDark: boolean;
  size?: number;
  energyRef?: { current: number };
  onClick?: () => void;
  label?: string;
}

export function LiquidLightOrb({
  mood,
  isDark,
  size = 152,
  energyRef,
  onClick,
  label = 'Clavion living core',
}: LiquidLightOrbProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const moodRef = useRef<CosmicMood>(mood);
  const darkRef = useRef<boolean>(isDark);
  const pointerTiltRef = useRef<{ x: number; y: number; hovered: boolean }>({
    x: 0,
    y: 0,
    hovered: false,
  });

  useEffect(() => {
    moodRef.current = mood;
  }, [mood]);

  useEffect(() => {
    darkRef.current = isDark;
  }, [isDark]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const reduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    const pad = Math.round(size * 0.65);
    const total = size + pad * 2;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.floor(total * dpr);
    canvas.height = Math.floor(total * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const cx = total / 2;
    const cy = total / 2;
    const baseR = size * 0.43;

    const initialStyle = COSMIC_MOOD_STYLES[moodRef.current];
    let curCore: [number, number, number] = [...initialStyle.orbCore];
    let curMid: [number, number, number] = [...initialStyle.orbMid];
    let curEdge: [number, number, number] = [...initialStyle.orbEdge];
    let curSpeed = initialStyle.speed;
    let curMorph = initialStyle.morphFreq;
    let smoothEnergy = 0;

    // Tiny orbital stardust motes around the living orb
    const motes = Array.from({ length: 14 }, (_, i) => ({
      angle: (Math.PI * 2 * i) / 14 + Math.random() * 0.3,
      orbit: 1.18 + (i % 3) * 0.16 + Math.random() * 0.08,
      speed: (0.28 + Math.random() * 0.4) * (i % 2 === 0 ? 1 : -1),
      r: 0.9 + Math.random() * 1.4,
      phase: Math.random() * Math.PI * 2,
      tilt: 0.55 + Math.random() * 0.45,
    }));

    const traceBlob = (time: number, radiusScale: number, phaseShift: number, wobbleAmp: number) => {
      const steps = 64;
      const pts: Array<{ x: number; y: number }> = [];
      for (let i = 0; i < steps; i++) {
        const a = (i / steps) * Math.PI * 2;
        const w =
          Math.sin(a * 2 + time * 1.1 + phaseShift) * 0.036 +
          Math.cos(a * 3 - time * 0.85 * curMorph + phaseShift * 1.3) * 0.03 +
          Math.sin(a * 5 + time * 1.45 * curMorph) * 0.016 +
          Math.cos(a * 7 - time * 0.95) * 0.008;
        const r = baseR * radiusScale * (1 + w * wobbleAmp);
        pts.push({
          x: cx + Math.cos(a) * r + pointerTiltRef.current.x * 5,
          y: cy + Math.sin(a) * r + pointerTiltRef.current.y * 5,
        });
      }
      ctx.beginPath();
      const last = pts[steps - 1];
      const first = pts[0];
      ctx.moveTo((last.x + first.x) * 0.5, (last.y + first.y) * 0.5);
      for (let i = 0; i < steps; i++) {
        const curr = pts[i];
        const next = pts[(i + 1) % steps];
        ctx.quadraticCurveTo(curr.x, curr.y, (curr.x + next.x) * 0.5, (curr.y + next.y) * 0.5);
      }
      ctx.closePath();
    };

    const rgb = (c: [number, number, number], a: number) =>
      `rgba(${Math.round(c[0])},${Math.round(c[1])},${Math.round(c[2])},${a})`;

    let t = 0;
    let rafId = 0;
    let lastTs = performance.now();

    const drawFrame = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTs) / 1000));
      lastTs = now;

      const target = COSMIC_MOOD_STYLES[moodRef.current];
      const lerpRate = Math.min(1, dt * 2.8);
      curCore = lerpRgb(curCore, target.orbCore, lerpRate);
      curMid = lerpRgb(curMid, target.orbMid, lerpRate);
      curEdge = lerpRgb(curEdge, target.orbEdge, lerpRate);
      curSpeed += (target.speed - curSpeed) * lerpRate;
      curMorph += (target.morphFreq - curMorph) * lerpRate;

      const targetEnergy = energyRef?.current ?? 0;
      smoothEnergy += (targetEnergy - smoothEnergy) * Math.min(1, dt * 8);
      if (energyRef && energyRef.current > 0) {
        energyRef.current = Math.max(0, energyRef.current - dt * 1.4);
      }

      const hoverBoost = pointerTiltRef.current.hovered ? 0.14 : 0;
      if (!reduced) {
        t += dt * (curSpeed + smoothEnergy * 1.6 + hoverBoost);
      }

      ctx.clearRect(0, 0, total, total);
      const dark = darkRef.current;
      const pulseScale = 1 + Math.sin(t * 1.3) * 0.032 + smoothEnergy * 0.09 + hoverBoost * 0.25;
      const wobbleAmp = 0.88 + smoothEnergy * 0.72 + (moodRef.current === 'thinking' ? 0.35 : 0);

      // 1. Wide atmospheric aurora halo
      const haloR = baseR * (2.35 + smoothEnergy * 0.45);
      const halo = ctx.createRadialGradient(cx, cy, baseR * 0.3, cx, cy, haloR);
      halo.addColorStop(0, rgb(curMid, dark ? 0.38 : 0.32));
      halo.addColorStop(0.45, rgb(curEdge, dark ? 0.16 : 0.14));
      halo.addColorStop(1, rgb(curEdge, 0));
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(cx, cy, haloR, 0, Math.PI * 2);
      ctx.fill();

      // 2. Orbiting starlight filaments (back half)
      ctx.save();
      for (let i = 0; i < motes.length; i++) {
        const m = motes[i];
        const a = m.angle + t * m.speed * 0.65;
        const depth = Math.sin(a);
        if (depth >= 0) continue;
        const rx = baseR * m.orbit * (1 + smoothEnergy * 0.16);
        const ry = rx * m.tilt;
        const mx = cx + Math.cos(a) * rx;
        const my = cy + Math.sin(a) * ry * 0.52 + Math.cos(a * 0.7 + m.phase) * baseR * 0.25;
        const twinkle = 0.4 + Math.abs(Math.sin(t * 1.8 + m.phase)) * 0.6;
        ctx.fillStyle = rgb(curCore, (dark ? 0.68 : 0.75) * twinkle);
        ctx.beginPath();
        ctx.arc(mx, my, m.r * (0.7 + smoothEnergy * 0.25), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();

      // 3. Soft translucent outer veil shell
      ctx.save();
      traceBlob(t * 0.72, pulseScale * 1.14, 1.4, wobbleAmp * 1.25);
      ctx.fillStyle = rgb(curEdge, dark ? 0.18 : 0.16);
      ctx.fill();
      ctx.restore();

      // 4. Primary liquid light orb body + clipped aurora caustics
      ctx.save();
      traceBlob(t, pulseScale, 0, wobbleAmp);
      const baseGrad = ctx.createRadialGradient(
        cx - baseR * 0.24,
        cy - baseR * 0.28,
        baseR * 0.08,
        cx,
        cy,
        baseR * pulseScale * 1.15,
      );
      baseGrad.addColorStop(0, rgb(curCore, dark ? 0.96 : 0.98));
      baseGrad.addColorStop(0.45, rgb(curMid, dark ? 0.92 : 0.88));
      baseGrad.addColorStop(0.86, rgb(curEdge, dark ? 0.88 : 0.82));
      baseGrad.addColorStop(1, rgb(curEdge, dark ? 0.55 : 0.58));
      ctx.fillStyle = baseGrad;
      ctx.fill();

      ctx.clip();

      // Flowing internal liquid aurora ribbons
      const oldComp = ctx.globalCompositeOperation;
      ctx.globalCompositeOperation = dark ? 'screen' : 'lighter';
      for (let i = 0; i < 3; i++) {
        const ang = t * (0.68 + i * 0.24) + i * 2.1;
        const ox = cx + Math.cos(ang) * baseR * 0.34;
        const oy = cy + Math.sin(ang * 1.15) * baseR * 0.3;
        const gr = baseR * (0.85 + Math.sin(t + i) * 0.12);
        const lobe = ctx.createRadialGradient(ox, oy, 0, ox, oy, gr);
        const col = i === 0 ? curCore : i === 1 ? curMid : curEdge;
        lobe.addColorStop(0, rgb(col, dark ? 0.62 : 0.42));
        lobe.addColorStop(0.55, rgb(col, dark ? 0.2 : 0.14));
        lobe.addColorStop(1, rgb(col, 0));
        ctx.fillStyle = lobe;
        ctx.beginPath();
        ctx.arc(ox, oy, gr, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalCompositeOperation = oldComp;

      // Delicate luminous pearl rim highlight along top-left crescent
      const rim = ctx.createRadialGradient(
        cx - baseR * 0.36,
        cy - baseR * 0.42,
        baseR * 0.02,
        cx - baseR * 0.25,
        cy - baseR * 0.3,
        baseR * 0.62,
      );
      rim.addColorStop(0, 'rgba(255,255,255,0.88)');
      rim.addColorStop(0.42, 'rgba(255,255,255,0.28)');
      rim.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = rim;
      ctx.beginPath();
      ctx.arc(cx - baseR * 0.2, cy - baseR * 0.24, baseR * 0.62, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();

      // Thin iridescent contour edge
      ctx.save();
      traceBlob(t, pulseScale, 0, wobbleAmp);
      ctx.strokeStyle = dark ? 'rgba(255,255,255,0.34)' : 'rgba(255,255,255,0.72)';
      ctx.lineWidth = 1.1;
      ctx.stroke();
      ctx.restore();

      // 5. Front orbiting stardust motes
      ctx.save();
      for (let i = 0; i < motes.length; i++) {
        const m = motes[i];
        const a = m.angle + t * m.speed * 0.65;
        const depth = Math.sin(a);
        if (depth < 0) continue;
        const rx = baseR * m.orbit * (1 + smoothEnergy * 0.16);
        const ry = rx * m.tilt;
        const mx = cx + Math.cos(a) * rx;
        const my = cy + Math.sin(a) * ry * 0.52 + Math.cos(a * 0.7 + m.phase) * baseR * 0.25;
        const twinkle = 0.55 + Math.abs(Math.sin(t * 2.1 + m.phase)) * 0.45;
        ctx.fillStyle = rgb(curCore, (dark ? 0.92 : 0.85) * twinkle);
        ctx.beginPath();
        ctx.arc(mx, my, m.r * (1.0 + smoothEnergy * 0.35), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();

      if (!reduced) {
        rafId = window.requestAnimationFrame(drawFrame);
      }
    };

    rafId = window.requestAnimationFrame(drawFrame);
    return () => {
      window.cancelAnimationFrame(rafId);
    };
  }, [size, energyRef]);

  const pad = Math.round(size * 0.65);
  const total = size + pad * 2;

  return (
    <button
      type="button"
      onClick={onClick}
      onPointerMove={(e) => {
        const rect = e.currentTarget.getBoundingClientRect();
        const nx = ((e.clientX - rect.left) / rect.width - 0.5) * 2;
        const ny = ((e.clientY - rect.top) / rect.height - 0.5) * 2;
        pointerTiltRef.current = { x: nx, y: ny, hovered: true };
      }}
      onPointerLeave={() => {
        pointerTiltRef.current = { x: 0, y: 0, hovered: false };
      }}
      aria-label={label}
      className="relative inline-flex items-center justify-center rounded-full focus-visible:outline-2 focus-visible:outline-white/70 cursor-pointer select-none border-0 bg-transparent p-0"
      style={{ width: size, height: size }}
    >
      <canvas
        ref={canvasRef}
        className="pointer-events-none block absolute left-1/2 top-1/2"
        style={{
          width: total,
          height: total,
          maxWidth: 'none',
          transform: 'translate3d(-50%, -50%, 0)',
        }}
      />
    </button>
  );
}
