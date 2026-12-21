import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { JetBotMaterials } from './materials';

export interface JetBotModelParts {
  rootGroup: THREE.Group;
  chassisPivot: THREE.Group;
  chassisTier: THREE.Group;
  driverTier: THREE.Group;
  jetsonTier: THREE.Group;
  lidarDeckTier: THREE.Group;
  lidarHead: THREE.Group;
  leftWheelGroup: THREE.Group;
  rightWheelGroup: THREE.Group;
  casterGroup: THREE.Group;
  casterFork: THREE.Group;
  cameraGroup: THREE.Group;
  ribbonMesh: THREE.Mesh;
  lidarLaserLine: THREE.Line;
  materials: JetBotMaterials;
  leftEncoderDisc: THREE.Group;
  rightEncoderDisc: THREE.Group;
  headlightGroup: THREE.Group;
  underglowLight: THREE.PointLight;
  setExplodedProgress: (p: number) => void;
  updateWheelRotations: (leftAngle: number, rightAngle: number, casterAngle: number) => void;
  updateLidarRotation: (angle: number) => void;
  setChassisColor: (hex: string) => void;
  setHeadlights: (enabled: boolean, highBeam?: boolean) => void;
  setUnderglowColor: (hex: string) => void;
  setSuspensionTilt: (pitchRad: number, rollRad: number) => void;
  updateLineSensors: (weights: number[]) => void;
}

/**
 * Helper to create a clean hollow metallic I/O port shield with dark interior cavity & colored tongue
 */
function createIoPort(
  w: number,
  h: number,
  d: number,
  shieldMat: THREE.Material,
  cavityMat: THREE.Material,
  tongueMat?: THREE.Material,
  tongueColorOffset = 0
): THREE.Group {
  const g = new THREE.Group();
  const outer = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), shieldMat);
  outer.castShadow = true;
  g.add(outer);

  const cavity = new THREE.Mesh(new THREE.BoxGeometry(w * 0.84, h * 0.72, 0.002), cavityMat);
  cavity.position.x = -w * 0.09; // protruding slightly outward along -X
  g.add(cavity);

  if (tongueMat) {
    const tongue = new THREE.Mesh(new THREE.BoxGeometry(w * 0.65, h * 0.22, d * 0.74), tongueMat);
    tongue.position.set(-w * 0.1, tongueColorOffset, 0);
    g.add(tongue);
  }
  return g;
}

/**
 * Procedurally creates a 1:1 photo-accurate 3D Waveshare JetBot AI Kit + RPLiDAR A1 robot.
 */
export function createJetBot3DModel(materials: JetBotMaterials): JetBotModelParts {
  const rootGroup = new THREE.Group();
  rootGroup.name = 'JetBot_Robot';

  // Suspension micro-tilt pivot for dynamic 5D acceleration/turning weight transfer
  const chassisPivot = new THREE.Group();
  chassisPivot.name = 'JetBot_Suspension_Pivot';
  rootGroup.add(chassisPivot);

  const chassisTier = new THREE.Group();
  chassisTier.name = 'Chassis_Tier';

  const driverTier = new THREE.Group();
  driverTier.name = 'Driver_Board_Tier';

  const jetsonTier = new THREE.Group();
  jetsonTier.name = 'Jetson_Nano_Tier';

  const lidarDeckTier = new THREE.Group();
  lidarDeckTier.name = 'Lidar_Deck_Tier';

  const wheelRadius = 0.0325; // 65mm diameter tire
  const wheelWidth = 0.026;
  const chassisBaseY = 0.041; // Green plate sits ~8.5mm above wheel axle center (matching photo!)

  // -------------------------------------------------------------
  // 1. CHASSIS TIER (Sparkly Green Anodized Base Plate & Dual Casters)
  // -------------------------------------------------------------
  const chassisRadius = 0.099;
  const chassisShape = new THREE.Shape();
  const wheelCutoutL = 0.074;
  const segments = 80;

  chassisShape.moveTo(0, chassisRadius);
  for (let i = 1; i <= segments; i++) {
    const angle = (i / segments) * Math.PI * 2;
    let x = Math.sin(angle) * chassisRadius;
    let z = Math.cos(angle) * chassisRadius;

    if (x > 0.055 && Math.abs(z) < wheelCutoutL / 2) {
      x = 0.055;
    } else if (x < -0.055 && Math.abs(z) < wheelCutoutL / 2) {
      x = -0.055;
    }
    chassisShape.lineTo(x, z);
  }

  const chassisGeo = new THREE.ExtrudeGeometry(chassisShape, {
    depth: 0.0026,
    bevelEnabled: true,
    bevelSegments: 4,
    steps: 1,
    bevelSize: 0.0008,
    bevelThickness: 0.0007,
  });
  chassisGeo.center();
  chassisGeo.rotateX(Math.PI / 2);

  const chassisMesh = new THREE.Mesh(chassisGeo, materials.chassis);
  chassisMesh.castShadow = true;
  chassisMesh.receiveShadow = true;
  chassisTier.add(chassisMesh);
  chassisTier.position.y = chassisBaseY;

  // Countersunk silver Phillips screws on green deck (front/rear caster plates + standoffs + camera bracket)
  const screwHeadGeo = new THREE.CylinderGeometry(0.0025, 0.0025, 0.0012, 12);
  const screwPositions: [number, number, number][] = [
    // Front caster 4 screws
    [-0.012, 0.0022, -0.062],
    [0.012, 0.0022, -0.062],
    [-0.012, 0.0022, -0.078],
    [0.012, 0.0022, -0.078],
    // Rear caster 4 screws
    [-0.012, 0.0022, 0.062],
    [0.012, 0.0022, 0.062],
    [-0.012, 0.0022, 0.078],
    [0.012, 0.0022, 0.078],
    // Front camera bracket 2 screws
    [-0.011, 0.0052, -0.089],
    [0.011, 0.0052, -0.089],
    // Standoff top screws
    [-0.038, 0.0022, -0.042],
    [0.038, 0.0022, -0.042],
    [-0.038, 0.0022, 0.036],
    [0.038, 0.0022, 0.036],
  ];
  for (const [sx, sy, sz] of screwPositions) {
    const screw = new THREE.Mesh(screwHeadGeo, materials.usbSilver);
    screw.position.set(sx, sy, sz);
    chassisTier.add(screw);
  }

  // Helper to construct stamped galvanized steel swivel caster assembly touching y=0
  function createSwivelCaster(zPos: number): { group: THREE.Group; fork: THREE.Group } {
    const cGroup = new THREE.Group();
    cGroup.position.set(0, -0.002, zPos);

    // Top mounting plate bolted under chassis
    const plate = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.0025, 0.024), materials.casterMetal);
    plate.position.y = -0.0012;
    cGroup.add(plate);

    // Swivel turret collar
    const turret = new THREE.Mesh(new THREE.CylinderGeometry(0.0085, 0.009, 0.004, 16), materials.casterMetal);
    turret.position.y = -0.004;
    cGroup.add(turret);

    const fork = new THREE.Group();
    fork.position.y = -0.006;

    // Angled U-bracket fork crown + twin side arms
    const forkCrown = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.003, 0.014), materials.casterMetal);
    forkCrown.position.set(0, -0.002, 0.003);
    fork.add(forkCrown);

    const forkArmGeo = new THREE.BoxGeometry(0.0025, 0.022, 0.014);
    const armL = new THREE.Mesh(forkArmGeo, materials.casterMetal);
    armL.position.set(-0.0085, -0.011, 0.006);
    armL.rotation.x = -0.35;
    const armR = new THREE.Mesh(forkArmGeo, materials.casterMetal);
    armR.position.set(0.0085, -0.011, 0.006);
    armR.rotation.x = -0.35;
    fork.add(armL, armR);

    // Flat cylindrical rubber caster wheel touching y=0 (chassisBaseY=0.041 -> -0.002 -0.006 -0.021 - 0.012 = 0.000!)
    const wheelGeo = new THREE.CylinderGeometry(0.012, 0.012, 0.010, 24);
    wheelGeo.rotateZ(Math.PI / 2);
    const wheel = new THREE.Mesh(wheelGeo, materials.casterWheel);
    wheel.position.set(0, -0.021, 0.010);
    wheel.castShadow = true;
    fork.add(wheel);

    // Silver axle rivet through caster wheel
    const axleGeo = new THREE.CylinderGeometry(0.0028, 0.0028, 0.021, 12);
    axleGeo.rotateZ(Math.PI / 2);
    const axle = new THREE.Mesh(axleGeo, materials.usbSilver);
    axle.position.set(0, -0.021, 0.010);
    fork.add(axle);

    cGroup.add(fork);
    return { group: cGroup, fork };
  }

  const frontCaster = createSwivelCaster(-0.070);
  const casterGroup = frontCaster.group;
  const casterFork = frontCaster.fork;
  chassisTier.add(casterGroup);

  const rearCaster = createSwivelCaster(0.070);
  chassisTier.add(rearCaster.group);

  // 4 Lower Brass Hex Standoffs (chassis -> driver board)
  const lowerStandoffGeo = new THREE.CylinderGeometry(0.0032, 0.0032, 0.021, 6);
  const standoffXY: [number, number][] = [
    [-0.038, -0.042],
    [0.038, -0.042],
    [-0.038, 0.036],
    [0.038, 0.036],
  ];
  for (const [sx, sz] of standoffXY) {
    const standoff = new THREE.Mesh(lowerStandoffGeo, materials.brassStandoff);
    standoff.position.set(sx, 0.0115, sz);
    standoff.castShadow = true;
    chassisTier.add(standoff);
  }

  // Dual Rear Wi-Fi / Bluetooth Antennas mounted on rear green deck corners (matching photo!)
  const smaBaseGeo = new THREE.CylinderGeometry(0.0042, 0.0045, 0.007, 6);
  const smaCollarGeo = new THREE.CylinderGeometry(0.0048, 0.0048, 0.008, 16);
  const antBaseSleeveGeo = new THREE.CylinderGeometry(0.0052, 0.0048, 0.024, 16);
  const antRodGeo = new THREE.CylinderGeometry(0.0026, 0.0044, 0.132, 16);
  antRodGeo.translate(0, 0.078, 0);

  for (const dirX of [-1, 1]) {
    const antGroup = new THREE.Group();
    antGroup.position.set(dirX * 0.056, 0.002, 0.062);

    const smaHex = new THREE.Mesh(smaBaseGeo, materials.brassStandoff);
    smaHex.position.y = 0.0035;
    antGroup.add(smaHex);

    const wandGroup = new THREE.Group();
    wandGroup.position.y = 0.006;
    wandGroup.rotation.z = -dirX * 0.14;
    wandGroup.rotation.x = 0.16;

    const collar = new THREE.Mesh(smaCollarGeo, materials.antenna);
    collar.position.y = 0.004;
    const sleeve = new THREE.Mesh(antBaseSleeveGeo, materials.antenna);
    sleeve.position.y = 0.018;
    const rod = new THREE.Mesh(antRodGeo, materials.antenna);
    rod.castShadow = true;

    wandGroup.add(collar, sleeve, rod);
    antGroup.add(wandGroup);
    chassisTier.add(antGroup);

    // Thin curved black coaxial pigtail wire looping from SMA jack under deck up to Jetson Wi-Fi card
    const coaxCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(dirX * 0.056, -0.002, 0.062),
      new THREE.Vector3(dirX * 0.064, -0.007, 0.078),
      new THREE.Vector3(dirX * 0.044, 0.012, 0.066),
      new THREE.Vector3(dirX * 0.028, 0.036, 0.044),
    ]);
    const coaxGeo = new THREE.TubeGeometry(coaxCurve, 18, 0.0008, 6, false);
    const coaxMesh = new THREE.Mesh(coaxGeo, materials.antenna);
    chassisTier.add(coaxMesh);
  }

  // -------------------------------------------------------------
  // 2. DRIVER BOARD TIER (Waveshare Expansion Board, Knobs, Buttons, Motors)
  // -------------------------------------------------------------
  driverTier.position.y = chassisBaseY + 0.022;

  const driverPcbGeo = new THREE.BoxGeometry(0.094, 0.0022, 0.108);
  const driverPcb = new THREE.Mesh(driverPcbGeo, materials.pcbBoard);
  driverPcb.castShadow = true;
  driverPcb.receiveShadow = true;
  driverTier.add(driverPcb);

  // Side overhang Waveshare "W" OLED/USB bridge tab on left edge (-X)
  const wsTab = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.0022, 0.020), materials.pcbBoard);
  wsTab.position.set(-0.049, 0.001, 0.006);
  driverTier.add(wsTab);

  // Rotary Potentiometer Dial (-X front-left corner of driver board, matching photo)
  const potBase = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.003, 0.012), materials.antenna);
  potBase.position.set(-0.039, 0.0025, -0.038);
  const potKnob = new THREE.Mesh(new THREE.CylinderGeometry(0.0065, 0.0065, 0.004, 20), materials.antenna);
  potKnob.position.set(-0.039, 0.005, -0.038);
  driverTier.add(potBase, potKnob);

  // Two White Tactile Push-Buttons on left-rear of driver board (matching photo 1793003536883)
  for (const bz of [0.024, 0.036]) {
    const btnBase = new THREE.Mesh(new THREE.BoxGeometry(0.006, 0.003, 0.006), materials.usbSilver);
    btnBase.position.set(-0.042, 0.0025, bz);
    const btnCap = new THREE.Mesh(new THREE.BoxGeometry(0.004, 0.0025, 0.004), materials.ribbonCable);
    btnCap.position.set(-0.044, 0.003, bz);
    driverTier.add(btnBase, btnCap);
  }

  // Rear ON/OFF Toggle Slide Switch (+Z rear-left, matching photo 1793003536903)
  const switchBody = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.006, 0.008), materials.usbSilver);
  switchBody.position.set(-0.026, 0.004, 0.052);
  const switchToggle = new THREE.Mesh(new THREE.BoxGeometry(0.004, 0.005, 0.005), materials.ribbonCable);
  switchToggle.position.set(-0.024, 0.0045, 0.057);
  driverTier.add(switchBody, switchToggle);

  // Rear 12.6V DC Barrel Jack & White 3-pin JST Header
  const rearDcJack = createIoPort(0.009, 0.009, 0.012, materials.antenna, materials.portDarkInterior);
  rearDcJack.rotation.y = Math.PI / 2;
  rearDcJack.position.set(0.022, 0.005, 0.052);
  driverTier.add(rearDcJack);

  const rearJst = new THREE.Mesh(new THREE.BoxGeometry(0.009, 0.005, 0.007), materials.ribbonCable);
  rearJst.position.set(0.038, 0.004, 0.046);
  driverTier.add(rearJst);

  // Status LEDs (PWR green, CHG red)
  const ledGeo = new THREE.CylinderGeometry(0.0016, 0.0016, 0.0025, 10);
  const pwrLed = new THREE.Mesh(ledGeo, materials.ledGreen);
  pwrLed.position.set(0.034, 0.0025, 0.036);
  const chgLed = new THREE.Mesh(ledGeo, materials.ledRed);
  chgLed.position.set(0.028, 0.0025, 0.036);
  driverTier.add(pwrLed, chgLed);

  // 3x18650 Battery Holder Pack mounted underneath the driver board (visible in photo!)
  const batteryCradle = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.018, 0.072), materials.antenna);
  batteryCradle.position.set(0, -0.010, 0);
  batteryCradle.castShadow = true;
  driverTier.add(batteryCradle);

  const cellMat = new THREE.MeshStandardMaterial({ color: '#059669', roughness: 0.35, metalness: 0.2 });
  const cellGeo = new THREE.CylinderGeometry(0.009, 0.009, 0.064, 14);
  cellGeo.rotateX(Math.PI / 2);
  for (const cx of [-0.020, 0, 0.020]) {
    const cell = new THREE.Mesh(cellGeo, cellMat);
    cell.position.set(cx, -0.012, 0);
    driverTier.add(cell);
  }

  // Detailed DC Gearmotors + Optical Encoders
  const leftEncoderDisc = new THREE.Group();
  const rightEncoderDisc = new THREE.Group();

  function createDetailedMotor(isLeft: boolean): THREE.Group {
    const group = new THREE.Group();
    const dirX = isLeft ? -1 : 1;

    // Industrial Gearbox Housing
    const gearbox = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.021, 0.042), materials.motorGearbox);
    gearbox.position.set(dirX * 0.038, -0.028, 0);
    gearbox.castShadow = true;
    group.add(gearbox);

    // Brushed DC Motor Can
    const canGeo = new THREE.CylinderGeometry(0.009, 0.009, 0.030, 18);
    canGeo.rotateX(Math.PI / 2);
    const canMesh = new THREE.Mesh(canGeo, materials.motorCan);
    canMesh.position.set(dirX * 0.038, -0.028, 0.032);
    canMesh.castShadow = true;
    group.add(canMesh);

    const endbellGeo = new THREE.CylinderGeometry(0.0085, 0.0085, 0.005, 14);
    endbellGeo.rotateX(Math.PI / 2);
    const endbell = new THREE.Mesh(endbellGeo, materials.antenna);
    endbell.position.set(dirX * 0.038, -0.028, 0.049);
    group.add(endbell);

    // Steel L-Bracket + Output Brass Hex Shaft Coupler
    const bracket = new THREE.Mesh(new THREE.BoxGeometry(0.0035, 0.024, 0.034), materials.motorBracket);
    bracket.position.set(dirX * 0.049, -0.028, 0);
    group.add(bracket);

    const shaftGeo = new THREE.CylinderGeometry(0.0032, 0.0032, 0.018, 14);
    shaftGeo.rotateZ(Math.PI / 2);
    const shaft = new THREE.Mesh(shaftGeo, materials.brassStandoff);
    shaft.position.set(dirX * 0.058, -0.0305, 0);
    group.add(shaft);

    const hexHubGeo = new THREE.CylinderGeometry(0.0058, 0.0058, 0.009, 6);
    hexHubGeo.rotateZ(Math.PI / 2);
    const hexHub = new THREE.Mesh(hexHubGeo, materials.brassStandoff);
    hexHub.position.set(dirX * 0.064, -0.0305, 0);
    group.add(hexHub);

    // Optical Encoder Disc
    const encoderDisc = isLeft ? leftEncoderDisc : rightEncoderDisc;
    encoderDisc.position.set(dirX * 0.038, -0.028, -0.024);
    const discPlateGeo = new THREE.CylinderGeometry(0.013, 0.013, 0.0014, 24);
    discPlateGeo.rotateX(Math.PI / 2);
    encoderDisc.add(new THREE.Mesh(discPlateGeo, materials.encoderDisc));
    const slotGeo = new THREE.BoxGeometry(0.0016, 0.0045, 0.0018);
    for (let s = 0; s < 16; s++) {
      const theta = (s / 16) * Math.PI * 2;
      const slot = new THREE.Mesh(slotGeo, materials.usbSilver);
      slot.position.set(Math.cos(theta) * 0.010, Math.sin(theta) * 0.010, 0);
      slot.rotation.z = theta;
      encoderDisc.add(slot);
    }
    group.add(encoderDisc);

    return group;
  }

  driverTier.add(createDetailedMotor(true));
  driverTier.add(createDetailedMotor(false));

  // 4 Middle Brass Hex Standoffs (driver board -> Jetson Nano)
  const midStandoffGeo = new THREE.CylinderGeometry(0.0032, 0.0032, 0.019, 6);
  for (const [sx, sz] of standoffXY) {
    const standoff = new THREE.Mesh(midStandoffGeo, materials.brassStandoff);
    standoff.position.set(sx, 0.0105, sz);
    standoff.castShadow = true;
    driverTier.add(standoff);
  }

  // -------------------------------------------------------------
  // 3. JETSON NANO TIER (Cross-Finned Heatsink, Fan, Left I/O Ports, Rear 40-Pin GPIO)
  // -------------------------------------------------------------
  jetsonTier.position.y = chassisBaseY + 0.043;

  const jetsonPcb = new THREE.Mesh(new THREE.BoxGeometry(0.088, 0.0022, 0.102), materials.pcbBoard);
  jetsonPcb.castShadow = true;
  jetsonPcb.receiveShadow = true;
  jetsonTier.add(jetsonPcb);

  // Extruded Cross-Finned Black Aluminum Heatsink
  const heatsinkBase = new THREE.Mesh(new THREE.BoxGeometry(0.056, 0.008, 0.058), materials.jetsonHeatsink);
  heatsinkBase.position.set(0.004, 0.005, -0.004);
  heatsinkBase.castShadow = true;
  jetsonTier.add(heatsinkBase);

  const finGeo = new THREE.BoxGeometry(0.0018, 0.011, 0.056);
  for (let fx = -0.022; fx <= 0.030; fx += 0.0048) {
    const fin = new THREE.Mesh(finGeo, materials.jetsonHeatsink);
    fin.position.set(fx, 0.012, -0.004);
    jetsonTier.add(fin);
  }

  // 4010 Cooling Fan Frame + Angled Rotor Blades on top of Heatsink (visible beneath smoked acrylic)
  const fanGroup = new THREE.Group();
  fanGroup.position.set(0.004, 0.020, -0.004);
  const fanShroud = new THREE.Mesh(new THREE.BoxGeometry(0.040, 0.009, 0.040), materials.antenna);
  fanGroup.add(fanShroud);
  const fanHub = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.008, 16), materials.lidarTurret);
  fanGroup.add(fanHub);
  for (let b = 0; b < 7; b++) {
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.0015, 0.005), materials.lidarTurret);
    const ang = (b / 7) * Math.PI * 2;
    blade.position.set(Math.cos(ang) * 0.011, 0.001, Math.sin(ang) * 0.011);
    blade.rotation.y = -ang;
    blade.rotation.x = 0.45;
    fanGroup.add(blade);
  }
  jetsonTier.add(fanGroup);

  // Authentic Left-Edge (-X) Jetson Nano I/O Cluster (matching photos 1793003536863 & 1793003536883!)
  // Front-to-back along -X edge (x = -0.037):
  // 1) 5V DC Barrel Jack
  const jDcJack = createIoPort(0.012, 0.010, 0.009, materials.antenna, materials.portDarkInterior);
  jDcJack.position.set(-0.038, 0.006, -0.042);
  jetsonTier.add(jDcJack);

  // 2) Stacked HDMI + DisplayPort
  const hdmiBottom = createIoPort(0.014, 0.007, 0.015, materials.usbSilver, materials.portDarkInterior, materials.antenna);
  hdmiBottom.position.set(-0.037, 0.005, -0.026);
  const dpTop = createIoPort(0.014, 0.008, 0.015, materials.usbSilver, materials.portDarkInterior, materials.antenna);
  dpTop.position.set(-0.037, 0.014, -0.026);
  jetsonTier.add(hdmiBottom, dpTop);

  // 3) Dual Stacked Blue USB 3.0 Stacks (exact visual signature in photo!)
  for (const uz of [-0.007, 0.009]) {
    const usbLow = createIoPort(0.015, 0.007, 0.014, materials.usbSilver, materials.portDarkInterior, materials.usbBlue, 0.001);
    usbLow.position.set(-0.037, 0.005, uz);
    const usbHigh = createIoPort(0.015, 0.007, 0.014, materials.usbSilver, materials.portDarkInterior, materials.usbBlue, 0.001);
    usbHigh.position.set(-0.037, 0.014, uz);
    jetsonTier.add(usbLow, usbHigh);
  }

  // 4) RJ45 Gigabit Ethernet Jack + Amber/Green Link LEDs
  const rj45 = createIoPort(0.017, 0.013, 0.016, materials.usbSilver, materials.portDarkInterior);
  rj45.position.set(-0.036, 0.008, 0.027);
  const ethLedL = new THREE.Mesh(new THREE.BoxGeometry(0.0015, 0.002, 0.002), materials.ledGreen);
  ethLedL.position.set(-0.045, 0.003, 0.022);
  const ethLedR = new THREE.Mesh(new THREE.BoxGeometry(0.0015, 0.002, 0.002), materials.ledAmber);
  ethLedR.position.set(-0.045, 0.003, 0.032);
  jetsonTier.add(rj45, ethLedL, ethLedR);

  // 5) Micro-USB Port
  const microUsb = createIoPort(0.008, 0.004, 0.008, materials.usbSilver, materials.portDarkInterior);
  microUsb.position.set(-0.040, 0.004, 0.041);
  jetsonTier.add(microUsb);

  // Tucked Red / Yellow / Black Power Harness looping over the USB ports (matching photo 1793003536863!)
  const wireDefs: Array<{ color: string; zShift: number; yLift: number }> = [
    { color: '#dc2626', zShift: -0.003, yLift: 0.022 },
    { color: '#eab308', zShift: 0.001, yLift: 0.024 },
    { color: '#18181b', zShift: 0.005, yLift: 0.021 },
  ];
  for (const w of wireDefs) {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.032, 0.019, -0.018 + w.zShift),
      new THREE.Vector3(-0.030, w.yLift, 0.005 + w.zShift),
      new THREE.Vector3(-0.020, 0.024, 0.028 + w.zShift),
      new THREE.Vector3(0.010, 0.016, 0.040 + w.zShift),
    ]);
    const wGeo = new THREE.TubeGeometry(curve, 16, 0.0011, 6, false);
    const wMat = new THREE.MeshStandardMaterial({ color: w.color, roughness: 0.45 });
    jetsonTier.add(new THREE.Mesh(wGeo, wMat));
  }

  // Rear 40-Pin Dual-Row Gold GPIO Header (+Z rear edge, clearly visible in photo 1793003536903!)
  const gpioBase = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.003, 0.006), materials.antenna);
  gpioBase.position.set(0.010, 0.003, 0.044);
  jetsonTier.add(gpioBase);
  const pinGeo = new THREE.CylinderGeometry(0.00055, 0.00055, 0.007, 6);
  for (let col = 0; col < 20; col++) {
    for (let row = 0; row < 2; row++) {
      const pin = new THREE.Mesh(pinGeo, materials.brassStandoff);
      pin.position.set(-0.014 + col * 0.00254, 0.007, 0.0427 + row * 0.00254);
      jetsonTier.add(pin);
    }
  }

  // 4 Upper Brass Standoffs (Jetson -> Smoked Acrylic Upper Deck)
  const upperStandoffGeo = new THREE.CylinderGeometry(0.0032, 0.0032, 0.032, 6);
  for (const [sx, sz] of standoffXY) {
    const standoff = new THREE.Mesh(upperStandoffGeo, materials.brassStandoff);
    standoff.position.set(sx, 0.017, sz);
    standoff.castShadow = true;
    jetsonTier.add(standoff);
  }

  // -------------------------------------------------------------
  // 4. LIDAR DECK TIER (Smoked Acrylic Plate, Stand-offs, RF-500TB Motor, Belt & RPLiDAR A1)
  // -------------------------------------------------------------
  lidarDeckTier.position.y = chassisBaseY + 0.078;

  // Glossy Dark Smoked Acrylic Upper Mounting Plate (rounded beveled plate)
  const acrylicShape = new THREE.Shape();
  const apW = 0.043;
  const apL = 0.046;
  const apR = 0.005;
  acrylicShape.moveTo(-apW + apR, -apL);
  acrylicShape.lineTo(apW - apR, -apL);
  acrylicShape.quadraticCurveTo(apW, -apL, apW, -apL + apR);
  acrylicShape.lineTo(apW, apL - apR);
  acrylicShape.quadraticCurveTo(apW, apL, apW - apR, apL);
  acrylicShape.lineTo(-apW + apR, apL);
  acrylicShape.quadraticCurveTo(-apW, apL, -apW, apL - apR);
  acrylicShape.lineTo(-apW, -apL + apR);
  acrylicShape.quadraticCurveTo(-apW, -apL, -apW + apR, -apL);

  const acrylicGeo = new THREE.ExtrudeGeometry(acrylicShape, {
    depth: 0.0035,
    bevelEnabled: true,
    bevelSegments: 3,
    bevelSize: 0.0006,
    bevelThickness: 0.0006,
  });
  acrylicGeo.center();
  acrylicGeo.rotateX(Math.PI / 2);
  const acrylicPlate = new THREE.Mesh(acrylicGeo, materials.smokedAcrylic);
  acrylicPlate.castShadow = true;
  acrylicPlate.receiveShadow = true;
  lidarDeckTier.add(acrylicPlate);

  // 4 Black RPLiDAR Mount Standoff Pillars supporting the RPLiDAR Base Shroud
  const lidarPillarGeo = new THREE.CylinderGeometry(0.003, 0.003, 0.022, 8);
  const lidarPillarPos: [number, number][] = [
    [-0.028, -0.026],
    [0.028, -0.026],
    [-0.024, 0.026],
    [0.024, 0.026],
  ];
  for (const [px, pz] of lidarPillarPos) {
    const p = new THREE.Mesh(lidarPillarGeo, materials.antenna);
    p.position.set(px, 0.012, pz);
    p.castShadow = true;
    lidarDeckTier.add(p);
  }

  // Teardrop-shaped Stationary RPLiDAR A1 Base Housing (Front Circle + Rear Motor Neck at +Z!)
  const shroudShape = new THREE.Shape();
  const rMain = 0.036;
  const rRear = 0.015;
  const zMain = -0.006; // Note: Shape X -> X, Shape Y -> -Z after rotateX(-PI/2) or +Z with +PI/2
  const zMotor = 0.038;
  // Build teardrop in 2D (x, z) then rotateX(Math.PI / 2)
  shroudShape.absarc(0, zMain, rMain, Math.PI * 0.18, Math.PI * 0.82, false);
  shroudShape.absarc(0, zMotor, rRear, Math.PI * 0.9, Math.PI * 2.1, false);
  shroudShape.closePath();

  const shroudGeo = new THREE.ExtrudeGeometry(shroudShape, {
    depth: 0.007,
    bevelEnabled: true,
    bevelSegments: 2,
    bevelSize: 0.0008,
    bevelThickness: 0.0008,
  });
  shroudGeo.rotateX(Math.PI / 2);
  const lidarShroud = new THREE.Mesh(shroudGeo, materials.lidarTurret);
  lidarShroud.position.y = 0.027;
  lidarShroud.castShadow = true;
  lidarDeckTier.add(lidarShroud);

  // Green PCB beneath RPLiDAR Shroud
  const lidarPcb = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.002, 0.044), materials.chassis);
  lidarPcb.position.set(0, 0.018, -0.004);
  lidarDeckTier.add(lidarPcb);

  // RF-500TB Brushed Metal Cylindrical Drive Motor protruding at rear (+Z = +0.038, matching photo!)
  const motorCanGeo = new THREE.CylinderGeometry(0.0125, 0.0125, 0.020, 28);
  const lidarMotor = new THREE.Mesh(motorCanGeo, materials.lidarMotorWrap);
  lidarMotor.position.set(0, 0.013, 0.038);
  lidarMotor.rotation.y = Math.PI * 0.5; // face etched stamp rearwards toward +Z
  lidarMotor.castShadow = true;
  lidarDeckTier.add(lidarMotor);

  // Plastic Endcap beneath motor
  const motorBottom = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.006, 0.004, 14), materials.ribbonCable);
  motorBottom.position.set(0, 0.002, 0.038);
  lidarDeckTier.add(motorBottom);

  // Grooved Motor Drive Pulley atop shroud
  const pulleyGroup = new THREE.Group();
  pulleyGroup.position.set(0, 0.031, 0.038);
  const pulleyLower = new THREE.Mesh(new THREE.CylinderGeometry(0.010, 0.010, 0.0018, 24), materials.lidarTurret);
  const pulleyGroove = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.0025, 24), materials.antenna);
  pulleyGroove.position.y = 0.002;
  const pulleyTop = new THREE.Mesh(new THREE.CylinderGeometry(0.010, 0.010, 0.0015, 24), materials.lidarTurret);
  pulleyTop.position.y = 0.0038;
  const motorShaftPin = new THREE.Mesh(new THREE.CylinderGeometry(0.0015, 0.0015, 0.006, 12), materials.usbSilver);
  motorShaftPin.position.y = 0.0035;
  pulleyGroup.add(pulleyLower, pulleyGroove, pulleyTop, motorShaftPin);
  lidarDeckTier.add(pulleyGroup);

  // Taut Black Rubber Drive Belt wrapping cleanly around Turret (r=0.0345 at z=-0.006) & Pulley (r=0.009 at z=+0.038)
  const beltOuter = new THREE.Shape();
  beltOuter.absarc(0, -0.006, 0.0355, Math.PI * 0.14, Math.PI * 0.86, false);
  beltOuter.absarc(0, 0.038, 0.010, Math.PI * 0.86, Math.PI * 2.14, false);
  beltOuter.closePath();

  const beltHole = new THREE.Path();
  beltHole.absarc(0, -0.006, 0.0332, Math.PI * 0.14, Math.PI * 0.86, false);
  beltHole.absarc(0, 0.038, 0.0078, Math.PI * 0.86, Math.PI * 2.14, false);
  beltHole.closePath();
  beltOuter.holes.push(beltHole);

  const beltGeo = new THREE.ExtrudeGeometry(beltOuter, { depth: 0.0022, bevelEnabled: false });
  beltGeo.rotateX(Math.PI / 2);
  const beltMat = new THREE.MeshStandardMaterial({ color: '#09090b', roughness: 0.88, metalness: 0.05 });
  const driveBelt = new THREE.Mesh(beltGeo, beltMat);
  driveBelt.position.y = 0.0338;
  lidarDeckTier.add(driveBelt);

  // RPLiDAR Spinning Optical Turret Head
  const lidarHead = new THREE.Group();
  lidarHead.position.set(0, 0.028, -0.006);

  // Lower belt pulley drum
  const turretBase = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.034, 0.004, 40), materials.lidarTurret);
  turretBase.position.y = 0.002;
  const turretGroove = new THREE.Mesh(new THREE.CylinderGeometry(0.0325, 0.0325, 0.0035, 40), materials.antenna);
  turretGroove.position.y = 0.0052;
  const turretBody = new THREE.Mesh(new THREE.CylinderGeometry(0.0355, 0.0355, 0.016, 44), materials.lidarTurret);
  turretBody.position.y = 0.0145;
  turretBody.castShadow = true;
  lidarHead.add(turretBase, turretGroove, turretBody);

  // Recessed Optical Emitter & Receiver Windows on turret side
  const apertureRingGeo = new THREE.CylinderGeometry(0.0055, 0.0055, 0.003, 18);
  apertureRingGeo.rotateX(Math.PI / 2);
  const apertureLensGeo = new THREE.CylinderGeometry(0.0042, 0.0042, 0.0035, 18);
  apertureLensGeo.rotateX(Math.PI / 2);

  for (const ax of [-0.012, 0.012]) {
    const bezel = new THREE.Mesh(apertureRingGeo, materials.antenna);
    bezel.position.set(ax, 0.0145, 0.0348);
    const lens = new THREE.Mesh(apertureLensGeo, materials.cameraLens);
    lens.position.set(ax, 0.0145, 0.0352);
    lidarHead.add(bezel, lens);
  }

  // Printed RPLiDAR Top Cap Disc
  const topCap = new THREE.Mesh(new THREE.CylinderGeometry(0.0355, 0.0355, 0.0018, 48), materials.lidarCap);
  topCap.position.y = 0.0232;
  lidarHead.add(topCap);

  // Active 360° Subtle RPLiDAR Laser Beam Line
  const laserLineGeo = new THREE.BufferGeometry().setFromPoints([
    new THREE.Vector3(0, 0.0145, 0),
    new THREE.Vector3(0, 0.0145, 4.5),
  ]);
  const laserLineMat = new THREE.LineBasicMaterial({
    color: '#22d3ee',
    transparent: true,
    opacity: 0.38,
  });
  const lidarLaserLine = new THREE.Line(laserLineGeo, laserLineMat);
  lidarHead.add(lidarLaserLine);

  lidarDeckTier.add(lidarHead);

  // -------------------------------------------------------------
  // 5. DRIVE WHEELS (Recessed 10-Spoke Electric Blue Turbine Rims & Sculpted Knobby Tires)
  // -------------------------------------------------------------
  function createDriveWheel(isLeft: boolean): THREE.Group {
    const wheelGroup = new THREE.Group();
    wheelGroup.name = isLeft ? 'Left_Drive_Wheel' : 'Right_Drive_Wheel';
    const sideSign = isLeft ? -1 : 1;

    // A) Sculpted Beveled Rubber Tire Carcass via LatheGeometry (axis Y -> rotated to X!)
    const rimOuterR = 0.0248;
    const hw = wheelWidth / 2;
    const lathePts = [
      new THREE.Vector2(rimOuterR * 0.96, -hw * 0.88),
      new THREE.Vector2(wheelRadius - 0.0016, -hw * 0.94),
      new THREE.Vector2(wheelRadius - 0.0008, -hw * 0.72),
      new THREE.Vector2(wheelRadius - 0.0008, hw * 0.72),
      new THREE.Vector2(wheelRadius - 0.0016, hw * 0.94),
      new THREE.Vector2(rimOuterR * 0.96, hw * 0.88),
      new THREE.Vector2(rimOuterR * 0.96, -hw * 0.88),
    ];
    const tireBodyGeo = new THREE.LatheGeometry(lathePts, 44);
    tireBodyGeo.rotateZ(-Math.PI / 2);

    // Add 3D sculpted knobby tread lug blocks around the circumference & merge into single crisp geometry!
    const treadGeos: THREE.BufferGeometry[] = [tireBodyGeo];
    const lugCount = 24;
    for (let i = 0; i < lugCount; i++) {
      const ang = (i / lugCount) * Math.PI * 2;
      const offsetAng = ang + (Math.PI / lugCount);

      // Left shoulder lug
      const lugL = new THREE.BoxGeometry(0.0075, 0.0022, 0.0048);
      lugL.rotateY(0.22);
      lugL.translate(-0.0068, wheelRadius - 0.0003, 0);
      lugL.rotateX(ang);
      treadGeos.push(lugL);

      // Right staggered shoulder lug
      const lugR = new THREE.BoxGeometry(0.0075, 0.0022, 0.0048);
      lugR.rotateY(-0.22);
      lugR.translate(0.0068, wheelRadius - 0.0003, 0);
      lugR.rotateX(offsetAng);
      treadGeos.push(lugR);

      // Center tread block
      const lugC = new THREE.BoxGeometry(0.0065, 0.002, 0.0042);
      lugC.translate(0, wheelRadius - 0.0004, 0);
      lugC.rotateX(ang + 0.06);
      treadGeos.push(lugC);
    }

    const mergedTireGeo = mergeGeometries(treadGeos, false);
    const tireMesh = new THREE.Mesh(mergedTireGeo, materials.tireRubber);
    tireMesh.castShadow = true;
    tireMesh.receiveShadow = true;
    wheelGroup.add(tireMesh);

    // B) Deep-Dish Anodized Electric Blue Rim Barrel (LatheGeometry recessed cleanly INSIDE tire!)
    const rimPts = [
      new THREE.Vector2(0.0045, sideSign * 0.0055), // center screw seat
      new THREE.Vector2(0.0078, sideSign * 0.0055),
      new THREE.Vector2(0.0092, sideSign * 0.0085), // tapered center cone
      new THREE.Vector2(0.0195, sideSign * 0.0032), // deep inner dish floor
      new THREE.Vector2(0.0232, sideSign * 0.0065), // inner angled rim lip
      new THREE.Vector2(rimOuterR, sideSign * 0.0122), // outer bright metallic flange
      new THREE.Vector2(rimOuterR + 0.0005, sideSign * 0.009),
      new THREE.Vector2(0.0215, -sideSign * 0.0115), // inner barrel backside
      new THREE.Vector2(0.0075, -sideSign * 0.0115),
    ];
    const rimDishGeo = new THREE.LatheGeometry(rimPts, 44);
    rimDishGeo.rotateZ(-Math.PI / 2);
    const rimDish = new THREE.Mesh(rimDishGeo, materials.blueRim);
    rimDish.castShadow = true;
    wheelGroup.add(rimDish);

    // C) 10 Swept Curved Metallic Turbine Spokes recessed inside the blue dish (NEVER sticking out!)
    const spokeShape = new THREE.Shape();
    spokeShape.moveTo(0.0078, -0.0014);
    spokeShape.quadraticCurveTo(0.016, 0.0018, 0.0235, 0.0042);
    spokeShape.lineTo(0.0235, 0.0066);
    spokeShape.quadraticCurveTo(0.0155, 0.0036, 0.0078, 0.0012);
    spokeShape.closePath();

    const singleSpokeGeo = new THREE.ExtrudeGeometry(spokeShape, {
      depth: 0.0036,
      bevelEnabled: true,
      bevelSegments: 2,
      bevelSize: 0.0004,
      bevelThickness: 0.0004,
    });
    singleSpokeGeo.translate(0, 0, -0.0018);
    // Map shape Z (thickness) -> X (axle), shape X (radius) -> Z, shape Y -> Y
    singleSpokeGeo.rotateY(Math.PI / 2);
    // Dish tilt so spokes hug the recessed slope without poking past outer tire face
    singleSpokeGeo.rotateY(sideSign * 0.16);

    const spokeGeos: THREE.BufferGeometry[] = [];
    const spokeCount = 10;
    for (let i = 0; i < spokeCount; i++) {
      const ang = (i / spokeCount) * Math.PI * 2;
      const g = singleSpokeGeo.clone();
      g.rotateX(ang);
      g.translate(sideSign * 0.0085, 0, 0);
      spokeGeos.push(g);
    }
    const mergedSpokes = mergeGeometries(spokeGeos, false);
    const spokesMesh = new THREE.Mesh(mergedSpokes, materials.blueRim);
    spokesMesh.castShadow = true;
    wheelGroup.add(spokesMesh);

    // D) Center Dark Socket + Shiny Silver Phillips Hub Screw (matching photo 1793003536883)
    const socketGeo = new THREE.CylinderGeometry(0.0046, 0.0046, 0.002, 16);
    socketGeo.rotateZ(Math.PI / 2);
    const socket = new THREE.Mesh(socketGeo, materials.portDarkInterior);
    socket.position.x = sideSign * 0.0062;
    wheelGroup.add(socket);

    const screwGeo = new THREE.CylinderGeometry(0.0030, 0.0022, 0.0024, 16);
    screwGeo.rotateZ(Math.PI / 2);
    const hubScrew = new THREE.Mesh(screwGeo, materials.usbSilver);
    hubScrew.position.x = sideSign * 0.0076;
    wheelGroup.add(hubScrew);

    return wheelGroup;
  }

  const leftWheelGroup = createDriveWheel(true);
  leftWheelGroup.position.set(-0.071, wheelRadius, 0);
  rootGroup.add(leftWheelGroup);

  const rightWheelGroup = createDriveWheel(false);
  rightWheelGroup.position.set(0.071, wheelRadius, 0);
  rootGroup.add(rightWheelGroup);

  // -------------------------------------------------------------
  // 6. FRONT TAPERED GREEN L-BRACKET, IMX219 CSI CAMERA, JST WIRES & ARCHED RIBBON
  // -------------------------------------------------------------
  const cameraGroup = new THREE.Group();
  cameraGroup.position.set(0, 0.002, -0.090);

  // Base foot of green bracket bolted onto green deck
  const bracketFoot = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.0026, 0.016), materials.cameraBracket);
  bracketFoot.position.set(0, 0.001, 0.002);
  bracketFoot.castShadow = true;
  cameraGroup.add(bracketFoot);

  // Tapered trapezoidal vertical arm (matches photo 1793003536962!)
  const armShape = new THREE.Shape();
  armShape.moveTo(-0.016, 0);
  armShape.lineTo(0.016, 0);
  armShape.lineTo(0.012, 0.034);
  armShape.lineTo(-0.012, 0.034);
  armShape.closePath();

  const armGeo = new THREE.ExtrudeGeometry(armShape, {
    depth: 0.0026,
    bevelEnabled: true,
    bevelSegments: 2,
    bevelSize: 0.0005,
    bevelThickness: 0.0005,
  });
  const armMesh = new THREE.Mesh(armGeo, materials.cameraBracket);
  armMesh.position.set(0, 0.001, -0.006);
  armMesh.rotation.x = -0.14;
  armMesh.castShadow = true;
  cameraGroup.add(armMesh);

  // Side camera mounting ear tabs + Brass knurled tilt thumbscrews
  const earGeo = new THREE.BoxGeometry(0.0025, 0.014, 0.012);
  const thumbGeo = new THREE.CylinderGeometry(0.0042, 0.0042, 0.005, 16);
  thumbGeo.rotateZ(Math.PI / 2);

  for (const dirX of [-1, 1]) {
    const ear = new THREE.Mesh(earGeo, materials.cameraBracket);
    ear.position.set(dirX * 0.013, 0.030, -0.008);
    const thumbscrew = new THREE.Mesh(thumbGeo, materials.brassStandoff);
    thumbscrew.position.set(dirX * 0.017, 0.030, -0.008);
    cameraGroup.add(ear, thumbscrew);
  }

  // IMX219 Black Camera Sensor PCB + 4 corner tiny silver screws
  const camPcb = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.024, 0.002), materials.antenna);
  camPcb.position.set(0, 0.028, -0.012);
  cameraGroup.add(camPcb);

  const camScrewGeo = new THREE.CylinderGeometry(0.0014, 0.0014, 0.0024, 8);
  camScrewGeo.rotateX(Math.PI / 2);
  for (const [cx, cy] of [
    [-0.0095, 0.0375],
    [0.0095, 0.0375],
    [-0.0095, 0.0185],
    [0.0095, 0.0185],
  ]) {
    const cs = new THREE.Mesh(camScrewGeo, materials.usbSilver);
    cs.position.set(cx, cy, -0.0125);
    cameraGroup.add(cs);
  }

  // Stepped Concentric Optical Lens Barrel + Wide-Angle Multi-Coated Glass
  const lensCollarGeo = new THREE.CylinderGeometry(0.0082, 0.0086, 0.005, 24);
  lensCollarGeo.rotateX(Math.PI / 2);
  const lensCollar = new THREE.Mesh(lensCollarGeo, materials.lidarTurret);
  lensCollar.position.set(0, 0.027, -0.0155);

  const lensBarrelGeo = new THREE.CylinderGeometry(0.0062, 0.0070, 0.008, 24);
  lensBarrelGeo.rotateX(Math.PI / 2);
  const lensBarrel = new THREE.Mesh(lensBarrelGeo, materials.antenna);
  lensBarrel.position.set(0, 0.027, -0.020);
  lensBarrel.castShadow = true;

  const lensGlassGeo = new THREE.SphereGeometry(0.0052, 24, 18);
  lensGlassGeo.scale(1, 1, 0.42);
  const lensGlass = new THREE.Mesh(lensGlassGeo, materials.cameraLens);
  lensGlass.position.set(0, 0.027, -0.024);
  cameraGroup.add(lensCollar, lensBarrel, lensGlass);

  // Top CSI Flip-Latch Connector clamping the blue ribbon stiffener
  const csiLatchBase = new THREE.Mesh(new THREE.BoxGeometry(0.020, 0.004, 0.004), materials.ribbonCable);
  csiLatchBase.position.set(0, 0.041, -0.010);
  const csiLatchClip = new THREE.Mesh(new THREE.BoxGeometry(0.021, 0.0022, 0.0048), materials.antenna);
  csiLatchClip.position.set(0, 0.043, -0.010);
  cameraGroup.add(csiLatchBase, csiLatchClip);

  // Side 4-Pin White JST Connector + Colorful Braided Sensor Wires curving backward (photo 1793003536863!)
  const camJst = new THREE.Mesh(new THREE.BoxGeometry(0.0035, 0.009, 0.005), materials.ribbonCable);
  camJst.position.set(-0.012, 0.032, -0.008);
  cameraGroup.add(camJst);

  const jstWireColors = ['#dc2626', '#eab308', '#16a34a', '#18181b'];
  jstWireColors.forEach((col, idx) => {
    const dy = (idx - 1.5) * 0.0016;
    const wCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.013, 0.032 + dy, -0.008),
      new THREE.Vector3(-0.022, 0.031 + dy, 0.008),
      new THREE.Vector3(-0.026, 0.025, 0.026),
      new THREE.Vector3(-0.024, 0.022, 0.042),
    ]);
    const wGeo = new THREE.TubeGeometry(wCurve, 12, 0.00065, 5, false);
    const wMat = new THREE.MeshStandardMaterial({ color: col, roughness: 0.5 });
    cameraGroup.add(new THREE.Mesh(wGeo, wMat));
  });

  chassisTier.add(cameraGroup);

  // Taut Vertical-Rise White CSI FFC Ribbon Cable (passes vertically in front of smoked deck then arches into Jetson!)
  const ribbonCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.043, -0.099),
    new THREE.Vector3(0, 0.092, -0.097),
    new THREE.Vector3(0, 0.104, -0.072),
    new THREE.Vector3(0, 0.088, -0.052),
    new THREE.Vector3(0, 0.052, -0.044),
  ]);

  const curvePoints = ribbonCurve.getPoints(48);
  const ribbonWidth = 0.016;
  const ribbonVertices: number[] = [];
  const ribbonUvs: number[] = [];
  const ribbonIndices: number[] = [];

  for (let i = 0; i < curvePoints.length; i++) {
    const pt = curvePoints[i];
    const v = i / (curvePoints.length - 1);
    const halfW = ribbonWidth / 2;

    ribbonVertices.push(pt.x - halfW, pt.y, pt.z);
    ribbonUvs.push(0, v);
    ribbonVertices.push(pt.x + halfW, pt.y, pt.z);
    ribbonUvs.push(1, v);

    if (i < curvePoints.length - 1) {
      const idx = i * 2;
      ribbonIndices.push(idx, idx + 1, idx + 2);
      ribbonIndices.push(idx + 1, idx + 3, idx + 2);
    }
  }

  const ribbonGeo = new THREE.BufferGeometry();
  ribbonGeo.setAttribute('position', new THREE.Float32BufferAttribute(ribbonVertices, 3));
  ribbonGeo.setAttribute('uv', new THREE.Float32BufferAttribute(ribbonUvs, 2));
  ribbonGeo.setIndex(ribbonIndices);
  ribbonGeo.computeVertexNormals();

  const ribbonMesh = new THREE.Mesh(ribbonGeo, materials.ribbonCable);
  ribbonMesh.castShadow = true;
  chassisTier.add(ribbonMesh);

  // -------------------------------------------------------------
  // 7. FLUSH UNDER-LIP MICRO-LED HEADLIGHTS & NEON UNDERGLOW
  //    (Preserves authentic clean top green deck from real photos!)
  // -------------------------------------------------------------
  const headlightGroup = new THREE.Group();
  headlightGroup.name = 'JetBot_Headlights';

  const leftHeadlightSpot = new THREE.SpotLight('#fef08a', 2.6, 5.5, Math.PI / 5, 0.45);
  const rightHeadlightSpot = new THREE.SpotLight('#fef08a', 2.6, 5.5, Math.PI / 5, 0.45);

  const leftSpotTarget = new THREE.Object3D();
  leftSpotTarget.position.set(-0.042, -0.025, -3.0);
  const rightSpotTarget = new THREE.Object3D();
  rightSpotTarget.position.set(0.042, -0.025, -3.0);
  headlightGroup.add(leftSpotTarget, rightSpotTarget);
  leftHeadlightSpot.target = leftSpotTarget;
  rightHeadlightSpot.target = rightSpotTarget;

  // Ultra-slim flush LED bars tucked cleanly under the front green bevel
  for (const isLeft of [true, false]) {
    const px = isLeft ? -0.042 : 0.042;
    const ledBarHousing = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.004, 0.006), materials.antenna);
    ledBarHousing.position.set(px, -0.0035, -0.088);
    const ledLensStrip = new THREE.Mesh(new THREE.BoxGeometry(0.015, 0.0028, 0.002), materials.headlightLens);
    ledLensStrip.position.set(px, -0.0035, -0.091);
    headlightGroup.add(ledBarHousing, ledLensStrip);
  }
  leftHeadlightSpot.position.set(-0.042, -0.0035, -0.092);
  rightHeadlightSpot.position.set(0.042, -0.0035, -0.092);
  headlightGroup.add(leftHeadlightSpot, rightHeadlightSpot);
  chassisTier.add(headlightGroup);

  // Underglow LED Strips mounted underneath chassis
  const underglowGroup = new THREE.Group();
  underglowGroup.name = 'Chassis_Underglow';
  const tubeGeo = new THREE.BoxGeometry(0.006, 0.003, 0.082);
  const leftTube = new THREE.Mesh(tubeGeo, materials.underglowLed);
  leftTube.position.set(-0.048, -0.004, 0);
  const rightTube = new THREE.Mesh(tubeGeo, materials.underglowLed);
  rightTube.position.set(0.048, -0.004, 0);
  underglowGroup.add(leftTube, rightTube);

  const underglowLight = new THREE.PointLight('#06b6d4', 0, 0.75);
  underglowLight.position.set(0, -0.018, 0);
  underglowGroup.add(underglowLight);
  chassisTier.add(underglowGroup);

  // 5D Front Underside 5-Channel IR Line-Tracking Sensor Bar
  const irBarGroup = new THREE.Group();
  irBarGroup.name = 'Line_Sensor_Array';
  irBarGroup.position.set(0, -0.015, -0.092);
  const irPcb = new THREE.Mesh(new THREE.BoxGeometry(0.088, 0.004, 0.014), materials.antenna);
  irBarGroup.add(irPcb);

  const irLedMats: THREE.MeshStandardMaterial[] = [];
  const irOffsets = [-0.036, -0.018, 0, 0.018, 0.036];
  for (let i = 0; i < 5; i++) {
    const ledMat = new THREE.MeshStandardMaterial({
      color: '#06b6d4',
      emissive: '#00ffcc',
      emissiveIntensity: i === 2 ? 2.2 : 0.25,
      roughness: 0.2,
    });
    irLedMats.push(ledMat);
    const emitter = new THREE.Mesh(new THREE.BoxGeometry(0.006, 0.004, 0.006), ledMat);
    emitter.position.set(irOffsets[i], -0.003, -0.003);
    irBarGroup.add(emitter);
  }
  chassisTier.add(irBarGroup);

  // Assemble hierarchical groups
  chassisPivot.add(chassisTier, driverTier, jetsonTier, lidarDeckTier);

  // Exploded View Controller
  const setExplodedProgress = (progress: number) => {
    const p = Math.max(0, Math.min(1, progress));
    chassisTier.position.y = chassisBaseY;
    driverTier.position.y = chassisBaseY + 0.022 + p * 0.055;
    jetsonTier.position.y = chassisBaseY + 0.043 + p * 0.120;
    lidarDeckTier.position.y = chassisBaseY + 0.078 + p * 0.195;
    leftWheelGroup.position.x = -0.071 - p * 0.048;
    rightWheelGroup.position.x = 0.071 + p * 0.048;
  };

  const updateWheelRotations = (leftAngle: number, rightAngle: number, casterAngle: number) => {
    leftWheelGroup.rotation.x = leftAngle;
    rightWheelGroup.rotation.x = rightAngle;
    casterFork.rotation.y = casterAngle;
    rearCaster.fork.rotation.y = -casterAngle * 0.7;
    leftEncoderDisc.rotation.z = leftAngle;
    rightEncoderDisc.rotation.z = rightAngle;
  };

  const updateLidarRotation = (angle: number) => {
    lidarHead.rotation.y = angle;
  };

  const setChassisColor = (hex: string) => {
    materials.chassis.color.set(hex);
    materials.cameraBracket.color.set(hex);
  };

  const setHeadlights = (enabled: boolean, highBeam = false) => {
    const intensity = enabled ? (highBeam ? 5.5 : 2.6) : 0;
    leftHeadlightSpot.intensity = intensity;
    rightHeadlightSpot.intensity = intensity;
    materials.headlightLens.emissiveIntensity = enabled ? (highBeam ? 1.6 : 0.9) : 0.1;
  };

  const setUnderglowColor = (hex: string) => {
    const isOff = hex === '#000000' || hex.toLowerCase() === 'off';
    materials.underglowLed.color.set(isOff ? '#1e293b' : hex);
    materials.underglowLed.emissive.set(isOff ? '#000000' : hex);
    materials.underglowLed.emissiveIntensity = isOff ? 0 : 1.6;
    underglowLight.color.set(hex);
    underglowLight.intensity = isOff ? 0 : 1.4;
  };

  const setSuspensionTilt = (pitchRad: number, rollRad: number) => {
    chassisPivot.rotation.x = pitchRad;
    chassisPivot.rotation.z = rollRad;
  };

  const updateLineSensors = (weights: number[]) => {
    for (let i = 0; i < 5; i++) {
      const w = Math.max(0, Math.min(1, weights[i] ?? 0));
      irLedMats[i].emissiveIntensity = 0.18 + w * 2.6;
      if (w > 0.35) {
        irLedMats[i].emissive.set('#00ffcc');
      } else {
        irLedMats[i].emissive.set('#334155');
      }
    }
  };

  return {
    rootGroup,
    chassisPivot,
    chassisTier,
    driverTier,
    jetsonTier,
    lidarDeckTier,
    lidarHead,
    leftWheelGroup,
    rightWheelGroup,
    casterGroup,
    casterFork,
    cameraGroup,
    ribbonMesh,
    lidarLaserLine,
    materials,
    leftEncoderDisc,
    rightEncoderDisc,
    headlightGroup,
    underglowLight,
    setExplodedProgress,
    updateWheelRotations,
    updateLidarRotation,
    setChassisColor,
    setHeadlights,
    setUnderglowColor,
    setSuspensionTilt,
    updateLineSensors,
  };
}
