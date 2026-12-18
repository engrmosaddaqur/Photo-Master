import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

export type MockupModelId =
  | 'framed-print'
  | 'packaging-box'
  | 'ceramic-mug'
  | 'apparel-tee'
  | 'extruded-3d-type';

export type MockupFinishId =
  | 'matte-paper'
  | 'satin-print'
  | 'gloss-ceramic'
  | 'brushed-metal'
  | 'anodized-gold';

export interface MockupRenderConfig {
  modelId: MockupModelId;
  finishId: MockupFinishId;
  lightAngleDeg: number;
  lightIntensity: number;
  envIntensity: number;
  accentColor: string;
  autoRotate: boolean;
}

export const MOCKUP_MODEL_OPTIONS: Array<{ id: MockupModelId; label: string; subtitle: string }> = [
  { id: 'framed-print', label: 'Framed Print', subtitle: 'Hardwood frame + beveled mat' },
  { id: 'packaging-box', label: 'Retail Box', subtitle: 'Tuck carton + studio plinth' },
  { id: 'ceramic-mug', label: 'Ceramic Mug', subtitle: 'Turned stoneware + glaze wrap' },
  { id: 'apparel-tee', label: 'Apparel Tee', subtitle: 'Sculpted cotton chest print' },
  { id: 'extruded-3d-type', label: '3D Extrusion', subtitle: 'Beveled relief + turntable' },
];

export const MOCKUP_FINISH_OPTIONS: Array<{ id: MockupFinishId; label: string }> = [
  { id: 'matte-paper', label: 'Matte Fine Art' },
  { id: 'satin-print', label: 'Satin Luster' },
  { id: 'gloss-ceramic', label: 'Gloss Glaze' },
  { id: 'brushed-metal', label: 'Brushed Steel' },
  { id: 'anodized-gold', label: 'Anodized Brass' },
];

function applyFinishToMaterial(
  mat: THREE.MeshPhysicalMaterial,
  finishId: MockupFinishId,
  preserveMap = false
): void {
  if (finishId === 'matte-paper') {
    mat.roughness = 0.88;
    mat.metalness = 0.02;
    mat.clearcoat = 0;
  } else if (finishId === 'satin-print') {
    mat.roughness = 0.38;
    mat.metalness = 0.05;
    mat.clearcoat = 0.35;
    mat.clearcoatRoughness = 0.25;
  } else if (finishId === 'gloss-ceramic') {
    mat.roughness = 0.14;
    mat.metalness = 0.04;
    mat.clearcoat = 0.92;
    mat.clearcoatRoughness = 0.08;
  } else if (finishId === 'brushed-metal') {
    if (!preserveMap) mat.color.set('#b8bec7');
    mat.roughness = 0.28;
    mat.metalness = 0.86;
    mat.clearcoat = 0.18;
  } else if (finishId === 'anodized-gold') {
    if (!preserveMap) mat.color.set('#c99a49');
    mat.roughness = 0.24;
    mat.metalness = 0.9;
    mat.clearcoat = 0.22;
  }
}

export function buildCompositeMockupGroup(
  modelId: MockupModelId,
  finishId: MockupFinishId,
  artworkTexture: THREE.Texture | null,
  artworkAspect: number,
  accentColor: string
): THREE.Group {
  const root = new THREE.Group();
  const safeAspect = Math.max(0.45, Math.min(2.2, artworkAspect || 1.33));

  const artworkMat = new THREE.MeshPhysicalMaterial({
    color: artworkTexture ? 0xffffff : 0xd4d4d8,
    map: artworkTexture ?? null,
    roughness: 0.42,
    metalness: 0.04,
  });
  applyFinishToMaterial(artworkMat, finishId, true);

  const bodyMat = new THREE.MeshPhysicalMaterial({
    color: accentColor || '#1f232b',
    roughness: 0.45,
    metalness: 0.18,
  });
  applyFinishToMaterial(bodyMat, finishId, false);

  const neutralMat = new THREE.MeshPhysicalMaterial({
    color: '#eceae4',
    roughness: 0.82,
    metalness: 0.02,
  });

  const trimMat = new THREE.MeshPhysicalMaterial({
    color: '#c9a35f',
    roughness: 0.26,
    metalness: 0.85,
  });

  if (modelId === 'framed-print') {
    const innerW = safeAspect >= 1 ? 2.1 : 2.1 * safeAspect;
    const innerH = safeAspect >= 1 ? 2.1 / safeAspect : 2.1;
    const matMargin = 0.26;
    const outerW = innerW + matMargin * 2;
    const outerH = innerH + matMargin * 2;
    const frameThick = 0.11;
    const frameDepth = 0.14;

    const backing = new THREE.Mesh(
      new THREE.BoxGeometry(outerW + frameThick, outerH + frameThick, 0.04),
      new THREE.MeshStandardMaterial({ color: '#18181b', roughness: 0.9 })
    );
    backing.position.z = -0.04;
    backing.castShadow = true;
    backing.receiveShadow = true;
    root.add(backing);

    const matBoard = new THREE.Mesh(new THREE.BoxGeometry(outerW, outerH, 0.025), neutralMat);
    matBoard.position.z = 0.0;
    matBoard.receiveShadow = true;
    root.add(matBoard);

    const artPlane = new THREE.Mesh(new THREE.PlaneGeometry(innerW, innerH), artworkMat);
    artPlane.position.z = 0.018;
    root.add(artPlane);

    const frameColorMat = new THREE.MeshPhysicalMaterial({
      color: '#2a211b',
      roughness: 0.42,
      metalness: 0.08,
    });
    const topRail = new THREE.Mesh(
      new THREE.BoxGeometry(outerW + frameThick * 2, frameThick, frameDepth),
      frameColorMat
    );
    topRail.position.set(0, outerH / 2 + frameThick / 2, 0.02);
    topRail.castShadow = true;

    const botRail = topRail.clone();
    botRail.position.y = -(outerH / 2 + frameThick / 2);

    const leftRail = new THREE.Mesh(
      new THREE.BoxGeometry(frameThick, outerH, frameDepth),
      frameColorMat
    );
    leftRail.position.set(-(outerW / 2 + frameThick / 2), 0, 0.02);
    leftRail.castShadow = true;

    const rightRail = leftRail.clone();
    rightRail.position.x = outerW / 2 + frameThick / 2;

    root.add(topRail, botRail, leftRail, rightRail);

    const cornerGeo = new THREE.BoxGeometry(0.08, 0.08, frameDepth + 0.01);
    const corners: Array<[number, number]> = [
      [-(outerW / 2 + frameThick / 2), outerH / 2 + frameThick / 2],
      [outerW / 2 + frameThick / 2, outerH / 2 + frameThick / 2],
      [-(outerW / 2 + frameThick / 2), -(outerH / 2 + frameThick / 2)],
      [outerW / 2 + frameThick / 2, -(outerH / 2 + frameThick / 2)],
    ];
    for (const [cx, cy] of corners) {
      const g = new THREE.Mesh(cornerGeo, trimMat);
      g.position.set(cx, cy, 0.025);
      root.add(g);
    }

    const glass = new THREE.Mesh(
      new THREE.PlaneGeometry(outerW - 0.02, outerH - 0.02),
      new THREE.MeshPhysicalMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0.08,
        roughness: 0.05,
        clearcoat: 1.0,
      })
    );
    glass.position.z = 0.05;
    root.add(glass);
  } else if (modelId === 'packaging-box') {
    const bw = 1.65;
    const bh = 2.1;
    const bd = 0.78;

    const boxCore = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, bd), bodyMat);
    boxCore.castShadow = true;
    boxCore.receiveShadow = true;
    root.add(boxCore);

    const frontDecal = new THREE.Mesh(new THREE.PlaneGeometry(bw * 0.9, bh * 0.88), artworkMat);
    frontDecal.position.set(0, 0, bd / 2 + 0.008);
    root.add(frontDecal);

    const sideAccent = new THREE.Mesh(new THREE.PlaneGeometry(bd * 0.78, bh * 0.76), trimMat);
    sideAccent.rotation.y = Math.PI / 2;
    sideAccent.position.set(bw / 2 + 0.006, 0, 0);
    root.add(sideAccent);

    const topLid = new THREE.Mesh(new THREE.BoxGeometry(bw + 0.04, 0.14, bd + 0.04), trimMat);
    topLid.position.set(0, bh / 2 + 0.06, 0);
    topLid.castShadow = true;
    root.add(topLid);

    const topSeam = new THREE.Mesh(new THREE.BoxGeometry(bw * 0.45, 0.02, 0.08), bodyMat);
    topSeam.position.set(0, bh / 2 + 0.14, bd * 0.35);
    root.add(topSeam);

    const plinth = new THREE.Mesh(new THREE.CylinderGeometry(1.45, 1.52, 0.12, 48), neutralMat);
    plinth.position.set(0, -bh / 2 - 0.07, 0);
    plinth.receiveShadow = true;
    root.add(plinth);
  } else if (modelId === 'ceramic-mug') {
    const mugPoints = [
      new THREE.Vector2(0.0, 0.0),
      new THREE.Vector2(0.66, 0.0),
      new THREE.Vector2(0.72, 0.12),
      new THREE.Vector2(0.73, 1.65),
      new THREE.Vector2(0.76, 1.72),
      new THREE.Vector2(0.7, 1.75),
      new THREE.Vector2(0.64, 1.68),
      new THREE.Vector2(0.63, 0.12),
      new THREE.Vector2(0.0, 0.12),
    ];
    const ceramicMat = new THREE.MeshPhysicalMaterial({
      color: '#f5f4f0',
      roughness: 0.15,
      metalness: 0.02,
      clearcoat: 0.9,
      clearcoatRoughness: 0.08,
    });
    const mugBody = new THREE.Mesh(new THREE.LatheGeometry(mugPoints, 56), ceramicMat);
    mugBody.position.y = -0.88;
    mugBody.castShadow = true;
    mugBody.receiveShadow = true;
    root.add(mugBody);

    const wrapCylinder = new THREE.Mesh(
      new THREE.CylinderGeometry(0.742, 0.74, 1.24, 56, 1, true, -Math.PI * 0.7, Math.PI * 1.4),
      artworkMat
    );
    wrapCylinder.position.y = 0.02;
    wrapCylinder.rotation.y = Math.PI * 0.5;
    root.add(wrapCylinder);

    const handleCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.71, 0.45, 0),
      new THREE.Vector3(1.12, 0.48, 0),
      new THREE.Vector3(1.22, 0.0, 0),
      new THREE.Vector3(1.08, -0.45, 0),
      new THREE.Vector3(0.71, -0.48, 0),
    ]);
    const handleMesh = new THREE.Mesh(new THREE.TubeGeometry(handleCurve, 28, 0.09, 16, false), ceramicMat);
    handleMesh.castShadow = true;
    root.add(handleMesh);

    const rimCollar = new THREE.Mesh(new THREE.TorusGeometry(0.72, 0.025, 12, 48), trimMat);
    rimCollar.rotation.x = Math.PI / 2;
    rimCollar.position.y = 0.87;
    root.add(rimCollar);

    const coaster = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 1.08, 0.08, 48), bodyMat);
    coaster.position.y = -0.92;
    coaster.receiveShadow = true;
    root.add(coaster);
  } else if (modelId === 'apparel-tee') {
    const cottonMat = new THREE.MeshPhysicalMaterial({
      color: accentColor || '#1e2430',
      roughness: 0.86,
      metalness: 0.0,
      sheen: 0.65,
      sheenRoughness: 0.75,
    });
    const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.86, 0.78, 2.25, 32), cottonMat);
    torso.scale.set(1.05, 1, 0.42);
    torso.castShadow = true;
    torso.receiveShadow = true;
    root.add(torso);

    const chestPrint = new THREE.Mesh(new THREE.PlaneGeometry(1.08, 1.08 / safeAspect), artworkMat);
    chestPrint.position.set(0, 0.24, 0.372);
    root.add(chestPrint);

    const sleeveGeo = new THREE.CylinderGeometry(0.28, 0.24, 0.85, 24);
    const leftSleeve = new THREE.Mesh(sleeveGeo, cottonMat);
    leftSleeve.scale.set(1, 1, 0.56);
    leftSleeve.position.set(-1.05, 0.68, 0);
    leftSleeve.rotation.z = Math.PI * 0.32;
    leftSleeve.castShadow = true;

    const rightSleeve = leftSleeve.clone();
    rightSleeve.position.set(1.05, 0.68, 0);
    rightSleeve.rotation.z = -Math.PI * 0.32;

    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.055, 14, 36), cottonMat);
    collar.rotation.x = Math.PI / 2.2;
    collar.scale.set(1.15, 0.68, 1);
    collar.position.set(0, 1.12, 0.02);

    const shoulderBar = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.78, 12), trimMat);
    shoulderBar.rotation.z = Math.PI / 2;
    shoulderBar.position.set(0, 1.18, 0);

    root.add(leftSleeve, rightSleeve, collar, shoulderBar);
  } else {
    // extruded-3d-type
    const w = 1.9;
    const h = 1.9 / safeAspect;
    const shape = new THREE.Shape();
    const r = 0.14;
    shape.moveTo(-w / 2 + r, -h / 2);
    shape.lineTo(w / 2 - r, -h / 2);
    shape.quadraticCurveTo(w / 2, -h / 2, w / 2, -h / 2 + r);
    shape.lineTo(w / 2, h / 2 - r);
    shape.quadraticCurveTo(w / 2, h / 2, w / 2 - r, h / 2);
    shape.lineTo(-w / 2 + r, h / 2);
    shape.quadraticCurveTo(-w / 2, h / 2, -w / 2, h / 2 - r);
    shape.lineTo(-w / 2, -h / 2 + r);
    shape.quadraticCurveTo(-w / 2, -h / 2, -w / 2 + r, -h / 2);

    const slabGeo = new THREE.ExtrudeGeometry(shape, {
      depth: 0.34,
      bevelEnabled: true,
      bevelThickness: 0.05,
      bevelSize: 0.04,
      bevelSegments: 4,
    });
    slabGeo.center();

    const slabMesh = new THREE.Mesh(slabGeo, bodyMat);
    slabMesh.castShadow = true;
    slabMesh.receiveShadow = true;
    root.add(slabMesh);

    const frontFace = new THREE.Mesh(new THREE.PlaneGeometry(w * 0.94, h * 0.94), artworkMat);
    frontFace.position.z = 0.225;
    root.add(frontFace);

    const metalTrim = new THREE.Mesh(new THREE.BoxGeometry(w + 0.14, 0.07, 0.48), trimMat);
    metalTrim.position.y = -h / 2 - 0.1;
    metalTrim.castShadow = true;
    root.add(metalTrim);

    const plinth = new THREE.Mesh(new THREE.CylinderGeometry(1.38, 1.48, 0.16, 48), neutralMat);
    plinth.position.y = -h / 2 - 0.22;
    plinth.receiveShadow = true;
    root.add(plinth);
  }

  return root;
}

export function createMockupSceneController(
  container: HTMLElement,
  initialArtworkDataUrl: string,
  artworkAspect: number,
  initialConfig: MockupRenderConfig
) {
  let disposed = false;
  let renderer: THREE.WebGLRenderer | null = null;
  let scene: THREE.Scene | null = null;
  let camera: THREE.PerspectiveCamera | null = null;
  let controls: OrbitControls | null = null;
  let pmremGenerator: THREE.PMREMGenerator | null = null;
  let envRT: THREE.WebGLRenderTarget | null = null;
  let activeGroup: THREE.Group | null = null;
  let artworkTexture: THREE.Texture | null = null;
  let rafId = 0;
  let renderPending = false;
  let currentConfig = { ...initialConfig };

  const keyLight = new THREE.DirectionalLight(0xfff8ee, currentConfig.lightIntensity);
  keyLight.castShadow = true;
  keyLight.shadow.mapSize.set(1024, 1024);
  keyLight.shadow.bias = -0.0005;

  const fillLight = new THREE.DirectionalLight(0xcbe2ff, 0.65);
  fillLight.position.set(-4, 2.5, -2.5);

  const rimLight = new THREE.DirectionalLight(0xffdfb8, 0.75);
  rimLight.position.set(0, 3.2, -4.5);

  const hemiLight = new THREE.HemisphereLight(0xf8fafc, 0x18181b, 0.45);

  const updateLighting = (cfg: MockupRenderConfig) => {
    const rad = (cfg.lightAngleDeg * Math.PI) / 180;
    keyLight.position.set(Math.cos(rad) * 4.5, 3.6, Math.sin(rad) * 4.5);
    keyLight.intensity = cfg.lightIntensity;
    if (scene) {
      scene.environmentIntensity = cfg.envIntensity;
    }
  };

  const requestRender = () => {
    if (disposed || !renderer || !scene || !camera) return;
    if (renderPending && !currentConfig.autoRotate) return;
    renderPending = true;
    rafId = requestAnimationFrame(() => {
      renderPending = false;
      if (disposed || !renderer || !scene || !camera) return;
      if (currentConfig.autoRotate && activeGroup) {
        activeGroup.rotation.y += 0.008;
      }
      controls?.update();
      renderer.render(scene, camera);
      if (currentConfig.autoRotate) {
        requestRender();
      }
    });
  };

  const disposeGroup = (group: THREE.Group | null) => {
    if (!group) return;
    group.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const mesh = obj as THREE.Mesh;
        mesh.geometry?.dispose();
        const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        for (const m of mats) {
          if (m && typeof m.dispose === 'function') m.dispose();
        }
      }
    });
    scene?.remove(group);
  };

  const rebuildModel = () => {
    if (!scene) return;
    const prevRotY = activeGroup?.rotation.y ?? 0;
    disposeGroup(activeGroup);
    activeGroup = buildCompositeMockupGroup(
      currentConfig.modelId,
      currentConfig.finishId,
      artworkTexture,
      artworkAspect,
      currentConfig.accentColor
    );
    activeGroup.rotation.y = prevRotY;
    scene.add(activeGroup);
    requestRender();
  };

  try {
    const w = Math.max(320, container.clientWidth || 720);
    const h = Math.max(240, container.clientHeight || 480);

    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'high-performance' });
    let isSoftwareGl = false;
    try {
      const gl = renderer.getContext();
      const debugInfo = gl?.getExtension('WEBGL_debug_renderer_info');
      const rendererStr = debugInfo ? String(gl.getParameter(debugInfo.UNMASKED_RENDERER_WEBGL) ?? '') : '';
      isSoftwareGl = /SwiftShader|llvmpipe|Microsoft Basic Render/i.test(rendererStr);
    } catch {
      isSoftwareGl = false;
    }

    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(w, h);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    scene = new THREE.Scene();
    scene.background = new THREE.Color('#0c0f15');

    camera = new THREE.PerspectiveCamera(36, w / h, 0.1, 100);
    camera.position.set(2.4, 1.4, 4.4);

    pmremGenerator = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    envRT = pmremGenerator.fromScene(roomEnv, 0.04);
    scene.environment = envRT.texture;
    roomEnv.dispose();

    const ground = new THREE.Mesh(
      new THREE.CircleGeometry(6, 48),
      new THREE.ShadowMaterial({ opacity: 0.36 })
    );
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -1.16;
    ground.receiveShadow = true;
    scene.add(ground);

    scene.add(keyLight, fillLight, rimLight, hemiLight);
    updateLighting(currentConfig);

    controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.07;
    controls.minDistance = 2.0;
    controls.maxDistance = 9.0;
    controls.target.set(0, 0, 0);
    controls.addEventListener('change', requestRender);

    const texLoader = new THREE.TextureLoader();
    texLoader.load(
      initialArtworkDataUrl,
      (tex) => {
        if (disposed) {
          tex.dispose();
          return;
        }
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.anisotropy = renderer ? Math.min(8, renderer.capabilities.getMaxAnisotropy()) : 1;
        artworkTexture = tex;
        rebuildModel();
      },
      undefined,
      () => {
        rebuildModel();
      }
    );

    rebuildModel();
  } catch {
    return null;
  }

  const resizeObserver =
    typeof ResizeObserver !== 'undefined'
      ? new ResizeObserver(() => {
          if (disposed || !renderer || !camera) return;
          const nw = Math.max(320, container.clientWidth);
          const nh = Math.max(240, container.clientHeight);
          camera.aspect = nw / nh;
          camera.updateProjectionMatrix();
          renderer.setSize(nw, nh);
          requestRender();
        })
      : null;
  resizeObserver?.observe(container);

  return {
    updateConfig(next: MockupRenderConfig) {
      const modelChanged = next.modelId !== currentConfig.modelId || next.finishId !== currentConfig.finishId || next.accentColor !== currentConfig.accentColor;
      const autoRotatedChanged = next.autoRotate !== currentConfig.autoRotate;
      currentConfig = { ...next };
      updateLighting(currentConfig);
      if (modelChanged) {
        rebuildModel();
      } else if (autoRotatedChanged || currentConfig.autoRotate) {
        requestRender();
      } else {
        requestRender();
      }
    },
    resetCamera() {
      if (!camera || !controls) return;
      camera.position.set(2.4, 1.4, 4.4);
      controls.target.set(0, 0, 0);
      controls.update();
      if (activeGroup) activeGroup.rotation.set(0, 0, 0);
      requestRender();
    },
    capturePngDataUrl(): string | null {
      if (!renderer || !scene || !camera) return null;
      renderer.render(scene, camera);
      return renderer.domElement.toDataURL('image/png');
    },
    dispose() {
      disposed = true;
      cancelAnimationFrame(rafId);
      resizeObserver?.disconnect();
      controls?.removeEventListener('change', requestRender);
      controls?.dispose();
      disposeGroup(activeGroup);
      artworkTexture?.dispose();
      envRT?.dispose();
      pmremGenerator?.dispose();
      renderer?.dispose();
      if (renderer?.domElement?.parentElement === container) {
        container.removeChild(renderer.domElement);
      }
    },
  };
}
