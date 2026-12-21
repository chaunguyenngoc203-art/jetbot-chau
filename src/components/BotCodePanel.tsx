import React from 'react';
import { Play, Square, RotateCcw, Trash2, Terminal, AlertCircle, Code2 } from 'lucide-react';
import {
  BOT_SCRIPT_PRESETS,
  BotLogEntry,
  BotScriptStatus,
} from '../simulation/botScriptEngine';

interface BotCodePanelProps {
  code: string;
  onChangeCode: (next: string) => void;
  selectedPresetId: string;
  onSelectPreset: (presetId: string) => void;
  scriptStatus: BotScriptStatus;
  scriptError: string | null;
  logs: BotLogEntry[];
  onRun: () => void;
  onStop: () => void;
  onResetRobot: () => void;
  onClearLogs: () => void;
}

export const BotCodePanel: React.FC<BotCodePanelProps> = ({
  code,
  onChangeCode,
  selectedPresetId,
  onSelectPreset,
  scriptStatus,
  scriptError,
  logs,
  onRun,
  onStop,
  onResetRobot,
  onClearLogs,
}) => {
  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Tab') {
      e.preventDefault();
      const target = e.currentTarget;
      const start = target.selectionStart;
      const end = target.selectionEnd;
      const nextValue = code.slice(0, start) + '    ' + code.slice(end);
      onChangeCode(nextValue);
      requestAnimationFrame(() => {
        target.selectionStart = target.selectionEnd = start + 4;
      });
    }
  };

  const statusMeta: Record<BotScriptStatus, { label: string; cls: string }> = {
    idle: {
      label: 'Sẵn sàng',
      cls: 'bg-slate-800 text-slate-300 border-slate-700',
    },
    running: {
      label: 'Đang chạy',
      cls: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40',
    },
    stopped: {
      label: 'Đã dừng',
      cls: 'bg-amber-500/20 text-amber-300 border-amber-500/40',
    },
    error: {
      label: 'Lỗi cú pháp',
      cls: 'bg-red-500/20 text-red-300 border-red-500/40',
    },
  };

  const currentStatus = statusMeta[scriptStatus];

  return (
    <div className="flex flex-col gap-2">
      {/* Top Toolbar: Presets & Run/Stop Controls */}
      <div className="flex flex-wrap items-center justify-between gap-1.5 bg-slate-950/45 p-1.5 rounded-lg border border-white/10">
        <div className="flex flex-wrap items-center gap-1">
          <span className="text-[11px] font-mono text-slate-400 font-semibold flex items-center gap-1 mr-0.5">
            <Code2 className="w-3.5 h-3.5 text-emerald-400" />
            Mẫu:
          </span>
          {BOT_SCRIPT_PRESETS.map((preset) => {
            const isSelected = selectedPresetId === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => onSelectPreset(preset.id)}
                title={preset.description}
                className={`px-2 py-0.5 rounded-md text-[11px] font-medium whitespace-nowrap transition cursor-pointer ${
                  isSelected
                    ? 'bg-sky-500 text-slate-950 font-bold'
                    : 'bg-slate-800/70 text-slate-300 hover:text-white hover:bg-slate-700/80'
                }`}
              >
                {preset.title}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-1.5">
          <span className="text-[10px] font-mono text-slate-400 whitespace-nowrap">
            {currentStatus.label}
          </span>

          <button
            type="button"
            onClick={onRun}
            aria-label="Chạy code điều khiển bot"
            className="px-2.5 py-1 rounded-md bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-[11px] flex items-center gap-1 whitespace-nowrap transition cursor-pointer"
          >
            <Play className="w-3 h-3 fill-current" />
            {scriptStatus === 'running' ? 'Chạy Lại' : 'Chạy Code'}
          </button>

          <button
            type="button"
            onClick={onStop}
            disabled={scriptStatus !== 'running'}
            aria-label="Dừng chạy code bot"
            className="px-2 py-1 rounded-md bg-red-600/85 hover:bg-red-500 disabled:opacity-40 text-white font-semibold text-[11px] flex items-center gap-1 whitespace-nowrap transition cursor-pointer disabled:cursor-not-allowed"
          >
            <Square className="w-3 h-3 fill-current" />
            Dừng
          </button>

          <button
            type="button"
            onClick={onResetRobot}
            aria-label="Đặt lại vị trí xe về gốc"
            title="Đưa JetBot về tâm bản đồ (0, 0)"
            className="p-1 rounded-md bg-slate-800/70 hover:bg-slate-700 text-slate-300 hover:text-white transition cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Main Editor + Console Grid */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-2">
        <div className="md:col-span-7 flex flex-col gap-1">
          <textarea
            value={code}
            onChange={(e) => onChangeCode(e.target.value)}
            onKeyDown={handleKeyDown}
            spellCheck={false}
            rows={5}
            aria-label="Trình soạn thảo code điều khiển JetBot"
            placeholder="# Nhập mã Python JetBot..."
            className="w-full h-32 bg-slate-950/60 border border-white/15 focus:border-emerald-500 rounded-lg p-2 font-mono text-[11px] text-emerald-100 leading-relaxed focus:outline-none resize-none"
          />

          <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-mono text-slate-400">
            <span className="text-emerald-300">apriltag.seen()</span>
            <span>·</span>
            <span className="text-emerald-300">apriltag.z()</span>
            <span>·</span>
            <span className="text-sky-300">robot.straight(v,s)</span>
            <span>·</span>
            <span className="text-sky-300">lidar.front()</span>
          </div>
        </div>

        <div className="md:col-span-5 flex flex-col gap-1.5 h-32">
          {scriptError && (
            <div
              role="alert"
              className="flex items-start gap-1.5 p-2 rounded-xl bg-red-950/70 border border-red-500/50 text-[11px] font-mono text-red-200"
            >
              <AlertCircle className="w-3.5 h-3.5 text-red-400 shrink-0 mt-0.5" />
              <span className="break-words">{scriptError}</span>
            </div>
          )}

          <div className="flex-1 flex flex-col bg-slate-950/60 border border-white/15 rounded-xl overflow-hidden">
            <div className="flex items-center justify-between px-2.5 py-1 bg-slate-900/50 border-b border-white/10">
              <span className="text-[11px] font-mono font-semibold text-slate-300 flex items-center gap-1.5">
                <Terminal className="w-3.5 h-3.5 text-emerald-400" />
                Console
              </span>
              <button
                type="button"
                onClick={onClearLogs}
                aria-label="Xóa nhật ký console"
                className="text-[10px] font-mono text-slate-400 hover:text-white flex items-center gap-1 cursor-pointer"
              >
                <Trash2 className="w-3 h-3" />
                Xóa
              </button>
            </div>

            <div
              role="log"
              aria-label="Nhật ký thực thi code JetBot"
              className="flex-1 overflow-y-auto p-2 flex flex-col gap-1 font-mono text-[11px]"
            >
              {logs.length === 0 ? (
                <span className="text-slate-500">Chưa có log.</span>
              ) : (
                logs.map((entry) => (
                  <div
                    key={entry.id}
                    className={`leading-snug ${
                      entry.level === 'error'
                        ? 'text-red-400'
                        : entry.level === 'warn'
                        ? 'text-amber-300'
                        : 'text-slate-200'
                    }`}
                  >
                    <span className="text-slate-500 mr-1.5">[{entry.time}]</span>
                    <span>{entry.message}</span>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
