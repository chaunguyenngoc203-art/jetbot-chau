import { useState, useEffect } from 'react';
import {
  Gamepad2,
  Radar,
  Layers,
  Bot,
  Volume2,
  VolumeX,
  RotateCcw,
  ShieldAlert,
  ChevronDown,
  ChevronUp,
  Camera,
  Sparkles,
  Send,
  Loader2,
  Zap,
  Flame,
  Sun,
  Gauge,
  Thermometer,
  Activity,
  Code2,
  Trees,
  Mountain,
  Moon,
  FlaskConical,
  QrCode,
  Play,
  Square,
  Eye,
  EyeOff,
  BookOpen,
  Check,
} from 'lucide-react';
import {
  RobotState,
  LineAndObstacleDecision,
  LidarScanPoint,
  MotorTelemetry,
  DriveMode,
  DRIVE_MODES,
} from '../simulation/kinematics';
import { CameraViewMode, AprilTagTelemetry } from '../simulation/sceneManager';
import {
  APRILTAG_LESSON_STAGES,
  APRILTAG_STATIONS,
} from '../simulation/apriltag';
import { MAP_THEMES, MapTheme } from '../simulation/maps';
import { BotLogEntry, BotScriptStatus } from '../simulation/botScriptEngine';
import { BotCodePanel } from './BotCodePanel';
import { jetBotAudio } from '../simulation/audio';

interface ControlOverlayProps {
  robotState: RobotState;
  decision: LineAndObstacleDecision;
  scanPoints: LidarScanPoint[];
  motorTelemetry: MotorTelemetry;
  aprilTag: AprilTagTelemetry;
  onStartAprilTag: () => void;
  onStopAprilTag: () => void;
  onResetAprilTag: () => void;
  onSelectAprilTagTarget: (tagId: 0 | 1 | 2 | 3) => void;
  driveMode: DriveMode;
  onSelectDriveMode: (mode: DriveMode) => void;
  onTriggerTurboBurst: () => void;
  headlightsEnabled: boolean;
  highBeam: boolean;
  onToggleHeadlights: () => void;
  onToggleHighBeam: () => void;
  underglowColor: string;
  onSelectUnderglow: (hex: string) => void;
  isAutonomous: boolean;
  onToggleAutonomous: (val: boolean) => void;
  isLineFollowing: boolean;
  onToggleLineFollowing: (val: boolean) => void;
  isLidarEnabled: boolean;
  onToggleLidar: (val: boolean) => void;
  explodedProgress: number;
  onChangeExploded: (val: number) => void;
  onSelectColor: (hex: string) => void;
  selectedColor: string;
  cameraMode: CameraViewMode;
  onChangeCameraMode: (mode: CameraViewMode) => void;
  onReset: () => void;
  onEmergencyStop: () => void;
  onDriveCommand: (linear: number, angular: number) => void;
  showRadar: boolean;
  onToggleRadar: (val: boolean) => void;
  showFpv: boolean;
  onToggleFpv: (val: boolean) => void;
  isHudHidden: boolean;
  onToggleHudHidden: (val: boolean) => void;
  mapTheme: MapTheme;
  onSelectMapTheme: (theme: MapTheme) => void;
  botCode: string;
  onChangeBotCode: (next: string) => void;
  selectedPresetId: string;
  onSelectPreset: (presetId: string) => void;
  scriptStatus: BotScriptStatus;
  scriptError: string | null;
  scriptLogs: BotLogEntry[];
  onRunScript: () => void;
  onStopScript: () => void;
  onClearScriptLogs: () => void;
}

export const ControlOverlay: React.FC<ControlOverlayProps> = ({
  robotState,
  decision,
  motorTelemetry,
  aprilTag,
  onStartAprilTag,
  onStopAprilTag,
  onResetAprilTag,
  onSelectAprilTagTarget,
  driveMode,
  onSelectDriveMode,
  onTriggerTurboBurst,
  headlightsEnabled,
  highBeam,
  onToggleHeadlights,
  onToggleHighBeam,
  underglowColor,
  onSelectUnderglow,
  isAutonomous,
  onToggleAutonomous,
  isLineFollowing,
  onToggleLineFollowing,
  isLidarEnabled,
  onToggleLidar,
  explodedProgress,
  onChangeExploded,
  onSelectColor,
  selectedColor,
  cameraMode,
  onChangeCameraMode,
  onReset,
  onEmergencyStop,
  onDriveCommand,
  showRadar,
  onToggleRadar,
  showFpv,
  onToggleFpv,
  isHudHidden,
  onToggleHudHidden,
  mapTheme,
  onSelectMapTheme,
  botCode,
  onChangeBotCode,
  selectedPresetId,
  onSelectPreset,
  scriptStatus,
  scriptError,
  scriptLogs,
  onRunScript,
  onStopScript,
  onClearScriptLogs,
}) => {
  const [isCollapsed, setIsCollapsed] = useState(false);
  const [activeTab, setActiveTab] = useState<'apriltag' | 'drive' | 'code' | 'sensors' | 'exploded' | 'ai'>('apriltag');
  const [showRoadmap, setShowRoadmap] = useState(true);
  const [selectedStage, setSelectedStage] = useState<number>(5);
  const [isMuted, setIsMuted] = useState(false);

  // AI Assistant State
  const [aiPrompt, setAiPrompt] = useState('');
  const [aiResponse, setAiResponse] = useState<string | null>(null);
  const [isAiLoading, setIsAiLoading] = useState(false);
  const [isTtsPlaying, setIsTtsPlaying] = useState(false);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key === 'h' || e.key === 'H') {
        if (isHudHidden) {
          onToggleHudHidden(false);
        } else {
          setIsCollapsed((prev) => !prev);
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isHudHidden, onToggleHudHidden]);

  const handleToggleMute = () => {
    const muted = jetBotAudio.toggleMute();
    setIsMuted(muted);
  };

  const handleSpeakTelemetry = async () => {
    setIsTtsPlaying(true);
    const textToSpeak = `JetBot AI: tốc độ ${Math.abs(robotState.linearVelocity).toFixed(2)} mét trên giây, mục tiêu TAG ${aprilTag.targetTagId}, vật cản gần nhất ${decision.minDistance.toFixed(2)} mét.`;
    try {
      const res = await fetch('/api/gemini/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: textToSpeak, voiceName: 'Fenrir' }),
      });
      const data = await res.json();
      if (data.audioBase64) {
        const audio = new Audio(`data:audio/wav;base64,${data.audioBase64}`);
        audio.onended = () => setIsTtsPlaying(false);
        await audio.play();
      } else if ('speechSynthesis' in window) {
        const u = new SpeechSynthesisUtterance(textToSpeak);
        u.lang = 'vi-VN';
        u.onend = () => setIsTtsPlaying(false);
        window.speechSynthesis.speak(u);
      } else {
        setIsTtsPlaying(false);
      }
    } catch {
      setIsTtsPlaying(false);
    }
  };

  const handleAskAdvisor = async (customPrompt?: string) => {
    const promptToSend = customPrompt || aiPrompt;
    if (!promptToSend.trim() || isAiLoading) return;
    setIsAiLoading(true);
    setAiResponse(null);
    try {
      const res = await fetch('/api/gemini/advisor', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: promptToSend,
          useSearch: true,
          robotTelemetry: {
            linearVelocity: robotState.linearVelocity,
            angularVelocity: robotState.angularVelocity,
            minDistance: decision.minDistance,
            navStatus: decision.status,
            x: robotState.x,
            z: robotState.z,
            heading: robotState.heading,
          },
        }),
      });
      const data = await res.json();
      setAiResponse(data.text || data.error || 'Đã nhận phản hồi.');
    } catch {
      setAiResponse('Không kết nối được AI.');
    } finally {
      setIsAiLoading(false);
    }
  };

  // Zen mode: HUD fully hidden except a tiny translucent reopen button
  if (isHudHidden) {
    return (
      <div className="pointer-events-none absolute inset-0 z-10 p-3 flex justify-end items-start">
        <button
          type="button"
          onClick={() => onToggleHudHidden(false)}
          aria-label="Hiện giao diện"
          className="pointer-events-auto px-2.5 py-1 rounded-xl bg-slate-950/45 hover:bg-slate-950/75 border border-white/15 text-[11px] font-medium text-slate-200 flex items-center gap-1.5 transition cursor-pointer"
        >
          <Eye className="w-3.5 h-3.5 text-emerald-400" />
          Hiện HUD
        </button>
      </div>
    );
  }

  const colorPresets = [
    { name: 'Xanh Lá', hex: '#10b981' },
    { name: 'Đen', hex: '#18181b' },
    { name: 'Xanh Dương', hex: '#0284c7' },
    { name: 'Cam', hex: '#f97316' },
    { name: 'Bạc', hex: '#94a3b8' },
  ];

  const primaryTag = aprilTag.perception.primaryTag;
  const activeStageDetail =
    APRILTAG_LESSON_STAGES.find((s) => s.stage === selectedStage) || APRILTAG_LESSON_STAGES[4];

  // Auto-map live phase to roadmap stage highlight
  const liveRoadmapStage = aprilTag.active
    ? aprilTag.phase === 'SCANNING' || aprilTag.phase === 'APPROACHING' || aprilTag.phase === 'AVOIDING'
      ? primaryTag.seen
        ? 4
        : 5
      : 5
    : selectedStage;

  return (
    <div className="pointer-events-none absolute inset-0 z-10 flex flex-col justify-between p-3 font-sans select-none overflow-hidden">
      {/* Top Minimalist Translucent Bar */}
      <div className="flex flex-wrap xl:flex-nowrap items-start justify-between w-full gap-2">
        {/* Left: Compact Status */}
        <div className="pointer-events-auto flex flex-col gap-0.5 bg-slate-950/45 border border-white/15 rounded-xl px-2.5 py-1.5">
          <div className="flex items-center gap-1.5 text-[12px] font-semibold tracking-tight text-white whitespace-nowrap">
            <span>JetBot AprilTag</span>
            <span className="text-slate-500">·</span>
            <span className="font-mono text-[11px] text-emerald-300">
              {aprilTag.active
                ? aprilTag.statusText
                : scriptStatus === 'running'
                ? 'CODE BOT'
                : isLineFollowing
                ? 'BÁM VẠCH'
                : isAutonomous
                ? 'NÉ CẢN'
                : driveMode}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-mono tabular-nums text-slate-300 whitespace-nowrap">
            <span>{Math.abs(robotState.linearVelocity).toFixed(2)} m/s</span>
            <span className="text-slate-500">·</span>
            <span className="text-emerald-300">L:{motorTelemetry.leftRpm} R:{motorTelemetry.rightRpm}</span>
            <span className="text-slate-500">·</span>
            <span className="text-sky-300">{motorTelemetry.batteryVoltage}V</span>
            <span className="text-slate-500">·</span>
            <span>{MAP_THEMES.find((m) => m.id === mapTheme)?.shortLabel}</span>
          </div>
        </div>

        {/* Center: Map Biome Selector */}
        <nav
          aria-label="Chọn bản đồ 3D"
          className="pointer-events-auto flex items-center gap-0.5 bg-slate-950/45 border border-white/15 rounded-xl p-1"
        >
          {MAP_THEMES.map((item) => {
            const active = mapTheme === item.id;
            const Icon =
              item.id === 'FOREST'
                ? Trees
                : item.id === 'DESERT'
                ? Mountain
                : item.id === 'MOON'
                ? Moon
                : FlaskConical;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectMapTheme(item.id)}
                aria-label={`Chọn bản đồ ${item.label}`}
                aria-pressed={active}
                className={`px-2 py-1 rounded-lg text-[11px] font-medium flex items-center gap-1 whitespace-nowrap transition cursor-pointer ${
                  active
                    ? 'bg-white/90 text-slate-950 font-semibold'
                    : 'text-slate-300 hover:text-white hover:bg-white/10'
                }`}
              >
                <Icon className="w-3 h-3 shrink-0" />
                <span>{item.shortLabel}</span>
              </button>
            );
          })}
        </nav>

        {/* Right: Quick Toggles including Ẩn HUD */}
        <div className="pointer-events-auto flex items-center gap-1 bg-slate-950/45 border border-white/15 rounded-xl p-1">
          <button
            type="button"
            onClick={onToggleHeadlights}
            aria-label={headlightsEnabled ? 'Tắt đèn' : 'Bật đèn'}
            className={`p-1.5 rounded-lg transition cursor-pointer ${
              headlightsEnabled ? 'bg-amber-500/25 text-amber-300' : 'text-slate-400 hover:text-white'
            }`}
          >
            <Sun className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={handleToggleMute}
            aria-label={isMuted ? 'Bật âm' : 'Tắt âm'}
            className="p-1.5 rounded-lg text-slate-300 hover:text-white transition cursor-pointer"
          >
            {isMuted ? <VolumeX className="w-3.5 h-3.5 text-red-400" /> : <Volume2 className="w-3.5 h-3.5 text-emerald-400" />}
          </button>

          <button
            type="button"
            onClick={() => onToggleRadar(!showRadar)}
            aria-label="Bật tắt radar"
            className={`px-2 py-1 rounded-lg text-[11px] font-mono flex items-center gap-1 whitespace-nowrap transition cursor-pointer ${
              showRadar ? 'bg-emerald-500/35 text-emerald-100 border border-emerald-400/35' : 'text-slate-400 hover:text-white'
            }`}
          >
            <Radar className="w-3 h-3 shrink-0" />
            Radar
          </button>

          <button
            type="button"
            onClick={() => onToggleFpv(!showFpv)}
            aria-label="Bật tắt camera IMX219"
            className={`px-2 py-1 rounded-lg text-[11px] font-mono flex items-center gap-1 whitespace-nowrap transition cursor-pointer ${
              showFpv ? 'bg-sky-500/35 text-sky-100 border border-sky-400/35' : 'text-slate-400 hover:text-white'
            }`}
          >
            <Camera className="w-3 h-3 shrink-0" />
            Cam
          </button>

          <button
            type="button"
            onClick={onReset}
            aria-label="Đặt lại"
            title="Đặt lại vị trí"
            className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-white/10 transition cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={() => onToggleHudHidden(true)}
            aria-label="Ẩn giao diện"
            title="Ẩn toàn bộ HUD"
            className="px-2 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-slate-200 text-[11px] font-medium flex items-center gap-1 whitespace-nowrap transition cursor-pointer"
          >
            <EyeOff className="w-3 h-3 shrink-0" />
            Ẩn HUD
          </button>
        </div>
      </div>

      {/* Bottom Translucent Minimalist Dock */}
      <div className="pointer-events-auto relative mx-auto w-full max-w-2xl">
        <div className="flex justify-center mb-1">
          <button
            type="button"
            onClick={() => setIsCollapsed(!isCollapsed)}
            aria-label={isCollapsed ? 'Mở điều khiển' : 'Thu gọn'}
            className="flex items-center gap-1 px-2.5 py-0.5 bg-slate-950/50 border border-white/15 rounded-full text-[11px] font-medium text-slate-300 hover:text-white cursor-pointer"
          >
            {isCollapsed ? (
              <>
                <ChevronUp className="w-3 h-3 text-emerald-400" />
                <span>Mở (H)</span>
              </>
            ) : (
              <>
                <ChevronDown className="w-3 h-3 text-slate-400" />
                <span>Thu gọn (H)</span>
              </>
            )}
          </button>
        </div>

        {!isCollapsed && (
          <div className="bg-slate-950/50 border border-white/15 rounded-xl p-2 flex flex-col gap-2">
            {/* Compact Tab Strip + Camera View Switcher */}
            <div className="flex flex-wrap items-center justify-between gap-1.5 border-b border-white/10 pb-1.5">
              <div className="flex flex-wrap items-center gap-1">
                <button
                  type="button"
                  onClick={() => setActiveTab('apriltag')}
                  className={`px-2 py-1 rounded-lg text-[11px] font-semibold flex items-center gap-1 whitespace-nowrap transition cursor-pointer ${
                    activeTab === 'apriltag'
                      ? 'bg-emerald-500 text-slate-950'
                      : 'text-slate-300 hover:text-white hover:bg-white/10'
                  }`}
                >
                  <QrCode className="w-3.5 h-3.5 shrink-0" />
                  AprilTag
                </button>

                <button
                  type="button"
                  onClick={() => setActiveTab('drive')}
                  className={`px-2 py-1 rounded-lg text-[11px] font-semibold flex items-center gap-1 whitespace-nowrap transition cursor-pointer ${
                    activeTab === 'drive'
                      ? 'bg-emerald-500 text-slate-950'
                      : 'text-slate-300 hover:text-white hover:bg-white/10'
                  }`}
                >
                  <Gamepad2 className="w-3.5 h-3.5 shrink-0" />
                  Lái Xe
                </button>

                <button
                  type="button"
                  onClick={() => setActiveTab('code')}
                  className={`px-2 py-1 rounded-lg text-[11px] font-semibold flex items-center gap-1 whitespace-nowrap transition cursor-pointer ${
                    activeTab === 'code'
                      ? 'bg-emerald-500 text-slate-950'
                      : 'text-slate-300 hover:text-white hover:bg-white/10'
                  }`}
                >
                  <Code2 className="w-3.5 h-3.5 shrink-0" />
                  Code Bot
                </button>

                <button
                  type="button"
                  onClick={() => setActiveTab('sensors')}
                  className={`px-2 py-1 rounded-lg text-[11px] font-semibold flex items-center gap-1 whitespace-nowrap transition cursor-pointer ${
                    activeTab === 'sensors'
                      ? 'bg-emerald-500 text-slate-950'
                      : 'text-slate-300 hover:text-white hover:bg-white/10'
                  }`}
                >
                  <Radar className="w-3.5 h-3.5 shrink-0" />
                  Cảm Biến
                </button>

                <button
                  type="button"
                  onClick={() => setActiveTab('exploded')}
                  className={`px-2 py-1 rounded-lg text-[11px] font-semibold flex items-center gap-1 whitespace-nowrap transition cursor-pointer ${
                    activeTab === 'exploded'
                      ? 'bg-emerald-500 text-slate-950'
                      : 'text-slate-300 hover:text-white hover:bg-white/10'
                  }`}
                >
                  <Layers className="w-3.5 h-3.5 shrink-0" />
                  Khám Phá
                </button>

                <button
                  type="button"
                  onClick={() => setActiveTab('ai')}
                  className={`px-2 py-1 rounded-lg text-[11px] font-semibold flex items-center gap-1 whitespace-nowrap transition cursor-pointer ${
                    activeTab === 'ai'
                      ? 'bg-emerald-500 text-slate-950'
                      : 'text-slate-300 hover:text-white hover:bg-white/10'
                  }`}
                >
                  <Sparkles className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                  AI
                </button>
              </div>

              {/* Camera Mode Switcher */}
              <div
                role="group"
                aria-label="Góc nhìn camera"
                className="flex items-center gap-0.5 bg-slate-950/45 border border-white/10 rounded-lg p-0.5"
              >
                <Camera className="w-3 h-3 text-sky-400 mx-1 shrink-0" />
                {(
                  [
                    { id: 'ORBIT', label: 'Tự Do' },
                    { id: 'CHASE', label: 'Đuôi' },
                    { id: 'SIDE', label: 'Cạnh' },
                    { id: 'TOP_DOWN', label: 'Trên' },
                    { id: 'FPV', label: 'FPV' },
                  ] as Array<{ id: CameraViewMode; label: string }>
                ).map((cam) => {
                  const active = cameraMode === cam.id;
                  return (
                    <button
                      key={cam.id}
                      type="button"
                      onClick={() => onChangeCameraMode(cam.id)}
                      aria-pressed={active}
                      className={`px-1.5 py-0.5 rounded-md text-[10px] font-medium whitespace-nowrap transition cursor-pointer ${
                        active
                          ? cam.id === 'FPV'
                            ? 'bg-sky-500 text-slate-950 font-bold'
                            : 'bg-emerald-500 text-slate-950 font-bold'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      {cam.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* TAB 0: APRILTAG 4 STATIONS + STUDENT ROADMAP (DEFAULT) */}
            {activeTab === 'apriltag' && (
              <div className="flex flex-col gap-2">
                {/* Action Row */}
                <div className="flex flex-wrap items-center justify-between gap-1.5">
                  <div className="flex items-center gap-1.5">
                    {aprilTag.active ? (
                      <button
                        type="button"
                        onClick={onStopAprilTag}
                        className="px-2.5 py-1 rounded-lg bg-red-600/85 hover:bg-red-500 text-white text-[11px] font-semibold flex items-center gap-1 whitespace-nowrap cursor-pointer"
                      >
                        <Square className="w-3 h-3 fill-current" />
                        Dừng
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={onStartAprilTag}
                        className="px-2.5 py-1 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-[11px] font-bold flex items-center gap-1 whitespace-nowrap cursor-pointer"
                      >
                        <Play className="w-3 h-3 fill-current" />
                        Chạy 4 Trạm
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={onResetAprilTag}
                      className="px-2 py-1 rounded-lg bg-white/10 hover:bg-white/15 text-slate-200 text-[11px] font-medium flex items-center gap-1 whitespace-nowrap cursor-pointer"
                    >
                      <RotateCcw className="w-3 h-3" />
                      Đặt lại
                    </button>

                    <button
                      type="button"
                      onClick={() => setShowRoadmap((v) => !v)}
                      aria-pressed={showRoadmap}
                      className={`px-2 py-1 rounded-lg text-[11px] font-medium flex items-center gap-1 whitespace-nowrap cursor-pointer border ${
                        showRoadmap
                          ? 'bg-sky-500/25 border-sky-400/40 text-sky-200'
                          : 'bg-white/5 border-white/10 text-slate-300 hover:text-white'
                      }`}
                    >
                      <BookOpen className="w-3 h-3" />
                      Lộ trình
                    </button>
                  </div>

                  {/* Minimal live TagState telemetry */}
                  <div className="flex items-center gap-2 text-[10px] font-mono tabular-nums text-slate-300">
                    <span className={primaryTag.seen ? 'text-emerald-300 font-semibold' : 'text-slate-400'}>
                      {primaryTag.seen
                        ? `TAG ${primaryTag.tagId} · x:${primaryTag.xM.toFixed(2)}m · z:${primaryTag.zM.toFixed(2)}m`
                        : 'Chưa thấy tag'}
                    </span>
                    <span className="text-slate-500">·</span>
                    <span className="text-amber-300/90">Kéo T0–T3 trên sàn</span>
                  </div>
                </div>

                {/* 4 AprilTag Stations Selector Strip */}
                <div className="grid grid-cols-4 gap-1.5">
                  {APRILTAG_STATIONS.map((st, idx) => {
                    const isDone = aprilTag.completedStations.includes(st.tagId);
                    const isTarget =
                      aprilTag.active && aprilTag.activeStepIndex === idx;
                    const isSelected = !aprilTag.active && aprilTag.targetTagId === st.tagId;
                    return (
                      <button
                        key={st.tagId}
                        type="button"
                        onClick={() => onSelectAprilTagTarget(st.tagId)}
                        className={`px-2 py-1 rounded-lg border text-left transition cursor-pointer flex items-center justify-between gap-1 ${
                          isTarget
                            ? 'bg-emerald-500/25 border-emerald-400/60 text-white'
                            : isDone
                            ? 'bg-emerald-950/35 border-emerald-500/30 text-emerald-300'
                            : isSelected
                            ? 'bg-sky-500/20 border-sky-400/50 text-sky-100'
                            : 'bg-slate-950/40 border-white/10 text-slate-300 hover:bg-white/10'
                        }`}
                      >
                        <div className="flex flex-col leading-tight min-w-0">
                          <span className="text-[11px] font-mono font-bold">
                            TAG {st.tagId}
                          </span>
                          <span className="text-[9px] text-slate-400 truncate">
                            {st.positionLabel} · {st.desiredZM.toFixed(2)}m
                          </span>
                        </div>
                        {isDone && <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" />}
                      </button>
                    );
                  })}
                </div>

                {/* Compact Student Lesson Roadmap (Tiết 25–34) — toggleable */}
                {showRoadmap && (
                  <div className="flex flex-col gap-1 bg-slate-950/40 border border-white/10 rounded-lg p-1.5">
                    <div className="grid grid-cols-5 gap-1">
                      {APRILTAG_LESSON_STAGES.map((item) => {
                        const active = selectedStage === item.stage;
                        const isLive = aprilTag.active && liveRoadmapStage === item.stage;
                        return (
                          <button
                            key={item.stage}
                            type="button"
                            onClick={() => setSelectedStage(item.stage)}
                            className={`px-1.5 py-1 rounded-md text-[10px] font-medium text-left transition cursor-pointer truncate border ${
                              active || isLive
                                ? 'bg-sky-500/25 border-sky-400/45 text-sky-100'
                                : 'bg-white/5 border-transparent text-slate-400 hover:text-slate-200'
                            }`}
                          >
                            <span className="font-mono text-emerald-300">{item.tiet}</span>
                            <div className="truncate text-[10px]">{item.title}</div>
                          </button>
                        );
                      })}
                    </div>
                    <div className="flex items-center justify-between gap-2 px-1 text-[10px] text-slate-300">
                      <span className="truncate">{activeStageDetail.summary}</span>
                      <span className="font-mono text-emerald-300 shrink-0">{activeStageDetail.apiHint}</span>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* TAB 1: COMPACT DRIVE & MOTOR TELEMETRY */}
            {activeTab === 'drive' && (
              <div className="flex flex-col gap-2">
                <div className="flex flex-wrap items-center justify-between gap-1.5 bg-slate-950/40 px-2 py-1 rounded-lg border border-white/10">
                  <div className="flex items-center gap-1">
                    <Zap className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                    {(['ECO', 'NORMAL', 'SPORT', 'TURBO'] as DriveMode[]).map((mode) => {
                      const cfg = DRIVE_MODES[mode];
                      const isActive = driveMode === mode;
                      return (
                        <button
                          key={mode}
                          type="button"
                          onClick={() => onSelectDriveMode(mode)}
                          title={`${mode} (${cfg.maxLinearSpeed} m/s)`}
                          className={`px-2 py-0.5 rounded-md text-[11px] font-mono font-bold whitespace-nowrap transition cursor-pointer ${
                            isActive
                              ? 'bg-emerald-500 text-slate-950'
                              : 'bg-white/10 text-slate-300 hover:text-white'
                          }`}
                        >
                          {mode}
                        </button>
                      );
                    })}
                  </div>

                  <button
                    type="button"
                    onClick={onTriggerTurboBurst}
                    className="px-2.5 py-0.5 bg-amber-500/80 hover:bg-amber-500 text-slate-950 font-mono font-bold text-[11px] rounded-md flex items-center gap-1 whitespace-nowrap transition cursor-pointer"
                  >
                    <Flame className="w-3 h-3 shrink-0" />
                    NITRO
                  </button>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-12 gap-2 items-center">
                  <div className="md:col-span-4 flex flex-col items-center gap-1">
                    <button
                      type="button"
                      onMouseDown={() => onDriveCommand(DRIVE_MODES[driveMode].maxLinearSpeed, 0)}
                      onMouseUp={() => onDriveCommand(0, 0)}
                      onTouchStart={() => onDriveCommand(DRIVE_MODES[driveMode].maxLinearSpeed, 0)}
                      onTouchEnd={() => onDriveCommand(0, 0)}
                      aria-label="Tiến lên"
                      className="w-9 h-7 rounded-md bg-white/10 hover:bg-emerald-600 text-white font-mono text-xs font-bold flex items-center justify-center border border-white/15 cursor-pointer"
                    >
                      W
                    </button>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onMouseDown={() => onDriveCommand(0, DRIVE_MODES[driveMode].maxAngularSpeed * 0.85)}
                        onMouseUp={() => onDriveCommand(0, 0)}
                        onTouchStart={() => onDriveCommand(0, DRIVE_MODES[driveMode].maxAngularSpeed * 0.85)}
                        onTouchEnd={() => onDriveCommand(0, 0)}
                        aria-label="Rẽ trái"
                        className="w-9 h-7 rounded-md bg-white/10 hover:bg-emerald-600 text-white font-mono text-xs font-bold flex items-center justify-center border border-white/15 cursor-pointer"
                      >
                        A
                      </button>
                      <button
                        type="button"
                        onMouseDown={() => onDriveCommand(-DRIVE_MODES[driveMode].maxLinearSpeed * 0.7, 0)}
                        onMouseUp={() => onDriveCommand(0, 0)}
                        onTouchStart={() => onDriveCommand(-DRIVE_MODES[driveMode].maxLinearSpeed * 0.7, 0)}
                        onTouchEnd={() => onDriveCommand(0, 0)}
                        aria-label="Lùi lại"
                        className="w-9 h-7 rounded-md bg-white/10 hover:bg-emerald-600 text-white font-mono text-xs font-bold flex items-center justify-center border border-white/15 cursor-pointer"
                      >
                        S
                      </button>
                      <button
                        type="button"
                        onMouseDown={() => onDriveCommand(0, -DRIVE_MODES[driveMode].maxAngularSpeed * 0.85)}
                        onMouseUp={() => onDriveCommand(0, 0)}
                        onTouchStart={() => onDriveCommand(0, -DRIVE_MODES[driveMode].maxAngularSpeed * 0.85)}
                        onTouchEnd={() => onDriveCommand(0, 0)}
                        aria-label="Rẽ phải"
                        className="w-9 h-7 rounded-md bg-white/10 hover:bg-emerald-600 text-white font-mono text-xs font-bold flex items-center justify-center border border-white/15 cursor-pointer"
                      >
                        D
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={onEmergencyStop}
                      className="w-[116px] py-0.5 bg-red-600/80 hover:bg-red-600 text-white font-bold rounded-md text-[10px] flex items-center justify-center gap-1 whitespace-nowrap cursor-pointer"
                    >
                      <ShieldAlert className="w-3 h-3 shrink-0" />
                      Dừng (Space)
                    </button>
                  </div>

                  <div className="md:col-span-4 flex flex-col gap-1.5 p-2 rounded-lg bg-slate-950/40 border border-white/10">
                    <div className="flex items-center justify-between text-[11px] font-semibold text-white">
                      <span className="flex items-center gap-1">
                        <Gauge className="w-3.5 h-3.5 text-emerald-400" />
                        Động Cơ
                      </span>
                      <span className="text-[10px] font-mono tabular-nums text-emerald-300">
                        {motorTelemetry.totalPowerWatts}W · {motorTelemetry.batteryVoltage}V
                      </span>
                    </div>
                    <div className="flex justify-between text-[10px] font-mono tabular-nums text-slate-300">
                      <span>L: {motorTelemetry.leftRpm} RPM</span>
                      <span>R: {motorTelemetry.rightRpm} RPM</span>
                    </div>
                    <div className="flex justify-between items-center text-[10px] font-mono tabular-nums pt-1 border-t border-white/10 text-slate-400">
                      <span className="flex items-center gap-1">
                        <Activity className="w-3 h-3 text-sky-400" />
                        {motorTelemetry.totalCurrentAmps}A
                      </span>
                      <span className="flex items-center gap-1">
                        <Thermometer className="w-3 h-3 text-amber-400" />
                        {motorTelemetry.motorTempCelsius}°C
                      </span>
                    </div>
                  </div>

                  <div className="md:col-span-4 flex flex-col gap-1.5 p-2 rounded-lg bg-slate-950/40 border border-white/10 justify-between">
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-[11px] font-medium text-white">Né Vật Cản (LiDAR)</span>
                      <button
                        type="button"
                        onClick={() => onToggleAutonomous(!isAutonomous)}
                        aria-pressed={isAutonomous}
                        className={`relative inline-flex h-4.5 w-8 items-center rounded-full transition cursor-pointer shrink-0 ${
                          isAutonomous ? 'bg-emerald-500' : 'bg-slate-700'
                        }`}
                      >
                        <span
                          className={`inline-block h-3 w-3 transform rounded-full bg-white transition ${
                            isAutonomous ? 'translate-x-4' : 'translate-x-0.5'
                          }`}
                        />
                      </button>
                    </div>

                    <div className="flex items-center justify-between gap-1">
                      <span className="text-[11px] font-medium text-sky-300">Bám Vạch + Né Cản</span>
                      <button
                        type="button"
                        onClick={() => onToggleLineFollowing(!isLineFollowing)}
                        aria-pressed={isLineFollowing}
                        className={`relative inline-flex h-4.5 w-8 items-center rounded-full transition cursor-pointer shrink-0 ${
                          isLineFollowing ? 'bg-sky-400' : 'bg-slate-700'
                        }`}
                      >
                        <span
                          className={`inline-block h-3 w-3 transform rounded-full bg-white transition ${
                            isLineFollowing ? 'translate-x-4' : 'translate-x-0.5'
                          }`}
                        />
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* TAB 2: BOT CODE EDITOR */}
            {activeTab === 'code' && (
              <BotCodePanel
                code={botCode}
                onChangeCode={onChangeBotCode}
                selectedPresetId={selectedPresetId}
                onSelectPreset={onSelectPreset}
                scriptStatus={scriptStatus}
                scriptError={scriptError}
                logs={scriptLogs}
                onRun={onRunScript}
                onStop={onStopScript}
                onResetRobot={onReset}
                onClearLogs={onClearScriptLogs}
              />
            )}

            {/* TAB 3: SENSORS */}
            {activeTab === 'sensors' && (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
                <div className="flex flex-col gap-1.5 p-2 rounded-lg bg-slate-950/40 border border-white/10">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-semibold text-white">RPLiDAR A1 360°</span>
                    <button
                      type="button"
                      onClick={() => onToggleLidar(!isLidarEnabled)}
                      className={`relative inline-flex h-5 w-9 items-center rounded-full transition cursor-pointer ${
                        isLidarEnabled ? 'bg-emerald-500' : 'bg-slate-700'
                      }`}
                    >
                      <span
                        className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white transition ${
                          isLidarEnabled ? 'translate-x-4.5' : 'translate-x-1'
                        }`}
                      />
                    </button>
                  </div>
                  <div className="text-[10px] text-slate-400 font-mono">360° · 4.5m radar</div>
                </div>

                <div className="flex flex-col gap-1.5 p-2 rounded-lg bg-slate-950/40 border border-white/10">
                  <span className="text-[11px] font-semibold text-white">IMX219 (78° FOV)</span>
                  <button
                    type="button"
                    onClick={() => onToggleFpv(!showFpv)}
                    className="py-1 px-2 rounded-md bg-sky-500/25 hover:bg-sky-500/40 text-sky-200 text-[11px] font-medium border border-sky-400/30 w-fit cursor-pointer"
                  >
                    {showFpv ? 'Ẩn Camera' : 'Hiện Camera'}
                  </button>
                </div>

                <div className="flex flex-col gap-1.5 p-2 rounded-lg bg-slate-950/40 border border-white/10">
                  <span className="text-[11px] font-semibold text-white">Radar Quét 2D</span>
                  <button
                    type="button"
                    onClick={() => onToggleRadar(!showRadar)}
                    className="py-1 px-2 rounded-md bg-emerald-500/25 hover:bg-emerald-500/40 text-emerald-200 text-[11px] font-medium border border-emerald-400/30 w-fit cursor-pointer"
                  >
                    {showRadar ? 'Ẩn Radar' : 'Hiện Radar'}
                  </button>
                </div>
              </div>
            )}

            {/* TAB 4: EXPLODED VIEW & HARDWARE */}
            {activeTab === 'exploded' && (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
                <div className="flex flex-col gap-1.5 p-2 rounded-lg bg-slate-950/40 border border-white/10">
                  <span className="text-[11px] font-semibold text-white">Đèn Pha & Gầm</span>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={onToggleHeadlights}
                      className={`flex-1 py-1 px-1.5 rounded-md text-[10px] font-medium cursor-pointer ${
                        headlightsEnabled ? 'bg-amber-500 text-slate-950 font-bold' : 'bg-white/10 text-slate-300'
                      }`}
                    >
                      {headlightsEnabled ? 'BẬT' : 'TẮT'}
                    </button>
                    <button
                      type="button"
                      onClick={onToggleHighBeam}
                      disabled={!headlightsEnabled}
                      className={`py-1 px-1.5 rounded-md text-[10px] font-medium disabled:opacity-40 cursor-pointer ${
                        highBeam ? 'bg-sky-500 text-slate-950 font-bold' : 'bg-white/10 text-slate-300'
                      }`}
                    >
                      {highBeam ? 'Xa' : 'Gần'}
                    </button>
                    {[
                      { hex: '#000000', name: 'Tắt' },
                      { hex: '#10b981', name: 'Xanh' },
                      { hex: '#06b6d4', name: 'Cyan' },
                    ].map((g) => (
                      <button
                        key={g.hex}
                        type="button"
                        onClick={() => onSelectUnderglow(g.hex)}
                        aria-label={`Gầm ${g.name}`}
                        style={{ backgroundColor: g.hex === '#000000' ? '#1e293b' : g.hex }}
                        className={`w-4 h-4 rounded-full border cursor-pointer ${
                          underglowColor === g.hex ? 'border-white' : 'border-white/25 opacity-75'
                        }`}
                      />
                    ))}
                  </div>
                </div>

                <div className="flex flex-col gap-1.5 p-2 rounded-lg bg-slate-950/40 border border-white/10 justify-center">
                  <div className="flex justify-between text-[11px] font-mono tabular-nums">
                    <span className="text-slate-300">Tháo Tầng</span>
                    <span className="text-emerald-400 font-bold">{Math.round(explodedProgress * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    min="0"
                    max="1"
                    step="0.01"
                    value={explodedProgress}
                    onChange={(e) => onChangeExploded(parseFloat(e.target.value))}
                    className="w-full accent-emerald-500 cursor-pointer h-1.5 bg-slate-700 rounded-lg"
                  />
                </div>

                <div className="flex flex-col gap-1.5 p-2 rounded-lg bg-slate-950/40 border border-white/10 justify-center">
                  <span className="text-[11px] font-semibold text-white">Màu Khung</span>
                  <div className="flex items-center gap-1.5">
                    {colorPresets.map((c) => (
                      <button
                        key={c.hex}
                        type="button"
                        onClick={() => onSelectColor(c.hex)}
                        title={c.name}
                        style={{ backgroundColor: c.hex }}
                        className={`w-5 h-5 rounded-full border-2 cursor-pointer ${
                          selectedColor === c.hex ? 'border-white scale-110' : 'border-white/25 opacity-80'
                        }`}
                      />
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* TAB 5: AI ADVISOR */}
            {activeTab === 'ai' && (
              <div className="flex flex-col gap-2">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-semibold text-white flex items-center gap-1.5">
                    <Bot className="w-3.5 h-3.5 text-emerald-400" />
                    Trợ Lý JetBot
                  </span>
                  <button
                    type="button"
                    onClick={handleSpeakTelemetry}
                    disabled={isTtsPlaying}
                    className="px-2 py-0.5 rounded-lg bg-emerald-500/35 hover:bg-emerald-500/55 text-emerald-100 text-[11px] font-medium flex items-center gap-1 cursor-pointer"
                  >
                    <Volume2 className="w-3 h-3" />
                    {isTtsPlaying ? 'Đang đọc...' : 'Đọc trạng thái'}
                  </button>
                </div>

                <div className="flex items-center gap-1.5">
                  <input
                    type="text"
                    value={aiPrompt}
                    onChange={(e) => setAiPrompt(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') handleAskAdvisor();
                    }}
                    placeholder="Hỏi về AprilTag, hiệu chỉnh camera..."
                    className="flex-1 bg-slate-950/60 border border-white/15 rounded-lg px-2.5 py-1 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500"
                  />
                  <button
                    type="button"
                    onClick={() => handleAskAdvisor()}
                    disabled={isAiLoading || !aiPrompt.trim()}
                    className="px-2.5 py-1 bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-slate-950 rounded-lg text-xs font-bold flex items-center gap-1 cursor-pointer"
                  >
                    {isAiLoading ? <Loader2 className="w-3 h-3 animate-spin" /> : <Send className="w-3 h-3" />}
                    Hỏi
                  </button>
                </div>

                {aiResponse && (
                  <div className="p-2 rounded-lg bg-slate-950/60 border border-emerald-500/30 text-[11px] text-slate-200 leading-relaxed max-h-20 overflow-y-auto">
                    {aiResponse}
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
