import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { createJetBot3DModel, JetBotModelParts } from './jetbotModel';
import { createJetBotMaterials, updateMaxAnisotropy } from './materials';
import { createMapEnvironment, MapEnvironment, MapTheme } from './maps';
import {
  RobotState,
  DEFAULT_JETBOT_CONFIG,
  RobotConfig,
  updateRobotPose,
  computeObstacleAvoidance,
  computeTrackLineError,
  computeLineFollowingAndAvoidance,
  computeWheelVelocities,
  computeMotorTelemetry,
  computeVelocitiesFromWheelPowers,
  computeLidarSectors,
  LidarSectors,
  TrackSensorReading,
  LineAndObstacleDecision,
  DriveMode,
  DRIVE_MODES,
  MotorTelemetry,
  LidarScanPoint,
} from './kinematics';
import { jetBotAudio } from './audio';
import {
  APRILTAG_STATIONS,
  AprilTagBoardPose,
  AprilTagNavPhase,
  AprilTagPerceptionResult,
  computeAprilTagNavigation,
  simulateAprilTagDetection,
} from './apriltag';

export interface AprilTagTelemetry {
  active: boolean;
  phase: AprilTagNavPhase;
  activeStepIndex: number;
  targetTagId: 0 | 1 | 2 | 3;
  completedStations: number[];
  statusText: string;
  perception: AprilTagPerceptionResult;
  boards: AprilTagBoardPose[];
  draggedTagId: number | null;
  hoveredTagId: number | null;
  lidarAngle: number;
}

export interface SceneManagerOptions {
  container: HTMLDivElement;
  fpvContainer?: HTMLCanvasElement | null;
  onTelemetryUpdate?: (
    state: RobotState,
    decision: LineAndObstacleDecision,
    scanPoints: LidarScanPoint[],
    motorTelemetry: MotorTelemetry,
    aprilTag: AprilTagTelemetry
  ) => void;
}

export type CameraViewMode = 'ORBIT' | 'CHASE' | 'SIDE' | 'TOP_DOWN' | 'FPV';

const ARENA_BOUND_METERS = 12.0;
const LIDAR_MAX_RANGE_METERS = 10.0;
const WHEEL_PARTICLE_COUNT = 150;

export class SceneManager {
  private container: HTMLDivElement;
  private renderer!: THREE.WebGLRenderer;
  private scene!: THREE.Scene;
  private camera!: THREE.PerspectiveCamera;
  private fpvCamera!: THREE.PerspectiveCamera;
  private fpvCanvas: HTMLCanvasElement | null = null;
  private fpvRenderer: THREE.WebGLRenderer | null = null;
  private controls!: OrbitControls;

  private isSoftwareGl: boolean = false;
  private frameId: number = 0;
  private yieldTimerId: ReturnType<typeof setTimeout> | null = null;
  private isDestroyed: boolean = false;

  private jetbot!: JetBotModelParts;
  private arena!: MapEnvironment;
  public mapTheme: MapTheme = 'LAB';

  private keyLight!: THREE.DirectionalLight;
  private keyLightOffset: THREE.Vector3 = new THREE.Vector3(4.5, 8.5, 5.5);
  private fillLight!: THREE.DirectionalLight;
  private hemiLight!: THREE.HemisphereLight;
  private rimLight!: THREE.DirectionalLight;

  // Robot State
  public robotState: RobotState = {
    x: 0,
    z: 0,
    heading: 0,
    linearVelocity: 0,
    angularVelocity: 0,
    leftWheelAngle: 0,
    rightWheelAngle: 0,
    casterAngle: 0,
  };

  // 5D Suspension & Elevation State
  private prevLinearVel: number = 0;
  private suspPitch: number = 0;
  private suspRoll: number = 0;
  private currentGroundY: number = 0;
  private gateCooldowns: number[] = [0, 0, 0, 0];

  // 5D Wheel Particle Circular Pool
  private wheelParticlesGeo!: THREE.BufferGeometry;
  private wheelParticlesMat!: THREE.PointsMaterial;
  private wheelParticlePositions: Float32Array;
  private wheelParticleVel: Float32Array;
  private wheelParticleLife: Float32Array;
  private wheelParticleCursor: number = 0;
  private wheelParticleEmitAccum: number = 0;

  // Motor & Drive Mode State
  public driveMode: DriveMode = 'NORMAL';
  public motorTelemetry: MotorTelemetry = {
    leftRpm: 0,
    rightRpm: 0,
    leftTorqueNcm: 0,
    rightTorqueNcm: 0,
    totalCurrentAmps: 0.85,
    batteryVoltage: 12.3,
    totalPowerWatts: 10.5,
    motorTempCelsius: 30.0,
  };

  // Lights & Visual flair
  public headlightsEnabled: boolean = true;
  public highBeam: boolean = false;
  public underglowColor: string = '#06b6d4';
  private turboBurstRemaining: number = 0;

  // User input targets
  public targetLinearVelocity: number = 0;
  public targetAngularVelocity: number = 0;

  // Script-driven motor state
  public isScriptActive: boolean = false;
  private scriptLeftPower: number = 0;
  private scriptRightPower: number = 0;

  // Autonomous, AprilTag 4-Station & Line-Following modes
  public isAutonomous: boolean = false;
  public isLineFollowing: boolean = false;
  public isAprilTagAuto: boolean = false;
  private aprilTagStepIndex: number = 0;
  private aprilTagCompleted: number[] = [];
  private aprilTagPauseRemaining: number = 0;
  private aprilTagScanElapsed: number = 0;
  private aprilTagPhase: AprilTagNavPhase = 'IDLE';
  private aprilTagStatusText: string = 'Sẵn sàng';
  private latestPerception: AprilTagPerceptionResult = {
    primaryTag: { seen: false, tagId: -1, centerX: 0, xM: 0, yM: 0, zM: 0 },
    visibleTags: [],
  };

  // Dragging 3D AprilTag Boards
  private draggedTagId: number | null = null;
  private hoveredTagId: number | null = null;
  private _dragPlane: THREE.Plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  private _dragHit: THREE.Vector3 = new THREE.Vector3();
  private _dragOffset: THREE.Vector3 = new THREE.Vector3();
  private _pointerNdc: THREE.Vector2 = new THREE.Vector2();
  private _losDir: THREE.Vector3 = new THREE.Vector3();

  public isLidarEnabled: boolean = true;
  public lidarScanFrequency: number = 1.6;
  private lidarAngle: number = 0;
  private lastTelemetryEmitTime: number = 0;
  private elapsedSimTime: number = 0;

  // Exploded View progress (0 to 1)
  public explodedProgress: number = 0;
  public targetExplodedProgress: number = 0;

  // Camera mode
  public cameraMode: CameraViewMode = 'ORBIT';

  // Laser Point Cloud Visualizer & Sensor Decisions
  private lidarPointsMesh!: THREE.Points;
  private lidarPointsGeo!: THREE.BufferGeometry;
  private lidarHitPositions: Float32Array;
  private latestScanPoints: LidarScanPoint[] = [];
  private latestLineReading: TrackSensorReading = {
    sensors: [0, 0, 1, 0, 0],
    lineError: 0,
    lateralOffsetMeters: 0,
    headingErrorRad: 0,
    distanceToLine: 0,
    onTrack: true,
  };
  private latestDecision: LineAndObstacleDecision = {
    linearSpeed: 0,
    angularSpeed: 0,
    status: 'CLEAR',
    minDistance: LIDAR_MAX_RANGE_METERS,
    lineReading: this.latestLineReading,
  };

  // Scratch objects for zero-GC loop
  private _raycaster: THREE.Raycaster = new THREE.Raycaster();
  private _rayOrigin: THREE.Vector3 = new THREE.Vector3();
  private _rayDir: THREE.Vector3 = new THREE.Vector3();
  private _tempVec: THREE.Vector3 = new THREE.Vector3();

  private onTelemetryUpdate?: (
    state: RobotState,
    decision: LineAndObstacleDecision,
    scanPoints: LidarScanPoint[],
    motorTelemetry: MotorTelemetry,
    aprilTag: AprilTagTelemetry
  ) => void;

  constructor(options: SceneManagerOptions) {
    this.container = options.container;
    this.fpvCanvas = options.fpvContainer || null;
    this.onTelemetryUpdate = options.onTelemetryUpdate;

    this.lidarHitPositions = new Float32Array(72 * 3);
    this.wheelParticlePositions = new Float32Array(WHEEL_PARTICLE_COUNT * 3);
    this.wheelParticleVel = new Float32Array(WHEEL_PARTICLE_COUNT * 3);
    this.wheelParticleLife = new Float32Array(WHEEL_PARTICLE_COUNT);
    for (let i = 0; i < WHEEL_PARTICLE_COUNT; i++) {
      this.wheelParticlePositions[i * 3 + 1] = -999; // hide inactive particles offscreen
    }

    this.init();
  }

  private init() {
    this.isSoftwareGl = (() => {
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
    })();

    const width = this.container.clientWidth || window.innerWidth;
    const height = this.container.clientHeight || window.innerHeight;

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: true,
    });
    this.renderer.setSize(width, height);
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.18;
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    this.container.appendChild(this.renderer.domElement);
    updateMaxAnisotropy(this.renderer.capabilities.getMaxAnisotropy());

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#11141b');
    this.scene.fog = new THREE.FogExp2('#11141b', 0.018);

    this.camera = new THREE.PerspectiveCamera(45, width / height, 0.04, 150);
    this.camera.position.set(1.05, 1.55, 2.35);
    this.camera.lookAt(0, 0.12, -0.35);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = !this.isSoftwareGl;
    this.controls.dampingFactor = 0.08;
    this.controls.maxPolarAngle = Math.PI / 2 - 0.02;
    this.controls.minDistance = 0.14;
    this.controls.maxDistance = 26;
    this.controls.target.set(0, 0.12, -0.35);
    this.controls.update();

    this.fpvCamera = new THREE.PerspectiveCamera(78, 16 / 9, 0.02, 70);
    this.fpvCamera.position.set(0, 0.068, -0.115);
    this.fpvCamera.lookAt(0, 0.055, -1.0);

    const pmremGenerator = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    pmremGenerator.dispose();

    // Crisp 3-Point Studio Rig (shadow frustum tracks robot for razor-sharp shadows anywhere on 25m track)
    this.keyLight = new THREE.DirectionalLight('#ffffff', 3.3);
    this.keyLight.position.copy(this.keyLightOffset);
    this.keyLight.castShadow = !this.isSoftwareGl;
    if (this.keyLight.castShadow) {
      this.keyLight.shadow.mapSize.width = 2048;
      this.keyLight.shadow.mapSize.height = 2048;
      this.keyLight.shadow.camera.near = 0.5;
      this.keyLight.shadow.camera.far = 28;
      const d = 5.5;
      this.keyLight.shadow.camera.left = -d;
      this.keyLight.shadow.camera.right = d;
      this.keyLight.shadow.camera.top = d;
      this.keyLight.shadow.camera.bottom = -d;
      this.keyLight.shadow.bias = -0.0003;
      this.keyLight.shadow.normalBias = 0.015;
    }
    this.scene.add(this.keyLight);
    this.scene.add(this.keyLight.target);

    this.fillLight = new THREE.DirectionalLight('#e0f2fe', 1.65);
    this.fillLight.position.set(-4.0, 5.0, 3.0);
    this.scene.add(this.fillLight);

    this.hemiLight = new THREE.HemisphereLight('#f8fafc', '#1e293b', 1.25);
    this.hemiLight.position.set(0, 12, 0);
    this.scene.add(this.hemiLight);

    this.rimLight = new THREE.DirectionalLight('#38bdf8', 1.35);
    this.rimLight.position.set(-3.5, 4.0, -5.0);
    this.scene.add(this.rimLight);

    const bounceLight = new THREE.DirectionalLight('#a7f3d0', 0.55);
    bounceLight.position.set(0, -1.2, 2.5);
    this.scene.add(bounceLight);

    // Arena Environment
    this.arena = createMapEnvironment(this.mapTheme);
    this.applyMapAtmosphere(this.arena);
    this.scene.add(this.arena.sceneGroup);

    // 1:1 Photo-Accurate JetBot Model
    const materials = createJetBotMaterials('#10b981', this.isSoftwareGl);
    this.jetbot = createJetBot3DModel(materials);
    this.scene.add(this.jetbot.rootGroup);
    this.jetbot.rootGroup.add(this.fpvCamera);
    this.scene.updateMatrixWorld(true);

    // Soft sprite texture shared by LiDAR cloud & 5D wheel particles
    const spriteCanvas = document.createElement('canvas');
    spriteCanvas.width = 32;
    spriteCanvas.height = 32;
    const sCtx = spriteCanvas.getContext('2d')!;
    const pGrad = sCtx.createRadialGradient(16, 16, 0, 16, 16, 16);
    pGrad.addColorStop(0, 'rgba(255, 255, 255, 1.0)');
    pGrad.addColorStop(0.5, 'rgba(255, 255, 255, 0.65)');
    pGrad.addColorStop(1, 'rgba(255, 255, 255, 0.0)');
    sCtx.fillStyle = pGrad;
    sCtx.fillRect(0, 0, 32, 32);
    const spriteTex = new THREE.CanvasTexture(spriteCanvas);

    // LiDAR Point Cloud
    this.lidarPointsGeo = new THREE.BufferGeometry();
    this.lidarPointsGeo.setAttribute('position', new THREE.BufferAttribute(this.lidarHitPositions, 3));
    const lidarPointsMat = new THREE.PointsMaterial({
      color: '#00ffcc',
      size: 0.075,
      map: spriteTex,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.lidarPointsMesh = new THREE.Points(this.lidarPointsGeo, lidarPointsMat);
    this.lidarPointsMesh.visible = false;
    this.scene.add(this.lidarPointsMesh);

    // 5D Wheel Trail / Dust / Spark Particle Emitter
    this.wheelParticlesGeo = new THREE.BufferGeometry();
    this.wheelParticlesGeo.setAttribute(
      'position',
      new THREE.BufferAttribute(this.wheelParticlePositions, 3)
    );
    this.wheelParticlesMat = new THREE.PointsMaterial({
      color: '#38bdf8',
      size: 0.052,
      map: spriteTex,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
    });
    const wheelParticlesMesh = new THREE.Points(this.wheelParticlesGeo, this.wheelParticlesMat);
    wheelParticlesMesh.frustumCulled = false;
    this.scene.add(wheelParticlesMesh);
    this.syncWheelParticleColor();

    window.addEventListener('resize', this.handleResize);
    this.renderer.domElement.addEventListener('pointerdown', this.handlePointerDown);
    window.addEventListener('pointermove', this.handlePointerMove);
    window.addEventListener('pointerup', this.handlePointerUp);
    this.updateAprilTagVisualState();
    this.startLoop();
  }

  private getPointerNdc(e: PointerEvent): THREE.Vector2 {
    const rect = this.renderer.domElement.getBoundingClientRect();
    this._pointerNdc.set(
      ((e.clientX - rect.left) / rect.width) * 2 - 1,
      -((e.clientY - rect.top) / rect.height) * 2 + 1
    );
    return this._pointerNdc;
  }

  private getActiveCamera(): THREE.Camera {
    return this.cameraMode === 'FPV' ? this.fpvCamera : this.camera;
  }

  private handlePointerDown = (e: PointerEvent) => {
    if (e.button !== 0 || !this.arena.aprilTagBoards) return;
    const ndc = this.getPointerNdc(e);
    this._raycaster.setFromCamera(ndc, this.getActiveCamera());
    const hits = this._raycaster.intersectObjects(this.arena.aprilTagBoards.grabMeshes, false);
    if (hits.length > 0) {
      const tagId = hits[0].object.userData?.dragTargetTagId as number | undefined;
      if (tagId === undefined) return;
      this.draggedTagId = tagId;
      this.controls.enabled = false;
      this.renderer.domElement.style.cursor = 'grabbing';

      const entry = this.arena.aprilTagBoards.entries.find((b) => b.tagId === tagId);
      if (entry && this._raycaster.ray.intersectPlane(this._dragPlane, this._dragHit)) {
        this._dragOffset.set(entry.x - this._dragHit.x, 0, entry.z - this._dragHit.z);
      } else {
        this._dragOffset.set(0, 0, 0);
      }
      this.updateAprilTagVisualState();
      this.emitTelemetryNow();
    }
  };

  private handlePointerMove = (e: PointerEvent) => {
    if (!this.arena.aprilTagBoards) return;
    const ndc = this.getPointerNdc(e);
    this._raycaster.setFromCamera(ndc, this.getActiveCamera());

    if (this.draggedTagId !== null) {
      if (this._raycaster.ray.intersectPlane(this._dragPlane, this._dragHit)) {
        const nextX = this._dragHit.x + this._dragOffset.x;
        const nextZ = this._dragHit.z + this._dragOffset.z;
        this.arena.aprilTagBoards.setBoardPosition(this.draggedTagId, nextX, nextZ, 6.2);
        this.onBoardMoved(this.draggedTagId);
      }
      return;
    }

    const hits = this._raycaster.intersectObjects(this.arena.aprilTagBoards.grabMeshes, false);
    const nextHovered = hits.length > 0 ? (hits[0].object.userData?.dragTargetTagId as number) : null;
    if (nextHovered !== this.hoveredTagId) {
      this.hoveredTagId = nextHovered;
      this.renderer.domElement.style.cursor = nextHovered !== null ? 'grab' : '';
      this.updateAprilTagVisualState();
    }
  };

  private handlePointerUp = () => {
    if (this.draggedTagId !== null) {
      const movedId = this.draggedTagId;
      this.draggedTagId = null;
      this.controls.enabled = this.cameraMode === 'ORBIT';
      this.renderer.domElement.style.cursor = this.hoveredTagId !== null ? 'grab' : '';
      this.onBoardMoved(movedId);
      this.updateAprilTagVisualState();
      this.emitTelemetryNow();
    }
  };

  private onBoardMoved(movedTagId: number) {
    // If bot finished all 4 stations or already visited this dragged board, automatically resume tracking it!
    if (this.isAprilTagAuto) {
      const wasCompletedAll = this.aprilTagStepIndex >= APRILTAG_STATIONS.length;
      const alreadyVisitedMoved = this.aprilTagCompleted.includes(movedTagId);

      if (wasCompletedAll || alreadyVisitedMoved) {
        this.aprilTagCompleted = this.aprilTagCompleted.filter((id) => id !== movedTagId);
        this.aprilTagStepIndex = movedTagId;
        this.aprilTagPauseRemaining = 0;
        this.aprilTagScanElapsed = 0;
        this.aprilTagPhase = 'SCANNING';
        this.aprilTagStatusText = `Theo bảng TAG ${movedTagId}`;
      } else {
        this.aprilTagScanElapsed = Math.min(this.aprilTagScanElapsed, 1.5);
      }
    }
    this.updateAprilTagVisualState();
  }

  private updateAprilTagVisualState() {
    if (!this.arena.aprilTagBoards) return;
    const activeTargetId =
      this.isAprilTagAuto && this.aprilTagStepIndex < APRILTAG_STATIONS.length
        ? APRILTAG_STATIONS[this.aprilTagStepIndex].tagId
        : null;
    this.arena.aprilTagBoards.setVisualState(
      activeTargetId,
      this.aprilTagCompleted,
      this.hoveredTagId,
      this.draggedTagId
    );
  }

  private getAprilTagTelemetrySnapshot(): AprilTagTelemetry {
    const clampedIdx = Math.min(this.aprilTagStepIndex, APRILTAG_STATIONS.length - 1);
    return {
      active: this.isAprilTagAuto,
      phase: this.aprilTagPhase,
      activeStepIndex: this.aprilTagStepIndex,
      targetTagId: APRILTAG_STATIONS[clampedIdx].tagId,
      completedStations: [...this.aprilTagCompleted],
      statusText: this.aprilTagStatusText,
      perception: this.latestPerception,
      boards: this.arena.aprilTagBoards ? this.arena.aprilTagBoards.getBoardPoses() : [],
      draggedTagId: this.draggedTagId,
      hoveredTagId: this.hoveredTagId,
      lidarAngle: this.lidarAngle,
    };
  }

  private emitTelemetryNow() {
    if (!this.onTelemetryUpdate) return;
    this.onTelemetryUpdate(
      this.robotState,
      this.latestDecision,
      this.latestScanPoints,
      this.motorTelemetry,
      this.getAprilTagTelemetrySnapshot()
    );
  }

  private syncWheelParticleColor() {
    if (!this.wheelParticlesMat) return;
    if (this.mapTheme === 'FOREST') this.wheelParticlesMat.color.set('#a16207');
    else if (this.mapTheme === 'DESERT') this.wheelParticlesMat.color.set('#fbbf24');
    else if (this.mapTheme === 'MOON') this.wheelParticlesMat.color.set('#cbd5e1');
    else this.wheelParticlesMat.color.set('#38bdf8');
  }

  private emitWheelParticles(dt: number) {
    const speedMag =
      this.mapTheme === 'LAB'
        ? 0
        : Math.abs(this.robotState.linearVelocity) + Math.abs(this.robotState.angularVelocity) * 0.07;
    if (speedMag > 0.14) {
      this.wheelParticleEmitAccum += dt * Math.min(75, speedMag * 45);
      while (this.wheelParticleEmitAccum >= 1) {
        this.wheelParticleEmitAccum -= 1;
        for (const side of [-1, 1]) {
          const idx = this.wheelParticleCursor;
          this.wheelParticleCursor = (this.wheelParticleCursor + 1) % WHEEL_PARTICLE_COUNT;

          const cosH = Math.cos(this.robotState.heading);
          const sinH = Math.sin(this.robotState.heading);
          const wx = this.robotState.x + cosH * (side * 0.071) + sinH * 0.025;
          const wz = this.robotState.z - sinH * (side * 0.071) + cosH * 0.025;

          this.wheelParticlePositions[idx * 3] = wx + (Math.random() - 0.5) * 0.02;
          this.wheelParticlePositions[idx * 3 + 1] = this.currentGroundY + 0.012;
          this.wheelParticlePositions[idx * 3 + 2] = wz + (Math.random() - 0.5) * 0.02;

          this.wheelParticleVel[idx * 3] = sinH * speedMag * 0.25 + (Math.random() - 0.5) * 0.15;
          this.wheelParticleVel[idx * 3 + 1] = 0.14 + Math.random() * 0.18;
          this.wheelParticleVel[idx * 3 + 2] = cosH * speedMag * 0.25 + (Math.random() - 0.5) * 0.15;
          this.wheelParticleLife[idx] = this.mapTheme === 'MOON' ? 1.35 : 0.75;
        }
      }
    }

    const gravity = this.mapTheme === 'MOON' ? 0.12 : 0.55;
    let dirty = false;
    for (let i = 0; i < WHEEL_PARTICLE_COUNT; i++) {
      if (this.wheelParticleLife[i] > 0) {
        dirty = true;
        this.wheelParticleLife[i] -= dt;
        if (this.wheelParticleLife[i] <= 0) {
          this.wheelParticlePositions[i * 3 + 1] = -999;
        } else {
          this.wheelParticlePositions[i * 3] += this.wheelParticleVel[i * 3] * dt;
          this.wheelParticlePositions[i * 3 + 1] = Math.max(
            this.currentGroundY + 0.005,
            this.wheelParticlePositions[i * 3 + 1] + this.wheelParticleVel[i * 3 + 1] * dt
          );
          this.wheelParticlePositions[i * 3 + 2] += this.wheelParticleVel[i * 3 + 2] * dt;
          this.wheelParticleVel[i * 3 + 1] -= gravity * dt;
        }
      }
    }
    if (dirty || speedMag > 0.14) {
      (this.wheelParticlesGeo.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    }
  }

  private handleResize = () => {
    if (!this.container || this.isDestroyed) return;
    const width = this.container.clientWidth;
    const height = this.container.clientHeight;
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
    this.render();
  };

  public setFpvCanvas(canvas: HTMLCanvasElement | null) {
    this.fpvCanvas = canvas;
    if (canvas && !this.fpvRenderer) {
      this.fpvRenderer = new THREE.WebGLRenderer({ canvas, antialias: false });
      this.fpvRenderer.setSize(canvas.clientWidth, canvas.clientHeight);
      this.fpvRenderer.outputColorSpace = THREE.SRGBColorSpace;
    }
  }

  private afterDraw(cb: () => void) {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (!gl || typeof gl.fenceSync !== 'function') {
      this.yieldTimerId = setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.isDestroyed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const state = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
      if (state === gl.UNSIGNALED) {
        this.yieldTimerId = setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.yieldTimerId = setTimeout(cb, 80);
      }
    };
    this.yieldTimerId = setTimeout(poll, 5);
  }

  private startLoop() {
    let lastRenderTime = performance.now();

    const tick = () => {
      if (this.isDestroyed) return;
      const now = performance.now();
      const dt = Math.min((now - lastRenderTime) / 1000, 0.12);
      lastRenderTime = now;

      this.updateSimulation(dt, now);
      this.render();

      if (this.isSoftwareGl) {
        this.afterDraw(tick);
      } else {
        this.frameId = requestAnimationFrame(tick);
      }
    };

    if (this.isSoftwareGl) {
      this.updateSimulation(0.016, performance.now());
      this.render();
      this.afterDraw(tick);
    } else {
      this.frameId = requestAnimationFrame(tick);
    }
  }

  private updateSimulation(dt: number, nowMs: number = performance.now()) {
    this.elapsedSimTime += dt;
    this.arena.update?.(dt, this.elapsedSimTime);

    // 1. Exploded View Smooth Damping
    this.explodedProgress = THREE.MathUtils.damp(
      this.explodedProgress,
      this.targetExplodedProgress,
      8.0,
      dt
    );
    this.jetbot.setExplodedProgress(this.explodedProgress);

    // 2. 360° RPLiDAR Laser Raycasting
    if (this.isLidarEnabled) {
      const scanSpeed = this.lidarScanFrequency * Math.PI * 2;
      this.lidarAngle = (this.lidarAngle + scanSpeed * dt) % (Math.PI * 2);
      this.jetbot.updateLidarRotation(this.lidarAngle);
      this.jetbot.lidarLaserLine.visible = true;
      jetBotAudio.setLidarRunning(true);
      this.performLidarScan();
    } else {
      jetBotAudio.setLidarRunning(false);
      this.jetbot.lidarLaserLine.visible = false;
    }

    // 3. Navigation Decision
    let appliedLinear = this.targetLinearVelocity;
    let appliedAngular = this.targetAngularVelocity;

    const modeConfig = DRIVE_MODES[this.driveMode];
    let effectiveMaxLinear = modeConfig.maxLinearSpeed;
    let effectiveMaxAngular = modeConfig.maxAngularSpeed;

    if (this.turboBurstRemaining > 0) {
      this.turboBurstRemaining -= dt;
      effectiveMaxLinear = Math.max(effectiveMaxLinear, 1.95);
      effectiveMaxAngular = Math.max(effectiveMaxAngular, 9.0);
    }

    const activeConfig: RobotConfig = {
      ...DEFAULT_JETBOT_CONFIG,
      maxLinearSpeed: effectiveMaxLinear,
      maxAngularSpeed: effectiveMaxAngular,
    };

    // Always compute live 5-channel IR line reading & update underside emitter LEDs
    this.latestLineReading = computeTrackLineError(
      this.robotState.x,
      this.robotState.z,
      this.robotState.heading
    );
    this.jetbot.updateLineSensors(this.latestLineReading.sensors);

    // Always compute live IMX219 AprilTag perception with physical obstacle occlusion
    const boards = this.arena.aprilTagBoards ? this.arena.aprilTagBoards.getBoardPoses() : [];
    const boardSystem = this.arena.aprilTagBoards;
    this.latestPerception = simulateAprilTagDetection(
      this.robotState.x,
      this.robotState.z,
      this.robotState.heading,
      boards,
      (camX, camZ, tagX, tagZ, tagId) => {
        if (!boardSystem) return false;
        const ownCollider = boardSystem.getColliderForTag(tagId);
        this._rayOrigin.set(camX, 0.11, camZ);
        this._losDir.set(tagX - camX, 0, tagZ - camZ);
        const fullDist = this._losDir.length();
        if (fullDist < 0.22) return false;
        this._losDir.divideScalar(fullDist);
        this._raycaster.set(this._rayOrigin, this._losDir);
        this._raycaster.far = fullDist;
        const hits = this._raycaster.intersectObjects(this.arena.colliders, false);
        for (const h of hits) {
          if (h.object !== ownCollider && h.distance < fullDist - 0.16) {
            return true;
          }
        }
        return false;
      }
    );

    if (this.isAprilTagAuto) {
      const targetVisible =
        this.aprilTagStepIndex < APRILTAG_STATIONS.length &&
        this.latestPerception.visibleTags.some(
          (t) => t.tagId === APRILTAG_STATIONS[this.aprilTagStepIndex].tagId
        );
      this.aprilTagScanElapsed = targetVisible ? 0 : this.aprilTagScanElapsed + dt;

      const prevStep = this.aprilTagStepIndex;
      const nav = computeAprilTagNavigation({
        activeStepIndex: this.aprilTagStepIndex,
        completedStations: this.aprilTagCompleted,
        pauseRemainingSec: this.aprilTagPauseRemaining,
        dt,
        robotX: this.robotState.x,
        robotZ: this.robotState.z,
        robotHeading: this.robotState.heading,
        boards,
        perception: this.latestPerception,
        scanPoints: this.latestScanPoints,
        scanElapsedSec: this.aprilTagScanElapsed,
      });

      this.aprilTagStepIndex = nav.activeStepIndex;
      this.aprilTagCompleted = nav.completedStations;
      this.aprilTagPauseRemaining = nav.pauseRemainingSec;
      this.aprilTagPhase = nav.phase;
      this.aprilTagStatusText = nav.statusText;

      if (prevStep !== this.aprilTagStepIndex) {
        this.aprilTagScanElapsed = 0;
        this.updateAprilTagVisualState();
      }

      if (this.isLidarEnabled) {
        const avoidance = computeObstacleAvoidance(this.latestScanPoints);
        this.latestDecision = {
          ...avoidance,
          status:
            nav.phase === 'AVOIDING'
              ? avoidance.status
              : nav.phase === 'SCANNING'
              ? 'SEARCHING'
              : 'CLEAR',
          lineReading: this.latestLineReading,
        };
      }

      appliedLinear = nav.linearVelocity;
      appliedAngular = nav.angularVelocity;
    } else if (this.isLineFollowing) {
      const nav = computeLineFollowingAndAvoidance(
        this.robotState.x,
        this.robotState.z,
        this.robotState.heading,
        this.latestScanPoints,
        true,
        true
      );
      this.latestDecision = nav;
      appliedLinear = (nav.linearSpeed / 0.36) * (effectiveMaxLinear * 0.68);
      appliedAngular = (nav.angularSpeed / 2.2) * (effectiveMaxAngular * 0.72);
    } else if (this.isAutonomous) {
      const avoidance = computeObstacleAvoidance(this.latestScanPoints);
      this.latestDecision = {
        ...avoidance,
        lineReading: this.latestLineReading,
      };
      appliedLinear = (avoidance.linearSpeed / 0.35) * (effectiveMaxLinear * 0.72);
      appliedAngular = (avoidance.angularSpeed / 1.8) * (effectiveMaxAngular * 0.72);
    } else {
      if (this.isLidarEnabled) {
        const avoidance = computeObstacleAvoidance(this.latestScanPoints);
        this.latestDecision = {
          ...avoidance,
          lineReading: this.latestLineReading,
        };
      } else {
        this.latestDecision = {
          ...this.latestDecision,
          lineReading: this.latestLineReading,
        };
      }

      if (this.isScriptActive) {
        const vel = computeVelocitiesFromWheelPowers(
          this.scriptLeftPower,
          this.scriptRightPower,
          effectiveMaxLinear,
          DEFAULT_JETBOT_CONFIG.wheelBase
        );
        appliedLinear = vel.linearVelocity;
        appliedAngular = vel.angularVelocity;
      }
    }

    // 4. Kinematics & Telemetry
    this.robotState = updateRobotPose(
      this.robotState,
      appliedLinear,
      appliedAngular,
      dt,
      activeConfig
    );

    const { omegaLeft, omegaRight } = computeWheelVelocities(
      this.robotState.linearVelocity,
      this.robotState.angularVelocity,
      activeConfig
    );

    this.motorTelemetry = computeMotorTelemetry(
      omegaLeft,
      omegaRight,
      this.robotState.linearVelocity,
      this.driveMode,
      this.motorTelemetry.motorTempCelsius,
      dt
    );

    // Clamp to enlarged ±12.0m arena
    this.robotState.x = Math.max(-ARENA_BOUND_METERS, Math.min(ARENA_BOUND_METERS, this.robotState.x));
    this.robotState.z = Math.max(-ARENA_BOUND_METERS, Math.min(ARENA_BOUND_METERS, this.robotState.z));

    // 5. 5D Ground Elevation, Slope Pitch & Suspension Weight Transfer
    const rx = this.robotState.x;
    const rz = this.robotState.z;
    const sinH = Math.sin(this.robotState.heading);
    const cosH = Math.cos(this.robotState.heading);

    this.currentGroundY = this.arena.getGroundHeight(rx, rz);
    const frontY = this.arena.getGroundHeight(rx - sinH * 0.08, rz - cosH * 0.08);
    const backY = this.arena.getGroundHeight(rx + sinH * 0.08, rz + cosH * 0.08);
    const slopePitch = Math.atan2(frontY - backY, 0.16);

    const accel = (this.robotState.linearVelocity - this.prevLinearVel) / Math.max(0.01, dt);
    this.prevLinearVel = this.robotState.linearVelocity;
    const targetPitch = slopePitch + THREE.MathUtils.clamp(accel * 0.018, -0.055, 0.055);
    const targetRoll = THREE.MathUtils.clamp(
      this.robotState.linearVelocity * this.robotState.angularVelocity * 0.025,
      -0.06,
      0.06
    );

    this.suspPitch = THREE.MathUtils.damp(this.suspPitch, targetPitch, 10, dt);
    this.suspRoll = THREE.MathUtils.damp(this.suspRoll, targetRoll, 10, dt);
    this.jetbot.setSuspensionTilt(this.suspPitch, this.suspRoll);

    this.jetbot.rootGroup.position.set(rx, this.currentGroundY, rz);
    this.jetbot.rootGroup.rotation.y = this.robotState.heading;

    this.jetbot.updateWheelRotations(
      this.robotState.leftWheelAngle,
      this.robotState.rightWheelAngle,
      this.robotState.casterAngle
    );

    this.arena.updateContactShadow(rx, rz, this.currentGroundY);

    // Keep shadow frustum locked onto the robot across the 25m arena
    if (this.keyLight.castShadow) {
      this.keyLight.target.position.set(rx, 0, rz);
      this.keyLight.position.set(
        rx + this.keyLightOffset.x,
        this.keyLightOffset.y,
        rz + this.keyLightOffset.z
      );
    }

    // 6. 5D Wheel Particle Trail & Interactive Checkpoint Gates
    this.emitWheelParticles(dt);

    const checkpoints = this.arena.checkpoints;
    for (let i = 0; i < checkpoints.length; i++) {
      if (this.gateCooldowns[i] > 0) this.gateCooldowns[i] -= dt;
      const gate = checkpoints[i];
      const dist = Math.hypot(rx - gate.x, rz - gate.z);
      if (dist < gate.radius && this.gateCooldowns[i] <= 0) {
        this.gateCooldowns[i] = 2.5;
        gate.triggerPulse();
        jetBotAudio.playCheckpointChime(i);
      }
    }

    // 7. Procedural Audio
    jetBotAudio.updateMotorSound(
      this.robotState.linearVelocity * (this.driveMode === 'TURBO' ? 1.6 : this.driveMode === 'SPORT' ? 1.3 : 1.0),
      this.robotState.angularVelocity
    );
    if (this.latestDecision.minDistance < 0.6) {
      jetBotAudio.triggerProximityBeep(this.latestDecision.minDistance);
    }

    // 8. Camera Follow & Dynamic FOV
    this.updateCameraFollow(dt);

    // 9. Throttled HUD Telemetry
    if (this.onTelemetryUpdate && nowMs - this.lastTelemetryEmitTime >= 80) {
      this.lastTelemetryEmitTime = nowMs;
      this.emitTelemetryNow();
    }
  }

  private performLidarScan() {
    const rayCount = 72;
    const lidarHeight = this.currentGroundY + 0.135;

    this._rayOrigin.set(this.robotState.x, lidarHeight, this.robotState.z);

    const scanPoints: LidarScanPoint[] = [];
    const posAttr = this.lidarPointsGeo.attributes.position as THREE.BufferAttribute;

    for (let i = 0; i < rayCount; i++) {
      const relativeAngle = (i / rayCount) * Math.PI * 2;
      const worldAngle = this.robotState.heading + relativeAngle;

      this._rayDir.set(-Math.sin(worldAngle), 0, -Math.cos(worldAngle)).normalize();
      this._raycaster.set(this._rayOrigin, this._rayDir);
      this._raycaster.far = LIDAR_MAX_RANGE_METERS;

      const intersects = this._raycaster.intersectObjects(this.arena.colliders, false);

      if (intersects.length > 0) {
        const hit = intersects[0];
        scanPoints.push({
          angle: relativeAngle,
          distance: hit.distance,
          hit: true,
        });
        posAttr.setXYZ(i, hit.point.x, hit.point.y, hit.point.z);
      } else {
        scanPoints.push({
          angle: relativeAngle,
          distance: LIDAR_MAX_RANGE_METERS,
          hit: false,
        });
        this._tempVec.copy(this._rayOrigin).addScaledVector(this._rayDir, LIDAR_MAX_RANGE_METERS);
        posAttr.setXYZ(i, this._tempVec.x, this._tempVec.y, this._tempVec.z);
      }
    }

    posAttr.needsUpdate = true;
    this.latestScanPoints = scanPoints;
  }

  private updateCameraFollow(dt: number) {
    const targetFov =
      (this.cameraMode === 'CHASE' || this.cameraMode === 'SIDE') &&
      (this.turboBurstRemaining > 0 || this.driveMode === 'TURBO')
        ? 52
        : 45;
    if (Math.abs(this.camera.fov - targetFov) > 0.05) {
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 6.0, dt);
      this.camera.updateProjectionMatrix();
    }

    const sinH = Math.sin(this.robotState.heading);
    const cosH = Math.cos(this.robotState.heading);

    if (this.cameraMode === 'CHASE') {
      const offsetDist = 0.78;
      const offsetHeight = this.currentGroundY + 0.34;
      const targetX = this.robotState.x + sinH * offsetDist;
      const targetZ = this.robotState.z + cosH * offsetDist;

      this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, targetX, 8.0, dt);
      this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, offsetHeight, 8.0, dt);
      this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, targetZ, 8.0, dt);

      this.camera.lookAt(
        this.robotState.x - sinH * 0.35,
        this.currentGroundY + 0.08,
        this.robotState.z - cosH * 0.35
      );
    } else if (this.cameraMode === 'SIDE') {
      // Dynamic 5D Low-Angle Dolly Tracking View alongside front-right flank
      const sideDist = 0.56;
      const trailDist = 0.22;
      const camH = this.currentGroundY + 0.21;
      const targetX = this.robotState.x + cosH * sideDist + sinH * trailDist;
      const targetZ = this.robotState.z - sinH * sideDist + cosH * trailDist;

      this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, targetX, 8.0, dt);
      this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, camH, 8.0, dt);
      this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, targetZ, 8.0, dt);

      this.camera.lookAt(
        this.robotState.x - sinH * 0.14,
        this.currentGroundY + 0.085,
        this.robotState.z - cosH * 0.14
      );
    } else if (this.cameraMode === 'TOP_DOWN') {
      this.camera.position.set(this.robotState.x, this.currentGroundY + 7.5, this.robotState.z + 0.04);
      this.camera.lookAt(this.robotState.x, this.currentGroundY, this.robotState.z);
    } else if (this.cameraMode === 'ORBIT') {
      this.controls.update();
    }
  }

  private render() {
    if (this.cameraMode === 'FPV') {
      this.renderer.render(this.scene, this.fpvCamera);
    } else {
      this.renderer.render(this.scene, this.camera);
    }
  }

  public setCameraPreset(mode: CameraViewMode) {
    this.cameraMode = mode;
    this.controls.enabled = mode === 'ORBIT';

    const sinH = Math.sin(this.robotState.heading);
    const cosH = Math.cos(this.robotState.heading);

    if (mode === 'ORBIT') {
      this.camera.position.set(
        this.robotState.x - cosH * 1.05 + sinH * 2.15,
        this.currentGroundY + 1.45,
        this.robotState.z + sinH * 1.05 + cosH * 2.15
      );
      this.controls.target.set(
        this.robotState.x - sinH * 0.35,
        this.currentGroundY + 0.12,
        this.robotState.z - cosH * 0.35
      );
      this.controls.update();
    } else if (mode === 'CHASE') {
      this.camera.position.set(
        this.robotState.x + sinH * 0.78,
        this.currentGroundY + 0.34,
        this.robotState.z + cosH * 0.78
      );
      this.camera.lookAt(
        this.robotState.x - sinH * 0.35,
        this.currentGroundY + 0.08,
        this.robotState.z - cosH * 0.35
      );
    } else if (mode === 'SIDE') {
      this.camera.position.set(
        this.robotState.x + cosH * 0.56 + sinH * 0.22,
        this.currentGroundY + 0.21,
        this.robotState.z - sinH * 0.56 + cosH * 0.22
      );
      this.camera.lookAt(
        this.robotState.x - sinH * 0.14,
        this.currentGroundY + 0.085,
        this.robotState.z - cosH * 0.14
      );
    } else if (mode === 'TOP_DOWN') {
      this.camera.position.set(this.robotState.x, this.currentGroundY + 7.5, this.robotState.z + 0.04);
      this.camera.lookAt(this.robotState.x, this.currentGroundY, this.robotState.z);
    }

    this.camera.updateMatrixWorld();
    this.render();
  }

  public setChassisColor(hex: string) {
    this.jetbot.setChassisColor(hex);
  }

  public setDriveMode(mode: DriveMode) {
    this.driveMode = mode;
  }

  public triggerTurboBurst() {
    this.turboBurstRemaining = 2.5;
  }

  public setHeadlights(enabled: boolean, highBeam = false) {
    this.headlightsEnabled = enabled;
    this.highBeam = highBeam;
    this.jetbot.setHeadlights(enabled, highBeam);
  }

  public setUnderglowColor(hex: string) {
    this.underglowColor = hex;
    this.jetbot.setUnderglowColor(hex);
  }

  public setExplodedView(progress: number) {
    this.targetExplodedProgress = progress;
  }

  private applyMapAtmosphere(env: MapEnvironment) {
    const a = env.atmosphere;
    this.scene.background = new THREE.Color(a.backgroundColor);
    this.scene.fog = new THREE.FogExp2(a.fogColor, a.fogDensity);

    this.keyLight.color.set(a.keyColor);
    this.keyLight.intensity = a.keyIntensity;
    this.keyLightOffset.set(a.keyPos[0], a.keyPos[1], a.keyPos[2]);
    this.keyLight.position.set(
      this.robotState.x + a.keyPos[0],
      a.keyPos[1],
      this.robotState.z + a.keyPos[2]
    );

    this.fillLight.color.set(a.fillColor);
    this.fillLight.intensity = a.fillIntensity;

    this.hemiLight.color.set(a.hemiSky);
    this.hemiLight.groundColor.set(a.hemiGround);
    this.hemiLight.intensity = a.hemiIntensity;

    this.rimLight.color.set(a.rimColor);
    this.rimLight.intensity = a.rimIntensity;
  }

  public setMapTheme(theme: MapTheme) {
    if (this.mapTheme === theme) return;
    this.mapTheme = theme;

    const prev = this.arena;
    this.scene.remove(prev.sceneGroup);
    prev.dispose();

    const next = createMapEnvironment(theme);
    this.arena = next;
    this.applyMapAtmosphere(next);
    this.scene.add(next.sceneGroup);
    this.currentGroundY = next.getGroundHeight(this.robotState.x, this.robotState.z);
    next.updateContactShadow(this.robotState.x, this.robotState.z, this.currentGroundY);
    this.syncWheelParticleColor();
    this.scene.updateMatrixWorld(true);
    this.updateAprilTagVisualState();
    if (this.isLidarEnabled) {
      this.performLidarScan();
      this.latestDecision = computeObstacleAvoidance(this.latestScanPoints);
    }
    this.emitTelemetryNow();
  }

  public startAprilTagMission() {
    this.isAutonomous = false;
    this.isLineFollowing = false;
    this.isScriptActive = false;
    this.isLidarEnabled = true;
    this.isAprilTagAuto = true;
    if (this.aprilTagStepIndex >= APRILTAG_STATIONS.length) {
      this.aprilTagStepIndex = 0;
      this.aprilTagCompleted = [];
    }
    this.aprilTagPauseRemaining = 0;
    this.aprilTagScanElapsed = 0;
    this.aprilTagPhase = 'SCANNING';
    const targetId = APRILTAG_STATIONS[this.aprilTagStepIndex].tagId;
    this.aprilTagStatusText = `Tìm TAG ${targetId}`;
    this.updateAprilTagVisualState();
    this.emitTelemetryNow();
  }

  public stopAprilTagMission() {
    this.isAprilTagAuto = false;
    this.aprilTagPhase = 'IDLE';
    this.aprilTagStatusText = 'Đã dừng';
    this.targetLinearVelocity = 0;
    this.targetAngularVelocity = 0;
    this.updateAprilTagVisualState();
    this.emitTelemetryNow();
  }

  public selectAprilTagTarget(tagId: 0 | 1 | 2 | 3) {
    this.aprilTagStepIndex = tagId;
    this.aprilTagCompleted = this.aprilTagCompleted.filter((id) => id < tagId);
    this.aprilTagPauseRemaining = 0;
    this.aprilTagScanElapsed = 0;
    this.aprilTagPhase = this.isAprilTagAuto ? 'SCANNING' : 'IDLE';
    this.aprilTagStatusText = this.isAprilTagAuto ? `Tìm TAG ${tagId}` : `Chọn TAG ${tagId}`;
    this.updateAprilTagVisualState();
    this.emitTelemetryNow();
  }

  public resetAprilTagStations() {
    this.arena.aprilTagBoards?.resetBoards();
    this.aprilTagStepIndex = 0;
    this.aprilTagCompleted = [];
    this.aprilTagPauseRemaining = 0;
    this.aprilTagScanElapsed = 0;
    this.aprilTagPhase = this.isAprilTagAuto ? 'SCANNING' : 'IDLE';
    this.aprilTagStatusText = this.isAprilTagAuto ? 'Tìm TAG 0' : 'Sẵn sàng';
    this.resetRobot();
    this.updateAprilTagVisualState();
    this.emitTelemetryNow();
  }

  public getAprilTagState() {
    return this.latestPerception.primaryTag;
  }

  public setScriptActive(active: boolean) {
    this.isScriptActive = active;
    if (!active) {
      this.scriptLeftPower = 0;
      this.scriptRightPower = 0;
    }
  }

  public setScriptWheelPowers(left: number, right: number) {
    this.isScriptActive = true;
    this.scriptLeftPower = left;
    this.scriptRightPower = right;
  }

  public getLidarSectors(): LidarSectors {
    return computeLidarSectors(this.latestScanPoints, LIDAR_MAX_RANGE_METERS);
  }

  public getScanPoints(): LidarScanPoint[] {
    return this.latestScanPoints;
  }

  public getLineSensor(): TrackSensorReading {
    return this.latestLineReading;
  }

  public resetRobot() {
    this.robotState = {
      x: 0,
      z: 0,
      heading: 0,
      linearVelocity: 0,
      angularVelocity: 0,
      leftWheelAngle: 0,
      rightWheelAngle: 0,
      casterAngle: 0,
    };
    this.targetLinearVelocity = 0;
    this.targetAngularVelocity = 0;
    this.isAutonomous = false;
    this.isLineFollowing = false;
    this.isAprilTagAuto = false;
    this.aprilTagStepIndex = 0;
    this.aprilTagCompleted = [];
    this.aprilTagPauseRemaining = 0;
    this.aprilTagScanElapsed = 0;
    this.aprilTagPhase = 'IDLE';
    this.aprilTagStatusText = 'Sẵn sàng';
    this.isScriptActive = false;
    this.scriptLeftPower = 0;
    this.scriptRightPower = 0;
    this.currentGroundY = this.arena.getGroundHeight(0, 0);
    this.jetbot.setSuspensionTilt(0, 0);
    this.arena.updateContactShadow(0, 0, this.currentGroundY);
    this.controls.target.set(0, 0.12, -0.35);
    this.updateAprilTagVisualState();
  }

  public destroy() {
    this.isDestroyed = true;
    window.removeEventListener('resize', this.handleResize);
    this.renderer.domElement.removeEventListener('pointerdown', this.handlePointerDown);
    window.removeEventListener('pointermove', this.handlePointerMove);
    window.removeEventListener('pointerup', this.handlePointerUp);
    cancelAnimationFrame(this.frameId);
    if (this.yieldTimerId !== null) {
      clearTimeout(this.yieldTimerId);
      this.yieldTimerId = null;
    }

    this.arena.dispose();
    this.wheelParticlesGeo.dispose();
    this.wheelParticlesMat.dispose();
    this.renderer.dispose();
    if (this.fpvRenderer) this.fpvRenderer.dispose();
    if (this.renderer.domElement && this.renderer.domElement.parentNode) {
      this.renderer.domElement.parentNode.removeChild(this.renderer.domElement);
    }
  }
}
