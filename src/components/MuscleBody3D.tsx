import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { ChevronDown, ChevronUp, RotateCcw } from 'lucide-react';
import { t } from '../lib/i18n';
import type { AppLanguage } from '../types/workout';

export interface MuscleIntensityMap {
  [muscleGroup: string]: {
    sets: number;
    volume: number;
    ratio: number; // 0..1 normalized intensity
  };
}

interface MuscleBody3DProps {
  intensities: MuscleIntensityMap;
  selectedMuscle: string;
  onSelectMuscle: (muscle: string) => void;
  darkMode: boolean;
  language: AppLanguage;
}

type CameraPreset = 'front' | 'back' | 'side' | 'reset';

const PRESET_POS: Record<CameraPreset, THREE.Vector3> = {
  front: new THREE.Vector3(0, 1.35, 3.65),
  back: new THREE.Vector3(0, 1.35, -3.65),
  side: new THREE.Vector3(3.55, 1.35, 0.35),
  reset: new THREE.Vector3(1.15, 1.55, 3.55),
};
const DEFAULT_TARGET = new THREE.Vector3(0, 1.02, 0);

// Reusable math objects (zero GC in render loop)
const _tmpColor = new THREE.Color();
const _tmpEmissive = new THREE.Color();
const _mouse = new THREE.Vector2();
const _raycaster = new THREE.Raycaster();

function detectSoftwareGl(): boolean {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

function getMuscleHex(ratio: number, darkMode: boolean): number {
  if (ratio <= 0.01) return darkMode ? 0x334155 : 0xcbd5e1;
  if (ratio < 0.38) return darkMode ? 0x2dd4bf : 0x5eead4; // Light worked
  if (ratio < 0.72) return darkMode ? 0x14b8a6 : 0x0d9488; // Active worked
  return darkMode ? 0xf59e0b : 0xd97706; // High volume focus
}

function makeContactShadowTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(size / 2, size / 2, 12, size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(15, 23, 42, 0.34)');
  grad.addColorStop(0.55, 'rgba(15, 23, 42, 0.12)');
  grad.addColorStop(1, 'rgba(15, 23, 42, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function addEllipsoid(
  parent: THREE.Group,
  geo: THREE.BufferGeometry,
  mat: THREE.Material,
  pos: [number, number, number],
  scale: [number, number, number],
  rot: [number, number, number] = [0, 0, 0],
  muscleGroup?: string
): THREE.Mesh {
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(pos[0], pos[1], pos[2]);
  mesh.scale.set(scale[0], scale[1], scale[2]);
  mesh.rotation.set(rot[0], rot[1], rot[2]);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  if (muscleGroup) {
    mesh.userData.muscleGroup = muscleGroup;
    mesh.layers.enable(1);
  }
  parent.add(mesh);
  return mesh;
}

export function MuscleBody3D({
  intensities,
  selectedMuscle,
  onSelectMuscle,
  darkMode,
  language,
}: MuscleBody3DProps) {
  const copy = t(language);
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [dockOpen, setDockOpen] = useState(true);
  const [hoveredMuscle, setHoveredMuscle] = useState<string | null>(null);

  const onSelectRef = useRef(onSelectMuscle);
  onSelectRef.current = onSelectMuscle;

  const sceneRef = useRef<{
    scene: THREE.Scene;
    camera: THREE.PerspectiveCamera;
    controls: OrbitControls;
    muscleMaterials: Record<string, THREE.MeshStandardMaterial>;
    baseMaterial: THREE.MeshStandardMaterial;
    plinthMat: THREE.MeshStandardMaterial;
    ringMat: THREE.MeshStandardMaterial;
    presetTargetPos: THREE.Vector3 | null;
    presetLookTarget: THREE.Vector3 | null;
    requestRender: () => void;
    updateColors: (
      ints: MuscleIntensityMap,
      sel: string,
      hov: string | null,
      dark: boolean
    ) => void;
  } | null>(null);

  // Initialize Three.js scene ONCE
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareGl();
    const width = container.clientWidth || 360;
    const height = container.clientHeight || 420;

    const scene = new THREE.Scene();
    const bgHex = darkMode ? 0x0f1623 : 0xf1f4f8;
    scene.background = new THREE.Color(bgHex);
    scene.fog = new THREE.Fog(bgHex, 6.5, 14);

    const camera = new THREE.PerspectiveCamera(36, width / height, 0.1, 40);
    camera.position.copy(PRESET_POS.reset);

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.setSize(width, height);
    container.appendChild(renderer.domElement);

    // Studio RoomEnvironment reflection map
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    pmrem.dispose();

    // Balanced 3-point warm/cool studio lighting rig
    const hemi = new THREE.HemisphereLight(0xdbeafe, 0x334155, 0.9);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xfff5e6, 2.0);
    keyLight.position.set(3.2, 5.2, 4.0);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.near = 0.5;
    keyLight.shadow.camera.far = 16;
    keyLight.shadow.camera.left = -2.2;
    keyLight.shadow.camera.right = 2.2;
    keyLight.shadow.camera.top = 3.0;
    keyLight.shadow.camera.bottom = -0.5;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x99f6e4, 1.0);
    rimLight.position.set(-3.2, 3.6, -3.8);
    scene.add(rimLight);

    const fillLight = new THREE.DirectionalLight(0xe2e8f0, 0.55);
    fillLight.position.set(-3.5, 1.8, 2.5);
    scene.add(fillLight);

    // Grounded display plinth + subtle metallic accent ring
    const plinthMat = new THREE.MeshStandardMaterial({
      color: darkMode ? 0x1e293b : 0xe2e8f0,
      roughness: 0.82,
      metalness: 0.08,
    });
    const plinth = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.74, 0.06, 48), plinthMat);
    plinth.position.y = 0.03;
    plinth.receiveShadow = true;
    scene.add(plinth);

    const ringMat = new THREE.MeshStandardMaterial({
      color: darkMode ? 0x14b8a6 : 0x0d9488,
      roughness: 0.35,
      metalness: 0.65,
    });
    const plinthRing = new THREE.Mesh(new THREE.TorusGeometry(0.685, 0.008, 12, 64), ringMat);
    plinthRing.rotation.x = Math.PI / 2;
    plinthRing.position.y = 0.061;
    scene.add(plinthRing);

    const shadowTex = makeContactShadowTexture();
    const shadowPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(1.9, 1.9),
      new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false, opacity: 0.65 })
    );
    shadowPlane.rotation.x = -Math.PI / 2;
    shadowPlane.position.y = 0.063;
    scene.add(shadowPlane);

    // Materials library (distinct per muscle group so colors & hover/selection animate crisply)
    const baseMaterial = new THREE.MeshStandardMaterial({
      color: darkMode ? 0x475569 : 0x94a3b8,
      roughness: 0.72,
      metalness: 0.08,
    });

    const muscleGroups = ['Chest', 'Shoulders', 'Back', 'Arms', 'Core', 'Glutes', 'Legs', 'Calves'];
    const muscleMaterials: Record<string, THREE.MeshStandardMaterial> = {};
    for (const mg of muscleGroups) {
      muscleMaterials[mg] = new THREE.MeshStandardMaterial({
        color: darkMode ? 0x334155 : 0xcbd5e1,
        roughness: 0.44,
        metalness: 0.06,
        emissive: new THREE.Color(0x000000),
        emissiveIntensity: 0.0,
      });
    }

    // Shared smooth geometries (disposed cleanly on unmount)
    const sphereGeo = new THREE.SphereGeometry(1, 24, 18);
    const capsuleGeo = new THREE.CapsuleGeometry(0.5, 1, 10, 18);

    // Sculpted Athletic Human Figure Group (bottom feet grounded at y = 0.062)
    const body = new THREE.Group();
    body.position.y = 0.062;
    scene.add(body);

    // 1. Head & Neck (base neutral)
    addEllipsoid(body, sphereGeo, baseMaterial, [0, 1.78, 0.01], [0.105, 0.125, 0.112]); // Cranium
    addEllipsoid(body, sphereGeo, baseMaterial, [0, 1.70, 0.045], [0.065, 0.06, 0.068]); // Jaw/chin
    addEllipsoid(body, capsuleGeo, baseMaterial, [0, 1.61, 0], [0.105, 0.09, 0.105]); // Neck

    // 2. Central torso core skeleton (prevents gaps between muscle groups)
    addEllipsoid(body, capsuleGeo, baseMaterial, [0, 1.24, 0], [0.27, 0.40, 0.185]); // Upper torso core
    addEllipsoid(body, sphereGeo, baseMaterial, [0, 0.99, 0], [0.18, 0.11, 0.125]); // Pelvis

    // 3. Trapezius + Upper Back + Lats ("Back")
    addEllipsoid(body, sphereGeo, muscleMaterials.Back, [0, 1.50, -0.045], [0.17, 0.08, 0.09], [-0.25, 0, 0], 'Back'); // Upper traps
    for (const s of [-1, 1]) {
      // Lats V-taper
      addEllipsoid(
        body,
        sphereGeo,
        muscleMaterials.Back,
        [s * 0.135, 1.33, -0.078],
        [0.105, 0.16, 0.068],
        [0.08, s * 0.22, s * -0.2],
        'Back'
      );
      // Rhomboid / mid-back
      addEllipsoid(
        body,
        sphereGeo,
        muscleMaterials.Back,
        [s * 0.075, 1.41, -0.095],
        [0.085, 0.105, 0.05],
        [0, 0, 0],
        'Back'
      );
      // Lower erectors
      addEllipsoid(
        body,
        sphereGeo,
        muscleMaterials.Back,
        [s * 0.048, 1.13, -0.085],
        [0.048, 0.12, 0.046],
        [0, 0, 0],
        'Back'
      );
    }

    // 4. Pectorals ("Chest")
    for (const s of [-1, 1]) {
      addEllipsoid(
        body,
        sphereGeo,
        muscleMaterials.Chest,
        [s * 0.095, 1.39, 0.095],
        [0.10, 0.078, 0.062],
        [0.1, s * -0.18, s * -0.08],
        'Chest'
      );
    }

    // 5. Abdominals & Obliques ("Core")
    for (let row = 0; row < 3; row++) {
      const y = 1.26 - row * 0.082;
      for (const s of [-1, 1]) {
        addEllipsoid(
          body,
          sphereGeo,
          muscleMaterials.Core,
          [s * 0.042, y, 0.098 - row * 0.004],
          [0.042, 0.04, 0.036],
          [0, 0, 0],
          'Core'
        );
      }
    }
    for (const s of [-1, 1]) {
      addEllipsoid(
        body,
        sphereGeo,
        muscleMaterials.Core,
        [s * 0.135, 1.15, 0.045],
        [0.052, 0.125, 0.065],
        [0, 0, s * 0.08],
        'Core'
      );
    }

    // 6. Deltoids ("Shoulders")
    for (const s of [-1, 1]) {
      addEllipsoid(
        body,
        sphereGeo,
        muscleMaterials.Shoulders,
        [s * 0.255, 1.44, 0.0],
        [0.088, 0.095, 0.088],
        [0, 0, s * -0.18],
        'Shoulders'
      );
    }

    // 7. Upper Arms ("Arms") + Forearms & Hands (base neutral)
    for (const s of [-1, 1]) {
      // Bicep belly
      addEllipsoid(
        body,
        sphereGeo,
        muscleMaterials.Arms,
        [s * 0.295, 1.26, 0.025],
        [0.056, 0.12, 0.052],
        [0.04, 0, s * 0.12],
        'Arms'
      );
      // Tricep lateral/long head
      addEllipsoid(
        body,
        sphereGeo,
        muscleMaterials.Arms,
        [s * 0.292, 1.265, -0.028],
        [0.054, 0.115, 0.048],
        [-0.04, 0, s * 0.12],
        'Arms'
      );
      // Elbow + forearm
      addEllipsoid(
        body,
        capsuleGeo,
        baseMaterial,
        [s * 0.335, 1.01, 0.018],
        [0.088, 0.18, 0.086],
        [0.08, 0, s * 0.14]
      );
      // Hand
      addEllipsoid(
        body,
        sphereGeo,
        baseMaterial,
        [s * 0.36, 0.82, 0.032],
        [0.038, 0.068, 0.026],
        [0.12, 0, s * 0.1]
      );
    }

    // 8. Glutes ("Glutes")
    for (const s of [-1, 1]) {
      addEllipsoid(
        body,
        sphereGeo,
        muscleMaterials.Glutes,
        [s * 0.095, 0.96, -0.072],
        [0.098, 0.105, 0.092],
        [0.08, 0, 0],
        'Glutes'
      );
    }

    // 9. Upper Legs — Quads & Hamstrings ("Legs")
    for (const s of [-1, 1]) {
      // Quad outer + front
      addEllipsoid(
        body,
        sphereGeo,
        muscleMaterials.Legs,
        [s * 0.112, 0.72, 0.032],
        [0.084, 0.205, 0.078],
        [0, 0, s * -0.04],
        'Legs'
      );
      // Inner thigh adductor
      addEllipsoid(
        body,
        sphereGeo,
        muscleMaterials.Legs,
        [s * 0.062, 0.76, 0.005],
        [0.055, 0.155, 0.062],
        [0, 0, s * 0.06],
        'Legs'
      );
      // Hamstring posterior belly
      addEllipsoid(
        body,
        sphereGeo,
        muscleMaterials.Legs,
        [s * 0.108, 0.71, -0.042],
        [0.076, 0.19, 0.068],
        [0, 0, s * -0.03],
        'Legs'
      );
      // Knee joint
      addEllipsoid(body, sphereGeo, baseMaterial, [s * 0.115, 0.495, 0.012], [0.056, 0.058, 0.056]);
    }

    // 10. Lower Legs — Calves ("Calves") + Shin & Foot
    for (const s of [-1, 1]) {
      // Shin core
      addEllipsoid(body, capsuleGeo, baseMaterial, [s * 0.115, 0.28, 0.005], [0.095, 0.23, 0.095]);
      // Calf gastrocnemius belly
      addEllipsoid(
        body,
        sphereGeo,
        muscleMaterials.Calves,
        [s * 0.115, 0.34, -0.044],
        [0.066, 0.135, 0.062],
        [0, 0, 0],
        'Calves'
      );
      // Foot grounded flush on plinth
      addEllipsoid(body, sphereGeo, baseMaterial, [s * 0.118, 0.036, 0.062], [0.052, 0.038, 0.118]);
    }

    // OrbitControls
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.copy(DEFAULT_TARGET);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.07;
    controls.enablePan = false;
    controls.minDistance = 2.0;
    controls.maxDistance = 6.2;
    controls.minPolarAngle = 0.22;
    controls.maxPolarAngle = Math.PI / 2 + 0.08;
    controls.update();

    // Render-on-demand loop with software-WebGL afterDraw pacing
    let frameId = 0;
    let renderBusy = false;
    let renderDirty = false;
    let lastTime = performance.now();
    let disposed = false;

    const afterDraw = (cb: () => void) => {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync ? gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0) : null;
      if (!sync) {
        frameId = window.setTimeout(cb, 80);
        return;
      }
      gl.flush();
      const poll = () => {
        if (disposed) {
          gl.deleteSync(sync);
          return;
        }
        const st = gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (st === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    };

    const requestRender = () => {
      if (disposed) return;
      if (renderBusy) {
        renderDirty = true;
        return;
      }
      renderBusy = true;
      frameId = requestAnimationFrame(() => {
        if (disposed) return;
        renderDirty = false;
        const now = performance.now();
        const delta = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
        lastTime = now;

        let animating = false;
        if (sceneState.presetTargetPos && sceneState.presetLookTarget) {
          camera.position.x = THREE.MathUtils.damp(camera.position.x, sceneState.presetTargetPos.x, 7, delta);
          camera.position.y = THREE.MathUtils.damp(camera.position.y, sceneState.presetTargetPos.y, 7, delta);
          camera.position.z = THREE.MathUtils.damp(camera.position.z, sceneState.presetTargetPos.z, 7, delta);
          controls.target.x = THREE.MathUtils.damp(controls.target.x, sceneState.presetLookTarget.x, 7, delta);
          controls.target.y = THREE.MathUtils.damp(controls.target.y, sceneState.presetLookTarget.y, 7, delta);
          controls.target.z = THREE.MathUtils.damp(controls.target.z, sceneState.presetLookTarget.z, 7, delta);
          if (camera.position.distanceTo(sceneState.presetTargetPos) < 0.015) {
            camera.position.copy(sceneState.presetTargetPos);
            controls.target.copy(sceneState.presetLookTarget);
            sceneState.presetTargetPos = null;
            sceneState.presetLookTarget = null;
          } else {
            animating = true;
          }
        }

        controls.update();
        renderer.render(scene, camera);

        const done = () => {
          renderBusy = false;
          if (renderDirty || animating) requestRender();
        };
        if (isSoftwareGl) afterDraw(done);
        else done();
      });
    };

    const updateColors = (
      ints: MuscleIntensityMap,
      sel: string,
      hov: string | null,
      dark: boolean
    ) => {
      const nextBg = dark ? 0x0f1623 : 0xf1f4f8;
      scene.background = new THREE.Color(nextBg);
      scene.fog = new THREE.Fog(nextBg, 6.5, 14);
      baseMaterial.color.setHex(dark ? 0x475569 : 0x94a3b8);
      plinthMat.color.setHex(dark ? 0x1e293b : 0xe2e8f0);
      ringMat.color.setHex(dark ? 0x14b8a6 : 0x0d9488);

      for (const mg of muscleGroups) {
        const mat = muscleMaterials[mg];
        const info = ints[mg];
        const ratio = info ? info.ratio : 0;
        const hex = getMuscleHex(ratio, dark);
        _tmpColor.setHex(hex);

        const isSel = sel === mg;
        const isHov = hov === mg;

        if (isSel) {
          mat.color.copy(_tmpColor).lerp(new THREE.Color(0xffffff), 0.14);
          _tmpEmissive.setHex(ratio >= 0.72 ? 0xd97706 : 0x0d9488);
          mat.emissive.copy(_tmpEmissive);
          mat.emissiveIntensity = 0.42;
          mat.roughness = 0.34;
        } else if (isHov) {
          mat.color.copy(_tmpColor).lerp(new THREE.Color(0xffffff), 0.1);
          _tmpEmissive.setHex(0x14b8a6);
          mat.emissive.copy(_tmpEmissive);
          mat.emissiveIntensity = 0.22;
          mat.roughness = 0.38;
        } else {
          mat.color.copy(_tmpColor);
          mat.emissive.setHex(0x000000);
          mat.emissiveIntensity = 0;
          mat.roughness = ratio > 0 ? 0.42 : 0.74;
        }
      }
      requestRender();
    };

    const sceneState = {
      scene,
      camera,
      controls,
      muscleMaterials,
      baseMaterial,
      plinthMat,
      ringMat,
      presetTargetPos: null as THREE.Vector3 | null,
      presetLookTarget: null as THREE.Vector3 | null,
      requestRender,
      updateColors,
    };
    sceneRef.current = sceneState;

    controls.addEventListener('change', requestRender);
    controls.addEventListener('start', () => {
      sceneState.presetTargetPos = null;
      sceneState.presetLookTarget = null;
    });

    // Click vs drag raycasting on muscle layer (layer 1)
    _raycaster.layers.set(1);
    let pointerDownPos = { x: 0, y: 0 };
    let lastMoveRaycast = 0;

    const getCanvasHit = (clientX: number, clientY: number): string | null => {
      const rect = renderer.domElement.getBoundingClientRect();
      _mouse.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      _mouse.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      _raycaster.setFromCamera(_mouse, camera);
      const hits = _raycaster.intersectObjects(body.children, false);
      if (hits.length > 0 && hits[0].object.userData.muscleGroup) {
        return String(hits[0].object.userData.muscleGroup);
      }
      return null;
    };

    const onPointerDown = (e: PointerEvent) => {
      pointerDownPos = { x: e.clientX, y: e.clientY };
    };
    const onPointerUp = (e: PointerEvent) => {
      const dist = Math.hypot(e.clientX - pointerDownPos.x, e.clientY - pointerDownPos.y);
      if (dist > 6) return; // Dragged to orbit
      const hit = getCanvasHit(e.clientX, e.clientY);
      if (hit) {
        onSelectRef.current(hit);
      }
    };
    const onPointerMove = (e: PointerEvent) => {
      const now = Date.now();
      if (now - lastMoveRaycast < 60) return;
      lastMoveRaycast = now;
      const hit = getCanvasHit(e.clientX, e.clientY);
      renderer.domElement.style.cursor = hit ? 'pointer' : 'grab';
      setHoveredMuscle((prev) => (prev === hit ? prev : hit));
    };

    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointerup', onPointerUp);
    renderer.domElement.addEventListener('pointermove', onPointerMove);

    // ResizeObserver keeps canvas razor-sharp on viewport or tab shifts
    const ro = new ResizeObserver(() => {
      const w = container.clientWidth;
      const h = container.clientHeight;
      if (w <= 0 || h <= 0) return;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      requestRender();
    });
    ro.observe(container);

    // Initial color sync & pre-warm compile on real GPU
    updateColors(intensities, selectedMuscle, null, darkMode);
    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }
    requestRender();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      window.clearTimeout(frameId);
      ro.disconnect();
      controls.dispose();
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      sphereGeo.dispose();
      capsuleGeo.dispose();
      shadowTex.dispose();
      baseMaterial.dispose();
      plinthMat.dispose();
      ringMat.dispose();
      Object.values(muscleMaterials).forEach((m) => m.dispose());
      envTex.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
      sceneRef.current = null;
    };
  }, []);

  // Sync colors reactively without recreating the WebGL context
  useEffect(() => {
    sceneRef.current?.updateColors(intensities, selectedMuscle, hoveredMuscle, darkMode);
  }, [intensities, selectedMuscle, hoveredMuscle, darkMode]);

  const jumpCamera = (preset: CameraPreset) => {
    const s = sceneRef.current;
    if (!s) return;
    s.presetTargetPos = PRESET_POS[preset].clone();
    s.presetLookTarget = DEFAULT_TARGET.clone();
    s.requestRender();
  };

  return (
    <div className="relative w-full h-[430px] sm:h-[490px] rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-[#F1F4F8] dark:bg-[#0F1623]">
      {/* Dedicated WebGL Mount Container */}
      <div ref={mountRef} className="w-full h-full touch-none" />

      {/* Minimal Top Label (solid translucent surface — zero backdrop-filter over WebGL!) */}
      <div className="pointer-events-none absolute top-3.5 inset-x-3.5 flex items-center justify-between gap-2">
        <div className="px-3 py-1.5 rounded-xl bg-white/90 dark:bg-slate-900/90 border border-slate-200/80 dark:border-slate-700/80">
          <p className="text-xs font-semibold text-slate-900 dark:text-slate-100 leading-tight">
            {copy.bodyMapTitle}
          </p>
        </div>

        <div className="hidden sm:flex items-center gap-2.5 px-3 py-1.5 rounded-xl bg-white/90 dark:bg-slate-900/90 border border-slate-200/80 dark:border-slate-700/80 text-[11px] text-slate-600 dark:text-slate-300">
          <span className="inline-flex items-center gap-1">
            <span className="w-2.5 h-2.5 rounded-sm bg-slate-300 dark:bg-slate-700" />
            {copy.legendRest}
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="w-2.5 h-2.5 rounded-sm bg-teal-300" />
            {copy.legendLight}
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="w-2.5 h-2.5 rounded-sm bg-teal-600" />
            {copy.legendActive}
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="w-2.5 h-2.5 rounded-sm bg-amber-600" />
            {copy.legendHigh}
          </span>
        </div>
      </div>

      {/* Collapsible Bottom Control Dock (Zero side-panel occlusion) */}
      <div className="absolute bottom-3 left-1/2 -translate-x-1/2 flex flex-col items-center max-w-[94%]">
        <button
          type="button"
          onClick={() => setDockOpen((v) => !v)}
          className="px-3 py-1 rounded-t-xl bg-white/92 dark:bg-slate-900/92 border border-b-0 border-slate-200 dark:border-slate-700 text-[11px] font-medium text-slate-600 dark:text-slate-300 inline-flex items-center gap-1 hover:text-teal-700 dark:hover:text-teal-400"
        >
          {dockOpen ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronUp className="w-3.5 h-3.5" />}
          {dockOpen ? copy.hideControls : copy.showControls}
        </button>

        {dockOpen && (
          <div className="flex items-center gap-1 p-1.5 rounded-2xl bg-white/95 dark:bg-slate-900/95 border border-slate-200 dark:border-slate-700 shadow-sm">
            {(
              [
                ['front', copy.viewFront],
                ['back', copy.viewBack],
                ['side', copy.viewSide],
              ] as Array<[CameraPreset, string]>
            ).map(([preset, label]) => (
              <button
                key={preset}
                type="button"
                onClick={() => jumpCamera(preset)}
                className="px-3.5 py-2 rounded-xl text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap min-h-[36px]"
              >
                {label}
              </button>
            ))}
            <button
              type="button"
              onClick={() => jumpCamera('reset')}
              aria-label={copy.viewReset}
              className="px-2.5 py-2 rounded-xl text-slate-500 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 min-h-[36px] inline-flex items-center gap-1 text-xs"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
