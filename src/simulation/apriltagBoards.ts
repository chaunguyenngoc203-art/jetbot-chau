import * as THREE from 'three';
import { APRILTAG_STATIONS, AprilTagBoardPose } from './apriltag';
import { createAprilTagTexture } from './materials';

export interface AprilTagBoardMeshEntry {
  tagId: 0 | 1 | 2 | 3;
  group: THREE.Group;
  collider: THREE.Mesh;
  grabProxy: THREE.Mesh;
  ringMat: THREE.MeshBasicMaterial;
  x: number;
  z: number;
}

export interface AprilTagBoardSystem {
  entries: AprilTagBoardMeshEntry[];
  grabMeshes: THREE.Mesh[];
  getBoardPoses: () => AprilTagBoardPose[];
  setBoardPosition: (tagId: number, x: number, z: number, clampBound?: number) => void;
  setVisualState: (
    activeTargetId: number | null,
    completedIds: number[],
    hoveredId: number | null,
    draggedId: number | null
  ) => void;
  getColliderForTag: (tagId: number) => THREE.Mesh | undefined;
  resetBoards: () => void;
}

/**
 * Creates 4 realistic physical AprilTag (tag36h11, 15cm) pedestal stands that users
 * can click and drag across the 3D floor while JetBot tracks & navigates to them.
 */
export function createAprilTagBoardSystem(
  sceneGroup: THREE.Group,
  colliders: THREE.Mesh[]
): AprilTagBoardSystem {
  const standBaseMat = new THREE.MeshStandardMaterial({
    color: '#27272a',
    metalness: 0.72,
    roughness: 0.36,
  });
  const standPostMat = new THREE.MeshStandardMaterial({
    color: '#94a3b8',
    metalness: 0.85,
    roughness: 0.22,
  });
  const boardBackMat = new THREE.MeshStandardMaterial({
    color: '#e2e8f0',
    roughness: 0.55,
    metalness: 0.05,
  });

  const entries: AprilTagBoardMeshEntry[] = [];
  const grabMeshes: THREE.Mesh[] = [];

  for (const spec of APRILTAG_STATIONS) {
    const group = new THREE.Group();
    group.name = `AprilTag_Stand_${spec.tagId}`;
    group.position.set(spec.defaultX, 0, spec.defaultZ);

    // Orient stand face toward arena center (0, 0) initially
    const faceAngle = Math.atan2(-spec.defaultX, -spec.defaultZ);
    group.rotation.y = faceAngle;

    // Weighted circular steel floor base (radius 11cm)
    const base = new THREE.Mesh(
      new THREE.CylinderGeometry(0.105, 0.115, 0.018, 24),
      standBaseMat
    );
    base.position.y = 0.009;
    base.castShadow = true;
    base.receiveShadow = true;
    group.add(base);

    // Aluminum vertical support rod stopping cleanly under the board clamp
    const post = new THREE.Mesh(
      new THREE.CylinderGeometry(0.010, 0.012, 0.074, 16),
      standPostMat
    );
    post.position.y = 0.051;
    post.castShadow = true;
    group.add(post);

    const clamp = new THREE.Mesh(
      new THREE.BoxGeometry(0.044, 0.014, 0.022),
      standBaseMat
    );
    clamp.position.y = 0.084;
    clamp.castShadow = true;
    group.add(clamp);

    // 21cm × 21cm matte PVC board carrying a crisp 15cm tag36h11 sticker on both faces
    const tagTex = createAprilTagTexture(spec.tagId);
    const tagFaceMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      map: tagTex,
      roughness: 0.42,
      metalness: 0.02,
    });

    const boardFrame = new THREE.Mesh(
      new THREE.BoxGeometry(0.21, 0.21, 0.014),
      boardBackMat
    );
    boardFrame.position.y = 0.188;
    boardFrame.castShadow = true;
    boardFrame.receiveShadow = true;
    group.add(boardFrame);

    const stickerGeo = new THREE.PlaneGeometry(0.195, 0.195);
    const frontSticker = new THREE.Mesh(stickerGeo, tagFaceMat);
    frontSticker.position.set(0, 0.188, 0.0076);
    const backSticker = new THREE.Mesh(stickerGeo, tagFaceMat);
    backSticker.position.set(0, 0.188, -0.0076);
    backSticker.rotation.y = Math.PI;
    group.add(frontSticker, backSticker);

    // Subtle status ring around stand base on floor
    const ringMat = new THREE.MeshBasicMaterial({
      color: '#64748b',
      transparent: true,
      opacity: 0.28,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.13, 0.155, 28), ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.004;
    group.add(ring);

    // LiDAR obstacle collider (covers post + board height)
    const collider = new THREE.Mesh(
      new THREE.CylinderGeometry(0.115, 0.115, 0.34, 12),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    collider.position.set(0, 0.17, 0);
    collider.userData = { aprilTagId: spec.tagId, isAprilTagCollider: true };
    group.add(collider);
    colliders.push(collider);

    // Generous invisible grab hit-box for smooth click & drag
    const grabProxy = new THREE.Mesh(
      new THREE.BoxGeometry(0.42, 0.44, 0.42),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    grabProxy.position.set(0, 0.22, 0);
    grabProxy.userData = { dragTargetTagId: spec.tagId };
    group.add(grabProxy);
    grabMeshes.push(grabProxy);

    sceneGroup.add(group);
    entries.push({
      tagId: spec.tagId,
      group,
      collider,
      grabProxy,
      ringMat,
      x: spec.defaultX,
      z: spec.defaultZ,
    });
  }

  const getBoardPoses = (): AprilTagBoardPose[] =>
    entries.map((e) => ({
      tagId: e.tagId,
      x: e.x,
      z: e.z,
    }));

  const setBoardPosition = (tagId: number, x: number, z: number, clampBound = 6.2) => {
    const entry = entries.find((e) => e.tagId === tagId);
    if (!entry) return;
    const cx = Math.max(-clampBound, Math.min(clampBound, x));
    const cz = Math.max(-clampBound, Math.min(clampBound, z));
    entry.x = cx;
    entry.z = cz;
    entry.group.position.set(cx, 0, cz);
    if (Math.hypot(cx, cz) > 0.15) {
      entry.group.rotation.y = Math.atan2(-cx, -cz);
    }
    entry.group.updateMatrixWorld(true);
  };

  const setVisualState = (
    activeTargetId: number | null,
    completedIds: number[],
    hoveredId: number | null,
    draggedId: number | null
  ) => {
    for (const entry of entries) {
      if (draggedId === entry.tagId) {
        entry.ringMat.color.set('#f59e0b');
        entry.ringMat.opacity = 0.85;
      } else if (hoveredId === entry.tagId) {
        entry.ringMat.color.set('#38bdf8');
        entry.ringMat.opacity = 0.72;
      } else if (activeTargetId === entry.tagId) {
        entry.ringMat.color.set('#10b981');
        entry.ringMat.opacity = 0.78;
      } else if (completedIds.includes(entry.tagId)) {
        entry.ringMat.color.set('#22c55e');
        entry.ringMat.opacity = 0.35;
      } else {
        entry.ringMat.color.set('#64748b');
        entry.ringMat.opacity = 0.25;
      }
    }
  };

  const getColliderForTag = (tagId: number) =>
    entries.find((e) => e.tagId === tagId)?.collider;

  const resetBoards = () => {
    for (const spec of APRILTAG_STATIONS) {
      setBoardPosition(spec.tagId, spec.defaultX, spec.defaultZ);
    }
  };

  return {
    entries,
    grabMeshes,
    getBoardPoses,
    setBoardPosition,
    setVisualState,
    getColliderForTag,
    resetBoards,
  };
}
