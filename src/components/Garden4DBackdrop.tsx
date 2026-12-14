import { useEffect, useRef, useState } from 'react';
import type * as THREE from 'three';

interface Garden4DBackdropProps {
  visible: boolean;
  bloomIntensity?: number;
}

interface ThemeGardenPalette {
  bgHex: number;
  petalPrimary: string;
  petalSecondary: string;
  petalHighlight: string;
  vineColor: string;
  fireflyColor: string;
  ringColor: string;
  isDark: boolean;
}

function readGardenPalette(): ThemeGardenPalette {
  if (typeof document === 'undefined') {
    return {
      bgHex: 0x000000,
      petalPrimary: '#F43F5E',
      petalSecondary: '#EC4899',
      petalHighlight: '#FBBF24',
      vineColor: '#1E3A2F',
      fireflyColor: '#FDE68A',
      ringColor: '#60A5FA',
      isDark: true,
    };
  }
  const root = document.documentElement;
  if (root.classList.contains('dark')) {
    return {
      bgHex: 0x000000,
      petalPrimary: '#FB7185',
      petalSecondary: '#E879F9',
      petalHighlight: '#FBBF24',
      vineColor: '#134E4A',
      fireflyColor: '#FDE68A',
      ringColor: '#60A5FA',
      isDark: true,
    };
  }
  if (root.classList.contains('golden')) {
    return {
      bgHex: 0xf4e3b5,
      petalPrimary: '#E11D48',
      petalSecondary: '#D97706',
      petalHighlight: '#F59E0B',
      vineColor: '#4D7C0F',
      fireflyColor: '#B45309',
      ringColor: '#A77B27',
      isDark: false,
    };
  }
  return {
    bgHex: 0xfaf8f4,
    petalPrimary: '#E11D48',
    petalSecondary: '#EC4899',
    petalHighlight: '#D97706',
    vineColor: '#15803D',
    fireflyColor: '#D97706',
    ringColor: '#254EDB',
    isDark: false,
  };
}

export function Garden4DBackdrop({ visible, bloomIntensity = 1 }: Garden4DBackdropProps) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const [webglReady, setWebglReady] = useState(false);
  const intensityRef = useRef(bloomIntensity);
  intensityRef.current = bloomIntensity;

  useEffect(() => {
    if (!visible) return;
    const host = hostRef.current;
    if (!host) return;

    let cancelled = false;
    let cleanupFn: (() => void) | null = null;

    const mountGarden = async () => {
      const canvas = document.createElement('canvas');
      let gl: WebGLRenderingContext | WebGL2RenderingContext | null = null;
      try {
        gl =
          (canvas.getContext('webgl2', {
            alpha: true,
            antialias: true,
            powerPreference: 'high-performance',
          }) as WebGL2RenderingContext | null) ||
          (canvas.getContext('webgl', {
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
        const dbg = gl.getExtension('WEBGL_debug_renderer_info');
        glRendererName = String(
          (dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER)) || '',
        );
      } catch {
        glRendererName = '';
      }
      const isSoftwareGl = /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(glRendererName);

      let renderer: THREE.WebGLRenderer;
      try {
        renderer = new THREE_MOD.WebGLRenderer({
          canvas,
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
      renderer.toneMappingExposure = 1.08;
      renderer.setClearColor(0x000000, 0);
      renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));

      canvas.className = 'w-full h-full block pointer-events-none';
      host.appendChild(canvas);
      setWebglReady(true);

      const scene = new THREE_MOD.Scene();
      const palette = readGardenPalette();
      scene.fog = new THREE_MOD.FogExp2(palette.bgHex, 0.032);

      const camera = new THREE_MOD.PerspectiveCamera(46, 1, 0.1, 80);
      camera.position.set(0, 0.4, 11.5);

      const pmremGenerator = new THREE_MOD.PMREMGenerator(renderer);
      const roomEnv = new RoomEnvironment();
      const envRT = pmremGenerator.fromScene(roomEnv, 0.04);
      scene.environment = envRT.texture;
      roomEnv.dispose();
      pmremGenerator.dispose();

      // Warm golden key + cool twilight sky/garden floor fill + rose backlight
      const hemiLight = new THREE_MOD.HemisphereLight(0xfde68a, 0x1e1b4b, 0.85);
      scene.add(hemiLight);

      const keyLight = new THREE_MOD.DirectionalLight(0xfff1f2, 1.45);
      keyLight.position.set(5, 8, 6);
      scene.add(keyLight);

      const rimLight = new THREE_MOD.PointLight(0xf43f5e, 2.2, 26);
      rimLight.position.set(-4.5, 2.5, 3);
      scene.add(rimLight);

      const goldAccentLight = new THREE_MOD.PointLight(0xfbbf24, 1.8, 22);
      goldAccentLight.position.set(4.5, -1.5, 4);
      scene.add(goldAccentLight);

      const disposables: Array<{ dispose: () => void }> = [];

      // Curved botanical petal geometry (cupped lotus/rose blade)
      const createPetalGeometry = (length: number, width: number) => {
        const shape = new THREE_MOD.Shape();
        shape.moveTo(0, 0);
        shape.bezierCurveTo(width * 0.72, length * 0.28, width * 0.85, length * 0.75, 0, length);
        shape.bezierCurveTo(-width * 0.85, length * 0.75, -width * 0.72, length * 0.28, 0, 0);
        const geo = new THREE_MOD.ShapeGeometry(shape, 10);
        const pos = geo.attributes.position;
        for (let i = 0; i < pos.count; i++) {
          const px = pos.getX(i);
          const py = pos.getY(i);
          const t = py / Math.max(0.01, length);
          // Subtle concave botanical cupping + gentle tip curl
          const cup = (px * px) * 0.36 - Math.sin(t * Math.PI) * 0.14;
          pos.setZ(i, cup);
        }
        geo.computeVertexNormals();
        disposables.push(geo);
        return geo;
      };

      const outerPetalGeo = createPetalGeometry(0.92, 0.56);
      const midPetalGeo = createPetalGeometry(0.72, 0.44);
      const innerPetalGeo = createPetalGeometry(0.5, 0.32);
      const leafGeo = createPetalGeometry(0.78, 0.32);

      const outerPetalMat = new THREE_MOD.MeshPhysicalMaterial({
        color: new THREE_MOD.Color(palette.petalPrimary),
        emissive: new THREE_MOD.Color(palette.petalPrimary),
        emissiveIntensity: palette.isDark ? 0.22 : 0.1,
        roughness: 0.34,
        metalness: 0.05,
        sheen: 1.0,
        sheenRoughness: 0.3,
        sheenColor: new THREE_MOD.Color('#FFE4E6'),
        clearcoat: 0.45,
        side: THREE_MOD.DoubleSide,
        transparent: true,
        opacity: palette.isDark ? 0.9 : 0.82,
      });
      const innerPetalMat = new THREE_MOD.MeshPhysicalMaterial({
        color: new THREE_MOD.Color(palette.petalSecondary),
        emissive: new THREE_MOD.Color(palette.petalSecondary),
        emissiveIntensity: palette.isDark ? 0.26 : 0.12,
        roughness: 0.26,
        metalness: 0.1,
        sheen: 1.0,
        sheenColor: new THREE_MOD.Color('#FDE68A'),
        clearcoat: 0.65,
        side: THREE_MOD.DoubleSide,
        transparent: true,
        opacity: palette.isDark ? 0.94 : 0.86,
      });
      const heartCoreMat = new THREE_MOD.MeshPhysicalMaterial({
        color: new THREE_MOD.Color(palette.petalHighlight),
        emissive: new THREE_MOD.Color(palette.petalHighlight),
        emissiveIntensity: 0.5,
        roughness: 0.16,
        metalness: 0.45,
        clearcoat: 1.0,
      });
      const leafMat = new THREE_MOD.MeshStandardMaterial({
        color: new THREE_MOD.Color(palette.vineColor),
        roughness: 0.48,
        metalness: 0.08,
        side: THREE_MOD.DoubleSide,
        transparent: true,
        opacity: palette.isDark ? 0.78 : 0.66,
      });
      const haloRingMat = new THREE_MOD.MeshStandardMaterial({
        color: new THREE_MOD.Color(palette.petalHighlight),
        emissive: new THREE_MOD.Color(palette.petalHighlight),
        emissiveIntensity: palette.isDark ? 0.42 : 0.24,
        roughness: 0.2,
        metalness: 0.75,
        transparent: true,
        opacity: palette.isDark ? 0.38 : 0.28,
      });
      disposables.push(outerPetalMat, innerPetalMat, heartCoreMat, leafMat, haloRingMat);

      const coreGemGeo = new THREE_MOD.OctahedronGeometry(0.16, 0);
      const haloTorusGeo = new THREE_MOD.TorusGeometry(0.84, 0.009, 8, 48);
      disposables.push(coreGemGeo, haloTorusGeo);

      interface FlowerRig {
        group: THREE.Group;
        outerPetals: THREE.Mesh[];
        midPetals: THREE.Mesh[];
        innerPetals: THREE.Mesh[];
        halo: THREE.Mesh;
        gem: THREE.Mesh;
        basePos: THREE.Vector3;
        phase: number;
        baseScale: number;
      }

      const flowers: FlowerRig[] = [];
      const create4DBloomFlower = (
        x: number,
        y: number,
        z: number,
        scale: number,
        phase: number,
      ) => {
        const group = new THREE_MOD.Group();
        group.position.set(x, y, z);
        group.scale.setScalar(scale);

        const gem = new THREE_MOD.Mesh(coreGemGeo, heartCoreMat);
        gem.position.y = 0.08;
        group.add(gem);

        const outerPetals: THREE.Mesh[] = [];
        for (let i = 0; i < 8; i++) {
          const p = new THREE_MOD.Mesh(outerPetalGeo, outerPetalMat);
          p.rotation.order = 'YXZ';
          p.rotation.y = (i / 8) * Math.PI * 2;
          p.rotation.x = 0.84;
          group.add(p);
          outerPetals.push(p);
        }

        const midPetals: THREE.Mesh[] = [];
        for (let i = 0; i < 6; i++) {
          const p = new THREE_MOD.Mesh(midPetalGeo, innerPetalMat);
          p.rotation.order = 'YXZ';
          p.rotation.y = (i / 6) * Math.PI * 2 + 0.25;
          p.rotation.x = 0.56;
          group.add(p);
          midPetals.push(p);
        }

        const innerPetals: THREE.Mesh[] = [];
        for (let i = 0; i < 5; i++) {
          const p = new THREE_MOD.Mesh(innerPetalGeo, outerPetalMat);
          p.rotation.order = 'YXZ';
          p.rotation.y = (i / 5) * Math.PI * 2 + 0.5;
          p.rotation.x = 0.3;
          group.add(p);
          innerPetals.push(p);
        }

        const halo = new THREE_MOD.Mesh(haloTorusGeo, haloRingMat);
        halo.rotation.x = Math.PI * 0.4;
        group.add(halo);

        scene.add(group);
        flowers.push({
          group,
          outerPetals,
          midPetals,
          innerPetals,
          halo,
          gem,
          basePos: new THREE_MOD.Vector3(x, y, z),
          phase,
          baseScale: scale,
        });
      };

      // Framing 4D garden flowers along the outer perimeter so center hero & cards stay crisp and unobstructed
      create4DBloomFlower(-5.8, 2.1, -1.6, 1.05, 0.2);
      create4DBloomFlower(5.8, 2.0, -1.8, 1.02, 1.4);
      create4DBloomFlower(-6.0, -2.1, -0.9, 0.94, 2.5);
      create4DBloomFlower(6.0, -2.0, -1.0, 0.96, 3.6);
      create4DBloomFlower(-4.2, 3.3, -4.2, 0.78, 4.4);
      create4DBloomFlower(4.3, 3.2, -4.1, 0.8, 5.1);

      // Seamless curved botanical gazebo arch framing left, right, and upper ceiling above the 4D orb
      const leftVineCurve = new THREE_MOD.CatmullRomCurve3([
        new THREE_MOD.Vector3(-7.6, -4.8, -2.5),
        new THREE_MOD.Vector3(-6.4, -1.5, -1.5),
        new THREE_MOD.Vector3(-5.9, 1.9, -1.8),
        new THREE_MOD.Vector3(-4.6, 4.4, -3.6),
      ]);
      const rightVineCurve = new THREE_MOD.CatmullRomCurve3([
        new THREE_MOD.Vector3(7.6, -4.8, -2.5),
        new THREE_MOD.Vector3(6.4, -1.5, -1.5),
        new THREE_MOD.Vector3(5.9, 1.9, -1.8),
        new THREE_MOD.Vector3(4.6, 4.4, -3.6),
      ]);
      const canopyArchCurve = new THREE_MOD.CatmullRomCurve3([
        new THREE_MOD.Vector3(-4.6, 4.4, -3.6),
        new THREE_MOD.Vector3(-2.3, 5.35, -4.2),
        new THREE_MOD.Vector3(0, 5.65, -4.4),
        new THREE_MOD.Vector3(2.3, 5.35, -4.2),
        new THREE_MOD.Vector3(4.6, 4.4, -3.6),
      ]);
      const leftVineGeo = new THREE_MOD.TubeGeometry(leftVineCurve, 28, 0.042, 6, false);
      const rightVineGeo = new THREE_MOD.TubeGeometry(rightVineCurve, 28, 0.042, 6, false);
      const canopyArchGeo = new THREE_MOD.TubeGeometry(canopyArchCurve, 32, 0.032, 6, false);
      disposables.push(leftVineGeo, rightVineGeo, canopyArchGeo);

      const vineGroup = new THREE_MOD.Group();
      vineGroup.add(new THREE_MOD.Mesh(leftVineGeo, leafMat));
      vineGroup.add(new THREE_MOD.Mesh(rightVineGeo, leafMat));
      vineGroup.add(new THREE_MOD.Mesh(canopyArchGeo, leafMat));

      const hangingBudGeo = new THREE_MOD.OctahedronGeometry(0.09, 0);
      disposables.push(hangingBudGeo);

      // Attach leaves along side arches + delicate blossoms along the overhead canopy
      for (const curve of [leftVineCurve, rightVineCurve]) {
        for (let t = 0.12; t <= 0.88; t += 0.14) {
          const pt = curve.getPoint(t);
          const leaf = new THREE_MOD.Mesh(leafGeo, leafMat);
          leaf.position.copy(pt);
          leaf.rotation.set(0.4 + t, pt.x < 0 ? 0.6 : -0.6, (t - 0.5) * 1.4);
          leaf.scale.setScalar(0.52);
          vineGroup.add(leaf);
        }
      }
      for (let t = 0.1; t <= 0.9; t += 0.16) {
        const pt = canopyArchCurve.getPoint(t);
        const leaf = new THREE_MOD.Mesh(leafGeo, leafMat);
        leaf.position.copy(pt);
        leaf.rotation.set(0.6, t * 2.1, Math.PI * 0.8);
        leaf.scale.setScalar(0.42);
        vineGroup.add(leaf);

        const bud = new THREE_MOD.Mesh(hangingBudGeo, outerPetalMat);
        bud.position.set(pt.x, pt.y - 0.16, pt.z);
        vineGroup.add(bud);
      }
      scene.add(vineGroup);

      // Drifting 4D Rose/Sakura Petals biased toward perimeter lanes so center copy stays crisp
      const PETAL_COUNT = 64;
      const driftingPetalGeo = createPetalGeometry(0.24, 0.14);
      const driftingPetalMat = new THREE_MOD.MeshPhysicalMaterial({
        color: 0xffffff,
        roughness: 0.35,
        metalness: 0.05,
        sheen: 0.9,
        side: THREE_MOD.DoubleSide,
        transparent: true,
        opacity: palette.isDark ? 0.72 : 0.6,
      });
      disposables.push(driftingPetalMat);
      const petalInstances = new THREE_MOD.InstancedMesh(driftingPetalGeo, driftingPetalMat, PETAL_COUNT);
      petalInstances.frustumCulled = false;

      const samplePerimeterX = () => {
        const side = Math.random() < 0.5 ? -1 : 1;
        return side * (2.3 + Math.random() * 5.6);
      };

      const petalData = Array.from({ length: PETAL_COUNT }, (_, i) => {
        const tint = new THREE_MOD.Color(
          i % 3 === 0 ? palette.petalPrimary : i % 3 === 1 ? palette.petalSecondary : '#FDA4AF',
        );
        petalInstances.setColorAt(i, tint);
        return {
          x: samplePerimeterX(),
          y: (Math.random() - 0.5) * 10,
          z: -4.2 + Math.random() * 5.5,
          vx: (Math.random() - 0.5) * 0.22,
          vy: -0.17 - Math.random() * 0.2,
          rx: Math.random() * Math.PI * 2,
          ry: Math.random() * Math.PI * 2,
          rz: Math.random() * Math.PI * 2,
          vrx: (Math.random() - 0.5) * 1.1,
          vry: (Math.random() - 0.5) * 1.3,
          scale: 0.72 + Math.random() * 0.6,
          phase: Math.random() * Math.PI * 2,
        };
      });
      if (petalInstances.instanceColor) petalInstances.instanceColor.needsUpdate = true;
      scene.add(petalInstances);

      // Glowing Fireflies & Golden Pollen Motes framing the garden perimeter
      const FIREFLY_COUNT = 44;
      const fireflyGeo = new THREE_MOD.IcosahedronGeometry(0.038, 1);
      const fireflyMat = new THREE_MOD.MeshBasicMaterial({
        color: new THREE_MOD.Color(palette.fireflyColor),
        transparent: true,
        opacity: palette.isDark ? 0.82 : 0.55,
      });
      disposables.push(fireflyGeo, fireflyMat);
      const fireflyInstances = new THREE_MOD.InstancedMesh(fireflyGeo, fireflyMat, FIREFLY_COUNT);
      fireflyInstances.frustumCulled = false;
      const fireflyData = Array.from({ length: FIREFLY_COUNT }, (_, i) => {
        const side = i % 2 === 0 ? -1 : 1;
        const bx = i < 10 ? (Math.random() - 0.5) * 8 : side * (2.5 + Math.random() * 4.8);
        const by = i < 10 ? 2.6 + Math.random() * 1.8 : (Math.random() - 0.5) * 8.2;
        return {
          bx,
          by,
          bz: -3.8 + Math.random() * 4.8,
          speed: 0.4 + Math.random() * 0.7,
          phase: Math.random() * Math.PI * 2,
          amp: 0.3 + Math.random() * 0.5,
        };
      });
      scene.add(fireflyInstances);

      const syncThemePalette = () => {
        const p = readGardenPalette();
        if (scene.fog) scene.fog.color.setHex(p.bgHex);
        outerPetalMat.color.set(p.petalPrimary);
        outerPetalMat.emissive.set(p.petalPrimary);
        outerPetalMat.emissiveIntensity = p.isDark ? 0.22 : 0.1;
        outerPetalMat.opacity = p.isDark ? 0.9 : 0.82;
        innerPetalMat.color.set(p.petalSecondary);
        innerPetalMat.emissive.set(p.petalSecondary);
        innerPetalMat.emissiveIntensity = p.isDark ? 0.26 : 0.12;
        innerPetalMat.opacity = p.isDark ? 0.94 : 0.86;
        heartCoreMat.color.set(p.petalHighlight);
        heartCoreMat.emissive.set(p.petalHighlight);
        leafMat.color.set(p.vineColor);
        leafMat.opacity = p.isDark ? 0.78 : 0.66;
        haloRingMat.color.set(p.petalHighlight);
        haloRingMat.emissive.set(p.petalHighlight);
        haloRingMat.opacity = p.isDark ? 0.38 : 0.28;
        fireflyMat.color.set(p.fireflyColor);
        fireflyMat.opacity = p.isDark ? 0.82 : 0.55;
        driftingPetalMat.opacity = p.isDark ? 0.72 : 0.6;
      };

      const themeObserver = new MutationObserver(syncThemePalette);
      themeObserver.observe(document.documentElement, {
        attributes: true,
        attributeFilter: ['class'],
      });

      const pointerState = { targetX: 0, targetY: 0, curX: 0, curY: 0 };
      const handlePointerMove = (e: PointerEvent) => {
        pointerState.targetX = (e.clientX / Math.max(1, window.innerWidth) - 0.5) * 2;
        pointerState.targetY = (e.clientY / Math.max(1, window.innerHeight) - 0.5) * 2;
      };
      window.addEventListener('pointermove', handlePointerMove, { passive: true });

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

      const _pos = new THREE_MOD.Vector3();
      const _quat = new THREE_MOD.Quaternion();
      const _euler = new THREE_MOD.Euler();
      const _scale = new THREE_MOD.Vector3();
      const _mat4 = new THREE_MOD.Matrix4();

      const prefersReducedMotion =
        typeof window !== 'undefined' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches;

      let frameId = 0;
      let disposed = false;
      let contextLost = false;
      let lastTime = performance.now();
      let elapsed = 0;

      const handleContextLost = (ev: Event) => {
        ev.preventDefault();
        contextLost = true;
        setWebglReady(false);
      };
      const handleContextRestored = () => {
        contextLost = false;
        setWebglReady(true);
      };
      canvas.addEventListener('webglcontextlost', handleContextLost);
      canvas.addEventListener('webglcontextrestored', handleContextRestored);

      const afterDraw = (cb: () => void) => {
        const gl2 = renderer.getContext() as WebGL2RenderingContext;
        if (typeof gl2.fenceSync === 'function') {
          const sync = gl2.fenceSync(gl2.SYNC_GPU_COMMANDS_COMPLETE, 0);
          gl2.flush();
          const poll = () => {
            if (disposed) return;
            const state = sync ? gl2.getSyncParameter(sync, gl2.SYNC_STATUS) : gl2.SIGNALED;
            if (state === gl2.UNSIGNALED) {
              frameId = window.setTimeout(poll, 5);
            } else {
              if (sync) gl2.deleteSync(sync);
              frameId = window.setTimeout(cb, 80);
            }
          };
          frameId = window.setTimeout(poll, 5);
        } else {
          frameId = window.setTimeout(cb, 80);
        }
      };

      const tick = () => {
        if (disposed || contextLost) return;
        const now = performance.now();
        const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) * 0.001));
        lastTime = now;
        if (!prefersReducedMotion) elapsed += dt;

        // Smooth camera parallax as you step into the 4D garden
        pointerState.curX += (pointerState.targetX - pointerState.curX) * (1 - Math.exp(-3.5 * dt));
        pointerState.curY += (pointerState.targetY - pointerState.curY) * (1 - Math.exp(-3.5 * dt));
        camera.position.x = pointerState.curX * 0.68 + Math.sin(elapsed * 0.25) * 0.18;
        camera.position.y = 0.35 - pointerState.curY * 0.38 + Math.cos(elapsed * 0.32) * 0.1;
        camera.lookAt(0, 0, -1.2);

        const bloomBoost = intensityRef.current;

        // Update 4D blooming garden flowers (4D W-wave morphing petal openness & scale)
        for (let f = 0; f < flowers.length; f++) {
          const rig = flowers[f];
          const wWave = Math.sin(elapsed * 0.7 + rig.phase);
          const wScale = 1 + 0.12 * wWave;
          rig.group.scale.setScalar(rig.baseScale * wScale);
          rig.group.position.y = rig.basePos.y + Math.sin(elapsed * 0.9 + rig.phase) * 0.16;
          rig.group.rotation.y = elapsed * 0.18 + rig.phase;
          rig.group.rotation.x = 0.36 + Math.cos(elapsed * 0.55 + rig.phase) * 0.1;
          rig.gem.rotation.y = elapsed * 1.1;
          rig.halo.rotation.z = elapsed * 0.45;
          rig.halo.rotation.y = Math.sin(elapsed * 0.6 + rig.phase) * 0.5;

          const outerOpen = 0.78 + 0.2 * Math.sin(elapsed * 0.8 + rig.phase) * bloomBoost;
          const midOpen = 0.52 + 0.16 * Math.cos(elapsed * 0.85 + rig.phase) * bloomBoost;
          const innerOpen = 0.28 + 0.12 * Math.sin(elapsed * 0.9 + rig.phase) * bloomBoost;
          for (let i = 0; i < rig.outerPetals.length; i++) {
            rig.outerPetals[i].rotation.x = outerOpen;
          }
          for (let i = 0; i < rig.midPetals.length; i++) {
            rig.midPetals[i].rotation.x = midOpen;
          }
          for (let i = 0; i < rig.innerPetals.length; i++) {
            rig.innerPetals[i].rotation.x = innerOpen;
          }
        }

        // Update drifting 4D garden petals
        for (let i = 0; i < PETAL_COUNT; i++) {
          const p = petalData[i];
          if (!prefersReducedMotion) {
            p.x += (p.vx + Math.sin(elapsed * 0.7 + p.phase) * 0.18) * dt;
            p.y += p.vy * dt;
            p.rx += p.vrx * dt;
            p.ry += p.vry * dt;
            if (p.y < -5.4) {
              p.y = 5.4;
              p.x = samplePerimeterX();
            }
          }
          // Shrink petals gently if they drift into the center reading corridor
          const centerClear = Math.abs(p.x) < 1.85 ? 0.35 : 1;
          const wMorph = (0.85 + 0.24 * Math.sin(elapsed * 1.2 + p.phase)) * centerClear;
          _pos.set(p.x, p.y, p.z);
          _euler.set(p.rx, p.ry, p.rz);
          _quat.setFromEuler(_euler);
          _scale.setScalar(p.scale * wMorph);
          _mat4.compose(_pos, _quat, _scale);
          petalInstances.setMatrixAt(i, _mat4);
        }
        petalInstances.instanceMatrix.needsUpdate = true;

        // Update glowing golden fireflies
        for (let i = 0; i < FIREFLY_COUNT; i++) {
          const ff = fireflyData[i];
          const t = elapsed * ff.speed + ff.phase;
          _pos.set(
            ff.bx + Math.sin(t) * ff.amp,
            ff.by + Math.cos(t * 1.3) * ff.amp * 0.8,
            ff.bz + Math.sin(t * 0.7) * 0.6,
          );
          _quat.identity();
          const pulse = 0.6 + 0.55 * (0.5 + 0.5 * Math.sin(elapsed * 2.6 + ff.phase));
          _scale.setScalar(pulse);
          _mat4.compose(_pos, _quat, _scale);
          fireflyInstances.setMatrixAt(i, _mat4);
        }
        fireflyInstances.instanceMatrix.needsUpdate = true;

        renderer.render(scene, camera);

        if (prefersReducedMotion) return;
        if (isSoftwareGl) afterDraw(tick);
        else frameId = requestAnimationFrame(tick);
      };

      frameId = requestAnimationFrame(tick);

      cleanupFn = () => {
        disposed = true;
        cancelAnimationFrame(frameId);
        clearTimeout(frameId);
        themeObserver.disconnect();
        resizeObserver.disconnect();
        window.removeEventListener('pointermove', handlePointerMove);
        canvas.removeEventListener('webglcontextlost', handleContextLost);
        canvas.removeEventListener('webglcontextrestored', handleContextRestored);
        for (const item of disposables) item.dispose();
        envRT.dispose();
        renderer.dispose();
        if (canvas.parentElement === host) {
          host.removeChild(canvas);
        }
      };
    };

    void mountGarden();

    return () => {
      cancelled = true;
      cleanupFn?.();
    };
  }, [visible]);

  if (!visible) return null;

  return (
    <div
      ref={hostRef}
      aria-hidden="true"
      data-testid="garden-4d-backdrop"
      className="pointer-events-none absolute inset-0 z-0 overflow-hidden select-none"
    >
      {!webglReady && (
        <svg
          viewBox="0 0 1200 800"
          preserveAspectRatio="xMidYMid slice"
          className="w-full h-full opacity-30"
        >
          <g fill="none">
            <path d="M-20,820 C120,560 80,260 240,60" stroke="#15803D" strokeOpacity="0.38" strokeWidth="2" />
            <path d="M1220,820 C1080,560 1120,260 960,60" stroke="#15803D" strokeOpacity="0.38" strokeWidth="2" />
            <path d="M220,70 C450,15 750,15 980,70" stroke="#15803D" strokeOpacity="0.28" strokeWidth="1.5" />
            <circle cx="155" cy="210" r="24" fill="#FB7185" fillOpacity="0.16" stroke="#FB7185" strokeOpacity="0.35" />
            <circle cx="1045" cy="210" r="24" fill="#FB7185" fillOpacity="0.16" stroke="#FB7185" strokeOpacity="0.35" />
            <circle cx="140" cy="590" r="20" fill="#E879F9" fillOpacity="0.14" stroke="#E879F9" strokeOpacity="0.32" />
            <circle cx="1060" cy="590" r="20" fill="#E879F9" fillOpacity="0.14" stroke="#E879F9" strokeOpacity="0.32" />
          </g>
        </svg>
      )}
    </div>
  );
}
