/**
 * Pure kinematics and LiDAR algorithms for Waveshare JetBot differential drive simulation.
 */

export interface RobotState {
  x: number; // meters
  z: number; // meters
  heading: number; // radians (0 along -Z in Three.js world, yaw angle)
  linearVelocity: number; // m/s
  angularVelocity: number; // rad/s
  leftWheelAngle: number; // radians
  rightWheelAngle: number; // radians
  casterAngle: number; // radians
}

export interface RobotConfig {
  wheelBase: number; // distance between left and right wheels (meters, ~0.13m for JetBot)
  wheelRadius: number; // radius of wheels (meters, ~0.032m for 65mm wheels)
  maxLinearSpeed: number; // m/s (approx 0.5 m/s)
  maxAngularSpeed: number; // rad/s (approx 3.0 rad/s)
}

export const DEFAULT_JETBOT_CONFIG: RobotConfig = {
  wheelBase: 0.135,
  wheelRadius: 0.0325,
  maxLinearSpeed: 0.6,
  maxAngularSpeed: 3.5,
};

export type DriveMode = 'ECO' | 'NORMAL' | 'SPORT' | 'TURBO';

export interface MotorTelemetry {
  leftRpm: number;
  rightRpm: number;
  leftTorqueNcm: number; // N*cm
  rightTorqueNcm: number;
  totalCurrentAmps: number; // A (battery draw)
  batteryVoltage: number; // V (3S LiPo)
  totalPowerWatts: number; // W
  motorTempCelsius: number; // °C
}

export interface DriveModeConfig {
  maxLinearSpeed: number; // m/s
  maxAngularSpeed: number; // rad/s
  accelerationRate: number; // m/s^2
  peakCurrentAmps: number; // A
}

export const DRIVE_MODES: Record<DriveMode, DriveModeConfig> = {
  ECO: {
    maxLinearSpeed: 0.35,
    maxAngularSpeed: 2.5,
    accelerationRate: 1.2,
    peakCurrentAmps: 1.2,
  },
  NORMAL: {
    maxLinearSpeed: 0.70,
    maxAngularSpeed: 4.2,
    accelerationRate: 2.2,
    peakCurrentAmps: 2.2,
  },
  SPORT: {
    maxLinearSpeed: 1.10,
    maxAngularSpeed: 6.2,
    accelerationRate: 3.5,
    peakCurrentAmps: 3.4,
  },
  TURBO: {
    maxLinearSpeed: 1.65,
    maxAngularSpeed: 8.5,
    accelerationRate: 5.5,
    peakCurrentAmps: 5.0,
  },
};

/**
 * Calculates differential drive wheel angular velocities from desired linear & angular robot velocities.
 */
export function computeWheelVelocities(
  linearVelocity: number,
  angularVelocity: number,
  config: RobotConfig = DEFAULT_JETBOT_CONFIG
): { vLeft: number; vRight: number; omegaLeft: number; omegaRight: number } {
  // v_left = v - (omega * L) / 2
  // v_right = v + (omega * L) / 2
  const halfBase = config.wheelBase / 2;
  const vLeft = linearVelocity - angularVelocity * halfBase;
  const vRight = linearVelocity + angularVelocity * halfBase;

  const omegaLeft = vLeft / config.wheelRadius;
  const omegaRight = vRight / config.wheelRadius;

  return { vLeft, vRight, omegaLeft, omegaRight };
}

/**
 * Computes live motor telemetry (RPM, Torque, Current, Power, Temperature)
 */
export function computeMotorTelemetry(
  omegaLeft: number,
  omegaRight: number,
  linearVelocity: number,
  driveMode: DriveMode,
  currentTemp: number = 32.0,
  dt: number = 0.016
): MotorTelemetry {
  const radsToRpm = (Math.abs(omegaLeft) * 60) / (2 * Math.PI);
  const leftRpm = Math.round(radsToRpm);
  const rightRpm = Math.round((Math.abs(omegaRight) * 60) / (2 * Math.PI));

  // Base idle electronics draw (Jetson Nano 5V/4A + RPLiDAR ~0.85A @ 12V)
  const idleCurrent = 0.85;
  const modeCfg = DRIVE_MODES[driveMode];

  // Dynamic motor load current
  const avgRpm = (leftRpm + rightRpm) / 2;
  const loadFactor = Math.min(1.0, avgRpm / 480);
  const motorCurrent = loadFactor * (modeCfg.peakCurrentAmps - idleCurrent);
  const totalCurrentAmps = parseFloat((idleCurrent + motorCurrent).toFixed(2));

  // 3S LiPo battery nominal 11.8V with slight sag under load
  const batteryVoltage = parseFloat((12.4 - totalCurrentAmps * 0.12).toFixed(2));
  const totalPowerWatts = parseFloat((batteryVoltage * totalCurrentAmps).toFixed(1));

  // Torque estimation (N*cm): stall torque ~12 N*cm at max power, nominal ~4-8 N*cm
  const leftTorqueNcm = parseFloat((1.5 + (leftRpm > 5 ? Math.min(10.5, (leftRpm / 450) * 8.5) : 0)).toFixed(1));
  const rightTorqueNcm = parseFloat((1.5 + (rightRpm > 5 ? Math.min(10.5, (rightRpm / 450) * 8.5) : 0)).toFixed(1));

  // Thermal model: ambient 28C, max ~58C under heavy Turbo run
  const targetTemp = 28.0 + (totalPowerWatts / 50.0) * 28.0;
  const thermalRate = dt * (targetTemp > currentTemp ? 0.35 : 0.15);
  const motorTempCelsius = parseFloat((currentTemp + (targetTemp - currentTemp) * thermalRate).toFixed(1));

  return {
    leftRpm,
    rightRpm,
    leftTorqueNcm,
    rightTorqueNcm,
    totalCurrentAmps,
    batteryVoltage,
    totalPowerWatts,
    motorTempCelsius,
  };
}

/**
 * Updates robot pose given input velocities over time delta dt.
 */
export function updateRobotPose(
  currentState: RobotState,
  targetLinearVelocity: number,
  targetAngularVelocity: number,
  dt: number,
  config: RobotConfig = DEFAULT_JETBOT_CONFIG
): RobotState {
  const clampedLinear = Math.max(
    -config.maxLinearSpeed,
    Math.min(config.maxLinearSpeed, targetLinearVelocity)
  );
  const clampedAngular = Math.max(
    -config.maxAngularSpeed,
    Math.min(config.maxAngularSpeed, targetAngularVelocity)
  );

  // Wheel velocities
  const { omegaLeft, omegaRight } = computeWheelVelocities(
    clampedLinear,
    clampedAngular,
    config
  );

  // Update wheel rotations
  const leftWheelAngle = currentState.leftWheelAngle + omegaLeft * dt;
  const rightWheelAngle = currentState.rightWheelAngle + omegaRight * dt;

  // Caster wheel trails behind heading velocity
  const casterAngle = clampedAngular !== 0 ? -Math.sign(clampedAngular) * Math.min(Math.PI / 4, Math.abs(clampedAngular) * 0.3) : 0;

  // New heading
  const newHeading = currentState.heading + clampedAngular * dt;

  // Displacement in 3D world (forward is [ -sin(heading), 0, -cos(heading) ])
  const distance = clampedLinear * dt;
  const dx = -Math.sin(newHeading) * distance;
  const dz = -Math.cos(newHeading) * distance;

  return {
    x: currentState.x + dx,
    z: currentState.z + dz,
    heading: newHeading,
    linearVelocity: clampedLinear,
    angularVelocity: clampedAngular,
    leftWheelAngle,
    rightWheelAngle,
    casterAngle,
  };
}

/**
 * LiDAR Sector Analysis for Autonomous Navigation
 */
export interface LidarScanPoint {
  angle: number; // radians (0 = front, PI/2 = left, -PI/2 = right, PI = back)
  distance: number; // meters
  hit: boolean;
}

export interface ObstacleAvoidanceDecision {
  linearSpeed: number;
  angularSpeed: number;
  status: 'CLEAR' | 'AVOIDING_LEFT' | 'AVOIDING_RIGHT' | 'REVERSING' | 'SEARCHING';
  minDistance: number;
}

export function computeObstacleAvoidance(
  scanPoints: LidarScanPoint[],
  safeDistance = 0.45,
  criticalDistance = 0.22
): ObstacleAvoidanceDecision {
  if (!scanPoints || scanPoints.length === 0) {
    return { linearSpeed: 0.2, angularSpeed: 0, status: 'SEARCHING', minDistance: Infinity };
  }

  let frontMin = Infinity;
  let leftMin = Infinity;
  let rightMin = Infinity;

  for (const pt of scanPoints) {
    if (!pt.hit) continue;

    // Normalize angle to [-PI, PI]
    let a = pt.angle;
    while (a > Math.PI) a -= Math.PI * 2;
    while (a < -Math.PI) a += Math.PI * 2;

    const d = pt.distance;

    // Front sector: -35 deg to +35 deg
    if (Math.abs(a) < (35 * Math.PI) / 180) {
      if (d < frontMin) frontMin = d;
    }
    // Left sector: 20 deg to 85 deg
    else if (a >= (20 * Math.PI) / 180 && a < (85 * Math.PI) / 180) {
      if (d < leftMin) leftMin = d;
    }
    // Right sector: -85 deg to -20 deg
    else if (a <= (-20 * Math.PI) / 180 && a > (-85 * Math.PI) / 180) {
      if (d < rightMin) rightMin = d;
    }
  }

  const overallMin = Math.min(frontMin, leftMin, rightMin);

  // Critical distance -> emergency reverse and turn away
  if (frontMin < criticalDistance) {
    const turnDir = leftMin > rightMin ? 1 : -1;
    return {
      linearSpeed: -0.15,
      angularSpeed: turnDir * 2.0,
      status: 'REVERSING',
      minDistance: overallMin,
    };
  }

  // Obstacle ahead -> steer towards the more open side
  if (frontMin < safeDistance) {
    const turnLeft = leftMin >= rightMin;
    return {
      linearSpeed: 0.1,
      angularSpeed: turnLeft ? 1.8 : -1.8,
      status: turnLeft ? 'AVOIDING_LEFT' : 'AVOIDING_RIGHT',
      minDistance: overallMin,
    };
  }

  // Side proximity warnings
  if (leftMin < criticalDistance) {
    return {
      linearSpeed: 0.18,
      angularSpeed: -1.2, // turn right
      status: 'AVOIDING_RIGHT',
      minDistance: overallMin,
    };
  }

  if (rightMin < criticalDistance) {
    return {
      linearSpeed: 0.18,
      angularSpeed: 1.2, // turn left
      status: 'AVOIDING_LEFT',
      minDistance: overallMin,
    };
  }

  // Path is clear
  return {
    linearSpeed: 0.35,
    angularSpeed: 0,
    status: 'CLEAR',
    minDistance: overallMin,
  };
}

/**
 * Converts normalized differential wheel powers (-1..1 for left and right motors)
 * into robot linear (m/s) and angular (rad/s) velocities.
 */
export function computeVelocitiesFromWheelPowers(
  leftPower: number,
  rightPower: number,
  maxWheelLinearSpeed: number,
  wheelBase: number = DEFAULT_JETBOT_CONFIG.wheelBase
): { linearVelocity: number; angularVelocity: number } {
  const clampedL = Math.max(-1, Math.min(1, leftPower));
  const clampedR = Math.max(-1, Math.min(1, rightPower));
  const vLeft = clampedL * maxWheelLinearSpeed;
  const vRight = clampedR * maxWheelLinearSpeed;

  const linearVelocity = (vLeft + vRight) / 2;
  const angularVelocity = (vRight - vLeft) / wheelBase;

  return { linearVelocity, angularVelocity };
}

export interface LidarSectors {
  front: number;
  left: number;
  right: number;
  back: number;
  min: number;
}

/**
 * Summarizes 360° RPLiDAR scan points into cardinal distance sectors (meters).
 */
export function computeLidarSectors(scanPoints: LidarScanPoint[], maxRange = 6.0): LidarSectors {
  if (!scanPoints || scanPoints.length === 0) {
    return { front: maxRange, left: maxRange, right: maxRange, back: maxRange, min: maxRange };
  }

  let front = maxRange;
  let left = maxRange;
  let right = maxRange;
  let back = maxRange;
  let min = maxRange;

  for (const pt of scanPoints) {
    const d = pt.hit ? pt.distance : maxRange;
    if (d < min) min = d;

    let a = pt.angle;
    while (a > Math.PI) a -= Math.PI * 2;
    while (a < -Math.PI) a += Math.PI * 2;

    const deg = (a * 180) / Math.PI;
    if (Math.abs(deg) <= 35) {
      if (d < front) front = d;
    } else if (deg > 35 && deg <= 135) {
      if (d < left) left = d;
    } else if (deg < -35 && deg >= -135) {
      if (d < right) right = d;
    } else {
      if (d < back) back = d;
    }
  }

  return { front, left, right, back, min };
}

export const TRACK_LOOP_HALF_EXTENT = 7.4;
export const TRACK_LOOP_CORNER_RADIUS = 3.2;

export interface TrackSensorReading {
  sensors: [number, number, number, number, number]; // 5 IR sensors left-to-right (0..1)
  lineError: number; // normalized [-1, +1]: + means line is to right, - means line is to left
  lateralOffsetMeters: number; // signed distance to centerline (+ right, - left)
  headingErrorRad: number; // angle difference from desired tangent (+ = steer left)
  distanceToLine: number; // unsigned distance from front IR bar to nearest centerline (meters)
  onTrack: boolean;
}

export interface LineAndObstacleDecision extends Omit<ObstacleAvoidanceDecision, 'status'> {
  status:
    | 'CLEAR'
    | 'AVOIDING_LEFT'
    | 'AVOIDING_RIGHT'
    | 'REVERSING'
    | 'SEARCHING'
    | 'LINE_FOLLOWING'
    | 'SEEKING_LINE';
  lineReading?: TrackSensorReading;
}

function normalizeAngle(rad: number): number {
  let a = rad;
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

/**
 * Evaluates closest point and clockwise tangent on the 5D circuit loop (or central spawn runway).
 */
function sampleTrackCenterline(px: number, pz: number, heading: number): {
  cx: number;
  cz: number;
  tx: number;
  tz: number;
} {
  // While inside central north-south spawn runway (connecting (0,0) onto North straightaway at z=-7.4)
  if (Math.abs(px) < 1.35 && pz > -6.5 && pz < 6.6) {
    // Smoothly curve right into the clockwise North straightaway as robot approaches z = -6.5
    if (pz <= -5.2) {
      const blend = Math.min(1, (-5.2 - pz) / 1.3);
      const tx = blend;
      const tz = -(1 - blend);
      const len = Math.hypot(tx, tz) || 1;
      return { cx: blend * 0.4, cz: pz, tx: tx / len, tz: tz / len };
    }
    return { cx: 0, cz: pz, tx: 0, tz: -1 };
  }

  // Outer rounded-square loop: half-extent E = 7.4m, corner radius R = 3.2m
  const E = TRACK_LOOP_HALF_EXTENT;
  const R = TRACK_LOOP_CORNER_RADIUS;
  const C = E - R; // 4.2m inner core edge

  const ax = Math.abs(px);
  const az = Math.abs(pz);

  // Determine closest point and clockwise tangent along rounded square
  let cx = px;
  let cz = pz;
  let tx = 1;
  let tz = 0;

  if (ax > C && az > C) {
    // Corner quarter-circle arcs
    const sx = px >= 0 ? 1 : -1;
    const sz = pz >= 0 ? 1 : -1;
    const arcCx = sx * C;
    const arcCz = sz * C;
    const vx = px - arcCx;
    const vz = pz - arcCz;
    const dist = Math.hypot(vx, vz) || 1;
    const nx = vx / dist;
    const nz = vz / dist;
    cx = arcCx + nx * R;
    cz = arcCz + nz * R;
    // Clockwise tangent around origin in (X, Z) where -Z is North and +X is East:
    // North -> +X, East -> +Z, South -> -X, West -> -Z => tangent = (-nz, nx)
    tx = -nz;
    tz = nx;
  } else {
    // Four straightaways: choose closest edge (or matching direction at diagonals)
    const distNorth = Math.abs(pz + E);
    const distSouth = Math.abs(pz - E);
    const distEast = Math.abs(px - E);
    const distWest = Math.abs(px + E);
    const minEdge = Math.min(distNorth, distSouth, distEast, distWest);

    if (minEdge === distNorth) {
      cx = Math.max(-C, Math.min(C, px));
      cz = -E;
      tx = 1;
      tz = 0;
    } else if (minEdge === distEast) {
      cx = E;
      cz = Math.max(-C, Math.min(C, pz));
      tx = 0;
      tz = 1;
    } else if (minEdge === distSouth) {
      cx = Math.max(-C, Math.min(C, px));
      cz = E;
      tx = -1;
      tz = 0;
    } else {
      cx = -E;
      cz = Math.max(-C, Math.min(C, pz));
      tx = 0;
      tz = -1;
    }
  }

  // Flip tangent if robot is intentionally driving counter-clockwise along the loop
  const fwdX = -Math.sin(heading);
  const fwdZ = -Math.cos(heading);
  if (fwdX * tx + fwdZ * tz < -0.55) {
    tx = -tx;
    tz = -tz;
  }

  return { cx, cz, tx, tz };
}

/**
 * Simulates a 5-channel underside IR optical line-sensor bar mounted on JetBot's front lip.
 */
export function computeTrackLineError(
  x: number,
  z: number,
  heading: number
): TrackSensorReading {
  const probeForward = 0.095;
  const sinH = Math.sin(heading);
  const cosH = Math.cos(heading);

  const px = x - sinH * probeForward;
  const pz = z - cosH * probeForward;

  // Robot right unit vector in (X, Z)
  const rightX = cosH;
  const rightZ = -sinH;

  const { cx, cz, tx, tz } = sampleTrackCenterline(px, pz, heading);

  const dx = cx - px;
  const dz = cz - pz;
  const distanceToLine = Math.hypot(dx, dz);

  // Signed lateral offset (+ means centerline is to the right of nose)
  const lateralOffsetMeters = dx * rightX + dz * rightZ;

  // Desired heading angle from tangent (remember heading 0 -> (0, -1), +h -> left (-X))
  // Since forward = (-sin(h), -cos(h)), h_tangent = atan2(-tx, -tz)
  const tangentHeading = Math.atan2(-tx, -tz);
  const headingErrorRad = normalizeAngle(tangentHeading - heading);

  // 5 IR sensors across front bumper at [-3.6cm, -1.8cm, 0, +1.8cm, +3.6cm]
  const offsets = [-0.036, -0.018, 0, 0.018, 0.036];
  const sensors: [number, number, number, number, number] = [0, 0, 0, 0, 0];
  let weightedSum = 0;
  let totalWeight = 0;

  for (let i = 0; i < 5; i++) {
    // Distance from sensor i to centerline along lateral axis + perpendicular distance
    const sensorLatDist = lateralOffsetMeters - offsets[i];
    const sensorDist = Math.hypot(sensorLatDist, Math.max(0, distanceToLine - Math.abs(lateralOffsetMeters)));
    const val = Math.exp(-(sensorDist * sensorDist) / (2 * 0.024 * 0.024));
    const rounded = parseFloat(val.toFixed(3));
    sensors[i] = rounded;
    weightedSum += (i - 2) * rounded;
    totalWeight += rounded;
  }

  const onTrack = distanceToLine < 0.14;
  // Smooth normalized error [-1, +1] blending IR array centroid when on line and lateral metric when wider
  const irNormalized = totalWeight > 0.08 ? weightedSum / (2 * totalWeight) : 0;
  const metricNormalized = Math.max(-1, Math.min(1, lateralOffsetMeters / 0.12));
  const lineError = parseFloat((onTrack ? irNormalized * 0.55 + metricNormalized * 0.45 : metricNormalized).toFixed(3));

  return {
    sensors,
    lineError,
    lateralOffsetMeters,
    headingErrorRad,
    distanceToLine,
    onTrack,
  };
}

/**
 * Computes normalized differential motor powers (leftPower, rightPower in [-1, 1])
 * for driving a circle of radius `radiusMeters` (+ = CCW left, - = CW right).
 */
export function computeCircleWheelPowers(
  radiusMeters: number,
  speedPower: number = 0.65,
  wheelBase: number = DEFAULT_JETBOT_CONFIG.wheelBase
): { leftPower: number; rightPower: number } {
  const clampedSpeed = Math.max(-1, Math.min(1, speedPower));
  if (!Number.isFinite(radiusMeters) || Math.abs(radiusMeters) < 0.01) {
    // Tight spin in place if radius ~ 0
    const dir = radiusMeters >= 0 ? 1 : -1;
    return { leftPower: -dir * clampedSpeed, rightPower: dir * clampedSpeed };
  }

  const halfRatio = wheelBase / (2 * radiusMeters);
  const rawLeft = 1 - halfRatio;
  const rawRight = 1 + halfRatio;
  const maxMag = Math.max(Math.abs(rawLeft), Math.abs(rawRight), 1e-6);
  const scale = clampedSpeed / maxMag;

  return {
    leftPower: parseFloat((rawLeft * scale).toFixed(4)),
    rightPower: parseFloat((rawRight * scale).toFixed(4)),
  };
}

/**
 * Unified autonomous navigation combining LiDAR obstacle avoidance and 5D IR line following.
 */
export function computeLineFollowingAndAvoidance(
  x: number,
  z: number,
  heading: number,
  scanPoints: LidarScanPoint[],
  enableLineFollowing: boolean,
  enableObstacleAvoidance: boolean
): LineAndObstacleDecision {
  const avoidance = computeObstacleAvoidance(scanPoints, 0.55, 0.24);
  const lineReading = enableLineFollowing ? computeTrackLineError(x, z, heading) : undefined;

  if (
    enableObstacleAvoidance &&
    (avoidance.status === 'REVERSING' ||
      avoidance.status === 'AVOIDING_LEFT' ||
      avoidance.status === 'AVOIDING_RIGHT')
  ) {
    return {
      ...avoidance,
      lineReading,
    };
  }

  if (enableLineFollowing && lineReading) {
    // Steer toward centerline when far, or blend lateral + tangent heading PID when near track
    const lateralGain = 3.2;
    const headingGain = 1.65;
    let rawAngular: number;
    let speed: number;

    if (lineReading.distanceToLine > 0.25) {
      // Seeking back onto track curve
      rawAngular = -Math.sign(lineReading.lateralOffsetMeters) * Math.min(2.0, Math.abs(lineReading.lateralOffsetMeters) * 2.5);
      speed = 0.26;
    } else {
      rawAngular = -lineReading.lateralOffsetMeters * lateralGain + lineReading.headingErrorRad * headingGain;
      const sharpness = Math.min(1, Math.abs(rawAngular) / 2.2);
      speed = 0.36 * (1 - 0.35 * sharpness);
    }

    const angularSpeed = Math.max(-2.2, Math.min(2.2, rawAngular));

    return {
      linearSpeed: speed,
      angularSpeed,
      status: lineReading.onTrack ? 'LINE_FOLLOWING' : 'SEEKING_LINE',
      minDistance: avoidance.minDistance,
      lineReading,
    };
  }

  return {
    ...avoidance,
    lineReading,
  };
}
