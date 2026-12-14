import { useEffect, useRef, useState } from 'react';

export interface SpawnCommand {
  id: number;
  amount: number;
}

interface FloatingClavion4DFieldProps {
  visible: boolean;
  spawnCommand?: SpawnCommand | null;
  resetToken?: number;
  onCountChange?: (count: number) => void;
}

interface FloatingBlossomItem {
  id: number;
  kind: 0 | 1 | 2;
  x: number;
  y: number;
  vx: number;
  vy: number;
  rot: number;
  vRot: number;
  scale: number;
  phase: number;
}

interface BurstEffect {
  id: number;
  x: number;
  y: number;
}

const MAX_FLOATING_BLOSSOMS = 48;

function createInitialBlossoms(vw: number, vh: number): FloatingBlossomItem[] {
  const safeW = Math.max(360, vw);
  const safeH = Math.max(600, vh);
  const isNarrow = safeW < 640;
  const anchors: Array<[number, number, 0 | 1 | 2]> = isNarrow
    ? [
        [34, 92, 0],
        [safeW - 34, 94, 1],
        [safeW - 32, 138, 2],
      ]
    : [
        [safeW * 0.24, Math.max(98, safeH * 0.19), 0],
        [safeW * 0.86, Math.max(102, safeH * 0.21), 2],
        [safeW * 0.22, safeH * 0.62, 1],
        [safeW * 0.9, safeH * 0.64, 0],
      ];

  return anchors.map(([x, y, kind], idx) => ({
    id: idx + 1,
    kind,
    x,
    y,
    vx: (idx % 2 === 0 ? 1 : -1) * (9 + idx * 2.5),
    vy: (idx % 2 === 1 ? 1 : -1) * (7 + idx * 2),
    rot: idx * 28,
    vRot: (idx % 2 === 0 ? 1 : -1) * (14 + idx * 4),
    scale: 1,
    phase: idx * 1.6,
  }));
}

export function FloatingClavion4DField({
  visible,
  spawnCommand,
  resetToken = 0,
  onCountChange,
}: FloatingClavion4DFieldProps) {
  const [blossoms, setBlossoms] = useState<FloatingBlossomItem[]>(() => {
    if (typeof window === 'undefined') return [];
    return createInitialBlossoms(window.innerWidth, window.innerHeight);
  });
  const [bursts, setBursts] = useState<BurstEffect[]>([]);

  const blossomsRef = useRef<FloatingBlossomItem[]>(blossoms);
  blossomsRef.current = blossoms;

  const nodeRefs = useRef<Map<number, HTMLButtonElement>>(new Map());
  const nextIdRef = useRef(12);
  const burstIdRef = useRef(1);
  const lastSpawnIdRef = useRef(0);
  const lastResetTokenRef = useRef(resetToken);

  useEffect(() => {
    onCountChange?.(visible ? blossoms.length : 0);
  }, [blossoms.length, visible, onCountChange]);

  useEffect(() => {
    if (resetToken === lastResetTokenRef.current) return;
    lastResetTokenRef.current = resetToken;
    const vw = typeof window !== 'undefined' ? window.innerWidth : 1200;
    const vh = typeof window !== 'undefined' ? window.innerHeight : 800;
    setBlossoms(createInitialBlossoms(vw, vh));
  }, [resetToken]);

  useEffect(() => {
    if (!spawnCommand || spawnCommand.id === lastSpawnIdRef.current) return;
    lastSpawnIdRef.current = spawnCommand.id;

    const vw = typeof window !== 'undefined' ? window.innerWidth : 1200;
    const vh = typeof window !== 'undefined' ? window.innerHeight : 800;
    const cx = vw * 0.5;
    const cy = vh * 0.32;

    setBlossoms((prev) => {
      if (prev.length >= MAX_FLOATING_BLOSSOMS) return prev;
      const room = MAX_FLOATING_BLOSSOMS - prev.length;
      const toAdd = Math.min(room, Math.max(1, spawnCommand.amount));
      const additions: FloatingBlossomItem[] = [];
      for (let i = 0; i < toAdd; i++) {
        const angle = (Math.PI * 2 * i) / toAdd + Math.random() * 0.6;
        const speed = 30 + Math.random() * 44;
        const id = nextIdRef.current++;
        additions.push({
          id,
          kind: (id % 3) as 0 | 1 | 2,
          x: cx + Math.cos(angle) * 28,
          y: cy + Math.sin(angle) * 22,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          rot: Math.random() * 360,
          vRot: (Math.random() > 0.5 ? 1 : -1) * (16 + Math.random() * 24),
          scale: 0.86 + Math.random() * 0.3,
          phase: Math.random() * Math.PI * 2,
        });
      }
      return [...prev, ...additions];
    });
  }, [spawnCommand]);

  useEffect(() => {
    if (!visible) return;
    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let rafId = 0;
    let lastTime = performance.now();

    const applyTransform = (item: FloatingBlossomItem, timeSec: number) => {
      const el = nodeRefs.current.get(item.id);
      if (!el) return;
      const bob = prefersReducedMotion ? 0 : Math.sin(timeSec * 1.7 + item.phase) * 5;
      const sway = prefersReducedMotion ? 0 : Math.cos(timeSec * 1.3 + item.phase) * 3;
      const rot = item.kind === 2 ? Math.sin(timeSec * 2 + item.phase) * 16 : item.rot;
      el.style.transform = `translate3d(${(item.x - 22 + sway).toFixed(1)}px, ${(item.y - 22 + bob).toFixed(1)}px, 0) rotate(${rot.toFixed(1)}deg) scale(${item.scale.toFixed(3)})`;
    };

    const tick = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) * 0.001));
      lastTime = now;
      const timeSec = now * 0.001;

      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const minX = 28;
      const maxX = Math.max(minX + 40, vw - 28);
      const minY = 74;
      const maxY = Math.max(minY + 40, vh - 148);

      const list = blossomsRef.current;
      for (let i = 0; i < list.length; i++) {
        const item = list[i];
        if (!prefersReducedMotion) {
          item.x += item.vx * dt;
          item.y += item.vy * dt;
          item.rot += item.vRot * dt;

          const speed = Math.hypot(item.vx, item.vy);
          if (speed > 32) {
            item.vx *= 1 - Math.min(0.5, dt * 1.4);
            item.vy *= 1 - Math.min(0.5, dt * 1.4);
          }

          if (item.x < minX) {
            item.x = minX;
            item.vx = Math.abs(item.vx);
          } else if (item.x > maxX) {
            item.x = maxX;
            item.vx = -Math.abs(item.vx);
          }

          if (item.y < minY) {
            item.y = minY;
            item.vy = Math.abs(item.vy);
          } else if (item.y > maxY) {
            item.y = maxY;
            item.vy = -Math.abs(item.vy);
          }
        }
        applyTransform(item, timeSec);
      }

      if (!prefersReducedMotion) {
        rafId = requestAnimationFrame(tick);
      }
    };

    const now = performance.now();
    for (const item of blossomsRef.current) {
      applyTransform(item, now * 0.001);
    }
    if (!prefersReducedMotion) {
      rafId = requestAnimationFrame(tick);
    }

    return () => cancelAnimationFrame(rafId);
  }, [visible, blossoms.length]);

  if (!visible) return null;

  const handleBlossomClick = (clickedId: number) => {
    const target = blossomsRef.current.find((c) => c.id === clickedId);
    if (!target) return;

    const burstId = burstIdRef.current++;
    const bx = target.x;
    const by = target.y;
    setBursts((prev) => [...prev.slice(-6), { id: burstId, x: bx, y: by }]);
    setTimeout(() => {
      setBursts((prev) => prev.filter((b) => b.id !== burstId));
    }, 520);

    target.vx = (Math.random() - 0.5) * 76;
    target.vy = (Math.random() - 0.5) * 76;

    setBlossoms((prev) => {
      if (prev.length >= MAX_FLOATING_BLOSSOMS) return prev;
      const room = MAX_FLOATING_BLOSSOMS - prev.length;
      const countToAdd = Math.min(2, room);
      const children: FloatingBlossomItem[] = [];
      for (let i = 0; i < countToAdd; i++) {
        const id = nextIdRef.current++;
        const angle = Math.random() * Math.PI * 2;
        const speed = 38 + Math.random() * 46;
        children.push({
          id,
          kind: (id % 3) as 0 | 1 | 2,
          x: bx + Math.cos(angle) * 14,
          y: by + Math.sin(angle) * 14,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          rot: Math.random() * 360,
          vRot: (Math.random() > 0.5 ? 1 : -1) * (18 + Math.random() * 26),
          scale: 0.84 + Math.random() * 0.32,
          phase: Math.random() * Math.PI * 2,
        });
      }
      return [...prev, ...children];
    });
  };

  return (
    <div
      className="fixed inset-0 z-20 pointer-events-none overflow-hidden select-none"
      aria-hidden="false"
      data-testid="floating-clavion-4d-field"
      data-core-count={blossoms.length}
    >
      {bursts.map((burst) => (
        <span
          key={burst.id}
          style={{
            left: `${burst.x}px`,
            top: `${burst.y}px`,
          }}
          className="clavion-4d-burst pointer-events-none fixed -translate-x-1/2 -translate-y-1/2 w-14 h-14 rounded-full border-2 border-[#FB7185]"
        />
      ))}

      {blossoms.map((item) => (
        <button
          key={item.id}
          ref={(el) => {
            if (el) nodeRefs.current.set(item.id, el);
            else nodeRefs.current.delete(item.id);
          }}
          type="button"
          data-testid="floating-4d-core"
          onClick={() => handleBlossomClick(item.id)}
          aria-label="Bloom and multiply Clavion 4D blossom"
          title="Tap to bloom & multiply Clavion 4D Garden"
          style={{
            transform: `translate3d(${(item.x - 22).toFixed(1)}px, ${(item.y - 22).toFixed(1)}px, 0)`,
          }}
          className="pointer-events-auto fixed top-0 left-0 w-11 h-11 flex items-center justify-center rounded-full cursor-pointer transition-opacity hover:opacity-100 opacity-92 active:scale-125 focus-visible:outline-2 focus-visible:outline-[#FB7185]"
        >
          <Garden4DBlossomGlyph kind={item.kind} />
        </button>
      ))}
    </div>
  );
}

function Garden4DBlossomGlyph({ kind }: { kind: 0 | 1 | 2 }) {
  if (kind === 0) {
    // 4D Crystal Rose Blossom
    return (
      <svg width="36" height="36" viewBox="0 0 36 36" fill="none" aria-hidden="true">
        <g>
          <path
            d="M18 3C21.5 7 25 10.5 23 15.5C19.5 14 16.5 14 13 15.5C11 10.5 14.5 7 18 3Z"
            fill="#FB7185"
            fillOpacity="0.34"
            stroke="#FB7185"
            strokeWidth="1.25"
          />
          <path
            d="M33 18C29 21.5 25.5 25 20.5 23C22 19.5 22 16.5 20.5 13C25.5 11 29 14.5 33 18Z"
            fill="#F43F5E"
            fillOpacity="0.28"
            stroke="#FB7185"
            strokeWidth="1.25"
          />
          <path
            d="M18 33C14.5 29 11 25.5 13 20.5C16.5 22 19.5 22 23 20.5C25 25.5 21.5 29 18 33Z"
            fill="#FB7185"
            fillOpacity="0.34"
            stroke="#FB7185"
            strokeWidth="1.25"
          />
          <path
            d="M3 18C7 14.5 10.5 11 15.5 13C14 16.5 14 19.5 15.5 23C10.5 25 7 21.5 3 18Z"
            fill="#F43F5E"
            fillOpacity="0.28"
            stroke="#FB7185"
            strokeWidth="1.25"
          />
          <circle cx="18" cy="18" r="4.5" fill="#FDE68A" fillOpacity="0.4" stroke="#FBBF24" strokeWidth="1.2" />
          <circle cx="18" cy="18" r="2" fill="#FBBF24" />
        </g>
      </svg>
    );
  }

  if (kind === 1) {
    // 4D Luminous Lotus Flower
    return (
      <svg width="36" height="36" viewBox="0 0 36 36" fill="none" aria-hidden="true">
        <path
          d="M18 4C21.2 9.5 21.2 14.5 18 19C14.8 14.5 14.8 9.5 18 4Z"
          fill="#E879F9"
          fillOpacity="0.32"
          stroke="#E879F9"
          strokeWidth="1.25"
        />
        <path
          d="M9 10C14 12.2 17 15.5 18 20C13 19.5 9.5 16 9 10Z"
          fill="#FB7185"
          fillOpacity="0.28"
          stroke="#FB7185"
          strokeWidth="1.2"
        />
        <path
          d="M27 10C26.5 16 23 19.5 18 20C19 15.5 22 12.2 27 10Z"
          fill="#FB7185"
          fillOpacity="0.28"
          stroke="#FB7185"
          strokeWidth="1.2"
        />
        <path
          d="M5 18C10.5 18.2 14.5 20.5 18 24C12.5 24.5 7.5 22 5 18Z"
          fill="var(--clavion-accent-soft)"
          stroke="var(--clavion-accent)"
          strokeWidth="1.2"
        />
        <path
          d="M31 18C28.5 22 23.5 24.5 18 24C21.5 20.5 25.5 18.2 31 18Z"
          fill="var(--clavion-accent-soft)"
          stroke="var(--clavion-accent)"
          strokeWidth="1.2"
        />
        <polygon points="18,21 21,25 18,29 15,25" fill="#FBBF24" fillOpacity="0.85" />
      </svg>
    );
  }

  // 4D Ethereal Garden Butterfly
  return (
    <svg
      width="36"
      height="36"
      viewBox="0 0 36 36"
      fill="none"
      aria-hidden="true"
      className="clavion-wing-flutter"
    >
      <path
        d="M17.5 17C13 10 5 8 5 14C5 18.5 10.5 20 17 19"
        fill="#FB7185"
        fillOpacity="0.34"
        stroke="#FB7185"
        strokeWidth="1.3"
        strokeLinecap="round"
      />
      <path
        d="M18.5 17C23 10 31 8 31 14C31 18.5 25.5 20 19 19"
        fill="#FB7185"
        fillOpacity="0.34"
        stroke="#FB7185"
        strokeWidth="1.3"
        strokeLinecap="round"
      />
      <path
        d="M17 19.5C11.5 20 8 24 10.5 27.5C13 30 16.5 26 17.5 21.5"
        fill="var(--clavion-accent-soft)"
        stroke="var(--clavion-accent-ink)"
        strokeWidth="1.2"
      />
      <path
        d="M19 19.5C24.5 20 28 24 25.5 27.5C23 30 19.5 26 18.5 21.5"
        fill="var(--clavion-accent-soft)"
        stroke="var(--clavion-accent-ink)"
        strokeWidth="1.2"
      />
      <line x1="18" y1="12" x2="18" y2="26" stroke="#FBBF24" strokeWidth="1.6" strokeLinecap="round" />
      <circle cx="18" cy="11.5" r="1.4" fill="#FBBF24" />
    </svg>
  );
}
