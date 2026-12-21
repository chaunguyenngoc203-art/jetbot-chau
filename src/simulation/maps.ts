import * as THREE from 'three';
import {
  createArenaEnvironment,
  ArenaEnvironment,
  CheckpointGate,
  createInteractiveGate,
  buildTrackRamp,
  computeTrackRampHeight,
} from './environment';
import { createAprilTagBoardSystem } from './apriltagBoards';
import {
  createForestGroundTexture,
  createDesertSandTexture,
  createMoonRegolithTexture,
  createEarthGlobeTexture,
} from './materials';

export type MapTheme = 'LAB' | 'FOREST' | 'DESERT' | 'MOON';

export interface MapThemeMeta {
  id: MapTheme;
  label: string;
  shortLabel: string;
  subtitle: string;
  gravityLabel: string;
}

export const MAP_THEMES: MapThemeMeta[] = [
  {
    id: 'LAB',
    label: 'Phòng Lab',
    shortLabel: 'Lab',
    subtitle: 'Phòng Lab AprilTag 4 trạm & vật cản thực tế',
    gravityLabel: '1.0g Lab',
  },
  {
    id: 'FOREST',
    label: 'Rừng Xanh',
    shortLabel: 'Rừng',
    subtitle: 'Đường mòn rừng thông, cầu gỗ & trạm AprilTag',
    gravityLabel: '1.0g Rừng',
  },
  {
    id: 'DESERT',
    label: 'Sa Mạc',
    shortLabel: 'Sa Mạc',
    subtitle: 'Địa hình cồn cát Sahara & trạm AprilTag',
    gravityLabel: '1.0g Sa Mạc',
  },
  {
    id: 'MOON',
    label: 'Mặt Trăng',
    shortLabel: 'Mặt Trăng',
    subtitle: 'Bề mặt Lunar Rover, đá bazan & trạm AprilTag',
    gravityLabel: '0.16g Lunar',
  },
];

export interface MapAtmosphere {
  backgroundColor: string;
  fogColor: string;
  fogDensity: number;
  keyColor: string;
  keyIntensity: number;
  keyPos: [number, number, number];
  fillColor: string;
  fillIntensity: number;
  hemiSky: string;
  hemiGround: string;
  hemiIntensity: number;
  rimColor: string;
  rimIntensity: number;
}

export interface MapEnvironment extends ArenaEnvironment {
  theme: MapTheme;
  atmosphere: MapAtmosphere;
  dispose: () => void;
}

const LAB_ATMOSPHERE: MapAtmosphere = {
  backgroundColor: '#11141b',
  fogColor: '#11141b',
  fogDensity: 0.018,
  keyColor: '#ffffff',
  keyIntensity: 3.3,
  keyPos: [4.5, 8.5, 5.5],
  fillColor: '#e0f2fe',
  fillIntensity: 1.65,
  hemiSky: '#f8fafc',
  hemiGround: '#1e293b',
  hemiIntensity: 1.25,
  rimColor: '#38bdf8',
  rimIntensity: 1.35,
};

function disposeObjectTree(root: THREE.Object3D) {
  const geometries = new Set<THREE.BufferGeometry>();
  const materials = new Set<THREE.Material>();
  const textures = new Set<THREE.Texture>();

  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.geometry) geometries.add(mesh.geometry);
    if (mesh.material) {
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      for (const m of mats) {
        materials.add(m);
        const std = m as THREE.MeshStandardMaterial;
        if (std.map) textures.add(std.map);
        if (std.bumpMap) textures.add(std.bumpMap);
        if (std.roughnessMap) textures.add(std.roughnessMap);
        if (std.emissiveMap) textures.add(std.emissiveMap);
      }
    }
  });

  geometries.forEach((g) => g.dispose());
  textures.forEach((t) => t.dispose());
  materials.forEach((m) => m.dispose());
}

function createContactShadowHelper(): {
  contactShadow: THREE.Mesh;
  updateContactShadow: (x: number, z: number, groundY?: number) => void;
} {
  const shadowCanvas = document.createElement('canvas');
  shadowCanvas.width = 256;
  shadowCanvas.height = 256;
  const sCtx = shadowCanvas.getContext('2d')!;
  const gradient = sCtx.createRadialGradient(128, 128, 15, 128, 128, 120);
  gradient.addColorStop(0, 'rgba(0, 0, 0, 0.85)');
  gradient.addColorStop(0.35, 'rgba(0, 0, 0, 0.55)');
  gradient.addColorStop(0.7, 'rgba(0, 0, 0, 0.20)');
  gradient.addColorStop(1, 'rgba(0, 0, 0, 0)');
  sCtx.fillStyle = gradient;
  sCtx.fillRect(0, 0, 256, 256);

  const shadowTex = new THREE.CanvasTexture(shadowCanvas);
  const shadowGeo = new THREE.PlaneGeometry(0.40, 0.40);
  shadowGeo.rotateX(-Math.PI / 2);
  const shadowMat = new THREE.MeshBasicMaterial({
    map: shadowTex,
    transparent: true,
    depthWrite: false,
    opacity: 0.85,
  });
  const contactShadow = new THREE.Mesh(shadowGeo, shadowMat);
  contactShadow.position.y = 0.004;

  return {
    contactShadow,
    updateContactShadow: (x: number, z: number, groundY = 0) => {
      contactShadow.position.x = x;
      contactShadow.position.y = groundY + 0.015;
      contactShadow.position.z = z;
    },
  };
}

function addInvisiblePerimeterColliders(sceneGroup: THREE.Group, colliders: THREE.Mesh[], radius = 12.35) {
  const wallH = 0.6;
  const mat = new THREE.MeshBasicMaterial({ visible: false });
  const walls: [number, number, number, number][] = [
    [0, -radius, radius * 2.1, 0.25],
    [0, radius, radius * 2.1, 0.25],
    [-radius, 0, 0.25, radius * 2.1],
    [radius, 0, 0.25, radius * 2.1],
  ];
  for (const [wx, wz, ww, wd] of walls) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(ww, wallH, wd), mat);
    mesh.position.set(wx, wallH / 2, wz);
    sceneGroup.add(mesh);
    colliders.push(mesh);
  }
}

/**
 * Generates a high-contrast 24m x 24m curved off-road circuit overlay plane with gravel grain & tire ruts
 */
function createBiomeTrackOverlay(
  roadColor: string,
  borderColor: string,
  dashColor: string,
  centerAlpha = 0.85
): THREE.Mesh {
  const size = 2048;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, size, size);

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = 512;
  bumpCanvas.height = 512;
  const bCtx = bumpCanvas.getContext('2d')!;
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 6500; i++) {
    const bx = Math.random() * 512;
    const by = Math.random() * 512;
    const v = 90 + Math.floor(Math.random() * 85);
    bCtx.fillStyle = `rgb(${v},${v},${v})`;
    bCtx.fillRect(bx, by, 2, 2);
  }

  const pxPerMeter = size / 24;
  const cx = size / 2;
  const cy = size / 2;
  const rx = 7.4 * pxPerMeter;
  const rz = 7.4 * pxPerMeter;
  const cr = 3.2 * pxPerMeter;

  const trace = () => {
    ctx.beginPath();
    ctx.moveTo(cx - rx + cr, cy - rz);
    ctx.lineTo(cx + rx - cr, cy - rz);
    ctx.arcTo(cx + rx, cy - rz, cx + rx, cy - rz + cr, cr);
    ctx.lineTo(cx + rx, cy + rz - cr);
    ctx.arcTo(cx + rx, cy + rz, cx + rx - cr, cy + rz, cr);
    ctx.lineTo(cx - rx + cr, cy + rz);
    ctx.arcTo(cx - rx, cy + rz, cx - rx, cy + rz - cr, cr);
    ctx.lineTo(cx - rx, cy - rz + cr);
    ctx.arcTo(cx - rx, cy - rz, cx - rx + cr, cy - rz, cr);
    ctx.closePath();
  };

  ctx.globalAlpha = centerAlpha;
  // Soft compacted outer shoulder
  trace();
  ctx.strokeStyle = borderColor;
  ctx.lineWidth = 3.0 * pxPerMeter;
  ctx.stroke();

  // Main driving surface
  trace();
  ctx.strokeStyle = roadColor;
  ctx.lineWidth = 2.4 * pxPerMeter;
  ctx.stroke();

  // Central spawn runway connecting (0,0) north & south
  ctx.fillStyle = borderColor;
  ctx.fillRect(cx - 1.3 * pxPerMeter, cy - 7.4 * pxPerMeter, 2.6 * pxPerMeter, 14.8 * pxPerMeter);
  ctx.fillStyle = roadColor;
  ctx.fillRect(cx - 1.05 * pxPerMeter, cy - 7.4 * pxPerMeter, 2.1 * pxPerMeter, 14.8 * pxPerMeter);

  // Subtle compacted twin tire ruts along the loop and center runway
  ctx.save();
  ctx.strokeStyle = 'rgba(0, 0, 0, 0.16)';
  ctx.lineWidth = 0.24 * pxPerMeter;
  for (const offset of [-0.42, 0.42]) {
    ctx.beginPath();
    ctx.moveTo(cx + offset * pxPerMeter, cy - 6.9 * pxPerMeter);
    ctx.lineTo(cx + offset * pxPerMeter, cy + 6.9 * pxPerMeter);
    ctx.stroke();
  }
  ctx.restore();

  // Clip organic pebble/grit texture inside the track surface
  ctx.save();
  ctx.globalCompositeOperation = 'source-atop';
  for (let i = 0; i < 18000; i++) {
    const px = Math.random() * size;
    const py = Math.random() * size;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255, 255, 255, 0.09)' : 'rgba(0, 0, 0, 0.13)';
    const r = 1.2 + Math.random() * 2.4;
    ctx.fillRect(px, py, r, r);
  }
  ctx.restore();

  // Crisp continuous IR line-following center track guide
  ctx.save();
  ctx.strokeStyle = dashColor;
  ctx.lineWidth = 8;
  trace();
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(cx, cy - 7.4 * pxPerMeter);
  ctx.lineTo(cx, cy + 7.4 * pxPerMeter);
  ctx.stroke();
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  const bumpTex = new THREE.CanvasTexture(bumpCanvas);
  bumpTex.wrapS = THREE.RepeatWrapping;
  bumpTex.wrapT = THREE.RepeatWrapping;
  bumpTex.repeat.set(8, 8);

  const geo = new THREE.PlaneGeometry(24, 24, 1, 1);
  geo.rotateX(-Math.PI / 2);
  const mat = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    map: tex,
    bumpMap: bumpTex,
    bumpScale: 0.035,
    transparent: true,
    roughness: 0.92,
    metalness: 0.04,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.y = 0.012;
  mesh.receiveShadow = true;
  return mesh;
}

function createTerrainPlane(
  size: number,
  segments: number,
  flatRadius: number,
  elevationFn: (x: number, z: number, distFromCenter: number) => number,
  albedo: THREE.Texture,
  bump: THREE.Texture,
  roughness = 0.92,
  metalness = 0.02,
  bumpScale = 0.04
): THREE.Mesh {
  const geo = new THREE.PlaneGeometry(size, size, segments, segments);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position as THREE.BufferAttribute;

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const r = Math.max(Math.abs(x), Math.abs(z));
    if (r > flatRadius) {
      const blend = Math.min(1, (r - flatRadius) / 7.0);
      const y = elevationFn(x, z, r) * blend * blend;
      pos.setY(i, y);
    }
  }
  geo.computeVertexNormals();

  const mat = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    map: albedo,
    bumpMap: bump,
    bumpScale,
    roughness,
    metalness,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.receiveShadow = true;
  return mesh;
}

// ============================================================================
// 1. FOREST BIOME MAP ("Rừng Xanh" — Expanded 25m Clearing + 88m Pine Woods)
// ============================================================================
function createForestEnvironment(): MapEnvironment {
  const sceneGroup = new THREE.Group();
  sceneGroup.name = 'Forest_Environment';
  const colliders: THREE.Mesh[] = [];
  const checkpoints: CheckpointGate[] = [];
  const gateUpdaters: Array<(dt: number) => void> = [];

  const { albedo, bump } = createForestGroundTexture();
  const terrain = createTerrainPlane(
    88,
    56,
    12.6,
    (x, z) =>
      Math.sin(x * 0.18) * Math.cos(z * 0.16) * 0.95 +
      Math.sin((x + z) * 0.11) * 0.65 +
      0.55,
    albedo,
    bump,
    0.94,
    0.02,
    0.05
  );
  sceneGroup.add(terrain);

  // Scenic compacted woodland rally trail loop
  sceneGroup.add(createBiomeTrackOverlay('#6c4e32', '#493522', 'rgba(254, 240, 138, 0.45)', 0.85));

  const { contactShadow, updateContactShadow } = createContactShadowHelper();
  sceneGroup.add(contactShadow);
  addInvisiblePerimeterColliders(sceneGroup, colliders, 12.35);

  // Drive-over rustic timber bridge ramp at (-7.4, -2.0)
  buildTrackRamp(sceneGroup, -7.4, -2.0, '#784c2a', '#d97706');

  // 4 Interactive 5D Woodland Checkpoint Gates
  const gateDefs: Array<[number, number, number, string, string]> = [
    [0, -2.8, 0, 'START TRAIL', '#22c55e'],
    [7.4, -2.0, 0, 'PINE RIDGE', '#84cc16'],
    [0, 7.4, Math.PI / 2, 'MOSSY CREEK', '#eab308'],
    [-7.4, 3.2, 0, 'TIMBER BRIDGE', '#10b981'],
  ];
  for (const [gx, gz, gRot, label, color] of gateDefs) {
    const built = createInteractiveGate(sceneGroup, colliders, gx, gz, gRot, label, color);
    checkpoints.push(built.gate);
    gateUpdaters.push(built.updateGate);
  }

  const barkMat = new THREE.MeshStandardMaterial({ color: '#4f3723', roughness: 0.92, metalness: 0.02 });
  const pineLeafDark = new THREE.MeshStandardMaterial({ color: '#1b4328', roughness: 0.85, metalness: 0.02 });
  const pineLeafMid = new THREE.MeshStandardMaterial({ color: '#275c35', roughness: 0.84, metalness: 0.02 });
  const leafBright = new THREE.MeshStandardMaterial({ color: '#3b7a3e', roughness: 0.82, metalness: 0.02 });
  const rockMat = new THREE.MeshStandardMaterial({ color: '#5c6460', roughness: 0.88, metalness: 0.06, flatShading: true });
  const mossMat = new THREE.MeshStandardMaterial({ color: '#3f6e32', roughness: 0.95, metalness: 0.0 });
  const lanternMat = new THREE.MeshStandardMaterial({ color: '#fde047', emissive: '#f59e0b', emissiveIntensity: 1.8 });

  function addPineTree(x: number, z: number, scale = 1, withCollider = true) {
    const tree = new THREE.Group();
    tree.position.set(x, 0, z);

    const trunkH = 0.65 * scale;
    const trunkR = 0.105 * scale;
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(trunkR * 0.72, trunkR * 1.2, trunkH, 10), barkMat);
    trunk.position.y = trunkH / 2;
    trunk.castShadow = true;
    trunk.receiveShadow = true;
    tree.add(trunk);

    const tiers = [
      { y: 0.48, r: 0.50, h: 0.62, mat: pineLeafDark },
      { y: 0.84, r: 0.42, h: 0.54, mat: pineLeafMid },
      { y: 1.18, r: 0.31, h: 0.48, mat: pineLeafMid },
      { y: 1.46, r: 0.20, h: 0.38, mat: leafBright },
    ];
    for (const tier of tiers) {
      const cone = new THREE.Mesh(new THREE.ConeGeometry(tier.r * scale, tier.h * scale, 9), tier.mat);
      cone.position.y = (tier.y + tier.h * 0.35) * scale;
      cone.castShadow = true;
      cone.receiveShadow = true;
      tree.add(cone);
    }

    sceneGroup.add(tree);

    if (withCollider) {
      const proxy = new THREE.Mesh(
        new THREE.CylinderGeometry(trunkR * 1.4, trunkR * 1.4, 0.45, 10),
        new THREE.MeshBasicMaterial({ visible: false })
      );
      proxy.position.set(x, 0.22, z);
      sceneGroup.add(proxy);
      colliders.push(proxy);
    }
  }

  function addBroadleafTree(x: number, z: number, scale = 1, withCollider = true) {
    const tree = new THREE.Group();
    tree.position.set(x, 0, z);
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.085 * scale, 0.14 * scale, 0.85 * scale, 10), barkMat);
    trunk.position.y = 0.425 * scale;
    trunk.castShadow = true;
    tree.add(trunk);

    const crowns: [number, number, number, number, THREE.Material][] = [
      [0, 1.05, 0, 0.48, pineLeafMid],
      [-0.25, 0.94, 0.16, 0.35, leafBright],
      [0.26, 0.96, -0.14, 0.34, pineLeafDark],
      [0.04, 1.28, 0.06, 0.30, leafBright],
    ];
    for (const [cx, cy, cz, cr, mat] of crowns) {
      const foliage = new THREE.Mesh(new THREE.IcosahedronGeometry(cr * scale, 1), mat);
      foliage.position.set(cx * scale, cy * scale, cz * scale);
      foliage.castShadow = true;
      tree.add(foliage);
    }
    sceneGroup.add(tree);

    if (withCollider) {
      const proxy = new THREE.Mesh(
        new THREE.CylinderGeometry(0.16 * scale, 0.16 * scale, 0.45, 10),
        new THREE.MeshBasicMaterial({ visible: false })
      );
      proxy.position.set(x, 0.22, z);
      sceneGroup.add(proxy);
      colliders.push(proxy);
    }
  }

  function addMossyBoulder(x: number, z: number, scale = 1) {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(0.28 * scale, 0), rockMat);
    rock.scale.set(1.25, 0.85, 1.05);
    rock.position.y = 0.18 * scale;
    rock.rotation.set(0.2, x, 0.1);
    rock.castShadow = true;
    const moss = new THREE.Mesh(new THREE.IcosahedronGeometry(0.18 * scale, 1), mossMat);
    moss.scale.set(1.2, 0.35, 1.0);
    moss.position.set(0.02 * scale, 0.32 * scale, 0);
    g.add(rock, moss);
    sceneGroup.add(g);

    const proxy = new THREE.Mesh(
      new THREE.CylinderGeometry(0.32 * scale, 0.32 * scale, 0.4, 10),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    proxy.position.set(x, 0.2, z);
    sceneGroup.add(proxy);
    colliders.push(proxy);
  }

  function addLanternPost(x: number, z: number) {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.055, 0.72, 8), barkMat);
    post.position.y = 0.36;
    post.castShadow = true;
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.04, 0.04), barkMat);
    arm.position.set(0.08, 0.68, 0);
    const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.12, 0.09), lanternMat);
    lamp.position.set(0.14, 0.60, 0);
    g.add(post, arm, lamp);
    sceneGroup.add(g);

    const proxy = new THREE.Mesh(
      new THREE.CylinderGeometry(0.08, 0.08, 0.5, 8),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    proxy.position.set(x, 0.25, z);
    sceneGroup.add(proxy);
    colliders.push(proxy);
  }

  // Trackside Glowing Lantern Posts along corners
  addLanternPost(-5.6, -5.6);
  addLanternPost(5.6, -5.6);
  addLanternPost(5.6, 5.6);
  addLanternPost(-5.6, 5.6);

  // Inner clearings & infield trees/boulders (keeping track corridor clear!)
  addPineTree(-3.4, -3.5, 1.15, true);
  addBroadleafTree(3.5, -3.4, 1.1, true);
  addPineTree(3.8, 3.6, 1.2, true);
  addBroadleafTree(-3.6, 3.5, 1.05, true);
  addPineTree(-10.2, -9.2, 1.35, true);
  addPineTree(10.2, 9.2, 1.4, true);
  addBroadleafTree(10.4, -9.0, 1.25, true);
  addBroadleafTree(-10.2, 9.4, 1.3, true);

  addMossyBoulder(-4.2, 0.6, 1.1);
  addMossyBoulder(4.2, -0.8, 1.2);
  addMossyBoulder(10.5, 0.2, 1.35);
  addMossyBoulder(-10.5, 0.5, 1.25);

  // Dense natural outer pine & broadleaf forest perimeter (r = 13.5m to 28m)
  for (let i = 0; i < 64; i++) {
    const angle = (i / 64) * Math.PI * 2;
    const radius = 13.8 + (i % 4) * 2.6 + Math.sin(i * 1.9) * 0.7;
    const tx = Math.cos(angle) * radius;
    const tz = Math.sin(angle) * radius;
    const scale = 1.4 + (i % 5) * 0.28;
    if (i % 3 === 0) addBroadleafTree(tx, tz, scale, false);
    else addPineTree(tx, tz, scale, false);
  }

  // 5D Sunlit Woodland Pollen & Golden Fireflies
  const fireflyCount = 220;
  const fireflyPos = new Float32Array(fireflyCount * 3);
  for (let i = 0; i < fireflyCount; i++) {
    fireflyPos[i * 3] = (Math.random() - 0.5) * 24;
    fireflyPos[i * 3 + 1] = 0.2 + Math.random() * 2.4;
    fireflyPos[i * 3 + 2] = (Math.random() - 0.5) * 24;
  }
  const fireflyGeo = new THREE.BufferGeometry();
  fireflyGeo.setAttribute('position', new THREE.BufferAttribute(fireflyPos, 3));
  const fireflyMat = new THREE.PointsMaterial({
    color: '#fef08a',
    size: 0.065,
    transparent: true,
    opacity: 0.78,
    depthWrite: false,
  });
  sceneGroup.add(new THREE.Points(fireflyGeo, fireflyMat));

  const aprilTagBoards = createAprilTagBoardSystem(sceneGroup, colliders);

  return {
    theme: 'FOREST',
    sceneGroup,
    colliders,
    contactShadow,
    checkpoints,
    aprilTagBoards,
    updateContactShadow,
    getGroundHeight: (x, z) => computeTrackRampHeight(x, z, -7.4, -2.0),
    atmosphere: {
      backgroundColor: '#8cb39c',
      fogColor: '#8cb39c',
      fogDensity: 0.020,
      keyColor: '#fff4d6',
      keyIntensity: 3.0,
      keyPos: [6.0, 9.5, 4.0],
      fillColor: '#bbf7d0',
      fillIntensity: 1.35,
      hemiSky: '#dcfce7',
      hemiGround: '#274023',
      hemiIntensity: 1.35,
      rimColor: '#fde68a',
      rimIntensity: 0.95,
    },
    update: (dt) => {
      for (const fn of gateUpdaters) fn(dt);
    },
    dispose: () => disposeObjectTree(sceneGroup),
  };
}

// ============================================================================
// 2. DESERT BIOME MAP ("Sa Mạc" — Expanded 25m Rally Circuit & 88m Dunes)
// ============================================================================
function createDesertEnvironment(): MapEnvironment {
  const sceneGroup = new THREE.Group();
  sceneGroup.name = 'Desert_Environment';
  const colliders: THREE.Mesh[] = [];
  const checkpoints: CheckpointGate[] = [];
  const gateUpdaters: Array<(dt: number) => void> = [];

  const { albedo, bump } = createDesertSandTexture();
  const terrain = createTerrainPlane(
    88,
    56,
    12.6,
    (x, z) =>
      Math.sin(x * 0.14 + z * 0.06) * 1.1 +
      Math.cos(z * 0.18 - x * 0.04) * 0.75 +
      0.65,
    albedo,
    bump,
    0.96,
    0.01,
    0.045
  );
  sceneGroup.add(terrain);

  sceneGroup.add(createBiomeTrackOverlay('#a45f32', '#7c3f1d', 'rgba(255, 237, 213, 0.55)', 0.86));

  const { contactShadow, updateContactShadow } = createContactShadowHelper();
  sceneGroup.add(contactShadow);
  addInvisiblePerimeterColliders(sceneGroup, colliders, 12.35);

  // Sandstone ramp bridge
  buildTrackRamp(sceneGroup, -7.4, -2.0, '#9c4e29', '#f59e0b');

  // 4 Interactive 5D Canyon Rally Gates
  const gateDefs: Array<[number, number, number, string, string]> = [
    [0, -2.8, 0, 'SAHARA START', '#f59e0b'],
    [7.4, -2.0, 0, 'RED MESA EAST', '#ef4444'],
    [0, 7.4, Math.PI / 2, 'DUNE STRAIGHT', '#fb923c'],
    [-7.4, 3.2, 0, 'CACTUS PASS', '#eab308'],
  ];
  for (const [gx, gz, gRot, label, color] of gateDefs) {
    const built = createInteractiveGate(sceneGroup, colliders, gx, gz, gRot, label, color);
    checkpoints.push(built.gate);
    gateUpdaters.push(built.updateGate);
  }

  const cactusMat = new THREE.MeshStandardMaterial({ color: '#3b7d3c', roughness: 0.78, metalness: 0.03 });
  const sandstoneLight = new THREE.MeshStandardMaterial({ color: '#c97442', roughness: 0.9, metalness: 0.04, flatShading: true });
  const sandstoneDark = new THREE.MeshStandardMaterial({ color: '#9c4e29', roughness: 0.92, metalness: 0.04, flatShading: true });
  const flagMat = new THREE.MeshStandardMaterial({ color: '#ef4444', roughness: 0.5, side: THREE.DoubleSide });
  const poleMat = new THREE.MeshStandardMaterial({ color: '#cbd5e1', metalness: 0.8, roughness: 0.25 });

  function addSaguaroCactus(x: number, z: number, scale = 1, rotY = 0, withCollider = true) {
    const cactus = new THREE.Group();
    cactus.position.set(x, 0, z);
    cactus.rotation.y = rotY;
    const r = 0.09 * scale;
    const h = 0.95 * scale;
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.92, r, h, 12), cactusMat);
    trunk.position.y = h / 2;
    trunk.castShadow = true;
    const topCap = new THREE.Mesh(new THREE.SphereGeometry(r * 0.92, 10, 8), cactusMat);
    topCap.position.y = h;
    const armL = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.65, r * 0.68, 0.34 * scale, 10), cactusMat);
    armL.position.set(-0.22 * scale, 0.58 * scale, 0);
    armL.castShadow = true;
    const armHL = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.65, r * 0.65, 0.22 * scale, 10), cactusMat);
    armHL.rotation.z = Math.PI / 2;
    armHL.position.set(-0.12 * scale, 0.44 * scale, 0);
    const armR = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.62, r * 0.65, 0.28 * scale, 10), cactusMat);
    armR.position.set(0.20 * scale, 0.48 * scale, 0);
    const armHR = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.62, r * 0.62, 0.20 * scale, 10), cactusMat);
    armHR.rotation.z = Math.PI / 2;
    armHR.position.set(0.11 * scale, 0.36 * scale, 0);
    cactus.add(trunk, topCap, armL, armHL, armR, armHR);
    sceneGroup.add(cactus);

    if (withCollider) {
      const proxy = new THREE.Mesh(
        new THREE.CylinderGeometry(0.16 * scale, 0.16 * scale, 0.5, 10),
        new THREE.MeshBasicMaterial({ visible: false })
      );
      proxy.position.set(x, 0.25, z);
      sceneGroup.add(proxy);
      colliders.push(proxy);
    }
  }

  function addSandstoneMesa(x: number, z: number, scale = 1, withCollider = true) {
    const mesa = new THREE.Group();
    mesa.position.set(x, 0, z);
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.36 * scale, 0.48 * scale, 0.28 * scale, 7), sandstoneDark);
    base.position.y = 0.14 * scale;
    base.castShadow = true;
    const mid = new THREE.Mesh(new THREE.CylinderGeometry(0.26 * scale, 0.34 * scale, 0.25 * scale, 7), sandstoneLight);
    mid.position.set(0.02 * scale, 0.38 * scale, -0.02 * scale);
    mid.castShadow = true;
    const top = new THREE.Mesh(new THREE.CylinderGeometry(0.16 * scale, 0.22 * scale, 0.18 * scale, 6), sandstoneDark);
    top.position.set(-0.02 * scale, 0.58 * scale, 0.01 * scale);
    mesa.add(base, mid, top);
    sceneGroup.add(mesa);

    if (withCollider) {
      const proxy = new THREE.Mesh(
        new THREE.CylinderGeometry(0.42 * scale, 0.42 * scale, 0.5, 10),
        new THREE.MeshBasicMaterial({ visible: false })
      );
      proxy.position.set(x, 0.25, z);
      sceneGroup.add(proxy);
      colliders.push(proxy);
    }
  }

  // Fluttering Corner Rally Pennants
  const flagMeshes: THREE.Mesh[] = [];
  for (const [fx, fz] of [
    [-5.6, -5.6],
    [5.6, -5.6],
    [5.6, 5.6],
    [-5.6, 5.6],
  ]) {
    const p = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.028, 0.95, 8), poleMat);
    p.position.set(fx, 0.475, fz);
    const flag = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 0.18), flagMat);
    flag.position.set(fx + 0.17, 0.82, fz);
    sceneGroup.add(p, flag);
    flagMeshes.push(flag);
  }

  // Solar Outpost Landmark
  const outpost = new THREE.Group();
  outpost.position.set(4.5, 0, -4.4);
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.04, 0.9, 10), poleMat);
  mast.position.y = 0.45;
  const solarPanel = new THREE.Mesh(
    new THREE.BoxGeometry(0.56, 0.025, 0.36),
    new THREE.MeshStandardMaterial({ color: '#1e3a8a', metalness: 0.7, roughness: 0.18 })
  );
  solarPanel.position.set(0, 0.80, 0.04);
  solarPanel.rotation.x = 0.45;
  outpost.add(mast, solarPanel);
  sceneGroup.add(outpost);
  const outpostProxy = new THREE.Mesh(
    new THREE.BoxGeometry(0.4, 0.5, 0.4),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  outpostProxy.position.set(4.5, 0.25, -4.4);
  sceneGroup.add(outpostProxy);
  colliders.push(outpostProxy);

  addSaguaroCactus(-3.5, -3.6, 1.15, 0.4, true);
  addSaguaroCactus(3.6, 3.6, 1.25, -0.8, true);
  addSaguaroCactus(-3.8, 3.4, 1.05, 1.1, true);
  addSaguaroCactus(10.5, -9.2, 1.4, 0.3, true);
  addSandstoneMesa(-4.2, 0.8, 1.1, true);
  addSandstoneMesa(4.2, -0.6, 1.05, true);
  addSandstoneMesa(-10.4, -9.0, 1.5, true);
  addSandstoneMesa(10.4, 9.2, 1.45, true);

  // Outer canyon mesas & giant cacti (r = 14m to 30m)
  for (let i = 0; i < 42; i++) {
    const a = (i / 42) * Math.PI * 2;
    const r = 14.2 + (i % 4) * 3.1;
    const mx = Math.cos(a) * r;
    const mz = Math.sin(a) * r;
    if (i % 2 === 0) addSandstoneMesa(mx, mz, 2.4 + (i % 3) * 0.9, false);
    else addSaguaroCactus(mx, mz, 1.45 + (i % 2) * 0.45, a, false);
  }

  // 5D Wind-Blown Golden Desert Dust Particles
  const sandCount = 260;
  const sandPos = new Float32Array(sandCount * 3);
  for (let i = 0; i < sandCount; i++) {
    sandPos[i * 3] = (Math.random() - 0.5) * 26;
    sandPos[i * 3 + 1] = 0.08 + Math.random() * 1.4;
    sandPos[i * 3 + 2] = (Math.random() - 0.5) * 26;
  }
  const sandGeo = new THREE.BufferGeometry();
  sandGeo.setAttribute('position', new THREE.BufferAttribute(sandPos, 3));
  const sandMat = new THREE.PointsMaterial({
    color: '#fde68a',
    size: 0.055,
    transparent: true,
    opacity: 0.52,
    depthWrite: false,
  });
  sceneGroup.add(new THREE.Points(sandGeo, sandMat));

  const aprilTagBoards = createAprilTagBoardSystem(sceneGroup, colliders);

  return {
    theme: 'DESERT',
    sceneGroup,
    colliders,
    contactShadow,
    checkpoints,
    aprilTagBoards,
    updateContactShadow,
    getGroundHeight: (x, z) => computeTrackRampHeight(x, z, -7.4, -2.0),
    atmosphere: {
      backgroundColor: '#e2b77e',
      fogColor: '#e2b77e',
      fogDensity: 0.016,
      keyColor: '#fff2cc',
      keyIntensity: 3.4,
      keyPos: [7.0, 9.0, 5.0],
      fillColor: '#fde68a',
      fillIntensity: 1.4,
      hemiSky: '#fef3c7',
      hemiGround: '#854d27',
      hemiIntensity: 1.3,
      rimColor: '#fb923c',
      rimIntensity: 0.95,
    },
    update: (dt, elapsed) => {
      for (const fn of gateUpdaters) fn(dt);
      flagMeshes.forEach((flag, idx) => {
        flag.rotation.y = Math.sin(elapsed * 6.0 + idx) * 0.25;
      });
    },
    dispose: () => disposeObjectTree(sceneGroup),
  };
}

// ============================================================================
// 3. MOON BIOME MAP ("Mặt Trăng" — Expanded 25m Proving Ground + Earthrise)
// ============================================================================
function createMoonEnvironment(): MapEnvironment {
  const sceneGroup = new THREE.Group();
  sceneGroup.name = 'Moon_Environment';
  const colliders: THREE.Mesh[] = [];
  const checkpoints: CheckpointGate[] = [];
  const gateUpdaters: Array<(dt: number) => void> = [];

  const { albedo, bump } = createMoonRegolithTexture();
  const terrain = createTerrainPlane(
    94,
    56,
    12.6,
    (x, z) =>
      Math.sin(x * 0.15) * Math.cos(z * 0.15) * 1.15 +
      Math.abs(Math.sin(x * 0.09 - z * 0.09)) * 0.85,
    albedo,
    bump,
    0.95,
    0.05,
    0.055
  );
  sceneGroup.add(terrain);

  sceneGroup.add(createBiomeTrackOverlay('#4b5059', '#32363d', 'rgba(56, 189, 248, 0.72)', 0.88));

  const { contactShadow, updateContactShadow } = createContactShadowHelper();
  sceneGroup.add(contactShadow);
  addInvisiblePerimeterColliders(sceneGroup, colliders, 12.35);

  // Titanium Lunar Rover Bridge Ramp
  buildTrackRamp(sceneGroup, -7.4, -2.0, '#475569', '#38bdf8');

  // 4 Interactive 5D Lunar Telemetry Checkpoint Gates
  const gateDefs: Array<[number, number, number, string, string]> = [
    [0, -2.8, 0, 'TRANQUILITY GATE', '#38bdf8'],
    [7.4, -2.0, 0, 'APOLLO RELAY', '#22d3ee'],
    [0, 7.4, Math.PI / 2, 'TYCHO STRAIGHT', '#818cf8'],
    [-7.4, 3.2, 0, 'MARE BRIDGE', '#00ffcc'],
  ];
  for (const [gx, gz, gRot, label, color] of gateDefs) {
    const built = createInteractiveGate(sceneGroup, colliders, gx, gz, gRot, label, color);
    checkpoints.push(built.gate);
    gateUpdaters.push(built.updateGate);
  }

  // Deep Space Starfield Dome (1200 stars)
  const starCount = 1200;
  const starPositions = new Float32Array(starCount * 3);
  for (let i = 0; i < starCount; i++) {
    const theta = Math.random() * Math.PI * 2;
    const phi = 0.03 + Math.random() * Math.PI * 0.46;
    const r = 42 + Math.random() * 8;
    starPositions[i * 3] = r * Math.cos(theta) * Math.cos(phi);
    starPositions[i * 3 + 1] = 0.6 + r * Math.sin(phi);
    starPositions[i * 3 + 2] = r * Math.sin(theta) * Math.cos(phi);
  }
  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));
  sceneGroup.add(new THREE.Points(starGeo, new THREE.PointsMaterial({ color: '#f8fafc', size: 0.18 })));

  // Blue Marble Earth hanging dramatically above horizon
  const earthTex = createEarthGlobeTexture();
  const earthMesh = new THREE.Mesh(
    new THREE.SphereGeometry(3.4, 36, 36),
    new THREE.MeshStandardMaterial({
      color: '#ffffff',
      map: earthTex,
      roughness: 0.65,
      metalness: 0.05,
      emissive: '#0c4a6e',
      emissiveIntensity: 0.5,
    })
  );
  earthMesh.position.set(-3.2, 6.2, -26.0);
  sceneGroup.add(earthMesh);

  const haloMesh = new THREE.Mesh(
    new THREE.SphereGeometry(3.58, 28, 28),
    new THREE.MeshBasicMaterial({
      color: '#38bdf8',
      transparent: true,
      opacity: 0.18,
      side: THREE.BackSide,
    })
  );
  haloMesh.position.copy(earthMesh.position);
  sceneGroup.add(haloMesh);

  const basaltMat = new THREE.MeshStandardMaterial({ color: '#5b6068', roughness: 0.88, metalness: 0.1, flatShading: true });
  const craterRimMat = new THREE.MeshStandardMaterial({ color: '#767b84', roughness: 0.94, metalness: 0.04 });
  const craterPitMat = new THREE.MeshStandardMaterial({ color: '#3f434a', roughness: 0.98, metalness: 0.02 });

  function addLunarRockCluster(x: number, z: number, scale = 1, withCollider = true) {
    const group = new THREE.Group();
    group.position.set(x, 0, z);
    const main = new THREE.Mesh(new THREE.DodecahedronGeometry(0.28 * scale, 0), basaltMat);
    main.scale.set(1.2, 0.95, 1.0);
    main.position.y = 0.2 * scale;
    main.rotation.set(0.3, x, 0.2);
    main.castShadow = true;
    const shard = new THREE.Mesh(new THREE.IcosahedronGeometry(0.15 * scale, 0), basaltMat);
    shard.position.set(0.22 * scale, 0.10 * scale, 0.1 * scale);
    group.add(main, shard);
    sceneGroup.add(group);

    if (withCollider) {
      const proxy = new THREE.Mesh(
        new THREE.CylinderGeometry(0.30 * scale, 0.30 * scale, 0.4, 10),
        new THREE.MeshBasicMaterial({ visible: false })
      );
      proxy.position.set(x, 0.2, z);
      sceneGroup.add(proxy);
      colliders.push(proxy);
    }
  }

  function addLunarCrater(x: number, z: number, radius: number, colliderOnRim = false) {
    const crater = new THREE.Group();
    crater.position.set(x, 0, z);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(radius, radius * 0.16, 10, 24), craterRimMat);
    rim.rotation.x = Math.PI / 2;
    rim.scale.set(1, 1, 0.55);
    rim.position.y = 0.018;
    const pit = new THREE.Mesh(new THREE.CircleGeometry(radius * 0.92, 24), craterPitMat);
    pit.rotation.x = -Math.PI / 2;
    pit.position.y = 0.004;
    crater.add(rim, pit);
    sceneGroup.add(crater);

    if (colliderOnRim) {
      const proxy = new THREE.Mesh(
        new THREE.CylinderGeometry(radius * 0.95, radius * 0.95, 0.24, 14),
        new THREE.MeshBasicMaterial({ visible: false })
      );
      proxy.position.set(x, 0.12, z);
      sceneGroup.add(proxy);
      colliders.push(proxy);
    }
  }

  // Hero Landmark: Gold-Foil Lunar Lander at (4.4, -4.4)
  const lander = new THREE.Group();
  lander.position.set(4.4, 0, -4.4);
  lander.rotation.y = -0.45;
  const goldFoilMat = new THREE.MeshStandardMaterial({ color: '#eab308', metalness: 0.92, roughness: 0.25 });
  const silverMetalMat = new THREE.MeshStandardMaterial({ color: '#cbd5e1', metalness: 0.88, roughness: 0.22 });
  const solarMat = new THREE.MeshStandardMaterial({ color: '#1d4ed8', metalness: 0.7, roughness: 0.18 });

  const stage = new THREE.Mesh(new THREE.CylinderGeometry(0.40, 0.42, 0.28, 8), goldFoilMat);
  stage.position.y = 0.36;
  stage.castShadow = true;
  lander.add(stage);

  for (let i = 0; i < 4; i++) {
    const legGroup = new THREE.Group();
    legGroup.rotation.y = (i / 4) * Math.PI * 2 + Math.PI / 4;
    const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.44, 8), silverMetalMat);
    strut.position.set(0.42, 0.18, 0);
    strut.rotation.z = -0.58;
    const pad = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.09, 0.025, 12), silverMetalMat);
    pad.position.set(0.54, 0.012, 0);
    legGroup.add(strut, pad);
    lander.add(legGroup);
  }
  const ascent = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 0.26, 12), silverMetalMat);
  ascent.position.y = 0.64;
  lander.add(ascent);

  const wingL = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.02, 0.22), solarMat);
  wingL.position.set(-0.56, 0.60, 0);
  wingL.rotation.x = 0.3;
  const wingR = wingL.clone();
  wingR.position.x = 0.56;
  lander.add(wingL, wingR);

  const beaconMat = new THREE.MeshStandardMaterial({ color: '#22d3ee', emissive: '#22d3ee', emissiveIntensity: 1.8 });
  const beaconMesh = new THREE.Mesh(new THREE.SphereGeometry(0.036, 12, 12), beaconMat);
  beaconMesh.position.set(0, 0.84, 0);
  lander.add(beaconMesh);
  sceneGroup.add(lander);

  const landerProxy = new THREE.Mesh(
    new THREE.CylinderGeometry(0.54, 0.54, 0.6, 12),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  landerProxy.position.set(4.4, 0.3, -4.4);
  sceneGroup.add(landerProxy);
  colliders.push(landerProxy);

  addLunarRockCluster(-3.8, -3.5, 1.2, true);
  addLunarRockCluster(3.6, 3.6, 1.3, true);
  addLunarRockCluster(-4.2, 3.6, 1.15, true);
  addLunarRockCluster(10.5, -9.0, 1.5, true);
  addLunarRockCluster(-10.5, 9.2, 1.4, true);
  addLunarCrater(4.1, 0.8, 0.65, true);
  addLunarCrater(-4.1, -0.5, 0.72, true);
  addLunarCrater(-10.2, -9.8, 1.1, false);
  addLunarCrater(10.2, 9.8, 1.15, false);

  for (let i = 0; i < 48; i++) {
    const a = (i / 48) * Math.PI * 2;
    const r = 14.0 + (i % 4) * 3.2;
    addLunarRockCluster(Math.cos(a) * r, Math.sin(a) * r, 2.0 + (i % 4) * 0.55, false);
  }

  // 5D Low-Gravity Shimmering Lunar Regolith Dust
  const dustCount = 200;
  const dustPos = new Float32Array(dustCount * 3);
  for (let i = 0; i < dustCount; i++) {
    dustPos[i * 3] = (Math.random() - 0.5) * 24;
    dustPos[i * 3 + 1] = 0.1 + Math.random() * 2.2;
    dustPos[i * 3 + 2] = (Math.random() - 0.5) * 24;
  }
  const dustGeo = new THREE.BufferGeometry();
  dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
  sceneGroup.add(
    new THREE.Points(
      dustGeo,
      new THREE.PointsMaterial({ color: '#bae6fd', size: 0.048, transparent: true, opacity: 0.45, depthWrite: false })
    )
  );

  const aprilTagBoards = createAprilTagBoardSystem(sceneGroup, colliders);

  return {
    theme: 'MOON',
    sceneGroup,
    colliders,
    contactShadow,
    checkpoints,
    aprilTagBoards,
    updateContactShadow,
    getGroundHeight: (x, z) => computeTrackRampHeight(x, z, -7.4, -2.0),
    atmosphere: {
      backgroundColor: '#03060d',
      fogColor: '#03060d',
      fogDensity: 0.009,
      keyColor: '#f8fafc',
      keyIntensity: 3.6,
      keyPos: [8.0, 9.0, 6.0],
      fillColor: '#60a5fa',
      fillIntensity: 1.0,
      hemiSky: '#1e3a8a',
      hemiGround: '#27272a',
      hemiIntensity: 0.75,
      rimColor: '#93c5fd',
      rimIntensity: 1.2,
    },
    update: (dt, elapsed) => {
      for (const fn of gateUpdaters) fn(dt);
      earthMesh.rotation.y += dt * 0.05;
      beaconMat.emissiveIntensity = 1.1 + Math.sin(elapsed * 4.5) * 0.9;
    },
    dispose: () => disposeObjectTree(sceneGroup),
  };
}

export function createMapEnvironment(theme: MapTheme): MapEnvironment {
  if (theme === 'FOREST') return createForestEnvironment();
  if (theme === 'DESERT') return createDesertEnvironment();
  if (theme === 'MOON') return createMoonEnvironment();

  const lab = createArenaEnvironment();
  return {
    ...lab,
    theme: 'LAB',
    atmosphere: LAB_ATMOSPHERE,
    dispose: () => disposeObjectTree(lab.sceneGroup),
  };
}
