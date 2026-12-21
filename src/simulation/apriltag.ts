/**
 * Pure AprilTag perception, calibration, 4-station curriculum table, and
 * autonomous MazeRunner navigation ported from apriltag_jetbot.py (Tiết 25–34).
 */
import { LidarScanPoint, computeObstacleAvoidance } from './kinematics';

export const APRILTAG_FAMILY = 'tag36h11';
export const APRILTAG_SIZE_M = 0.15; // 15 cm marker edge
export const IMX219_WIDTH = 640;
export const IMX219_HEIGHT = 480;
export const IMX219_HFOV_RAD = (78 * Math.PI) / 180;

export interface CameraCalibrationParams {
  fx: number;
  fy: number;
  cx: number;
  cy: number;
  rmsError: number;
}

export const DEFAULT_CALIBRATION_PARAMS: CameraCalibrationParams = {
  fx: 620.0,
  fy: 620.0,
  cx: 320.0,
  cy: 240.0,
  rmsError: 0.42,
};

export interface AprilTagStationSpec {
  tagId: 0 | 1 | 2 | 3;
  role: string;
  positionLabel: string;
  defaultX: number;
  defaultZ: number;
  direction: 'left' | 'right';
  desiredZM: number;
  forwardSpeed: number;
  turnSpeedScan: number;
  approachTurn: number;
  centerMargin: number;
  stopTolerance: number;
  pauseAfterSec: number;
}

/**
 * Exact 4-station curriculum order from apriltag_jetbot.py:
 * [START] -> TAG 0 (Trên giữa) -> TAG 1 (Phải) -> TAG 2 (Dưới giữa) -> TAG 3 (Trái - ĐÍCH)
 */
export const APRILTAG_STATIONS: AprilTagStationSpec[] = [
  {
    tagId: 0,
    role: 'Trạm 1 — Bắt đầu',
    positionLabel: 'Trên giữa',
    defaultX: 0.0,
    defaultZ: -2.6,
    direction: 'left',
    desiredZM: 0.40,
    forwardSpeed: 0.20,
    turnSpeedScan: 0.06,
    approachTurn: 0.04,
    centerMargin: 0.10,
    stopTolerance: 0.05,
    pauseAfterSec: 0.8,
  },
  {
    tagId: 1,
    role: 'Trạm 2',
    positionLabel: 'Phải',
    defaultX: 2.6,
    defaultZ: 0.0,
    direction: 'right',
    desiredZM: 0.40,
    forwardSpeed: 0.20,
    turnSpeedScan: 0.06,
    approachTurn: 0.04,
    centerMargin: 0.10,
    stopTolerance: 0.05,
    pauseAfterSec: 0.8,
  },
  {
    tagId: 2,
    role: 'Trạm 3',
    positionLabel: 'Dưới giữa',
    defaultX: 0.0,
    defaultZ: 2.6,
    direction: 'left',
    desiredZM: 0.40,
    forwardSpeed: 0.20,
    turnSpeedScan: 0.06,
    approachTurn: 0.04,
    centerMargin: 0.10,
    stopTolerance: 0.05,
    pauseAfterSec: 0.8,
  },
  {
    tagId: 3,
    role: 'Trạm 4 — ĐÍCH',
    positionLabel: 'Trái',
    defaultX: -2.6,
    defaultZ: 0.0,
    direction: 'left',
    desiredZM: 0.30,
    forwardSpeed: 0.15,
    turnSpeedScan: 0.06,
    approachTurn: 0.04,
    centerMargin: 0.08,
    stopTolerance: 0.04,
    pauseAfterSec: 0.0,
  },
];

export interface LessonStageSummary {
  stage: number;
  tiet: string;
  title: string;
  summary: string;
  apiHint: string;
}

export const APRILTAG_LESSON_STAGES: LessonStageSummary[] = [
  {
    stage: 1,
    tiet: 'Tiết 25',
    title: 'Camera CSI',
    summary: 'Mở IMX219 640×480, kiểm tra luồng ảnh trước khi nhận diện.',
    apiHint: 'setup_camera()',
  },
  {
    stage: 2,
    tiet: 'Tiết 26–27',
    title: 'Hiệu chỉnh',
    summary: 'Chụp ô cờ lưu fx, fy, cx, cy để đo khoảng cách z chính xác.',
    apiHint: 'CameraCalibrator',
  },
  {
    stage: 3,
    tiet: 'Tiết 28',
    title: 'Nhận diện Tag',
    summary: 'Phát hiện tag36h11 (15 cm) và ước lượng pose (x_m, z_m).',
    apiHint: 'AprilTagPerception',
  },
  {
    stage: 4,
    tiet: 'Tiết 29–30',
    title: 'Điều hướng',
    summary: 'scan_for_tag() xoay tìm, approach_tag() căn giữa rồi tiến dừng.',
    apiHint: 'Navigator',
  },
  {
    stage: 5,
    tiet: 'Tiết 31–34',
    title: '4 Trạm + Né cản',
    summary: 'Đi qua TAG 0 → 1 → 2 → 3; kéo bảng tag bot tự tìm lại đường.',
    apiHint: 'MazeRunner',
  },
];

export interface AprilTagBoardPose {
  tagId: 0 | 1 | 2 | 3;
  x: number;
  z: number;
}

export interface TagState {
  seen: boolean;
  tagId: number;
  centerX: number; // pixel [0..640]
  xM: number; // lateral offset in camera frame (+ right, - left)
  yM: number;
  zM: number; // forward distance from camera (m)
}

export interface ProjectedAprilTagBox {
  tagId: 0 | 1 | 2 | 3;
  centerX: number;
  centerY: number;
  halfWidthPx: number;
  halfHeightPx: number;
  xM: number;
  zM: number;
}

export interface AprilTagPerceptionResult {
  primaryTag: TagState;
  visibleTags: ProjectedAprilTagBox[];
}

export type AprilTagNavPhase =
  | 'IDLE'
  | 'SCANNING'
  | 'APPROACHING'
  | 'AVOIDING'
  | 'PAUSING'
  | 'COMPLETED';

export interface AprilTagNavOutput {
  linearVelocity: number;
  angularVelocity: number;
  phase: AprilTagNavPhase;
  targetTagId: 0 | 1 | 2 | 3;
  activeStepIndex: number; // 0..3 (or 4 when completed)
  completedStations: number[];
  pauseRemainingSec: number;
  statusText: string;
}

/**
 * Simulates IMX219 AprilTag detection & solvePnP pose estimation for all visible boards.
 * Respects horizontal 78° FOV, practical detection range (0.16m..8.5m), and optional line-of-sight occlusion.
 */
export function simulateAprilTagDetection(
  robotX: number,
  robotZ: number,
  robotHeading: number,
  boards: AprilTagBoardPose[],
  isLineOfSightBlocked?: (camX: number, camZ: number, tagX: number, tagZ: number, tagId: number) => boolean,
  calib: CameraCalibrationParams = DEFAULT_CALIBRATION_PARAMS
): AprilTagPerceptionResult {
  const sinH = Math.sin(robotHeading);
  const cosH = Math.cos(robotHeading);

  // Camera sits near JetBot front lip (~0.105m forward of center)
  const camX = robotX - sinH * 0.105;
  const camZ = robotZ - cosH * 0.105;

  // Forward unit vector = (-sinH, -cosH); Right unit vector = (cosH, -sinH)
  const fwdX = -sinH;
  const fwdZ = -cosH;
  const rightX = cosH;
  const rightZ = -sinH;

  const visibleTags: ProjectedAprilTagBox[] = [];
  const halfFovMargin = IMX219_HFOV_RAD * 0.52;

  for (const board of boards) {
    const dx = board.x - camX;
    const dz = board.z - camZ;

    const zM = dx * fwdX + dz * fwdZ;
    const xM = dx * rightX + dz * rightZ;

    if (zM < 0.14 || zM > 9.0) continue;

    const bearing = Math.abs(Math.atan2(xM, zM));
    if (bearing > halfFovMargin) continue;

    if (isLineOfSightBlocked && isLineOfSightBlocked(camX, camZ, board.x, board.z, board.tagId)) {
      continue;
    }

    const centerX = calib.cx + (xM / zM) * calib.fx;
    if (centerX < 10 || centerX > IMX219_WIDTH - 10) continue;

    // Tag face center sits slightly above camera height (0.14m vs 0.068m -> y_m ~ -0.07m)
    const yM = -0.068;
    const centerY = calib.cy + (yM / zM) * calib.fy;
    const projectedHalfSize = Math.max(8, Math.min(180, ((APRILTAG_SIZE_M * 0.5) / zM) * calib.fx));

    visibleTags.push({
      tagId: board.tagId,
      centerX: parseFloat(centerX.toFixed(1)),
      centerY: parseFloat(centerY.toFixed(1)),
      halfWidthPx: parseFloat(projectedHalfSize.toFixed(1)),
      halfHeightPx: parseFloat(projectedHalfSize.toFixed(1)),
      xM: parseFloat(xM.toFixed(3)),
      zM: parseFloat(zM.toFixed(3)),
    });
  }

  if (visibleTags.length === 0) {
    return {
      primaryTag: { seen: false, tagId: -1, centerX: 0, xM: 0, yM: 0, zM: 0 },
      visibleTags,
    };
  }

  // Largest apparent tag in frame (closest zM) matches max(contourArea) in apriltag_jetbot.py
  visibleTags.sort((a, b) => a.zM - b.zM);
  const best = visibleTags[0];

  return {
    primaryTag: {
      seen: true,
      tagId: best.tagId,
      centerX: best.centerX,
      xM: best.xM,
      yM: -0.068,
      zM: best.zM,
    },
    visibleTags,
  };
}

/**
 * Pure closed-loop 4-station Navigator + MazeRunner step matching apriltag_jetbot.py,
 * augmented with realistic LiDAR obstacle avoidance and dynamic re-tracking when boards move.
 */
export function computeAprilTagNavigation(params: {
  activeStepIndex: number;
  completedStations: number[];
  pauseRemainingSec: number;
  dt: number;
  robotX: number;
  robotZ: number;
  robotHeading: number;
  boards: AprilTagBoardPose[];
  perception: AprilTagPerceptionResult;
  scanPoints: LidarScanPoint[];
  scanElapsedSec?: number;
}): AprilTagNavOutput {
  const {
    activeStepIndex,
    completedStations,
    pauseRemainingSec,
    dt,
    robotX,
    robotZ,
    robotHeading,
    boards,
    perception,
    scanPoints,
    scanElapsedSec = 0,
  } = params;

  if (activeStepIndex >= APRILTAG_STATIONS.length) {
    return {
      linearVelocity: 0,
      angularVelocity: 0,
      phase: 'COMPLETED',
      targetTagId: 3,
      activeStepIndex: APRILTAG_STATIONS.length,
      completedStations,
      pauseRemainingSec: 0,
      statusText: 'Hoàn thành 4 trạm',
    };
  }

  const station = APRILTAG_STATIONS[activeStepIndex];

  // Pause briefly at completed waypoint before scanning for the next station
  if (pauseRemainingSec > 0) {
    const nextPause = Math.max(0, pauseRemainingSec - dt);
    if (nextPause === 0) {
      const nextIdx = activeStepIndex + 1;
      const nextStation = APRILTAG_STATIONS[Math.min(nextIdx, APRILTAG_STATIONS.length - 1)];
      return {
        linearVelocity: 0,
        angularVelocity: 0,
        phase: nextIdx >= APRILTAG_STATIONS.length ? 'COMPLETED' : 'SCANNING',
        targetTagId: nextStation.tagId,
        activeStepIndex: nextIdx,
        completedStations,
        pauseRemainingSec: 0,
        statusText:
          nextIdx >= APRILTAG_STATIONS.length
            ? 'Hoàn thành 4 trạm'
            : `Tìm TAG ${nextStation.tagId}`,
      };
    }
    return {
      linearVelocity: 0,
      angularVelocity: 0,
      phase: 'PAUSING',
      targetTagId: station.tagId,
      activeStepIndex,
      completedStations,
      pauseRemainingSec: nextPause,
      statusText: `Đạt TAG ${station.tagId}`,
    };
  }

  // Prefer the exact target tag if any visible tag matches (handles multi-tag scenes cleanly)
  const targetVisible = perception.visibleTags.find((t) => t.tagId === station.tagId);
  const avoidance = computeObstacleAvoidance(scanPoints, 0.42, 0.22);

  // Check if an obstacle is blocking the path ahead (ignoring the target board itself when already close)
  const targetBoard = boards.find((b) => b.tagId === station.tagId);
  const distToBoard = targetBoard ? Math.hypot(targetBoard.x - robotX, targetBoard.z - robotZ) : 99;
  const obstacleBlocking =
    avoidance.minDistance < 0.36 &&
    (!targetVisible || avoidance.minDistance < targetVisible.zM - 0.18) &&
    distToBoard > station.desiredZM + 0.16;

  if (obstacleBlocking && avoidance.status !== 'CLEAR' && avoidance.status !== 'SEARCHING') {
    return {
      linearVelocity: avoidance.linearSpeed,
      angularVelocity: avoidance.angularSpeed,
      phase: 'AVOIDING',
      targetTagId: station.tagId,
      activeStepIndex,
      completedStations,
      pauseRemainingSec: 0,
      statusText: `Né vật cản → TAG ${station.tagId}`,
    };
  }

  // Phase 1: scan_for_tag — rotate to acquire target tag ID (or steer around obstacle if occluded long)
  if (!targetVisible) {
    // Compute shortest angular direction toward the board if occluded after > 4.5s, otherwise honor lesson scan direction
    const spinDir = station.direction === 'left' ? 1 : -1;
    const scanAngular = spinDir * (1.25 + (station.turnSpeedScan - 0.06) * 10);

    // If an obstacle is blocking line of sight during a prolonged scan, gently creep + steer along open side
    if (scanElapsedSec > 4.2 && targetBoard) {
      const desiredHeading = Math.atan2(-(targetBoard.x - robotX), -(targetBoard.z - robotZ));
      let err = desiredHeading - robotHeading;
      while (err > Math.PI) err -= Math.PI * 2;
      while (err < -Math.PI) err += Math.PI * 2;
      if (avoidance.minDistance < 0.50) {
        return {
          linearVelocity: 0.14,
          angularVelocity: avoidance.angularSpeed,
          phase: 'AVOIDING',
          targetTagId: station.tagId,
          activeStepIndex,
          completedStations,
          pauseRemainingSec: 0,
          statusText: `Vòng tránh tìm TAG ${station.tagId}`,
        };
      }
      if (Math.abs(err) < 0.45 && distToBoard > 0.65) {
        return {
          linearVelocity: 0.22,
          angularVelocity: Math.max(-1.4, Math.min(1.4, err * 1.8)),
          phase: 'SCANNING',
          targetTagId: station.tagId,
          activeStepIndex,
          completedStations,
          pauseRemainingSec: 0,
          statusText: `Tiến tìm TAG ${station.tagId}`,
        };
      }
    }

    return {
      linearVelocity: 0,
      angularVelocity: scanAngular,
      phase: 'SCANNING',
      targetTagId: station.tagId,
      activeStepIndex,
      completedStations,
      pauseRemainingSec: 0,
      statusText: `Quét tìm TAG ${station.tagId}`,
    };
  }

  // Phase 2: approach_tag — align lateral offset x_m first, then drive to desired_z_m
  const zErr = targetVisible.zM - station.desiredZM;
  const xErr = targetVisible.xM;

  // 1. Arrival condition
  if (Math.abs(zErr) <= station.stopTolerance && Math.abs(xErr) <= station.centerMargin) {
    const nextCompleted = completedStations.includes(station.tagId)
      ? completedStations
      : [...completedStations, station.tagId];

    if (station.pauseAfterSec <= 0) {
      const nextIdx = activeStepIndex + 1;
      const done = nextIdx >= APRILTAG_STATIONS.length;
      const nextStation = APRILTAG_STATIONS[Math.min(nextIdx, APRILTAG_STATIONS.length - 1)];
      return {
        linearVelocity: 0,
        angularVelocity: 0,
        phase: done ? 'COMPLETED' : 'SCANNING',
        targetTagId: nextStation.tagId,
        activeStepIndex: nextIdx,
        completedStations: nextCompleted,
        pauseRemainingSec: 0,
        statusText: done ? 'Hoàn thành 4 trạm' : `Tìm TAG ${nextStation.tagId}`,
      };
    }

    return {
      linearVelocity: 0,
      angularVelocity: 0,
      phase: 'PAUSING',
      targetTagId: station.tagId,
      activeStepIndex,
      completedStations: nextCompleted,
      pauseRemainingSec: station.pauseAfterSec,
      statusText: `Đạt TAG ${station.tagId}`,
    };
  }

  // 2. Center horizontally first (|x_m| > center_margin)
  if (Math.abs(xErr) > station.centerMargin) {
    // xM > 0 means tag is to the right -> rotate clockwise (negative angularVelocity in robot frame)
    const steerGain = Math.min(1.65, Math.max(0.55, Math.abs(xErr) * 2.4));
    return {
      linearVelocity: 0.08,
      angularVelocity: xErr > 0 ? -steerGain : steerGain,
      phase: 'APPROACHING',
      targetTagId: station.tagId,
      activeStepIndex,
      completedStations,
      pauseRemainingSec: 0,
      statusText: `Căn giữa TAG ${station.tagId}`,
    };
  }

  // 3. Adjust distance (forward scaled nicely for 3D testbed, proportional slow-down near target)
  const baseApproachSpeed = (station.forwardSpeed / 0.20) * 0.42;
  const fineScale = Math.min(1.0, Math.max(0.35, Math.abs(zErr) / 0.35));
  const lin = zErr > 0 ? baseApproachSpeed * fineScale : -baseApproachSpeed * 0.45;
  const microSteer = Math.max(-0.85, Math.min(0.85, -xErr * 2.2));

  return {
    linearVelocity: lin,
    angularVelocity: microSteer,
    phase: 'APPROACHING',
    targetTagId: station.tagId,
    activeStepIndex,
    completedStations,
    pauseRemainingSec: 0,
    statusText: `Tiến tới TAG ${station.tagId} (${targetVisible.zM.toFixed(2)}m)`,
  };
}
