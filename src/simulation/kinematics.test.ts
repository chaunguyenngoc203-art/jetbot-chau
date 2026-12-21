import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeWheelVelocities,
  updateRobotPose,
  computeObstacleAvoidance,
  computeMotorTelemetry,
  computeVelocitiesFromWheelPowers,
  computeLidarSectors,
  computeTrackLineError,
  computeCircleWheelPowers,
  computeLineFollowingAndAvoidance,
  DRIVE_MODES,
  DEFAULT_JETBOT_CONFIG,
  LidarScanPoint,
  RobotState,
} from './kinematics';

test('computeWheelVelocities for pure forward motion', () => {
  const result = computeWheelVelocities(0.3, 0, DEFAULT_JETBOT_CONFIG);
  assert.equal(result.vLeft, 0.3);
  assert.equal(result.vRight, 0.3);
  // Angular velocity of wheel = linear / radius
  const expectedOmega = 0.3 / DEFAULT_JETBOT_CONFIG.wheelRadius;
  assert.ok(Math.abs(result.omegaLeft - expectedOmega) < 1e-6);
  assert.ok(Math.abs(result.omegaRight - expectedOmega) < 1e-6);
});

test('computeWheelVelocities for pure rotation in place (spin)', () => {
  const result = computeWheelVelocities(0, 2.0, DEFAULT_JETBOT_CONFIG);
  // vLeft = 0 - 2.0 * L/2 = -2.0 * 0.0675 = -0.135
  // vRight = 0 + 2.0 * L/2 = +0.135
  assert.ok(result.vLeft < 0);
  assert.ok(result.vRight > 0);
  assert.ok(Math.abs(result.vLeft + result.vRight) < 1e-6);
});

test('updateRobotPose updates displacement and heading correctly', () => {
  const initialState: RobotState = {
    x: 0,
    z: 0,
    heading: 0,
    linearVelocity: 0,
    angularVelocity: 0,
    leftWheelAngle: 0,
    rightWheelAngle: 0,
    casterAngle: 0,
  };

  // Move forward at 0.5 m/s for 1 second
  const nextState = updateRobotPose(initialState, 0.5, 0, 1.0, DEFAULT_JETBOT_CONFIG);
  assert.ok(nextState.z < -0.45); // Moves along -Z
  assert.equal(nextState.x, 0);
  assert.equal(nextState.heading, 0);
  assert.ok(nextState.leftWheelAngle > 0);
});

test('computeObstacleAvoidance navigates when path is clear', () => {
  const scanPoints: LidarScanPoint[] = [
    { angle: 0, distance: 2.5, hit: true },
    { angle: Math.PI / 4, distance: 2.0, hit: true },
    { angle: -Math.PI / 4, distance: 2.0, hit: true },
  ];
  const decision = computeObstacleAvoidance(scanPoints);
  assert.equal(decision.status, 'CLEAR');
  assert.ok(decision.linearSpeed > 0);
  assert.equal(decision.angularSpeed, 0);
});

test('computeObstacleAvoidance turns when obstacle detected ahead', () => {
  // Obstacle right ahead at 0.35m (closer than safeDistance 0.45m), left side is open (1.8m), right has wall (0.5m)
  const scanPoints: LidarScanPoint[] = [
    { angle: 0, distance: 0.35, hit: true },
    { angle: Math.PI / 3, distance: 1.8, hit: true }, // left
    { angle: -Math.PI / 3, distance: 0.5, hit: true }, // right
  ];
  const decision = computeObstacleAvoidance(scanPoints);
  assert.equal(decision.status, 'AVOIDING_LEFT');
  assert.ok(decision.angularSpeed > 0); // turns left
});

test('computeObstacleAvoidance triggers reverse when too close', () => {
  const scanPoints: LidarScanPoint[] = [
    { angle: 0, distance: 0.15, hit: true }, // < 0.22 critical distance
  ];
  const decision = computeObstacleAvoidance(scanPoints);
  assert.equal(decision.status, 'REVERSING');
  assert.ok(decision.linearSpeed < 0);
});

test('DRIVE_MODES configurations scale properly', () => {
  assert.ok(DRIVE_MODES.ECO.maxLinearSpeed < DRIVE_MODES.NORMAL.maxLinearSpeed);
  assert.ok(DRIVE_MODES.NORMAL.maxLinearSpeed < DRIVE_MODES.SPORT.maxLinearSpeed);
  assert.ok(DRIVE_MODES.SPORT.maxLinearSpeed < DRIVE_MODES.TURBO.maxLinearSpeed);
  assert.equal(DRIVE_MODES.TURBO.maxLinearSpeed, 1.65);
});

test('computeMotorTelemetry computes realistic RPM, torque, and current', () => {
  const wheelRadius = DEFAULT_JETBOT_CONFIG.wheelRadius; // 0.0325m
  const linear = 0.70;
  const omega = linear / wheelRadius; // ~21.5 rad/s -> ~205 RPM

  const telemetry = computeMotorTelemetry(omega, omega, linear, 'NORMAL', 30.0, 0.1);
  assert.ok(telemetry.leftRpm > 180 && telemetry.leftRpm < 230);
  assert.ok(telemetry.rightRpm > 180 && telemetry.rightRpm < 230);
  assert.ok(telemetry.totalCurrentAmps > 0.85); // Greater than idle
  assert.ok(telemetry.batteryVoltage > 11.5 && telemetry.batteryVoltage <= 12.6);
  assert.ok(telemetry.totalPowerWatts > 10);
  assert.ok(telemetry.leftTorqueNcm > 0);
});

test('computeVelocitiesFromWheelPowers maps differential motor powers accurately', () => {
  // Equal forward power -> straight line
  const straight = computeVelocitiesFromWheelPowers(0.5, 0.5, 0.8, 0.135);
  assert.ok(Math.abs(straight.linearVelocity - 0.4) < 1e-6);
  assert.equal(straight.angularVelocity, 0);

  // Spin left -> left backward, right forward -> positive angularVelocity
  const spinLeft = computeVelocitiesFromWheelPowers(-0.5, 0.5, 0.8, 0.135);
  assert.equal(spinLeft.linearVelocity, 0);
  assert.ok(spinLeft.angularVelocity > 0);

  // Clamping above 1.0 or below -1.0
  const clamped = computeVelocitiesFromWheelPowers(2.5, -2.5, 0.7, 0.135);
  const exactMax = computeVelocitiesFromWheelPowers(1.0, -1.0, 0.7, 0.135);
  assert.equal(clamped.linearVelocity, exactMax.linearVelocity);
  assert.equal(clamped.angularVelocity, exactMax.angularVelocity);
});

test('computeLidarSectors summarizes front, left, right, back, and min distances', () => {
  const scans: LidarScanPoint[] = [
    { angle: 0, distance: 1.2, hit: true }, // front
    { angle: Math.PI / 2, distance: 0.75, hit: true }, // left
    { angle: -Math.PI / 2, distance: 2.4, hit: true }, // right
    { angle: Math.PI, distance: 3.1, hit: true }, // back
    { angle: 0.15, distance: 6.0, hit: false }, // miss -> maxRange
  ];
  const sectors = computeLidarSectors(scans, 6.0);
  assert.equal(sectors.front, 1.2);
  assert.equal(sectors.left, 0.75);
  assert.equal(sectors.right, 2.4);
  assert.equal(sectors.back, 3.1);
  assert.equal(sectors.min, 0.75);

  const empty = computeLidarSectors([], 6.0);
  assert.equal(empty.front, 6.0);
  assert.equal(empty.min, 6.0);
});

test('computeTrackLineError detects centered line vs left/right offset on 5-channel IR bar', () => {
  // Centered on spawn runway at (0, -2.0) heading north (0)
  const centered = computeTrackLineError(0, -2.0, 0);
  assert.equal(centered.onTrack, true);
  assert.ok(centered.sensors[2] > 0.9);
  assert.ok(Math.abs(centered.lineError) < 0.05);

  // Robot shifted slightly left of center line -> centerline is to the RIGHT (+lineError)
  const shiftedLeft = computeTrackLineError(-0.04, -2.0, 0);
  assert.ok(shiftedLeft.lineError > 0.15);
  assert.ok(shiftedLeft.sensors[4] > shiftedLeft.sensors[0]);

  // Robot on East straightaway (x = 7.4, z = 0) facing South (+Z => heading = PI)
  const onEastLoop = computeTrackLineError(7.4, 0, Math.PI);
  assert.equal(onEastLoop.onTrack, true);
  assert.ok(onEastLoop.distanceToLine < 0.02);
});

test('computeCircleWheelPowers produces exact turning radius differential speeds', () => {
  const { leftPower, rightPower } = computeCircleWheelPowers(1.0, 0.7, DEFAULT_JETBOT_CONFIG.wheelBase);
  assert.ok(rightPower > leftPower);
  const vel = computeVelocitiesFromWheelPowers(leftPower, rightPower, 0.7, DEFAULT_JETBOT_CONFIG.wheelBase);
  const actualRadius = vel.linearVelocity / vel.angularVelocity;
  assert.ok(Math.abs(actualRadius - 1.0) < 0.01);

  // Negative radius curves clockwise (right turn: leftPower > rightPower)
  const cw = computeCircleWheelPowers(-1.0, 0.7, DEFAULT_JETBOT_CONFIG.wheelBase);
  assert.ok(cw.leftPower > cw.rightPower);
});

test('computeLineFollowingAndAvoidance prioritizes obstacle dodging then resumes line following', () => {
  const clearScan: LidarScanPoint[] = [{ angle: 0, distance: 3.0, hit: true }];
  const followDec = computeLineFollowingAndAvoidance(-0.04, -2.0, 0, clearScan, true, true);
  assert.equal(followDec.status, 'LINE_FOLLOWING');
  // Since robot is left of centerline, it steers right (negative angularSpeed)
  assert.ok(followDec.angularSpeed < 0);

  const blockedScan: LidarScanPoint[] = [
    { angle: 0, distance: 0.35, hit: true },
    { angle: Math.PI / 3, distance: 2.2, hit: true },
    { angle: -Math.PI / 3, distance: 0.4, hit: true },
  ];
  const dodgeDec = computeLineFollowingAndAvoidance(0, -2.0, 0, blockedScan, true, true);
  assert.equal(dodgeDec.status, 'AVOIDING_LEFT');
  assert.ok(dodgeDec.angularSpeed > 0);
});

