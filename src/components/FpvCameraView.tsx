import React, { useEffect, useRef } from 'react';
import { Eye, Video } from 'lucide-react';
import {
  AprilTagPerceptionResult,
  IMX219_HEIGHT,
  IMX219_WIDTH,
} from '../simulation/apriltag';

interface FpvCameraViewProps {
  linearVelocity: number;
  minDistance: number;
  isFpvActive: boolean;
  onToggleFpvCamera: () => void;
  perception?: AprilTagPerceptionResult;
}

export const FpvCameraView: React.FC<FpvCameraViewProps> = ({
  linearVelocity,
  minDistance,
  isFpvActive,
  onToggleFpvCamera,
  perception,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;

    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = 'rgba(10, 15, 24, 0.78)';
    ctx.fillRect(0, 0, w, h);

    // Subtle horizon & camera center reticle
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.22)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, h / 2);
    ctx.lineTo(w, h / 2);
    ctx.moveTo(w / 2, 0);
    ctx.lineTo(w / 2, h);
    ctx.stroke();

    // Draw detected AprilTag boxes projected from 640x480 -> 142x84
    const tags = perception?.visibleTags ?? [];
    for (const tag of tags) {
      const cx = (tag.centerX / IMX219_WIDTH) * w;
      const cy = (tag.centerY / IMX219_HEIGHT) * h;
      const hw = Math.max(6, (tag.halfWidthPx / IMX219_WIDTH) * w);
      const hh = Math.max(6, (tag.halfHeightPx / IMX219_HEIGHT) * h);

      ctx.strokeStyle = '#22c55e';
      ctx.lineWidth = 1.6;
      ctx.strokeRect(cx - hw, cy - hh, hw * 2, hh * 2);

      // Center dot
      ctx.fillStyle = '#ef4444';
      ctx.beginPath();
      ctx.arc(cx, cy, 2.2, 0, Math.PI * 2);
      ctx.fill();

      // Compact ID + z_m label
      ctx.fillStyle = '#4ade80';
      ctx.font = 'bold 9px monospace';
      ctx.fillText(`T${tag.tagId} ${tag.zM.toFixed(2)}m`, Math.max(2, cx - hw), Math.max(9, cy - hh - 3));
    }

    if (tags.length === 0) {
      ctx.fillStyle = 'rgba(148, 163, 184, 0.55)';
      ctx.font = '9px monospace';
      ctx.textAlign = 'center';
      ctx.fillText(
        minDistance < 0.45 ? `Vật cản ${minDistance.toFixed(2)}m` : 'Quét tag36h11...',
        w / 2,
        h - 8
      );
      ctx.textAlign = 'left';
    }
  }, [perception, minDistance]);

  const primary = perception?.primaryTag;

  return (
    <div className="relative flex flex-col bg-slate-950/50 border border-white/15 rounded-xl p-1.5 w-[156px]">
      <div className="flex items-center justify-between w-full mb-1 px-0.5 text-[10px] font-mono tabular-nums text-sky-300">
        <strong className="text-slate-100 whitespace-nowrap">IMX219</strong>
        <span className={primary?.seen ? 'text-emerald-400 font-semibold' : 'text-slate-400'}>
          {primary?.seen ? `ID:${primary.tagId}` : `${(Math.abs(linearVelocity) * 3.6).toFixed(1)} km/h`}
        </span>
      </div>

      <canvas
        ref={canvasRef}
        width={142}
        height={84}
        className="rounded-lg border border-white/10 bg-slate-950/60 block"
      />

      <button
        type="button"
        onClick={onToggleFpvCamera}
        aria-label={isFpvActive ? 'Về Góc Nhìn 3D' : 'Nhìn Qua Camera FPV'}
        className={`mt-1.5 w-full py-1 px-2 rounded-lg text-[10px] font-semibold flex items-center justify-center gap-1 whitespace-nowrap transition cursor-pointer ${
          isFpvActive
            ? 'bg-amber-500/80 hover:bg-amber-500 text-slate-950'
            : 'bg-sky-500/35 hover:bg-sky-500/55 text-sky-100 border border-sky-400/30'
        }`}
      >
        {isFpvActive ? (
          <>
            <Eye className="w-3 h-3 shrink-0" />
            <span>Thoát FPV</span>
          </>
        ) : (
          <>
            <Video className="w-3 h-3 shrink-0" />
            <span>Góc FPV</span>
          </>
        )}
      </button>
    </div>
  );
};
