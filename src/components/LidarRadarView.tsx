import React, { useEffect, useRef } from 'react';
import { LidarScanPoint } from '../simulation/kinematics';
import { AprilTagBoardPose } from '../simulation/apriltag';

interface LidarRadarViewProps {
  scanPoints: LidarScanPoint[];
  minDistance: number;
  lidarAngle?: number;
  robotX?: number;
  robotZ?: number;
  robotHeading?: number;
  boards?: AprilTagBoardPose[];
  targetTagId?: number;
}

export const LidarRadarView: React.FC<LidarRadarViewProps> = ({
  scanPoints,
  minDistance,
  lidarAngle = 0,
  robotX = 0,
  robotZ = 0,
  robotHeading = 0,
  boards = [],
  targetTagId = -1,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    const cx = w / 2;
    const cy = h / 2;
    const maxRadarRange = 4.5; // Focused 4.5m tactical scale so boxes, cones & tags are crisp
    const scale = (cx - 8) / maxRadarRange;

    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = 'rgba(8, 12, 20, 0.72)';
    ctx.fillRect(0, 0, w, h);

    // Metric range rings (1m, 2m, 3m, 4m)
    ctx.strokeStyle = 'rgba(34, 197, 94, 0.22)';
    ctx.lineWidth = 1;
    for (let r = 1; r <= 4; r++) {
      ctx.beginPath();
      ctx.arc(cx, cy, r * scale, 0, Math.PI * 2);
      ctx.stroke();

      if (r === 2 || r === 4) {
        ctx.fillStyle = 'rgba(148, 163, 184, 0.75)';
        ctx.font = '9px monospace';
        ctx.fillText(`${r}m`, cx + 3, cy - r * scale + 8);
      }
    }

    // Crosshairs
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.16)';
    ctx.beginPath();
    ctx.moveTo(cx, 0);
    ctx.lineTo(cx, h);
    ctx.moveTo(0, cy);
    ctx.lineTo(w, cy);
    ctx.stroke();

    // Rotating 360° radar sweep sector + sweep arm synced to lidarAngle
    // Convention: angle=0 is forward (up -> -PI/2), +angle is left (counter-clockwise) -> rad = -angle - PI/2
    const beamAngle = -lidarAngle - Math.PI / 2;
    const sweepSteps = 10;
    const sweepSpread = 0.68;
    for (let s = 0; s < sweepSteps; s++) {
      const t0 = s / sweepSteps;
      const t1 = (s + 1) / sweepSteps;
      ctx.fillStyle = `rgba(16, 185, 129, ${(0.015 + (1 - t0) * 0.14).toFixed(3)})`;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.arc(
        cx,
        cy,
        maxRadarRange * scale,
        beamAngle + t0 * sweepSpread,
        beamAngle + t1 * sweepSpread
      );
      ctx.closePath();
      ctx.fill();
    }

    // Crisp sweep line
    ctx.strokeStyle = 'rgba(52, 211, 153, 0.85)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(
      cx + Math.cos(beamAngle) * maxRadarRange * scale,
      cy + Math.sin(beamAngle) * maxRadarRange * scale
    );
    ctx.stroke();

    // Laser obstacle hits (fixed left/right azimuth: rad = -pt.angle - PI/2)
    if (scanPoints && scanPoints.length > 0) {
      let prevPx: number | null = null;
      let prevPy: number | null = null;
      let prevDist = 99;

      for (const pt of scanPoints) {
        if (!pt.hit || pt.distance > maxRadarRange) {
          prevPx = null;
          prevPy = null;
          continue;
        }

        const rad = -pt.angle - Math.PI / 2;
        const px = cx + Math.cos(rad) * pt.distance * scale;
        const py = cy + Math.sin(rad) * pt.distance * scale;

        // Highlight blip intensity right after sweep beam passes it
        let deltaSweep = (pt.angle - lidarAngle) % (Math.PI * 2);
        if (deltaSweep < 0) deltaSweep += Math.PI * 2;
        const beamFresh = deltaSweep < 1.1 ? 1.0 : 0.62;

        // Connect adjacent hits belonging to the same obstacle surface
        if (prevPx !== null && prevPy !== null && Math.abs(pt.distance - prevDist) < 0.35) {
          ctx.strokeStyle =
            pt.distance < 0.45
              ? `rgba(248, 113, 113, ${(0.65 * beamFresh).toFixed(2)})`
              : `rgba(56, 189, 248, ${(0.55 * beamFresh).toFixed(2)})`;
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.moveTo(prevPx, prevPy);
          ctx.lineTo(px, py);
          ctx.stroke();
        }

        ctx.fillStyle =
          pt.distance < 0.45
            ? `rgba(239, 68, 68, ${beamFresh.toFixed(2)})`
            : `rgba(34, 211, 238, ${beamFresh.toFixed(2)})`;
        ctx.beginPath();
        ctx.arc(px, py, pt.distance < 0.45 ? 2.4 : 2.0, 0, Math.PI * 2);
        ctx.fill();

        prevPx = px;
        prevPy = py;
        prevDist = pt.distance;
      }
    }

    // Plot AprilTag stations relative to robot heading in radar frame
    if (boards.length > 0) {
      const sinH = Math.sin(robotHeading);
      const cosH = Math.cos(robotHeading);
      const fwdX = -sinH;
      const fwdZ = -cosH;
      const rightX = cosH;
      const rightZ = -sinH;

      for (const b of boards) {
        const dx = b.x - robotX;
        const dz = b.z - robotZ;
        const localFwd = dx * fwdX + dz * fwdZ;
        const localRight = dx * rightX + dz * rightZ;
        const dist = Math.hypot(localFwd, localRight);
        const clamped = Math.min(dist, maxRadarRange - 0.15);
        const factor = dist > 0.001 ? clamped / dist : 0;

        const bx = cx + localRight * factor * scale;
        const by = cy - localFwd * factor * scale;
        const isTarget = b.tagId === targetTagId;

        ctx.fillStyle = isTarget ? '#10b981' : '#f59e0b';
        ctx.fillRect(bx - 3, by - 3, 6, 6);
        ctx.fillStyle = '#f8fafc';
        ctx.font = 'bold 8px monospace';
        ctx.fillText(`T${b.tagId}`, bx + 4, by + 3);
      }
    }

    // Robot center + heading triangle (pointing UP)
    ctx.fillStyle = '#10b981';
    ctx.beginPath();
    ctx.arc(cx, cy, 3.8, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    ctx.moveTo(cx - 3.2, cy - 4.5);
    ctx.lineTo(cx + 3.2, cy - 4.5);
    ctx.lineTo(cx, cy - 9.5);
    ctx.closePath();
    ctx.fill();
  }, [scanPoints, lidarAngle, robotX, robotZ, robotHeading, boards, targetTagId]);

  return (
    <div className="relative flex flex-col items-center bg-slate-950/50 border border-white/15 rounded-xl p-1.5 w-[156px]">
      <div className="flex items-center justify-between w-full mb-1 px-0.5 text-[10px] font-mono tabular-nums text-emerald-300">
        <span className="font-semibold tracking-tight">Radar 360°</span>
        <span className={`font-semibold ${minDistance < 0.45 ? 'text-red-400' : 'text-slate-200'}`}>
          {minDistance < 50 ? `${minDistance.toFixed(2)}m` : '> 4.5m'}
        </span>
      </div>
      <canvas
        ref={canvasRef}
        width={142}
        height={142}
        className="rounded-lg border border-white/10 bg-slate-950/60 block"
      />
    </div>
  );
};
