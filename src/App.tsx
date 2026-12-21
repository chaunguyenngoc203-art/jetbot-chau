import { useEffect, useRef, useState, useCallback } from 'react';
import { SceneManager, CameraViewMode, AprilTagTelemetry } from './simulation/sceneManager';
import { APRILTAG_STATIONS } from './simulation/apriltag';
import { MapTheme } from './simulation/maps';
import {
  BOT_SCRIPT_PRESETS,
  BotLogEntry,
  BotScriptRunner,
  BotScriptStatus,
} from './simulation/botScriptEngine';
import {
  RobotState,
  LineAndObstacleDecision,
  LidarScanPoint,
  MotorTelemetry,
  DriveMode,
  DRIVE_MODES,
} from './simulation/kinematics';
import { ControlOverlay } from './components/ControlOverlay';
import { LidarRadarView } from './components/LidarRadarView';
import { FpvCameraView } from './components/FpvCameraView';

const INITIAL_APRILTAG_TELEMETRY: AprilTagTelemetry = {
  active: false,
  phase: 'IDLE',
  activeStepIndex: 0,
  targetTagId: 0,
  completedStations: [],
  statusText: 'Sẵn sàng',
  perception: {
    primaryTag: { seen: false, tagId: -1, centerX: 0, xM: 0, yM: 0, zM: 0 },
    visibleTags: [],
  },
  boards: APRILTAG_STATIONS.map((s) => ({ tagId: s.tagId, x: s.defaultX, z: s.defaultZ })),
  draggedTagId: null,
  hoveredTagId: null,
  lidarAngle: 0,
};

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const fpvCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const sceneManagerRef = useRef<SceneManager | null>(null);
  const scriptRunnerRef = useRef<BotScriptRunner | null>(null);

  // Reactive state for HUD
  const [robotState, setRobotState] = useState<RobotState>({
    x: 0,
    z: 0,
    heading: 0,
    linearVelocity: 0,
    angularVelocity: 0,
    leftWheelAngle: 0,
    rightWheelAngle: 0,
    casterAngle: 0,
  });

  const [decision, setDecision] = useState<LineAndObstacleDecision>({
    linearSpeed: 0,
    angularSpeed: 0,
    status: 'CLEAR',
    minDistance: 10.0,
    lineReading: {
      sensors: [0, 0, 1, 0, 0],
      lineError: 0,
      lateralOffsetMeters: 0,
      headingErrorRad: 0,
      distanceToLine: 0,
      onTrack: true,
    },
  });

  const [scanPoints, setScanPoints] = useState<LidarScanPoint[]>([]);
  const [aprilTag, setAprilTag] = useState<AprilTagTelemetry>(INITIAL_APRILTAG_TELEMETRY);

  // Motor Dynamics & Powertrain State
  const [driveMode, setDriveMode] = useState<DriveMode>('NORMAL');
  const [motorTelemetry, setMotorTelemetry] = useState<MotorTelemetry>({
    leftRpm: 0,
    rightRpm: 0,
    leftTorqueNcm: 0,
    rightTorqueNcm: 0,
    totalCurrentAmps: 0.85,
    batteryVoltage: 12.3,
    totalPowerWatts: 10.5,
    motorTempCelsius: 30.0,
  });

  // Map & Lighting State
  const [mapTheme, setMapTheme] = useState<MapTheme>('LAB');
  const [headlightsEnabled, setHeadlightsEnabled] = useState(true);
  const [highBeam, setHighBeam] = useState(false);
  const [underglowColor, setUnderglowColor] = useState('#000000');

  const [isAutonomous, setIsAutonomous] = useState(false);
  const [isLineFollowing, setIsLineFollowing] = useState(false);
  const [isLidarEnabled, setIsLidarEnabled] = useState(true);
  const [explodedProgress, setExplodedProgress] = useState(0);
  const [selectedColor, setSelectedColor] = useState('#10b981');
  const [cameraMode, setCameraMode] = useState<CameraViewMode>('ORBIT');

  const [showRadar, setShowRadar] = useState(true);
  const [showFpv, setShowFpv] = useState(true);
  const [isHudHidden, setIsHudHidden] = useState(false);

  // Bot Code Editor State
  const [selectedPresetId, setSelectedPresetId] = useState<string>(BOT_SCRIPT_PRESETS[0].id);
  const [botCode, setBotCode] = useState<string>(BOT_SCRIPT_PRESETS[0].code);
  const [scriptStatus, setScriptStatus] = useState<BotScriptStatus>('idle');
  const [scriptError, setScriptError] = useState<string | null>(null);
  const [scriptLogs, setScriptLogs] = useState<BotLogEntry[]>([]);

  const isAutonomousRef = useRef(isAutonomous);
  isAutonomousRef.current = isAutonomous;
  const isLineFollowingRef = useRef(isLineFollowing);
  isLineFollowingRef.current = isLineFollowing;
  const isAprilTagRef = useRef(aprilTag.active);
  isAprilTagRef.current = aprilTag.active;
  const cameraModeRef = useRef(cameraMode);
  cameraModeRef.current = cameraMode;
  const driveModeRef = useRef(driveMode);
  driveModeRef.current = driveMode;
  const scriptStatusRef = useRef(scriptStatus);
  scriptStatusRef.current = scriptStatus;

  const heldKeys = useRef<{ [key: string]: boolean }>({});

  const updateDriveFromKeys = useCallback(() => {
    const mgr = sceneManagerRef.current;
    if (
      !mgr ||
      isAutonomousRef.current ||
      isLineFollowingRef.current ||
      isAprilTagRef.current ||
      scriptStatusRef.current === 'running'
    ) {
      return;
    }

    const keys = heldKeys.current;
    let linear = 0;
    let angular = 0;

    const cfg = DRIVE_MODES[driveModeRef.current];
    const speed = cfg.maxLinearSpeed;
    const angSpeed = cfg.maxAngularSpeed * 0.85;

    if (keys['w'] || keys['W'] || keys['ArrowUp']) linear += speed;
    if (keys['s'] || keys['S'] || keys['ArrowDown']) linear -= speed * 0.7;
    if (keys['a'] || keys['A'] || keys['ArrowLeft']) angular += angSpeed;
    if (keys['d'] || keys['D'] || keys['ArrowRight']) angular -= angSpeed;

    mgr.targetLinearVelocity = linear;
    mgr.targetAngularVelocity = angular;
  }, []);

  useEffect(() => {
    if (!mountRef.current) return;

    const manager = new SceneManager({
      container: mountRef.current,
      fpvContainer: fpvCanvasRef.current,
      onTelemetryUpdate: (state, dec, scans, mTel, tagTel) => {
        setRobotState({ ...state });
        setDecision({ ...dec });
        setScanPoints([...scans]);
        if (mTel) setMotorTelemetry({ ...mTel });
        if (tagTel) setAprilTag(tagTel);
      },
    });

    sceneManagerRef.current = manager;

    const runner = new BotScriptRunner({
      setWheelPowers: (left, right) => {
        manager.setScriptWheelPowers(left, right);
      },
      stop: () => {
        manager.setScriptActive(false);
        manager.targetLinearVelocity = 0;
        manager.targetAngularVelocity = 0;
      },
      setHeadlights: (enabled, high = false) => {
        setHeadlightsEnabled(enabled);
        setHighBeam(high);
        manager.setHeadlights(enabled, high);
      },
      setUnderglowColor: (hex) => {
        setUnderglowColor(hex);
        manager.setUnderglowColor(hex);
      },
      getLidarSectors: () => manager.getLidarSectors(),
      getScanPoints: () => manager.getScanPoints(),
      getLineSensor: () => manager.getLineSensor(),
      getAprilTagState: () => manager.getAprilTagState(),
      getTelemetry: () => ({
        x: manager.robotState.x,
        z: manager.robotState.z,
        headingDeg: (manager.robotState.heading * 180) / Math.PI,
        linearVelocity: manager.robotState.linearVelocity,
        angularVelocity: manager.robotState.angularVelocity,
      }),
      onLog: (entry) => {
        setScriptLogs((prev) => [...prev.slice(-79), entry]);
      },
      onStatusChange: (status, errMsg) => {
        setScriptStatus(status);
        setScriptError(errMsg ?? null);
      },
    });
    scriptRunnerRef.current = runner;

    const urlParams = new URLSearchParams(window.location.search);
    if (urlParams.get('autostart') === '1') {
      manager.startAprilTagMission();
    }
    const mapParam = urlParams.get('map')?.toUpperCase();
    if (mapParam === 'FOREST' || mapParam === 'DESERT' || mapParam === 'MOON' || mapParam === 'LAB') {
      manager.setMapTheme(mapParam);
      setMapTheme(mapParam);
    }

    const cameraCycleOrder: CameraViewMode[] = ['ORBIT', 'CHASE', 'SIDE', 'TOP_DOWN', 'FPV'];
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;

      heldKeys.current[e.key] = true;

      if (e.key === ' ' || e.code === 'Space') {
        e.preventDefault();
        runner.stop();
        manager.stopAprilTagMission();
        manager.targetLinearVelocity = 0;
        manager.targetAngularVelocity = 0;
        manager.isAutonomous = false;
        manager.isLineFollowing = false;
        setIsAutonomous(false);
        setIsLineFollowing(false);
      } else if (e.key === 'c' || e.key === 'C') {
        const idx = cameraCycleOrder.indexOf(cameraModeRef.current);
        const nextMode = cameraCycleOrder[(idx + 1) % cameraCycleOrder.length];
        setCameraMode(nextMode);
        manager.setCameraPreset(nextMode);
      } else if (e.key === 'b' || e.key === 'B' || e.key === 'Shift') {
        manager.triggerTurboBurst();
      } else {
        updateDriveFromKeys();
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      heldKeys.current[e.key] = false;
      updateDriveFromKeys();
    };

    const onBlur = () => {
      heldKeys.current = {};
      updateDriveFromKeys();
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);

    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
      runner.stop();
      scriptRunnerRef.current = null;
      manager.destroy();
      sceneManagerRef.current = null;
    };
  }, [updateDriveFromKeys]);

  useEffect(() => {
    if (sceneManagerRef.current && fpvCanvasRef.current) {
      sceneManagerRef.current.setFpvCanvas(fpvCanvasRef.current);
    }
  }, [showFpv]);

  const handleSelectMapTheme = (theme: MapTheme) => {
    setMapTheme(theme);
    sceneManagerRef.current?.setMapTheme(theme);
  };

  const handleStartAprilTag = () => {
    scriptRunnerRef.current?.stop();
    setIsAutonomous(false);
    setIsLineFollowing(false);
    sceneManagerRef.current?.startAprilTagMission();
  };

  const handleStopAprilTag = () => {
    sceneManagerRef.current?.stopAprilTagMission();
  };

  const handleResetAprilTag = () => {
    scriptRunnerRef.current?.stop();
    setIsAutonomous(false);
    setIsLineFollowing(false);
    sceneManagerRef.current?.resetAprilTagStations();
  };

  const handleSelectAprilTagTarget = (tagId: 0 | 1 | 2 | 3) => {
    sceneManagerRef.current?.selectAprilTagTarget(tagId);
  };

  const handleToggleAutonomous = (val: boolean) => {
    if (val) {
      scriptRunnerRef.current?.stop();
      sceneManagerRef.current?.stopAprilTagMission();
      setIsLineFollowing(false);
    }
    setIsAutonomous(val);
    if (sceneManagerRef.current) {
      sceneManagerRef.current.isAutonomous = val;
      if (val) sceneManagerRef.current.isLineFollowing = false;
      if (!val) {
        sceneManagerRef.current.targetLinearVelocity = 0;
        sceneManagerRef.current.targetAngularVelocity = 0;
      }
    }
  };

  const handleToggleLineFollowing = (val: boolean) => {
    if (val) {
      scriptRunnerRef.current?.stop();
      sceneManagerRef.current?.stopAprilTagMission();
      setIsAutonomous(false);
    }
    setIsLineFollowing(val);
    if (sceneManagerRef.current) {
      sceneManagerRef.current.isLineFollowing = val;
      if (val) sceneManagerRef.current.isAutonomous = false;
      if (!val) {
        sceneManagerRef.current.targetLinearVelocity = 0;
        sceneManagerRef.current.targetAngularVelocity = 0;
      }
    }
  };

  const handleToggleLidar = (val: boolean) => {
    setIsLidarEnabled(val);
    if (sceneManagerRef.current) {
      sceneManagerRef.current.isLidarEnabled = val;
    }
  };

  const handleChangeExploded = (val: number) => {
    setExplodedProgress(val);
    sceneManagerRef.current?.setExplodedView(val);
  };

  const handleSelectColor = (hex: string) => {
    setSelectedColor(hex);
    sceneManagerRef.current?.setChassisColor(hex);
  };

  const handleChangeCameraMode = (mode: CameraViewMode) => {
    setCameraMode(mode);
    sceneManagerRef.current?.setCameraPreset(mode);
  };

  const handleReset = () => {
    scriptRunnerRef.current?.stop();
    if (sceneManagerRef.current) {
      sceneManagerRef.current.resetAprilTagStations();
      setIsAutonomous(false);
      setIsLineFollowing(false);
      setExplodedProgress(0);
    }
  };

  const handleEmergencyStop = () => {
    scriptRunnerRef.current?.stop();
    if (sceneManagerRef.current) {
      sceneManagerRef.current.stopAprilTagMission();
      sceneManagerRef.current.targetLinearVelocity = 0;
      sceneManagerRef.current.targetAngularVelocity = 0;
      sceneManagerRef.current.isAutonomous = false;
      sceneManagerRef.current.isLineFollowing = false;
      setIsAutonomous(false);
      setIsLineFollowing(false);
    }
  };

  const handleDriveCommand = (linear: number, angular: number) => {
    if (
      sceneManagerRef.current &&
      !isAutonomous &&
      !isLineFollowing &&
      !aprilTag.active &&
      scriptStatus !== 'running'
    ) {
      sceneManagerRef.current.targetLinearVelocity = linear;
      sceneManagerRef.current.targetAngularVelocity = angular;
    }
  };

  const handleSelectDriveMode = (mode: DriveMode) => {
    setDriveMode(mode);
    sceneManagerRef.current?.setDriveMode(mode);
  };

  const handleTriggerTurboBurst = () => {
    sceneManagerRef.current?.triggerTurboBurst();
  };

  const handleToggleHeadlights = () => {
    const next = !headlightsEnabled;
    setHeadlightsEnabled(next);
    sceneManagerRef.current?.setHeadlights(next, highBeam);
  };

  const handleToggleHighBeam = () => {
    const next = !highBeam;
    setHighBeam(next);
    sceneManagerRef.current?.setHeadlights(headlightsEnabled, next);
  };

  const handleSelectUnderglow = (hex: string) => {
    setUnderglowColor(hex);
    sceneManagerRef.current?.setUnderglowColor(hex);
  };

  const handleSelectPreset = (presetId: string) => {
    const preset = BOT_SCRIPT_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    scriptRunnerRef.current?.stop();
    setSelectedPresetId(preset.id);
    setBotCode(preset.code);
    setScriptError(null);
  };

  const handleRunScript = () => {
    if (!scriptRunnerRef.current) return;
    setIsAutonomous(false);
    setIsLineFollowing(false);
    sceneManagerRef.current?.stopAprilTagMission();
    if (sceneManagerRef.current) {
      sceneManagerRef.current.isAutonomous = false;
      sceneManagerRef.current.isLineFollowing = false;
    }
    setScriptError(null);
    void scriptRunnerRef.current.run(botCode);
  };

  const handleStopScript = () => {
    scriptRunnerRef.current?.stop();
  };

  return (
    <main
      className="relative w-screen h-screen bg-slate-950 overflow-hidden select-none"
      data-testid="jetbot-simulation-container"
      data-state={
        aprilTag.active
          ? 'apriltag'
          : scriptStatus === 'running'
          ? 'scripting'
          : isLineFollowing
          ? 'line-following'
          : isAutonomous
          ? 'autonomous'
          : 'manual'
      }
      data-map={mapTheme}
      data-camera={cameraMode}
      data-script-state={scriptStatus}
      data-apriltag-phase={aprilTag.phase}
      data-apriltag-target={aprilTag.targetTagId}
      data-apriltag-completed={aprilTag.completedStations.join(',')}
    >
      {/* 3D WebGL Canvas Container */}
      <div
        ref={mountRef}
        className="absolute inset-0 w-full h-full cursor-grab active:cursor-grabbing"
      />

      {/* Floating Translucent Sensor Picture-in-Picture Views (hidden in Zen mode) */}
      {!isHudHidden && (
        <div className="absolute top-14 right-3 flex flex-col gap-2 pointer-events-auto z-20">
          {showRadar && (
            <LidarRadarView
              scanPoints={scanPoints}
              minDistance={decision.minDistance}
              lidarAngle={aprilTag.lidarAngle}
              robotX={robotState.x}
              robotZ={robotState.z}
              robotHeading={robotState.heading}
              boards={aprilTag.boards}
              targetTagId={aprilTag.targetTagId}
            />
          )}

          {showFpv && (
            <FpvCameraView
              linearVelocity={robotState.linearVelocity}
              minDistance={decision.minDistance}
              isFpvActive={cameraMode === 'FPV'}
              perception={aprilTag.perception}
              onToggleFpvCamera={() => {
                const newMode = cameraMode === 'FPV' ? 'ORBIT' : 'FPV';
                handleChangeCameraMode(newMode);
              }}
            />
          )}
        </div>
      )}

      {/* Unified Minimalist Translucent Dock */}
      <ControlOverlay
        robotState={robotState}
        decision={decision}
        scanPoints={scanPoints}
        motorTelemetry={motorTelemetry}
        aprilTag={aprilTag}
        onStartAprilTag={handleStartAprilTag}
        onStopAprilTag={handleStopAprilTag}
        onResetAprilTag={handleResetAprilTag}
        onSelectAprilTagTarget={handleSelectAprilTagTarget}
        driveMode={driveMode}
        onSelectDriveMode={handleSelectDriveMode}
        onTriggerTurboBurst={handleTriggerTurboBurst}
        headlightsEnabled={headlightsEnabled}
        highBeam={highBeam}
        onToggleHeadlights={handleToggleHeadlights}
        onToggleHighBeam={handleToggleHighBeam}
        underglowColor={underglowColor}
        onSelectUnderglow={handleSelectUnderglow}
        isAutonomous={isAutonomous}
        onToggleAutonomous={handleToggleAutonomous}
        isLineFollowing={isLineFollowing}
        onToggleLineFollowing={handleToggleLineFollowing}
        isLidarEnabled={isLidarEnabled}
        onToggleLidar={handleToggleLidar}
        explodedProgress={explodedProgress}
        onChangeExploded={handleChangeExploded}
        onSelectColor={handleSelectColor}
        selectedColor={selectedColor}
        cameraMode={cameraMode}
        onChangeCameraMode={handleChangeCameraMode}
        onReset={handleReset}
        onEmergencyStop={handleEmergencyStop}
        onDriveCommand={handleDriveCommand}
        showRadar={showRadar}
        onToggleRadar={setShowRadar}
        showFpv={showFpv}
        onToggleFpv={setShowFpv}
        isHudHidden={isHudHidden}
        onToggleHudHidden={setIsHudHidden}
        mapTheme={mapTheme}
        onSelectMapTheme={handleSelectMapTheme}
        botCode={botCode}
        onChangeBotCode={(next) => {
          setBotCode(next);
          if (scriptError) setScriptError(null);
        }}
        selectedPresetId={selectedPresetId}
        onSelectPreset={handleSelectPreset}
        scriptStatus={scriptStatus}
        scriptError={scriptError}
        scriptLogs={scriptLogs}
        onRunScript={handleRunScript}
        onStopScript={handleStopScript}
        onClearScriptLogs={() => setScriptLogs([])}
      />
    </main>
  );
}
