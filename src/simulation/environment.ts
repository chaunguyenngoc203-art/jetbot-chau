import * as THREE from 'three';
import { createCardboardCrateTexture, createFloorGridTexture } from './materials';
import { createAprilTagBoardSystem, AprilTagBoardSystem } from './apriltagBoards';

export interface CheckpointGate {
  x: number;
  z: number;
  radius: number;
  label: string;
  triggerPulse: () => void;
}

export interface ArenaEnvironment {
  sceneGroup: THREE.Group;
  colliders: THREE.Mesh[];
  contactShadow: THREE.Mesh;
  checkpoints: CheckpointGate[];
  aprilTagBoards?: AprilTagBoardSystem;
  updateContactShadow: (x: number, z: number, groundY?: number) => void;
  getGroundHeight: (x: number, z: number) => number;
  update?: (dt: number, elapsed: number) => void;
}

/**
 * Shared helper to compute smooth trapezoidal drive-over ramp elevation at (-7.4, -2.0)
 */
export function computeTrackRampHeight(x: number, z: number, cx = -7.4, cz = -2.0): number {
  const dx = Math.abs(x - cx);
  const dz = Math.abs(z - cz);
  const halfW = 0.85;
  const halfL = 1.65;
  if (dx > halfW || dz > halfL) return 0;
  const flatTopHalfL = 0.55;
  if (dz <= flatTopHalfL) return 0.09;
  const slopeT = 1 - (dz - flatTopHalfL) / (halfL - flatTopHalfL);
  return Math.max(0, slopeT * 0.09);
}

/**
 * Clean industrial checkpoint gate (no glowing neon strips or holographic rings)
 */
export function createInteractiveGate(
  sceneGroup: THREE.Group,
  colliders: THREE.Mesh[],
  x: number,
  z: number,
  rotY: number,
  label: string,
  accentHex = '#64748b'
): { gate: CheckpointGate; updateGate: (dt: number) => void } {
  const gateGroup = new THREE.Group();
  gateGroup.position.set(x, 0, z);
  gateGroup.rotation.y = rotY;

  const spanHalf = 1.25;
  const archH = 0.78;

  const postMat = new THREE.MeshStandardMaterial({
    color: '#334155',
    metalness: 0.65,
    roughness: 0.42,
  });
  const markerMat = new THREE.MeshStandardMaterial({
    color: accentHex,
    roughness: 0.45,
    metalness: 0.25,
  });

  for (const dirX of [-1, 1]) {
    const foot = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.05, 0.22), postMat);
    foot.position.set(dirX * spanHalf, 0.025, 0);
    foot.castShadow = true;

    const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.08, archH, 0.11), postMat);
    pillar.position.set(dirX * spanHalf, archH / 2, 0);
    pillar.castShadow = true;

    gateGroup.add(foot, pillar);

    const col = new THREE.Mesh(
      new THREE.BoxGeometry(0.16, 0.6, 0.20),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    col.position.set(dirX * spanHalf, 0.3, 0);
    gateGroup.add(col);
    colliders.push(col);
  }

  const crossbar = new THREE.Mesh(new THREE.BoxGeometry(spanHalf * 2 + 0.18, 0.09, 0.12), postMat);
  crossbar.position.set(0, archH + 0.035, 0);
  crossbar.castShadow = true;
  const topTrim = new THREE.Mesh(new THREE.BoxGeometry(spanHalf * 1.8, 0.035, 0.13), markerMat);
  topTrim.position.set(0, archH + 0.035, 0);
  gateGroup.add(crossbar, topTrim);

  sceneGroup.add(gateGroup);

  let pulseTimer = 0;
  const triggerPulse = () => {
    pulseTimer = 0.8;
  };
  const updateGate = (dt: number) => {
    if (pulseTimer > 0) pulseTimer = Math.max(0, pulseTimer - dt);
  };

  return {
    gate: { x, z, radius: 1.15, label, triggerPulse },
    updateGate,
  };
}

/**
 * Shared helper to build a realistic drive-over bridge/ramp mesh at (cx, cz)
 */
export function buildTrackRamp(
  sceneGroup: THREE.Group,
  cx = -7.4,
  cz = -2.0,
  deckColor = '#334155',
  railColor = '#94a3b8'
) {
  const rampGroup = new THREE.Group();
  rampGroup.position.set(cx, 0, cz);

  const deckMat = new THREE.MeshStandardMaterial({
    color: deckColor,
    roughness: 0.62,
    metalness: 0.25,
  });
  const railMat = new THREE.MeshStandardMaterial({
    color: railColor,
    roughness: 0.48,
    metalness: 0.35,
  });

  const centerDeck = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.09, 1.1), deckMat);
  centerDeck.position.y = 0.045;
  centerDeck.receiveShadow = true;
  centerDeck.castShadow = true;
  rampGroup.add(centerDeck);

  const slopeLen = 1.15;
  const slopeH = 0.045;
  const slopeAngle = Math.atan2(0.09, slopeLen);
  for (const dirZ of [-1, 1]) {
    const slope = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.024, slopeLen + 0.05), deckMat);
    slope.position.set(0, slopeH - 0.008, dirZ * (0.55 + slopeLen / 2));
    slope.rotation.x = dirZ * slopeAngle;
    slope.receiveShadow = true;
    rampGroup.add(slope);
  }

  for (const dirX of [-1, 1]) {
    const curb = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.04, 1.12), railMat);
    curb.position.set(dirX * 0.82, 0.105, 0);
    rampGroup.add(curb);
  }

  sceneGroup.add(rampGroup);
}

/**
 * Realistic Robotics Lab Environment with cardboard shipping boxes, wooden crates,
 * safety cones, and 4 interactive draggable AprilTag (tag36h11) stands.
 */
export function createArenaEnvironment(): ArenaEnvironment {
  const sceneGroup = new THREE.Group();
  sceneGroup.name = 'Arena_Environment';

  const colliders: THREE.Mesh[] = [];
  const checkpoints: CheckpointGate[] = [];
  const gateUpdaters: Array<(dt: number) => void> = [];

  // 1. Matte 28m x 28m Robotics Lab Calibration Floor
  const floorGeo = new THREE.PlaneGeometry(28, 28, 1, 1);
  floorGeo.rotateX(-Math.PI / 2);
  const floorTexture = createFloorGridTexture();
  const floorMat = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    map: floorTexture,
    roughness: 0.62,
    metalness: 0.06,
    envMapIntensity: 0.35,
  });
  const floorMesh = new THREE.Mesh(floorGeo, floorMat);
  floorMesh.receiveShadow = true;
  sceneGroup.add(floorMesh);

  // 2. Soft Radial Contact Shadow Disc beneath JetBot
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
  contactShadow.position.y = 0.002;
  sceneGroup.add(contactShadow);

  const updateContactShadow = (x: number, z: number, groundY = 0) => {
    contactShadow.position.x = x;
    contactShadow.position.y = groundY + 0.002;
    contactShadow.position.z = z;
  };

  const getGroundHeight = (x: number, z: number) => computeTrackRampHeight(x, z, -7.4, -2.0);

  // 3. Matte Industrial Perimeter Bumper Walls (±12.5m)
  const wallH = 0.42;
  const wallMat = new THREE.MeshStandardMaterial({
    color: '#262d3a',
    roughness: 0.65,
    metalness: 0.28,
  });
  const baseboardMat = new THREE.MeshStandardMaterial({
    color: '#475569',
    roughness: 0.75,
    metalness: 0.15,
  });

  const wallConfigs: [number, number, number, number][] = [
    [0, -12.5, 25.2, 0.22],
    [0, 12.5, 25.2, 0.22],
    [-12.5, 0, 0.22, 25.2],
    [12.5, 0, 0.22, 25.2],
  ];

  for (const [wx, wz, ww, wd] of wallConfigs) {
    const wallMesh = new THREE.Mesh(new THREE.BoxGeometry(ww, wallH, wd), wallMat);
    wallMesh.position.set(wx, wallH / 2, wz);
    wallMesh.castShadow = true;
    wallMesh.receiveShadow = true;
    sceneGroup.add(wallMesh);
    colliders.push(wallMesh);

    const trim = new THREE.Mesh(
      new THREE.BoxGeometry(ww > wd ? ww - 0.3 : 0.04, 0.03, wd > ww ? wd - 0.3 : 0.04),
      baseboardMat
    );
    trim.position.set(wx * 0.99, 0.02, wz * 0.99);
    sceneGroup.add(trim);
  }

  // 4. Outer Track Checkpoints (clean industrial style)
  const gateDefs: Array<[number, number, number, string, string]> = [
    [7.4, -2.0, 0, 'EAST BAY', '#64748b'],
    [0, 7.4, Math.PI / 2, 'SOUTH BAY', '#64748b'],
    [-7.4, 3.2, 0, 'WEST BAY', '#64748b'],
  ];
  for (const [gx, gz, gRot, label, color] of gateDefs) {
    const built = createInteractiveGate(sceneGroup, colliders, gx, gz, gRot, label, color);
    checkpoints.push(built.gate);
    gateUpdaters.push(built.updateGate);
  }

  // 5. Drive-Over Ramp on West Lane (-7.4, -2.0)
  buildTrackRamp(sceneGroup, -7.4, -2.0, '#334155', '#94a3b8');

  // 6. Realistic Corrugated Cardboard Boxes & Wooden Lab Crates (within radar & AprilTag maze!)
  const cardboardTex = createCardboardCrateTexture();
  const cardboardMat = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    map: cardboardTex,
    roughness: 0.85,
    metalness: 0.02,
  });
  const woodMat = new THREE.MeshStandardMaterial({
    color: '#7c5331',
    roughness: 0.84,
    metalness: 0.04,
  });
  const woodTrimMat = new THREE.MeshStandardMaterial({
    color: '#5a3a20',
    roughness: 0.88,
  });

  function createCardboardBox(x: number, z: number, w: number, h: number, d: number, angle = 0) {
    const box = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), cardboardMat);
    box.position.set(x, h / 2, z);
    box.rotation.y = angle;
    box.castShadow = true;
    box.receiveShadow = true;
    sceneGroup.add(box);
    colliders.push(box);
  }

  function createWoodenCrate(x: number, z: number, w: number, h: number, d: number, angle = 0) {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    g.rotation.y = angle;
    const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), woodMat);
    body.position.y = h / 2;
    body.castShadow = true;
    body.receiveShadow = true;
    const lid = new THREE.Mesh(new THREE.BoxGeometry(w * 1.03, 0.035, d * 1.03), woodTrimMat);
    lid.position.y = h;
    lid.castShadow = true;
    g.add(body, lid);
    sceneGroup.add(g);

    const proxy = new THREE.Mesh(
      new THREE.BoxGeometry(w, Math.max(h, 0.35), d),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    proxy.position.set(x, Math.max(h, 0.35) / 2, z);
    proxy.rotation.y = angle;
    sceneGroup.add(proxy);
    colliders.push(proxy);
  }

  // Realistic orange/white safety cones
  const coneOrangeMat = new THREE.MeshStandardMaterial({ color: '#ea580c', roughness: 0.45, metalness: 0.05 });
  const coneBandMat = new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.3, metalness: 0.2 });
  function createTrafficCone(x: number, z: number) {
    const coneGroup = new THREE.Group();
    coneGroup.position.set(x, 0, z);

    const baseMesh = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.022, 0.24), coneOrangeMat);
    baseMesh.position.y = 0.011;
    baseMesh.castShadow = true;

    const coneMesh = new THREE.Mesh(new THREE.ConeGeometry(0.10, 0.34, 20), coneOrangeMat);
    coneMesh.position.y = 0.18;
    coneMesh.castShadow = true;

    const bandMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.039, 0.061, 0.074, 20), coneBandMat);
    bandMesh.position.y = 0.19;

    coneGroup.add(baseMesh, coneMesh, bandMesh);
    sceneGroup.add(coneGroup);

    const colProxy = new THREE.Mesh(
      new THREE.CylinderGeometry(0.12, 0.12, 0.38, 12),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    colProxy.position.set(x, 0.19, z);
    sceneGroup.add(colProxy);
    colliders.push(colProxy);
  }

  // Realistic obstacles around the 4-station AprilTag maze (clear of spawn (0,0) and initial T0..T3 sightlines)
  createCardboardBox(-1.30, -1.35, 0.42, 0.32, 0.36, 0.28);
  createTrafficCone(1.32, -1.30);
  createCardboardBox(1.38, 1.38, 0.46, 0.34, 0.42, -0.35);
  createTrafficCone(-1.35, 1.32);

  // Additional outer realistic lab obstacles for full 360° LiDAR radar perception
  createWoodenCrate(-3.6, -2.8, 0.56, 0.42, 0.48, 0.18);
  createTrafficCone(-3.6, 0.4);
  createCardboardBox(3.7, -3.1, 0.52, 0.38, 0.44, -0.22);
  createTrafficCone(3.6, 2.2);
  createWoodenCrate(0.9, -4.4, 0.62, 0.45, 0.46, 0.1);
  createCardboardBox(-1.2, 4.3, 0.55, 0.36, 0.45, -0.15);
  createWoodenCrate(-5.2, 4.8, 0.75, 0.55, 0.85, 0.25);
  createWoodenCrate(5.2, -4.8, 0.8, 0.6, 0.72, -0.3);

  // 7. Matte Industrial Charging Dock Station at Rear Bay (0, 11.2)
  const dockGroup = new THREE.Group();
  dockGroup.position.set(0, 0, 11.2);
  const dockMat = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.48, metalness: 0.45 });
  const dockBase = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.05, 0.6), dockMat);
  dockBase.position.y = 0.025;
  const dockTower = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.45, 0.18), dockMat);
  dockTower.position.set(0, 0.25, 0.2);
  dockTower.castShadow = true;
  dockGroup.add(dockBase, dockTower);
  sceneGroup.add(dockGroup);
  colliders.push(dockTower);

  // 8. 4 Interactive Draggable AprilTag (tag36h11) Stations
  const aprilTagBoards = createAprilTagBoardSystem(sceneGroup, colliders);

  return {
    sceneGroup,
    colliders,
    contactShadow,
    checkpoints,
    aprilTagBoards,
    updateContactShadow,
    getGroundHeight,
    update: (dt) => {
      for (const fn of gateUpdaters) fn(dt);
    },
  };
}

