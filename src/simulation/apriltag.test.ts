import test from 'node:test';
import assert from 'node:assert/strict';
import {
  APRILTAG_STATIONS,
  APRILTAG_LESSON_STAGES,
  simulateAprilTagDetection,
  computeAprilTagNavigation,
  AprilTagBoardPose,
} from './apriltag';
import { LidarScanPoint } from './kinematics';

function defaultBoards(): AprilTagBoardPose[] {
  return APRILTAG_STATIONS.map((s) => ({
    tagId: s.tagId,
    x: s.defaultX,
    z: s.defaultZ,
  }));
}

function clearScanPoints(): LidarScanPoint[] {
  return [
    { angle: 0, distance: 8, hit: false },
    { angle: Math.PI / 2, distance: 8, hit: false },
    { angle: -Math.PI / 2, distance: 8, hit: false },
  ];
}

test('APRILTAG_STATIONS matches 4-station sequence and desired stop distances from apriltag_jetbot.py', () => {
  assert.equal(APRILTAG_STATIONS.length, 4);
  assert.deepEqual(
    APRILTAG_STATIONS.map((s) => s.tagId),
    [0, 1, 2, 3]
  );
  assert.equal(APRILTAG_STATIONS[0].desiredZM, 0.40);
  assert.equal(APRILTAG_STATIONS[1].direction, 'right');
  assert.equal(APRILTAG_STATIONS[3].desiredZM, 0.30);
  assert.equal(APRILTAG_LESSON_STAGES.length, 5);
});

test('simulateAprilTagDetection detects centered TAG 0 ahead and ignores rear tags', () => {
  const boards = defaultBoards();
  const res = simulateAprilTagDetection(0, 0, 0, boards);

  assert.equal(res.primaryTag.seen, true);
  assert.equal(res.primaryTag.tagId, 0);
  assert.ok(Math.abs(res.primaryTag.xM) < 0.01);
  assert.ok(res.primaryTag.zM > 2.4 && res.primaryTag.zM < 2.6);
  assert.ok(Math.abs(res.primaryTag.centerX - 320) < 2);
  // Only TAG 0 should be inside front 78deg FOV
  assert.equal(res.visibleTags.length, 1);
});

test('simulateAprilTagDetection respects line-of-sight occlusion behind obstacles', () => {
  const boards = defaultBoards();
  const blocked = simulateAprilTagDetection(0, 0, 0, boards, () => true);
  assert.equal(blocked.primaryTag.seen, false);
  assert.equal(blocked.visibleTags.length, 0);
});

test('computeAprilTagNavigation scans when tag is out of FOV and approaches when visible', () => {
  const boards = defaultBoards();
  // Robot facing North (heading=0), trying to find TAG 1 on the East (+X)
  const perceptionHidden = simulateAprilTagDetection(0, 0, 0, boards);
  const scanOut = computeAprilTagNavigation({
    activeStepIndex: 1,
    completedStations: [0],
    pauseRemainingSec: 0,
    dt: 0.05,
    robotX: 0,
    robotZ: 0,
    robotHeading: 0,
    boards,
    perception: perceptionHidden,
    scanPoints: clearScanPoints(),
  });
  assert.equal(scanOut.phase, 'SCANNING');
  assert.equal(scanOut.targetTagId, 1);
  assert.ok(scanOut.angularVelocity < 0); // station 1 scans right

  // Now rotate robot East (-PI/2 heading faces +X) -> sees TAG 1
  const perceptionSeen = simulateAprilTagDetection(0, 0, -Math.PI / 2, boards);
  const approachOut = computeAprilTagNavigation({
    activeStepIndex: 1,
    completedStations: [0],
    pauseRemainingSec: 0,
    dt: 0.05,
    robotX: 0,
    robotZ: 0,
    robotHeading: -Math.PI / 2,
    boards,
    perception: perceptionSeen,
    scanPoints: clearScanPoints(),
  });
  assert.equal(approachOut.phase, 'APPROACHING');
  assert.ok(approachOut.linearVelocity > 0);
});

test('computeAprilTagNavigation stops and advances when reaching desired_z_m, and re-tracks if dragged away', () => {
  const boards = defaultBoards();
  // Position robot 0.40m in front of TAG 0 at (0, -2.6) -> robot at (0, -2.095) since camera is 0.105m ahead
  const perceptionAtGoal = simulateAprilTagDetection(0, -2.095, 0, boards);
  const arrived = computeAprilTagNavigation({
    activeStepIndex: 0,
    completedStations: [],
    pauseRemainingSec: 0,
    dt: 0.05,
    robotX: 0,
    robotZ: -2.095,
    robotHeading: 0,
    boards,
    perception: perceptionAtGoal,
    scanPoints: clearScanPoints(),
  });
  assert.equal(arrived.phase, 'PAUSING');
  assert.ok(arrived.completedStations.includes(0));

  // If user drags TAG 0 slightly to the left inside FOV (-0.45, -3.5), robot immediately steers toward it
  boards[0] = { tagId: 0, x: -0.45, z: -3.5 };
  const perceptionMovedInFov = simulateAprilTagDetection(0, -2.095, 0, boards);
  const retrack = computeAprilTagNavigation({
    activeStepIndex: 0,
    completedStations: [],
    pauseRemainingSec: 0,
    dt: 0.05,
    robotX: 0,
    robotZ: -2.095,
    robotHeading: 0,
    boards,
    perception: perceptionMovedInFov,
    scanPoints: clearScanPoints(),
  });
  assert.equal(retrack.phase, 'APPROACHING');
  assert.ok(retrack.angularVelocity > 0); // steers left toward -0.45

  // If user drags TAG 0 outside the 78deg FOV (-2.0, -3.5), robot rotates (SCANNING) to re-find it
  boards[0] = { tagId: 0, x: -2.0, z: -3.5 };
  const perceptionOutFov = simulateAprilTagDetection(0, -2.095, 0, boards);
  const rescan = computeAprilTagNavigation({
    activeStepIndex: 0,
    completedStations: [],
    pauseRemainingSec: 0,
    dt: 0.05,
    robotX: 0,
    robotZ: -2.095,
    robotHeading: 0,
    boards,
    perception: perceptionOutFov,
    scanPoints: clearScanPoints(),
  });
  assert.equal(rescan.phase, 'SCANNING');
});

test('computeAprilTagNavigation prioritizes realistic obstacle avoidance when obstacle blocks path to tag', () => {
  const boards = defaultBoards();
  const perceptionSeen = simulateAprilTagDetection(0, 0, 0, boards);
  const blockedLidar: LidarScanPoint[] = [
    { angle: 0, distance: 0.28, hit: true },
    { angle: Math.PI / 2, distance: 2.5, hit: true },
    { angle: -Math.PI / 2, distance: 0.4, hit: true },
  ];
  const avoiding = computeAprilTagNavigation({
    activeStepIndex: 0,
    completedStations: [],
    pauseRemainingSec: 0,
    dt: 0.05,
    robotX: 0,
    robotZ: 0,
    robotHeading: 0,
    boards,
    perception: perceptionSeen,
    scanPoints: blockedLidar,
  });
  assert.equal(avoiding.phase, 'AVOIDING');
  assert.ok(avoiding.angularVelocity > 0); // turns toward open left side
});
