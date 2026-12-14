import { useEffect, useRef, useState } from 'react';
import type * as THREE from 'three';
import type { IntelligenceMode } from '../types/clavion';

// 16 vertices of a unit 4D hypercube (tesseract) in R^4
const TESSERACT_VERTICES: ReadonlyArray<readonly [number, number, number, number]> = Array.from(
  { length: 16 },
  (_, i) => [
    i & 1 ? 1 : -1,
    i & 2 ? 1 : -1,
    i & 4 ? 1 : -1,
    i & 8 ? 1 : -1,
  ],
);

// 32 edges connecting vertices that differ in exactly 1 bit
const TESSERACT_EDGES: ReadonlyArray<readonly [number, number]> = (() => {
  const edges: Array<[number, number]> = [];
  for (let i = 0; i < 16; i++) {
    for (let bit = 0; bit < 4; bit++) {
      const j = i ^ (1 << bit);
      if (i < j) edges.push([i, j]);
    }
  }
  return edges;
})();

function project4DPoint(
  v: readonly [number, number, number, number],
  xw: number,
  yw: number,
  zw: number,
  wDepth: number,
): [number, number, number] {
  let x = v[0];
  let y = v[1];
  let z = v[2];
  let w = v[3];

  const cosXW = Math.cos(xw);
  const sinXW = Math.sin(xw);
  const nx1 = x * cosXW - w * sinXW;
  const nw1 = x * sinXW + w * cosXW;
  x = nx1;
  w = nw1;

  const cosYW = Math.cos(yw);
  const sinYW = Math.sin(yw);
  const ny2 = y * cosYW - w * sinYW;
  const nw2 = y * sinYW + w * cosYW;
  y = ny2;
  w = nw2;

  const cosZW = Math.cos(zw);
  const sinZW = Math.sin(zw);
  const nz3 = z * cosZW - w * sinZW;
  const nw3 = z * sinZW + w * cosZW;
  z = nz3;
  w = nw3;

  const denom = Math.max(0.65, wDepth - w);
  const factor = (wDepth * 0.56) / denom;
  return [x * factor, y * factor, z * factor];
}

function readThemePalette(): {
  accent: string;
  secondary: string;
  ink: string;
  petalRose: string;
  petalGold: string;
  isDark: boolean;
} {
  if (typeof window === 'undefined') {
    return {
      accent: '#3B82F6',
      secondary: '#FB7185',
      ink: '#FFFFFF',
      petalRose: '#FB7185',
      petalGold: '#FBBF24',
      isDark: true,
    };
  }
  const root = document.documentElement;
  const styles = getComputedStyle(root);
  const accent = styles.getPropertyValue('--clavion-accent').trim() || '#254EDB';
  const accentInk = styles.getPropertyValue('--clavion-accent-ink').trim() || accent;
  const ink = styles.getPropertyValue('--clavion-ink').trim() || '#191B22';
  const isDark = root.classList.contains('dark');
  const isGolden = root.classList.contains('golden');
  return {
    accent,
    secondary: accentInk,
    ink,
    petalRose: isGolden ? '#E11D48' : isDark ? '#FB7185' : '#F43F5E',
    petalGold: isGolden ? '#D97706' : '#FBBF24',
    isDark,
  };
}

export interface Tesseract4DCoreProps {
  mode?: IntelligenceMode;
  variant?: 'orb' | 'studio';
  xwOffset?: number;
  ywOffset?: number;
  zwOffset?: number;
  wDepth?: number;
  bloomOpenness?: number;
  autoRotate?: boolean;
  showCrystalCore?: boolean;
  onCoreTap?: () => void;
}

export function Tesseract4DCore({
  mode = 'auto',
  variant = 'orb',
  xwOffset = 0,
  ywOffset = 0,
  zwOffset = 0,
  wDepth = 2.65,
  bloomOpenness = 1,
  autoRotate = true,
  showCrystalCore = true,
  onCoreTap,
}: Tesseract4DCoreProps) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const svgLinesRef = useRef<Array<SVGLineElement | null>>([]);
  const svgDotsRef = useRef<Array<SVGCircleElement | null>>([]);
  const [webglActive, setWebglActive] = useState(false);

  const controlsRef = useRef({
    mode,
    xwOffset,
    ywOffset,
    zwOffset,
    wDepth,
    bloomOpenness,
    autoRotate,
    showCrystalCore,
  });
  controlsRef.current = {
    mode,
    xwOffset,
    ywOffset,
    zwOffset,
    wDepth,
    bloomOpenness,
    autoRotate,
    showCrystalCore,
  };

  const pointerRef = useRef({
    targetX: 0,
    targetY: 0,
    currentX: 0,
    currentY: 0,
    dragging: false,
    lastClientX: 0,
    lastClientY: 0,
    dragSpinX: 0,
    dragSpinY: 0,
    pulse: 0,
  });

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    let cancelled = false;
    let cleanupFn: (() => void) | null = null;

    const initThree = async () => {
      const testCanvas = document.createElement('canvas');
      let gl: WebGLRenderingContext | WebGL2RenderingContext | null = null;
      try {
        gl =
          (testCanvas.getContext('webgl2', {
            alpha: true,
            antialias: true,
            powerPreference: 'high-performance',
          }) as WebGL2RenderingContext | null) ||
          (testCanvas.getContext('webgl', {
            alpha: true,
            antialias: true,
            powerPreference: 'high-performance',
          }) as WebGLRenderingContext | null);
      } catch {
        gl = null;
      }
      if (!gl || cancelled) return;

      const [THREE_MOD, { RoomEnvironment }] = await Promise.all([
        import('three'),
        import('three/addons/environments/RoomEnvironment.js'),
      ]);
      if (cancelled || !hostRef.current) return;

      let glRendererName = '';
      try {
        const dbgInfo = gl.getExtension('WEBGL_debug_renderer_info');
        glRendererName = String(
          (dbgInfo ? gl.getParameter(dbgInfo.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER)) || '',
        );
      } catch {
        glRendererName = '';
      }
      const isSoftwareGl = /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(glRendererName);

      let renderer: THREE.WebGLRenderer;
      try {
        renderer = new THREE_MOD.WebGLRenderer({
          canvas: testCanvas,
          context: gl,
          alpha: true,
          antialias: !isSoftwareGl,
          powerPreference: 'high-performance',
        });
      } catch {
        return;
      }

      renderer.outputColorSpace = THREE_MOD.SRGBColorSpace;
      renderer.toneMapping = THREE_MOD.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.1;
      renderer.setClearColor(0x000000, 0);
      renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));

      testCanvas.className = 'w-full h-full block touch-none';
      host.appendChild(testCanvas);
      setWebglActive(true);

      const scene = new THREE_MOD.Scene();
      const camera = new THREE_MOD.PerspectiveCamera(36, 1, 0.1, 40);
      camera.position.set(0, 0.35, variant === 'studio' ? 5.6 : 5.3);

      const pmremGenerator = new THREE_MOD.PMREMGenerator(renderer);
      const roomEnv = new RoomEnvironment();
      const envRT = pmremGenerator.fromScene(roomEnv, 0.04);
      scene.environment = envRT.texture;
      roomEnv.dispose();
      pmremGenerator.dispose();

      const hemiLight = new THREE_MOD.HemisphereLight(0xffe4e6, 0x1e1b4b, 0.75);
      scene.add(hemiLight);

      const keyLight = new THREE_MOD.DirectionalLight(0xfff1f2, 1.45);
      keyLight.position.set(3.5, 4.5, 5.0);
      scene.add(keyLight);

      const rimLight = new THREE_MOD.PointLight(0xf43f5e, 1.8, 14);
      rimLight.position.set(-3.2, -2.4, 3.0);
      scene.add(rimLight);

      const rootGroup = new THREE_MOD.Group();
      scene.add(rootGroup);

      // 4D Wireframe edges
      const linePositions = new Float32Array(TESSERACT_EDGES.length * 2 * 3);
      const lineGeometry = new THREE_MOD.BufferGeometry();
      const lineAttr = new THREE_MOD.BufferAttribute(linePositions, 3);
      lineAttr.setUsage(THREE_MOD.DynamicDrawUsage);
      lineGeometry.setAttribute('position', lineAttr);

      const palette = readThemePalette();
      const lineMaterial = new THREE_MOD.LineBasicMaterial({
        color: new THREE_MOD.Color(palette.accent),
        transparent: true,
        opacity: variant === 'studio' ? 0.85 : 0.78,
      });
      const lineMesh = new THREE_MOD.LineSegments(lineGeometry, lineMaterial);
      rootGroup.add(lineMesh);

      // 16 instanced blossom dew-drop vertex nodes
      const nodeGeo = new THREE_MOD.IcosahedronGeometry(variant === 'studio' ? 0.056 : 0.072, 1);
      const nodeMat = new THREE_MOD.MeshStandardMaterial({
        color: new THREE_MOD.Color(palette.petalGold),
        emissive: new THREE_MOD.Color(palette.petalRose),
        emissiveIntensity: 0.55,
        metalness: 0.45,
        roughness: 0.2,
      });
      const nodesMesh = new THREE_MOD.InstancedMesh(nodeGeo, nodeMat, 16);
      nodesMesh.frustumCulled = false;
      rootGroup.add(nodesMesh);

      // Sculpted Multi-Part 4D Lotus-Rose Crystal Heart (THREE.Group)
      const flowerGroup = new THREE_MOD.Group();
      rootGroup.add(flowerGroup);

      const buildCuppedPetal = (len: number, wid: number) => {
        const shape = new THREE_MOD.Shape();
        shape.moveTo(0, 0);
        shape.bezierCurveTo(wid * 0.72, len * 0.3, wid * 0.84, len * 0.76, 0, len);
        shape.bezierCurveTo(-wid * 0.84, len * 0.76, -wid * 0.72, len * 0.3, 0, 0);
        const geo = new THREE_MOD.ShapeGeometry(shape, 8);
        const pos = geo.attributes.position;
        for (let i = 0; i < pos.count; i++) {
          const px = pos.getX(i);
          const py = pos.getY(i);
          const t = py / Math.max(0.01, len);
          pos.setZ(i, px * px * 0.35 - Math.sin(t * Math.PI) * 0.08);
        }
        geo.computeVertexNormals();
        return geo;
      };

      const outerPetalGeo = buildCuppedPetal(0.68, 0.36);
      const innerPetalGeo = buildCuppedPetal(0.48, 0.26);

      const outerPetalMat = new THREE_MOD.MeshPhysicalMaterial({
        color: new THREE_MOD.Color(palette.petalRose),
        emissive: new THREE_MOD.Color(palette.petalRose),
        emissiveIntensity: 0.28,
        roughness: 0.28,
        metalness: 0.12,
        sheen: 1.0,
        sheenColor: new THREE_MOD.Color('#FFE4E6'),
        clearcoat: 0.85,
        side: THREE_MOD.DoubleSide,
        transparent: true,
        opacity: 0.92,
      });
      const innerPetalMat = new THREE_MOD.MeshPhysicalMaterial({
        color: new THREE_MOD.Color(palette.accent),
        emissive: new THREE_MOD.Color(palette.petalRose),
        emissiveIntensity: 0.24,
        roughness: 0.18,
        metalness: 0.22,
        clearcoat: 1.0,
        side: THREE_MOD.DoubleSide,
        transparent: true,
        opacity: 0.9,
      });

      const outerPetals: THREE.Mesh[] = [];
      for (let i = 0; i < 6; i++) {
        const mesh = new THREE_MOD.Mesh(outerPetalGeo, outerPetalMat);
        mesh.rotation.order = 'YXZ';
        mesh.rotation.y = (i / 6) * Math.PI * 2;
        mesh.rotation.x = 0.76;
        flowerGroup.add(mesh);
        outerPetals.push(mesh);
      }

      const innerPetals: THREE.Mesh[] = [];
      for (let i = 0; i < 6; i++) {
        const mesh = new THREE_MOD.Mesh(innerPetalGeo, innerPetalMat);
        mesh.rotation.order = 'YXZ';
        mesh.rotation.y = (i / 6) * Math.PI * 2 + Math.PI / 6;
        mesh.rotation.x = 0.44;
        flowerGroup.add(mesh);
        innerPetals.push(mesh);
      }

      const gemGeo = new THREE_MOD.OctahedronGeometry(variant === 'studio' ? 0.2 : 0.22, 0);
      const gemMat = new THREE_MOD.MeshPhysicalMaterial({
        color: new THREE_MOD.Color(palette.petalGold),
        emissive: new THREE_MOD.Color(palette.petalGold),
        emissiveIntensity: 0.48,
        metalness: 0.45,
        roughness: 0.12,
        clearcoat: 1.0,
      });
      const gemMesh = new THREE_MOD.Mesh(gemGeo, gemMat);
      gemMesh.position.y = 0.08;
      flowerGroup.add(gemMesh);

      const syncThemeColors = () => {
        const next = readThemePalette();
        lineMaterial.color.set(next.accent);
        nodeMat.color.set(next.petalGold);
        nodeMat.emissive.set(next.petalRose);
        outerPetalMat.color.set(next.petalRose);
        outerPetalMat.emissive.set(next.petalRose);
        innerPetalMat.color.set(next.accent);
        innerPetalMat.emissive.set(next.petalRose);
        gemMat.color.set(next.petalGold);
        gemMat.emissive.set(next.petalGold);
        rimLight.color.set(next.petalRose);
      };

      const themeObserver = new MutationObserver(syncThemeColors);
      themeObserver.observe(document.documentElement, {
        attributes: true,
        attributeFilter: ['class'],
      });

      const handleResize = () => {
        const rect = host.getBoundingClientRect();
        const width = Math.max(1, Math.floor(rect.width));
        const height = Math.max(1, Math.floor(rect.height));
        renderer.setSize(width, height, false);
        camera.aspect = width / height;
        camera.updateProjectionMatrix();
      };
      handleResize();

      const resizeObserver = new ResizeObserver(handleResize);
      resizeObserver.observe(host);

      const projected: THREE.Vector3[] = Array.from({ length: 16 }, () => new THREE_MOD.Vector3());
      const dummyMatrix = new THREE_MOD.Matrix4();
      const dummyQuat = new THREE_MOD.Quaternion();
      const dummyScale = new THREE_MOD.Vector3();

      const prefersReducedMotion =
        typeof window !== 'undefined' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches;

      let rafId = 0;
      let timerId = 0;
      let disposed = false;
      let contextLost = false;
      let lastTime = performance.now();
      let baseTime = 0;

      const handleContextLost = (e: Event) => {
        e.preventDefault();
        contextLost = true;
        setWebglActive(false);
      };
      const handleContextRestored = () => {
        contextLost = false;
        setWebglActive(true);
      };
      testCanvas.addEventListener('webglcontextlost', handleContextLost);
      testCanvas.addEventListener('webglcontextrestored', handleContextRestored);

      const afterDraw = (cb: () => void) => {
        const gl2 = renderer.getContext() as WebGL2RenderingContext;
        if (typeof gl2.fenceSync === 'function') {
          const sync = gl2.fenceSync(gl2.SYNC_GPU_COMMANDS_COMPLETE, 0);
          gl2.flush();
          const poll = () => {
            if (disposed) return;
            const state = sync ? gl2.getSyncParameter(sync, gl2.SYNC_STATUS) : gl2.SIGNALED;
            if (state === gl2.UNSIGNALED) {
              timerId = window.setTimeout(poll, 5);
            } else {
              if (sync) gl2.deleteSync(sync);
              timerId = window.setTimeout(cb, 80);
            }
          };
          timerId = window.setTimeout(poll, 5);
        } else {
          timerId = window.setTimeout(cb, 80);
        }
      };

      const renderFrame = () => {
        if (disposed || contextLost) return;
        const now = performance.now();
        const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) * 0.001));
        lastTime = now;

        const cfg = controlsRef.current;
        const ptr = pointerRef.current;
        ptr.currentX += (ptr.targetX - ptr.currentX) * 0.08;
        ptr.currentY += (ptr.targetY - ptr.currentY) * 0.08;
        ptr.pulse = Math.max(0, ptr.pulse - dt * 2.4);

        const speedMult =
          cfg.mode === 'deep_think'
            ? 1.35
            : cfg.mode === 'research'
              ? 1.15
              : cfg.mode === 'creative'
                ? 1.25
                : cfg.mode === 'expert'
                  ? 1.05
                  : 0.9;

        if (!prefersReducedMotion && cfg.autoRotate) {
          baseTime += dt * speedMult;
        }

        const xw = baseTime * 0.64 + cfg.xwOffset + ptr.currentX * 0.85 + ptr.dragSpinX;
        const yw = baseTime * 0.46 + cfg.ywOffset + ptr.currentY * 0.85 + ptr.dragSpinY;
        const zw = baseTime * 0.32 + cfg.zwOffset;

        for (let i = 0; i < 16; i++) {
          const [px, py, pz] = project4DPoint(TESSERACT_VERTICES[i], xw, yw, zw, cfg.wDepth);
          projected[i].set(px, py, pz);
          const depthScale = 0.82 + Math.max(-0.3, Math.min(0.45, pz * 0.16));
          dummyScale.setScalar(depthScale);
          dummyMatrix.compose(projected[i], dummyQuat, dummyScale);
          nodesMesh.setMatrixAt(i, dummyMatrix);
        }
        nodesMesh.instanceMatrix.needsUpdate = true;

        for (let e = 0; e < TESSERACT_EDGES.length; e++) {
          const [a, b] = TESSERACT_EDGES[e];
          const pa = projected[a];
          const pb = projected[b];
          const offset = e * 6;
          linePositions[offset] = pa.x;
          linePositions[offset + 1] = pa.y;
          linePositions[offset + 2] = pa.z;
          linePositions[offset + 3] = pb.x;
          linePositions[offset + 4] = pb.y;
          linePositions[offset + 5] = pb.z;
        }
        lineAttr.needsUpdate = true;

        flowerGroup.visible = cfg.showCrystalCore;
        if (cfg.showCrystalCore) {
          flowerGroup.rotation.y = baseTime * 0.72 + ptr.dragSpinX * 1.3;
          flowerGroup.rotation.x = 0.38 + Math.sin(baseTime * 0.6) * 0.14 + ptr.dragSpinY * 0.6;
          const openCycle = (0.72 + 0.22 * Math.sin(baseTime * 1.15) + ptr.pulse * 0.25) * cfg.bloomOpenness;
          const innerCycle = (0.42 + 0.15 * Math.cos(baseTime * 1.15) + ptr.pulse * 0.18) * cfg.bloomOpenness;
          for (let i = 0; i < outerPetals.length; i++) {
            outerPetals[i].rotation.x = openCycle;
          }
          for (let i = 0; i < innerPetals.length; i++) {
            innerPetals[i].rotation.x = innerCycle;
          }
          gemMesh.rotation.y = baseTime * 1.25;
          flowerGroup.scale.setScalar(1 + ptr.pulse * 0.24);
        }

        rootGroup.rotation.y = baseTime * 0.24 + ptr.currentX * 0.35 + ptr.dragSpinX * 0.6;
        rootGroup.rotation.x = Math.sin(baseTime * 0.4) * 0.16 + ptr.currentY * 0.35 + ptr.dragSpinY * 0.6;
        rootGroup.scale.setScalar(1 + ptr.pulse * 0.12);

        renderer.render(scene, camera);

        if (prefersReducedMotion && ptr.pulse === 0 && !ptr.dragging) {
          return;
        }
        if (isSoftwareGl) afterDraw(renderFrame);
        else rafId = requestAnimationFrame(renderFrame);
      };

      rafId = requestAnimationFrame(renderFrame);

      cleanupFn = () => {
        disposed = true;
        cancelAnimationFrame(rafId);
        clearTimeout(timerId);
        themeObserver.disconnect();
        resizeObserver.disconnect();
        testCanvas.removeEventListener('webglcontextlost', handleContextLost);
        testCanvas.removeEventListener('webglcontextrestored', handleContextRestored);

        lineGeometry.dispose();
        lineMaterial.dispose();
        nodeGeo.dispose();
        nodeMat.dispose();
        outerPetalGeo.dispose();
        innerPetalGeo.dispose();
        outerPetalMat.dispose();
        innerPetalMat.dispose();
        gemGeo.dispose();
        gemMat.dispose();
        envRT.dispose();
        renderer.dispose();

        if (testCanvas.parentElement === host) {
          host.removeChild(testCanvas);
        }
      };
    };

    const rafStart = requestAnimationFrame(() => {
      void initThree();
    });

    return () => {
      cancelled = true;
      cancelAnimationFrame(rafStart);
      cleanupFn?.();
    };
  }, [variant]);

  // Immediate SVG 4D Tesseract loop (frame 0 render & fallback when WebGL is inactive)
  useEffect(() => {
    if (webglActive) return;

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const pts: Array<[number, number]> = Array.from({ length: 16 }, () => [50, 50]);
    let rafId = 0;
    let lastTime = performance.now();
    let baseTime = 0;

    const step = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) * 0.001));
      lastTime = now;
      const cfg = controlsRef.current;
      const ptr = pointerRef.current;
      ptr.pulse = Math.max(0, ptr.pulse - dt * 2.4);

      if (!prefersReducedMotion && cfg.autoRotate) {
        baseTime += dt;
      }

      const xw = baseTime * 0.64 + cfg.xwOffset + ptr.currentX * 0.8 + ptr.dragSpinX;
      const yw = baseTime * 0.46 + cfg.ywOffset + ptr.currentY * 0.8 + ptr.dragSpinY;
      const zw = baseTime * 0.32 + cfg.zwOffset;
      const scale = 18 * (1 + ptr.pulse * 0.14);

      for (let i = 0; i < 16; i++) {
        const [x3, y3, z3] = project4DPoint(TESSERACT_VERTICES[i], xw, yw, zw, cfg.wDepth);
        const rotY = baseTime * 0.26 + ptr.dragSpinX * 0.5;
        const cosY = Math.cos(rotY);
        const sinY = Math.sin(rotY);
        const sx = x3 * cosY - z3 * sinY;
        const sz = x3 * sinY + z3 * cosY;
        const persp = 4.2 / Math.max(1.2, 4.2 - sz);
        const px = 50 + sx * persp * scale;
        const py = 50 - y3 * persp * scale;
        pts[i][0] = px;
        pts[i][1] = py;

        const dotEl = svgDotsRef.current[i];
        if (dotEl) {
          dotEl.setAttribute('cx', px.toFixed(1));
          dotEl.setAttribute('cy', py.toFixed(1));
          dotEl.setAttribute('r', (1.45 * persp).toFixed(2));
        }
      }

      for (let e = 0; e < TESSERACT_EDGES.length; e++) {
        const [a, b] = TESSERACT_EDGES[e];
        const lineEl = svgLinesRef.current[e];
        if (lineEl) {
          lineEl.setAttribute('x1', pts[a][0].toFixed(1));
          lineEl.setAttribute('y1', pts[a][1].toFixed(1));
          lineEl.setAttribute('x2', pts[b][0].toFixed(1));
          lineEl.setAttribute('y2', pts[b][1].toFixed(1));
        }
      }

      if (!prefersReducedMotion) {
        rafId = requestAnimationFrame(step);
      }
    };

    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [webglActive]);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    pointerRef.current.dragging = true;
    pointerRef.current.lastClientX = e.clientX;
    pointerRef.current.lastClientY = e.clientY;
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = ((e.clientX - rect.left) / Math.max(1, rect.width) - 0.5) * 2;
    const ny = ((e.clientY - rect.top) / Math.max(1, rect.height) - 0.5) * 2;
    pointerRef.current.targetX = nx;
    pointerRef.current.targetY = ny;

    if (pointerRef.current.dragging) {
      const dx = e.clientX - pointerRef.current.lastClientX;
      const dy = e.clientY - pointerRef.current.lastClientY;
      pointerRef.current.dragSpinX += dx * 0.012;
      pointerRef.current.dragSpinY += dy * 0.012;
      pointerRef.current.lastClientX = e.clientX;
      pointerRef.current.lastClientY = e.clientY;
    }
  };

  const handlePointerUp = () => {
    pointerRef.current.dragging = false;
  };

  const handlePointerLeave = () => {
    pointerRef.current.dragging = false;
    pointerRef.current.targetX = 0;
    pointerRef.current.targetY = 0;
  };

  const handleClick = () => {
    pointerRef.current.pulse = 1;
    onCoreTap?.();
  };

  return (
    <div
      ref={hostRef}
      role={onCoreTap ? 'button' : undefined}
      tabIndex={onCoreTap ? 0 : undefined}
      aria-label={onCoreTap ? 'Interactive Clavion 4D Blossom Core — click to bloom more 4D flowers' : undefined}
      title={onCoreTap ? 'Click to bloom 4D garden blossoms · Drag to rotate in 4D' : 'Drag to rotate in 4D'}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerLeave={handlePointerLeave}
      onClick={handleClick}
      onKeyDown={(e) => {
        if (onCoreTap && (e.key === 'Enter' || e.key === ' ')) {
          e.preventDefault();
          handleClick();
        }
      }}
      className="relative w-full h-full select-none cursor-pointer touch-none focus-visible:outline-2 focus-visible:outline-[var(--clavion-accent)] rounded-full"
    >
      {!webglActive && (
        <svg viewBox="0 0 100 100" className="w-full h-full block" aria-hidden="true">
          {TESSERACT_EDGES.map((_, idx) => (
            <line
              key={idx}
              ref={(el) => {
                svgLinesRef.current[idx] = el;
              }}
              x1="50"
              y1="50"
              x2="50"
              y2="50"
              stroke="var(--clavion-accent)"
              strokeOpacity="0.82"
              strokeWidth={variant === 'studio' ? '1.15' : '1.4'}
              strokeLinecap="round"
            />
          ))}
          {TESSERACT_VERTICES.map((_, idx) => (
            <circle
              key={idx}
              ref={(el) => {
                svgDotsRef.current[idx] = el;
              }}
              cx="50"
              cy="50"
              r="1.8"
              fill="#FB7185"
            />
          ))}
        </svg>
      )}
    </div>
  );
}
