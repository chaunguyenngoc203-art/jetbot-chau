import * as THREE from 'three';

/**
 * High-fidelity procedural textures & PBR materials for Waveshare JetBot AI robot simulation
 * and expansive 5D multi-biome test tracks.
 */

let maxAnisotropy = 8;

export function updateMaxAnisotropy(val: number) {
  maxAnisotropy = Math.max(1, val);
}

/**
 * Sparkly anodized aluminum plate texture with crisp metallic flake micro-grain
 */
export function createAnodizedAluminumTexture(): {
  albedo: THREE.CanvasTexture;
  roughness: THREE.CanvasTexture;
  bump: THREE.CanvasTexture;
} {
  const size = 1024;

  const canvasA = document.createElement('canvas');
  canvasA.width = size;
  canvasA.height = size;
  const ctxA = canvasA.getContext('2d')!;

  // White/neutral base so material.color tints cleanly without double-darkening
  const grad = ctxA.createRadialGradient(size / 2, size / 2, 60, size / 2, size / 2, size * 0.72);
  grad.addColorStop(0, '#f4fff8');
  grad.addColorStop(0.65, '#e2f7eb');
  grad.addColorStop(1, '#c8ecd7');
  ctxA.fillStyle = grad;
  ctxA.fillRect(0, 0, size, size);

  // Fine sandblasted metallic anodize flake noise (sharp crystal sparkle matching real photos)
  const imgDataA = ctxA.getImageData(0, 0, size, size);
  const dataA = imgDataA.data;
  for (let i = 0; i < dataA.length; i += 4) {
    const noise = (Math.random() - 0.5) * 34;
    const sparkle = Math.random() > 0.965 ? 24 : 0;
    dataA[i] = Math.min(255, Math.max(0, dataA[i] + noise + sparkle));
    dataA[i + 1] = Math.min(255, Math.max(0, dataA[i + 1] + noise + sparkle));
    dataA[i + 2] = Math.min(255, Math.max(0, dataA[i + 2] + noise + sparkle));
  }
  ctxA.putImageData(imgDataA, 0, 0);

  // Subtle concentric CNC sheen rings
  ctxA.strokeStyle = 'rgba(255, 255, 255, 0.05)';
  ctxA.lineWidth = 1;
  for (let r = 24; r < size * 0.7; r += 10) {
    ctxA.beginPath();
    ctxA.arc(size / 2, size / 2, r, 0, Math.PI * 2);
    ctxA.stroke();
  }

  // Roughness map (~0.24 base with crisp micro-sparkle variation)
  const canvasR = document.createElement('canvas');
  canvasR.width = 512;
  canvasR.height = 512;
  const ctxR = canvasR.getContext('2d')!;
  ctxR.fillStyle = '#404040';
  ctxR.fillRect(0, 0, 512, 512);
  const imgDataR = ctxR.getImageData(0, 0, 512, 512);
  const dataR = imgDataR.data;
  for (let i = 0; i < dataR.length; i += 4) {
    const n = (Math.random() - 0.5) * 32;
    const v = Math.min(255, Math.max(18, 62 + n));
    dataR[i] = v;
    dataR[i + 1] = v;
    dataR[i + 2] = v;
  }
  ctxR.putImageData(imgDataR, 0, 0);

  // Bump map
  const canvasB = document.createElement('canvas');
  canvasB.width = 512;
  canvasB.height = 512;
  const ctxB = canvasB.getContext('2d')!;
  ctxB.fillStyle = '#808080';
  ctxB.fillRect(0, 0, 512, 512);
  const imgDataB = ctxB.getImageData(0, 0, 512, 512);
  const dataB = imgDataB.data;
  for (let i = 0; i < dataB.length; i += 4) {
    const n = (Math.random() - 0.5) * 26;
    const v = Math.min(255, Math.max(0, 128 + n));
    dataB[i] = v;
    dataB[i + 1] = v;
    dataB[i + 2] = v;
  }
  ctxB.putImageData(imgDataB, 0, 0);

  const albedo = new THREE.CanvasTexture(canvasA);
  albedo.colorSpace = THREE.SRGBColorSpace;
  albedo.anisotropy = maxAnisotropy;

  const roughness = new THREE.CanvasTexture(canvasR);
  roughness.anisotropy = maxAnisotropy;

  const bump = new THREE.CanvasTexture(canvasB);
  bump.anisotropy = maxAnisotropy;

  return { albedo, roughness, bump };
}

/**
 * Speckled galvanized stamped steel texture for front/rear swivel caster fork
 */
export function createGalvanizedSteelTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#bfc5ce';
  ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 650; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const r = 1 + Math.random() * 3.2;
    ctx.fillStyle = i % 3 === 0 ? 'rgba(70, 76, 84, 0.35)' : 'rgba(235, 240, 246, 0.45)';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

/**
 * White CSI FFC ribbon cable texture: "AWM 20706 105C 60V VW-1" + 15 copper/silver traces + blue stiffener
 */
export function createRibbonCableTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 1024;
  const ctx = canvas.getContext('2d')!;

  // Crisp matte pearl-white FFC insulation
  ctx.fillStyle = '#eef2f6';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Subtle outer translucent edges
  ctx.fillStyle = '#dbe2ea';
  ctx.fillRect(0, 0, 20, canvas.height);
  ctx.fillRect(canvas.width - 20, 0, 20, canvas.height);

  // Cobalt blue stiffener tape at both ends
  ctx.fillStyle = '#1d4ed8';
  ctx.fillRect(0, 0, canvas.width, 96);
  ctx.fillRect(0, canvas.height - 96, canvas.width, 96);

  // 15 parallel metallic conductor traces
  const pinCount = 15;
  const pinW = 16;
  const usableW = canvas.width - 48;
  const pinGap = (usableW - pinCount * pinW) / (pinCount - 1);
  for (let i = 0; i < pinCount; i++) {
    const x = 24 + i * (pinW + pinGap);
    ctx.fillStyle = '#cbd5e1';
    ctx.fillRect(x + 3, 96, pinW - 6, canvas.height - 192);

    // Bright gold/tin contact fingers on blue end
    ctx.fillStyle = '#eab308';
    ctx.fillRect(x, 12, pinW, 64);
    ctx.fillRect(x, canvas.height - 76, pinW, 64);
  }

  // Exact dark green technical ink printed longitudinally
  ctx.save();
  ctx.translate(canvas.width / 2, canvas.height / 2);
  ctx.rotate(-Math.PI / 2);
  ctx.font = 'bold 21px monospace';
  ctx.fillStyle = '#15803d';
  ctx.textAlign = 'center';

  const specs = 'AWM 20706 105C 60V VW-1';
  for (const offset of [-300, -100, 100, 300]) {
    ctx.fillText(specs, offset, -52);
    ctx.fillText(specs, offset + 45, 58);
  }
  ctx.restore();

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = maxAnisotropy;
  return texture;
}

/**
 * RPLiDAR A1 top cap texture matching reference photo:
 * matte black cap, recessed groove, 3 counterbore screws (1 silver, 2 dark), crisp debossed "RPLIDAR"
 */
export function createLidarCapTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 1024;
  const ctx = canvas.getContext('2d')!;

  const bgGrad = ctx.createRadialGradient(512, 512, 90, 512, 512, 512);
  bgGrad.addColorStop(0, '#26272c');
  bgGrad.addColorStop(0.65, '#1a1b1f');
  bgGrad.addColorStop(1, '#101114');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, 1024, 1024);

  // Subtle micro polymer grain
  const img = ctx.getImageData(0, 0, 1024, 1024);
  for (let i = 0; i < img.data.length; i += 4) {
    const n = (Math.random() - 0.5) * 10;
    img.data[i] = Math.min(255, Math.max(0, img.data[i] + n));
    img.data[i + 1] = Math.min(255, Math.max(0, img.data[i + 1] + n));
    img.data[i + 2] = Math.min(255, Math.max(0, img.data[i + 2] + n));
  }
  ctx.putImageData(img, 0, 0);

  // Outer chamfer bevel highlight
  ctx.strokeStyle = '#33353d';
  ctx.lineWidth = 14;
  ctx.beginPath();
  ctx.arc(512, 512, 488, 0, Math.PI * 2);
  ctx.stroke();

  // Inner embossed circle around RPLIDAR text (visible in photo)
  ctx.strokeStyle = '#111216';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.arc(512, 512, 225, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = '#2d2f37';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(512, 512, 220, 0, Math.PI * 2);
  ctx.stroke();

  // 3 recessed screw counterbore wells (1 bright silver Phillips screw, 2 deep dark wells)
  const screwAngles = [Math.PI * 0.5, Math.PI * 0.5 + (2 * Math.PI) / 3, Math.PI * 0.5 + (4 * Math.PI) / 3];
  const screwDist = 345;
  screwAngles.forEach((ang, idx) => {
    const sx = 512 + Math.cos(ang) * screwDist;
    const sy = 512 + Math.sin(ang) * screwDist;

    // Counterbore well
    ctx.fillStyle = '#070709';
    ctx.beginPath();
    ctx.arc(sx, sy, 34, 0, Math.PI * 2);
    ctx.fill();

    // Rim bevel around hole
    ctx.strokeStyle = '#2e3038';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(sx, sy, 35, 0, Math.PI * 2);
    ctx.stroke();

    const isSilverScrew = idx === 0;
    const sGrad = ctx.createRadialGradient(sx - 5, sy - 5, 2, sx, sy, 22);
    if (isSilverScrew) {
      sGrad.addColorStop(0, '#f8fafc');
      sGrad.addColorStop(0.55, '#94a3b8');
      sGrad.addColorStop(1, '#475569');
    } else {
      sGrad.addColorStop(0, '#2a2b32');
      sGrad.addColorStop(0.7, '#15161a');
      sGrad.addColorStop(1, '#09090b');
    }
    ctx.fillStyle = sGrad;
    ctx.beginPath();
    ctx.arc(sx, sy, 23, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = isSilverScrew ? '#334155' : '#050507';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(sx - 13, sy);
    ctx.lineTo(sx + 13, sy);
    ctx.moveTo(sx, sy - 13);
    ctx.lineTo(sx, sy + 13);
    ctx.stroke();
  });

  // Debossed crisp "RPLIDAR" center text
  ctx.font = 'bold 70px "Helvetica Neue", Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#09090b';
  ctx.fillText('RPLIDAR', 512, 516);
  ctx.fillStyle = '#484a56';
  ctx.fillText('RPLIDAR', 512, 511);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = maxAnisotropy;
  return texture;
}

/**
 * Brushed metal wrap texture for RPLiDAR RF-500TB DC drive motor
 */
export function createLidarMotorTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 512, 0);
  grad.addColorStop(0, '#aeb6c2');
  grad.addColorStop(0.35, '#dce2ea');
  grad.addColorStop(0.65, '#c2cad6');
  grad.addColorStop(1, '#aeb6c2');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 256);

  // Horizontal brushed aluminum streaks
  for (let y = 0; y < 256; y += 2) {
    ctx.fillStyle = y % 4 === 0 ? 'rgba(255,255,255,0.08)' : 'rgba(40,48,58,0.06)';
    ctx.fillRect(0, y, 512, 1);
  }

  // Subtle laser-etched motor serial stamp (matches photo 1793003536903)
  ctx.fillStyle = 'rgba(55, 65, 81, 0.55)';
  ctx.font = 'bold 20px monospace';
  ctx.textAlign = 'center';
  ctx.fillText('RF-500TB-12560', 256, 118);
  ctx.font = '16px monospace';
  ctx.fillText('250523GP', 256, 146);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

/**
 * High-contrast knobby rubber tire tread (crisp albedo + deep bump + rubber roughness)
 */
export function createTireTreadTexture(): {
  albedo: THREE.CanvasTexture;
  bump: THREE.CanvasTexture;
  roughness: THREE.CanvasTexture;
} {
  const w = 1024;
  const h = 256;

  const canvasA = document.createElement('canvas');
  canvasA.width = w;
  canvasA.height = h;
  const ctxA = canvasA.getContext('2d')!;

  const canvasB = document.createElement('canvas');
  canvasB.width = w;
  canvasB.height = h;
  const ctxB = canvasB.getContext('2d')!;

  // Deep matte rubber recess color vs raised lug surface
  ctxA.fillStyle = '#121317';
  ctxA.fillRect(0, 0, w, h);

  ctxB.fillStyle = '#383838';
  ctxB.fillRect(0, 0, w, h);

  // Sidewall shoulder chamfer bands
  ctxA.fillStyle = '#1c1e24';
  ctxA.fillRect(0, 0, w, 16);
  ctxA.fillRect(0, h - 16, w, 16);

  // Interlocking chevron/T-block rubber lugs matching real JetBot off-road tire
  const spacing = 64;
  for (let x = 0; x < w + spacing; x += spacing) {
    // Upper shoulder lug
    ctxA.save();
    ctxA.translate(x, 54);
    ctxA.rotate(0.22);
    ctxA.fillStyle = '#292c34';
    ctxA.beginPath();
    ctxA.roundRect(-20, -34, 40, 68, 6);
    ctxA.fill();
    ctxA.restore();

    ctxB.save();
    ctxB.translate(x, 54);
    ctxB.rotate(0.22);
    ctxB.fillStyle = '#ffffff';
    ctxB.beginPath();
    ctxB.roundRect(-20, -34, 40, 68, 6);
    ctxB.fill();
    ctxB.restore();

    // Lower interlocking shoulder lug
    ctxA.save();
    ctxA.translate(x + spacing / 2, 202);
    ctxA.rotate(-0.22);
    ctxA.fillStyle = '#292c34';
    ctxA.beginPath();
    ctxA.roundRect(-20, -34, 40, 68, 6);
    ctxA.fill();
    ctxA.restore();

    ctxB.save();
    ctxB.translate(x + spacing / 2, 202);
    ctxB.rotate(-0.22);
    ctxB.fillStyle = '#ffffff';
    ctxB.beginPath();
    ctxB.roundRect(-20, -34, 40, 68, 6);
    ctxB.fill();
    ctxB.restore();

    // Center interlocking S-tread bars
    ctxA.fillStyle = '#2b2e36';
    ctxA.beginPath();
    ctxA.roundRect(x + 8, 108, 32, 40, 5);
    ctxA.fill();

    ctxB.fillStyle = '#eaeaea';
    ctxB.beginPath();
    ctxB.roundRect(x + 8, 108, 32, 40, 5);
    ctxB.fill();
  }

  const albedo = new THREE.CanvasTexture(canvasA);
  albedo.colorSpace = THREE.SRGBColorSpace;
  albedo.wrapS = THREE.RepeatWrapping;
  albedo.wrapT = THREE.RepeatWrapping;
  albedo.repeat.set(3, 1);
  albedo.anisotropy = maxAnisotropy;

  const bump = new THREE.CanvasTexture(canvasB);
  bump.wrapS = THREE.RepeatWrapping;
  bump.wrapT = THREE.RepeatWrapping;
  bump.repeat.set(3, 1);
  bump.anisotropy = maxAnisotropy;

  const rCanvas = document.createElement('canvas');
  rCanvas.width = 512;
  rCanvas.height = 128;
  const rCtx = rCanvas.getContext('2d')!;
  rCtx.fillStyle = '#dadada';
  rCtx.fillRect(0, 0, 512, 128);
  const roughness = new THREE.CanvasTexture(rCanvas);
  roughness.wrapS = THREE.RepeatWrapping;
  roughness.wrapT = THREE.RepeatWrapping;
  roughness.repeat.set(3, 1);

  return { albedo, bump, roughness };
}

/**
 * Waveshare Robot Expansion Board & Jetson Nano PCB soldermask texture with crisp silkscreen
 */
export function createPcbTexture(label = 'Waveshare'): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 1024;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#15171c';
  ctx.fillRect(0, 0, 1024, 1024);

  // Subtle fiberglass weave & dark copper bus traces
  ctx.strokeStyle = '#252932';
  ctx.lineWidth = 3;
  for (let i = 48; i < 980; i += 36) {
    ctx.beginPath();
    ctx.moveTo(i, 40);
    ctx.lineTo(i + 24, 240);
    ctx.lineTo(i + 24, 820);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(40, i);
    ctx.lineTo(260, i);
    ctx.lineTo(310, i + 45);
    ctx.lineTo(960, i + 45);
    ctx.stroke();
  }

  // ENIG gold test pads & SMD components
  ctx.fillStyle = '#d4af37';
  for (let row = 0; row < 8; row++) {
    for (let col = 0; col < 6; col++) {
      const px = 110 + col * 145;
      const py = 135 + row * 102;
      ctx.fillRect(px, py, 20, 12);
      ctx.fillRect(px + 28, py, 20, 12);
      ctx.fillStyle = '#101216';
      ctx.beginPath();
      ctx.arc(px + 10, py + 6, 2.5, 0, Math.PI * 2);
      ctx.arc(px + 38, py + 6, 2.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#d4af37';
    }
  }

  // Crisp white silkscreen markings around all edges
  ctx.fillStyle = '#f1f5f9';
  ctx.font = 'bold 34px sans-serif';
  ctx.fillText(label, 64, 935);
  ctx.font = 'bold 19px monospace';
  ctx.fillText('JETBOT AI EXPANSION', 64, 972);
  ctx.fillText('ON / OFF', 760, 972);
  ctx.fillText('12.6V', 895, 920);
  ctx.fillText('A1 PWR', 875, 865);
  ctx.fillText('BOOT   RESET', 64, 88);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = maxAnisotropy;
  return texture;
}

/**
 * Large 28m x 28m Robotics Lab Test Track Floor Texture (1:1 world mapping, crisp multi-lane oval track + grid)
 */
export function createFloorGridTexture(): THREE.CanvasTexture {
  const size = 2048;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  // Dark slate studio epoxy floor
  ctx.fillStyle = '#181e29';
  ctx.fillRect(0, 0, size, size);

  // Clean 1m epoxy tile seams across 28m => 2048 / 28 = 73.14 px per meter
  const pxPerMeter = size / 28;
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.045)';
  ctx.lineWidth = 1.5;
  for (let m = 0; m <= 28; m++) {
    const p = m * pxPerMeter;
    ctx.beginPath();
    ctx.moveTo(p, 0);
    ctx.lineTo(p, size);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(0, p);
    ctx.lineTo(size, p);
    ctx.stroke();
  }

  // Cyan/slate coordinate grid every 2m (subtle calibration lab marks)
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.12)';
  ctx.lineWidth = 1.8;
  for (let m = 0; m <= 28; m += 2) {
    const p = m * pxPerMeter;
    ctx.beginPath();
    ctx.moveTo(p, 0);
    ctx.lineTo(p, size);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(0, p);
    ctx.lineTo(size, p);
    ctx.stroke();
  }

  // Helper to trace rounded rectangle circuit centered at canvas middle
  const cx = size / 2;
  const cy = size / 2;
  const halfTrackX = 7.4 * pxPerMeter;
  const halfTrackZ = 7.4 * pxPerMeter;
  const cornerR = 3.2 * pxPerMeter;

  const traceCircuit = (offsetPx: number) => {
    const rx = halfTrackX + offsetPx;
    const rz = halfTrackZ + offsetPx;
    const cr = Math.max(20, cornerR + offsetPx);
    ctx.beginPath();
    ctx.moveTo(cx - rx + cr, cy - rz);
    ctx.lineTo(cx + rx - cr, cy - rz);
    ctx.arcTo(cx + rx, cy - rz, cx + rx, cy - rz + cr, cr);
    ctx.lineTo(cx + rx, cy + rz - cr);
    ctx.arcTo(cx + rx, cy + rz, cx + rx - cr, cy + rz, cr);
    ctx.lineTo(cx - rx + cr, cy + rz);
    ctx.arcTo(cx - rx, cy + rz, cx - rx, cy + rz - cr, cr);
    ctx.lineTo(cx - rx, cy - rz + cr);
    ctx.arcTo(cx - rx, cy - rz, cx - rx + cr, cy - rz, cr);
    ctx.closePath();
  };

  // Subtle matte grey calibration track band (~2.6m wide)
  const laneWidthPx = 2.6 * pxPerMeter;
  traceCircuit(0);
  ctx.strokeStyle = '#1f2632';
  ctx.lineWidth = laneWidthPx;
  ctx.stroke();

  // Muted industrial floor tape edges (no neon)
  traceCircuit(laneWidthPx / 2 - 4);
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.24)';
  ctx.lineWidth = 4;
  ctx.stroke();

  traceCircuit(-laneWidthPx / 2 + 4);
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.24)';
  ctx.lineWidth = 4;
  ctx.stroke();

  // Clean white IR line-following matte floor tape
  traceCircuit(0);
  ctx.strokeStyle = 'rgba(226, 232, 240, 0.65)';
  ctx.lineWidth = 5;
  ctx.stroke();

  // Central Calibration Arena Square (±3.1m) around the 4 AprilTag stations
  const arenaPx = 3.1 * pxPerMeter;
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.26)';
  ctx.lineWidth = 3;
  ctx.strokeRect(cx - arenaPx, cy - arenaPx, arenaPx * 2, arenaPx * 2);

  // Subtle crosshairs at (0, 0) spawn + subtle 2.6m station ticks
  ctx.strokeStyle = 'rgba(226, 232, 240, 0.35)';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(cx - 0.55 * pxPerMeter, cy);
  ctx.lineTo(cx + 0.55 * pxPerMeter, cy);
  ctx.moveTo(cx, cy - 0.55 * pxPerMeter);
  ctx.moveTo(cx, cy - 0.55 * pxPerMeter);
  ctx.lineTo(cx, cy + 0.55 * pxPerMeter);
  ctx.stroke();

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = maxAnisotropy;
  return texture;
}

/**
 * Generates crisp tag36h11 fiducial marker canvas textures (IDs 0..3) with white quiet-zone & label
 */
export function createAprilTagTexture(tagId: 0 | 1 | 2 | 3): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  // Matte PVC white background (quiet zone)
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 0, size, size);

  // Outer fine calibration border
  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 6;
  ctx.strokeRect(8, 8, size - 16, size - 16);

  // Authentic 8x8 tag36h11 bit grids (1px black outer border + 6x6 unique payload per tagId)
  // 1 = black cell, 0 = white cell
  const patterns: Record<0 | 1 | 2 | 3, number[][]> = {
    0: [
      [1, 1, 1, 1, 1, 1, 1, 1],
      [1, 0, 1, 0, 0, 1, 0, 1],
      [1, 0, 1, 1, 0, 0, 1, 1],
      [1, 1, 0, 1, 1, 0, 0, 1],
      [1, 0, 0, 1, 0, 1, 1, 1],
      [1, 1, 1, 0, 1, 0, 0, 1],
      [1, 0, 0, 0, 1, 1, 0, 1],
      [1, 1, 1, 1, 1, 1, 1, 1],
    ],
    1: [
      [1, 1, 1, 1, 1, 1, 1, 1],
      [1, 1, 0, 1, 0, 0, 1, 1],
      [1, 0, 0, 1, 1, 1, 0, 1],
      [1, 1, 1, 0, 0, 1, 0, 1],
      [1, 0, 1, 1, 0, 0, 1, 1],
      [1, 0, 1, 0, 1, 1, 0, 1],
      [1, 1, 0, 0, 1, 0, 1, 1],
      [1, 1, 1, 1, 1, 1, 1, 1],
    ],
    2: [
      [1, 1, 1, 1, 1, 1, 1, 1],
      [1, 0, 0, 1, 1, 0, 1, 1],
      [1, 1, 1, 0, 1, 0, 0, 1],
      [1, 0, 1, 1, 0, 1, 1, 1],
      [1, 1, 0, 0, 1, 1, 0, 1],
      [1, 0, 1, 0, 0, 1, 1, 1],
      [1, 1, 0, 1, 0, 0, 0, 1],
      [1, 1, 1, 1, 1, 1, 1, 1],
    ],
    3: [
      [1, 1, 1, 1, 1, 1, 1, 1],
      [1, 1, 1, 0, 1, 1, 0, 1],
      [1, 0, 1, 1, 0, 0, 1, 1],
      [1, 0, 0, 0, 1, 1, 0, 1],
      [1, 1, 0, 1, 0, 1, 1, 1],
      [1, 0, 1, 1, 1, 0, 0, 1],
      [1, 1, 0, 0, 0, 1, 1, 1],
      [1, 1, 1, 1, 1, 1, 1, 1],
    ],
  };

  const grid = patterns[tagId];
  const margin = 64;
  const tagPx = size - margin * 2;
  const cellPx = tagPx / 8;

  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      if (grid[r][c] === 1) {
        ctx.fillStyle = '#09090b';
        ctx.fillRect(
          Math.floor(margin + c * cellPx),
          Math.floor(margin - 12 + r * cellPx),
          Math.ceil(cellPx),
          Math.ceil(cellPx)
        );
      }
    }
  }

  // Crisp caption below tag
  ctx.fillStyle = '#0f172a';
  ctx.font = 'bold 34px monospace';
  ctx.textAlign = 'center';
  ctx.fillText(tagId === 3 ? 'TAG 3 · ĐÍCH' : `TAG ${tagId} · 36h11`, size / 2, size - 22);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

/**
 * Corrugated shipping cardboard box texture for realistic robotics lab obstacles
 */
export function createCardboardCrateTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#9c7853';
  ctx.fillRect(0, 0, size, size);

  // Corrugation grain
  for (let y = 0; y < size; y += 3) {
    ctx.fillStyle = y % 6 === 0 ? 'rgba(65, 42, 22, 0.08)' : 'rgba(225, 195, 155, 0.06)';
    ctx.fillRect(0, y, size, 1.5);
  }

  // Packing tape strip across center
  ctx.fillStyle = 'rgba(214, 184, 140, 0.72)';
  ctx.fillRect(0, size * 0.44, size, size * 0.12);

  // Subtle box frame shadow
  ctx.strokeStyle = 'rgba(54, 34, 18, 0.45)';
  ctx.lineWidth = 8;
  ctx.strokeRect(4, 4, size - 8, size - 8);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

/**
 * Procedural mossy woodland soil, fallen leaves, and clover speckles texture for Forest map
 */
export function createForestGroundTexture(): {
  albedo: THREE.CanvasTexture;
  bump: THREE.CanvasTexture;
} {
  const size = 512;
  const canvasA = document.createElement('canvas');
  canvasA.width = size;
  canvasA.height = size;
  const ctxA = canvasA.getContext('2d')!;

  ctxA.fillStyle = '#2d4726';
  ctxA.fillRect(0, 0, size, size);

  const canvasB = document.createElement('canvas');
  canvasB.width = size;
  canvasB.height = size;
  const ctxB = canvasB.getContext('2d')!;
  ctxB.fillStyle = '#808080';
  ctxB.fillRect(0, 0, size, size);

  for (let i = 0; i < 240; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const r = 10 + Math.random() * 38;
    const grad = ctxA.createRadialGradient(x, y, 2, x, y, r);
    const isSoil = i % 3 === 0;
    grad.addColorStop(0, isSoil ? 'rgba(84, 58, 34, 0.55)' : 'rgba(65, 108, 46, 0.55)');
    grad.addColorStop(1, 'rgba(45, 71, 38, 0)');
    ctxA.fillStyle = grad;
    ctxA.beginPath();
    ctxA.arc(x, y, r, 0, Math.PI * 2);
    ctxA.fill();

    ctxB.fillStyle = isSoil ? 'rgba(95, 95, 95, 0.35)' : 'rgba(155, 155, 155, 0.35)';
    ctxB.beginPath();
    ctxB.arc(x, y, r * 0.7, 0, Math.PI * 2);
    ctxB.fill();
  }

  for (let i = 0; i < 1500; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const len = 3 + Math.random() * 7;
    const ang = Math.random() * Math.PI * 2;
    ctxA.strokeStyle = i % 7 === 0 ? '#78512a' : i % 2 === 0 ? '#4d7c32' : '#21381b';
    ctxA.lineWidth = 1.3;
    ctxA.beginPath();
    ctxA.moveTo(x, y);
    ctxA.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
    ctxA.stroke();
  }

  const albedo = new THREE.CanvasTexture(canvasA);
  albedo.colorSpace = THREE.SRGBColorSpace;
  albedo.wrapS = THREE.RepeatWrapping;
  albedo.wrapT = THREE.RepeatWrapping;
  albedo.repeat.set(22, 22);
  albedo.anisotropy = maxAnisotropy;

  const bump = new THREE.CanvasTexture(canvasB);
  bump.wrapS = THREE.RepeatWrapping;
  bump.wrapT = THREE.RepeatWrapping;
  bump.repeat.set(22, 22);
  bump.anisotropy = maxAnisotropy;

  return { albedo, bump };
}

/**
 * Procedural wind-rippled golden Sahara desert sand texture + pebble speckles
 */
export function createDesertSandTexture(): {
  albedo: THREE.CanvasTexture;
  bump: THREE.CanvasTexture;
} {
  const size = 512;
  const canvasA = document.createElement('canvas');
  canvasA.width = size;
  canvasA.height = size;
  const ctxA = canvasA.getContext('2d')!;

  const canvasB = document.createElement('canvas');
  canvasB.width = size;
  canvasB.height = size;
  const ctxB = canvasB.getContext('2d')!;

  ctxA.fillStyle = '#d4a15e';
  ctxA.fillRect(0, 0, size, size);
  ctxB.fillStyle = '#808080';
  ctxB.fillRect(0, 0, size, size);

  for (let y = 0; y < size; y++) {
    const wave = Math.sin((y / size) * Math.PI * 2 * 10);
    const shade = Math.round(wave * 13);
    ctxA.fillStyle =
      shade >= 0
        ? `rgba(246, 211, 152, ${(shade / 28).toFixed(3)})`
        : `rgba(148, 94, 42, ${(-shade / 28).toFixed(3)})`;
    ctxA.fillRect(0, y, size, 1);

    const bumpLum = Math.max(0, Math.min(255, 128 + shade * 4));
    ctxB.fillStyle = `rgb(${bumpLum}, ${bumpLum}, ${bumpLum})`;
    ctxB.fillRect(0, y, size, 1);
  }

  for (let i = 0; i < 1800; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const r = i % 25 === 0 ? 2.2 : 0.9;
    ctxA.fillStyle = i % 3 === 0 ? 'rgba(250, 224, 180, 0.35)' : 'rgba(130, 82, 38, 0.25)';
    ctxA.beginPath();
    ctxA.arc(x, y, r, 0, Math.PI * 2);
    ctxA.fill();
  }

  const albedo = new THREE.CanvasTexture(canvasA);
  albedo.colorSpace = THREE.SRGBColorSpace;
  albedo.wrapS = THREE.RepeatWrapping;
  albedo.wrapT = THREE.RepeatWrapping;
  albedo.repeat.set(24, 24);
  albedo.anisotropy = maxAnisotropy;

  const bump = new THREE.CanvasTexture(canvasB);
  bump.wrapS = THREE.RepeatWrapping;
  bump.wrapT = THREE.RepeatWrapping;
  bump.repeat.set(24, 24);
  bump.anisotropy = maxAnisotropy;

  return { albedo, bump };
}

/**
 * Procedural cratered lunar regolith dust & rover track texture for Moon map
 */
export function createMoonRegolithTexture(): {
  albedo: THREE.CanvasTexture;
  bump: THREE.CanvasTexture;
} {
  const size = 512;
  const canvasA = document.createElement('canvas');
  canvasA.width = size;
  canvasA.height = size;
  const ctxA = canvasA.getContext('2d')!;

  const canvasB = document.createElement('canvas');
  canvasB.width = size;
  canvasB.height = size;
  const ctxB = canvasB.getContext('2d')!;

  ctxA.fillStyle = '#6f737a';
  ctxA.fillRect(0, 0, size, size);
  ctxB.fillStyle = '#808080';
  ctxB.fillRect(0, 0, size, size);

  for (let i = 0; i < 110; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const r = 16 + Math.random() * 44;
    const grad = ctxA.createRadialGradient(x, y, 2, x, y, r);
    const bright = i % 2 === 0;
    grad.addColorStop(0, bright ? 'rgba(145, 150, 158, 0.28)' : 'rgba(72, 76, 82, 0.30)');
    grad.addColorStop(1, 'rgba(111, 115, 122, 0)');
    ctxA.fillStyle = grad;
    ctxA.beginPath();
    ctxA.arc(x, y, r, 0, Math.PI * 2);
    ctxA.fill();
  }

  for (let i = 0; i < 42; i++) {
    const cx = 30 + Math.random() * (size - 60);
    const cy = 30 + Math.random() * (size - 60);
    const cr = 5 + Math.random() * 18;

    const gradA = ctxA.createRadialGradient(cx, cy, cr * 0.2, cx, cy, cr);
    gradA.addColorStop(0, 'rgba(56, 60, 66, 0.72)');
    gradA.addColorStop(0.72, 'rgba(92, 96, 102, 0.45)');
    gradA.addColorStop(0.88, 'rgba(176, 180, 188, 0.55)');
    gradA.addColorStop(1, 'rgba(111, 115, 122, 0)');
    ctxA.fillStyle = gradA;
    ctxA.beginPath();
    ctxA.arc(cx, cy, cr, 0, Math.PI * 2);
    ctxA.fill();

    const gradB = ctxB.createRadialGradient(cx, cy, cr * 0.2, cx, cy, cr);
    gradB.addColorStop(0, 'rgba(30, 30, 30, 0.8)');
    gradB.addColorStop(0.84, 'rgba(220, 220, 220, 0.75)');
    gradB.addColorStop(1, 'rgba(128, 128, 128, 0)');
    ctxB.fillStyle = gradB;
    ctxB.beginPath();
    ctxB.arc(cx, cy, cr, 0, Math.PI * 2);
    ctxB.fill();
  }

  for (let i = 0; i < 1600; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    ctxA.fillStyle = i % 2 === 0 ? 'rgba(195, 198, 205, 0.22)' : 'rgba(42, 44, 48, 0.25)';
    ctxA.fillRect(x, y, 1.4, 1.4);
  }

  const albedo = new THREE.CanvasTexture(canvasA);
  albedo.colorSpace = THREE.SRGBColorSpace;
  albedo.wrapS = THREE.RepeatWrapping;
  albedo.wrapT = THREE.RepeatWrapping;
  albedo.repeat.set(22, 22);
  albedo.anisotropy = maxAnisotropy;

  const bump = new THREE.CanvasTexture(canvasB);
  bump.wrapS = THREE.RepeatWrapping;
  bump.wrapT = THREE.RepeatWrapping;
  bump.repeat.set(22, 22);
  bump.anisotropy = maxAnisotropy;

  return { albedo, bump };
}

/**
 * Procedural Blue Marble Earth texture for the Lunar skybox landmark
 */
export function createEarthGlobeTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  const oceanGrad = ctx.createLinearGradient(0, 0, 0, 256);
  oceanGrad.addColorStop(0, '#bae6fd');
  oceanGrad.addColorStop(0.14, '#0284c7');
  oceanGrad.addColorStop(0.5, '#0369a1');
  oceanGrad.addColorStop(0.86, '#0284c7');
  oceanGrad.addColorStop(1, '#e0f2fe');
  ctx.fillStyle = oceanGrad;
  ctx.fillRect(0, 0, 512, 256);

  ctx.fillStyle = '#2e7d32';
  const blobs = [
    [130, 95, 42, 26],
    [165, 145, 28, 34],
    [285, 85, 58, 30],
    [310, 130, 34, 38],
    [400, 105, 48, 28],
    [430, 168, 26, 18],
  ];
  for (const [bx, by, rx, ry] of blobs) {
    ctx.beginPath();
    ctx.ellipse(bx, by, rx, ry, 0.25, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
  for (let i = 0; i < 36; i++) {
    const cx = Math.random() * 512;
    const cy = 20 + Math.random() * 216;
    ctx.beginPath();
    ctx.ellipse(cx, cy, 18 + Math.random() * 44, 5 + Math.random() * 10, 0.1, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export interface JetBotMaterials {
  chassis: THREE.MeshPhysicalMaterial;
  blueRim: THREE.MeshPhysicalMaterial;
  tireRubber: THREE.MeshStandardMaterial;
  brassStandoff: THREE.MeshStandardMaterial;
  jetsonHeatsink: THREE.MeshStandardMaterial;
  pcbBoard: THREE.MeshStandardMaterial;
  smokedAcrylic: THREE.MeshPhysicalMaterial;
  lidarTurret: THREE.MeshStandardMaterial;
  lidarCap: THREE.MeshStandardMaterial;
  lidarMotorWrap: THREE.MeshStandardMaterial;
  cameraBracket: THREE.MeshPhysicalMaterial;
  cameraLens: THREE.MeshPhysicalMaterial;
  ribbonCable: THREE.MeshStandardMaterial;
  antenna: THREE.MeshStandardMaterial;
  usbBlue: THREE.MeshStandardMaterial;
  usbSilver: THREE.MeshStandardMaterial;
  portDarkInterior: THREE.MeshStandardMaterial;
  casterMetal: THREE.MeshStandardMaterial;
  casterWheel: THREE.MeshStandardMaterial;
  ledGreen: THREE.MeshStandardMaterial;
  ledRed: THREE.MeshStandardMaterial;
  ledAmber: THREE.MeshStandardMaterial;
  motorCan: THREE.MeshStandardMaterial;
  motorGearbox: THREE.MeshStandardMaterial;
  motorBracket: THREE.MeshStandardMaterial;
  encoderDisc: THREE.MeshStandardMaterial;
  headlightReflector: THREE.MeshStandardMaterial;
  headlightLens: THREE.MeshPhysicalMaterial;
  underglowLed: THREE.MeshStandardMaterial;
}

export function createJetBotMaterials(chassisColor = '#10b981', isSoftwareGl = false): JetBotMaterials {
  const ribbonTexture = createRibbonCableTexture();
  const lidarCapTexture = createLidarCapTexture();
  const lidarMotorTex = createLidarMotorTexture();
  const galvanizedTex = createGalvanizedSteelTexture();
  const { albedo: tireAlbedo, bump: tireBump, roughness: tireRoughness } = createTireTreadTexture();
  const pcbTexture = createPcbTexture('Waveshare');
  const { albedo: anodizedAlbedo, roughness: anodizedRoughness, bump: anodizedBump } =
    createAnodizedAluminumTexture();

  return {
    // Vivid sparkly anodized green aluminum plate matching the reference photos
    chassis: new THREE.MeshPhysicalMaterial({
      color: chassisColor,
      map: anodizedAlbedo,
      roughnessMap: anodizedRoughness,
      bumpMap: anodizedBump,
      bumpScale: 0.0009,
      metalness: 0.84,
      roughness: 0.24,
      clearcoat: 0.35,
      clearcoatRoughness: 0.22,
      envMapIntensity: 1.5,
    }),

    // Electric Blue anodized multi-spoke wheel rims
    blueRim: new THREE.MeshPhysicalMaterial({
      color: '#008ae6',
      metalness: 0.94,
      roughness: 0.13,
      clearcoat: 0.65,
      clearcoatRoughness: 0.1,
      envMapIntensity: 1.85,
    }),

    // Crisp knobby off-road tire rubber (white color multiplier so tread texture pops clearly)
    tireRubber: new THREE.MeshStandardMaterial({
      color: '#ffffff',
      map: tireAlbedo,
      bumpMap: tireBump,
      bumpScale: 0.018,
      roughnessMap: tireRoughness,
      roughness: 0.88,
      metalness: 0.04,
    }),

    // Polished golden brass hex pillars & thumbscrews
    brassStandoff: new THREE.MeshStandardMaterial({
      color: '#dfb13b',
      metalness: 0.92,
      roughness: 0.22,
      envMapIntensity: 1.45,
    }),

    // NVIDIA Jetson Nano extruded black aluminum heatsink (readable specular highlight)
    jetsonHeatsink: new THREE.MeshStandardMaterial({
      color: '#222429',
      metalness: 0.82,
      roughness: 0.34,
      envMapIntensity: 1.3,
    }),

    // Multi-tier PCB boards with immersion gold traces & white silkscreen
    pcbBoard: new THREE.MeshStandardMaterial({
      color: '#ffffff',
      map: pcbTexture,
      roughness: 0.48,
      metalness: 0.26,
      envMapIntensity: 1.0,
    }),

    // Dark smoked glossy acrylic upper mounting plate (clearly visible edge highlight & sheen)
    smokedAcrylic: new THREE.MeshPhysicalMaterial({
      color: '#181a20',
      roughness: 0.08,
      metalness: 0.06,
      clearcoat: 1.0,
      clearcoatRoughness: 0.06,
      transparent: true,
      opacity: isSoftwareGl ? 0.78 : 0.84,
      envMapIntensity: 1.6,
    }),

    // RPLiDAR main body & rotating turret
    lidarTurret: new THREE.MeshStandardMaterial({
      color: '#1b1d22',
      roughness: 0.38,
      metalness: 0.24,
      envMapIntensity: 1.25,
    }),

    // RPLiDAR top disc with printed logo & screws
    lidarCap: new THREE.MeshStandardMaterial({
      color: '#ffffff',
      map: lidarCapTexture,
      roughness: 0.36,
      metalness: 0.2,
      envMapIntensity: 1.2,
    }),

    // RPLiDAR brushed aluminum motor can with etched serial stamp
    lidarMotorWrap: new THREE.MeshStandardMaterial({
      color: '#ffffff',
      map: lidarMotorTex,
      metalness: 0.88,
      roughness: 0.22,
      envMapIntensity: 1.5,
    }),

    // Camera anodized green L-bracket
    cameraBracket: new THREE.MeshPhysicalMaterial({
      color: chassisColor,
      map: anodizedAlbedo,
      roughnessMap: anodizedRoughness,
      metalness: 0.84,
      roughness: 0.24,
      clearcoat: 0.35,
      envMapIntensity: 1.5,
    }),

    // Camera wide-angle glass lens
    cameraLens: new THREE.MeshPhysicalMaterial({
      color: '#0b1936',
      transmission: isSoftwareGl ? 0 : 0.82,
      opacity: isSoftwareGl ? 0.55 : 1,
      transparent: true,
      roughness: 0.04,
      ior: 1.55,
      thickness: 0.8,
      clearcoat: 1.0,
      clearcoatRoughness: 0.04,
      envMapIntensity: 1.8,
    }),

    // CSI white ribbon cable with green specs
    ribbonCable: new THREE.MeshStandardMaterial({
      color: '#ffffff',
      map: ribbonTexture,
      roughness: 0.42,
      metalness: 0.05,
      side: THREE.DoubleSide,
    }),

    // Matte black polymer / rubber duck antennas / connectors
    antenna: new THREE.MeshStandardMaterial({
      color: '#1a1c20',
      roughness: 0.58,
      metalness: 0.14,
      envMapIntensity: 1.1,
    }),

    // USB 3.0 vivid blue internal tongues
    usbBlue: new THREE.MeshStandardMaterial({
      color: '#0284c7',
      roughness: 0.32,
      metalness: 0.3,
    }),

    // Brushed stainless steel shields (USB, RJ45, HDMI) & silver screws
    usbSilver: new THREE.MeshStandardMaterial({
      color: '#e2e8f0',
      metalness: 0.94,
      roughness: 0.16,
      envMapIntensity: 1.65,
    }),

    // Deep dark recessed port interior cavities
    portDarkInterior: new THREE.MeshStandardMaterial({
      color: '#07080a',
      roughness: 0.9,
      metalness: 0.05,
    }),

    // Stamped speckled galvanized steel caster fork
    casterMetal: new THREE.MeshStandardMaterial({
      color: '#ffffff',
      map: galvanizedTex,
      metalness: 0.78,
      roughness: 0.32,
      envMapIntensity: 1.35,
    }),

    // Caster wheel dark rubber tire
    casterWheel: new THREE.MeshStandardMaterial({
      color: '#22242a',
      roughness: 0.65,
      metalness: 0.15,
    }),

    ledGreen: new THREE.MeshStandardMaterial({
      color: '#22c55e',
      emissive: '#16a34a',
      emissiveIntensity: 1.4,
      roughness: 0.15,
    }),

    ledRed: new THREE.MeshStandardMaterial({
      color: '#ef4444',
      emissive: '#dc2626',
      emissiveIntensity: 1.4,
      roughness: 0.15,
    }),

    ledAmber: new THREE.MeshStandardMaterial({
      color: '#f59e0b',
      emissive: '#f59e0b',
      emissiveIntensity: 1.4,
      roughness: 0.15,
    }),

    motorCan: new THREE.MeshStandardMaterial({
      color: '#cbd5e1',
      metalness: 0.94,
      roughness: 0.22,
      envMapIntensity: 1.5,
    }),

    motorGearbox: new THREE.MeshStandardMaterial({
      color: '#eab308',
      metalness: 0.25,
      roughness: 0.42,
    }),

    motorBracket: new THREE.MeshStandardMaterial({
      color: '#1e293b',
      metalness: 0.85,
      roughness: 0.32,
    }),

    encoderDisc: new THREE.MeshStandardMaterial({
      color: '#0f172a',
      metalness: 0.75,
      roughness: 0.22,
    }),

    headlightReflector: new THREE.MeshStandardMaterial({
      color: '#f8fafc',
      metalness: 0.96,
      roughness: 0.06,
      envMapIntensity: 1.8,
    }),

    headlightLens: new THREE.MeshPhysicalMaterial({
      color: '#ffffff',
      transmission: isSoftwareGl ? 0 : 0.78,
      opacity: isSoftwareGl ? 0.65 : 1,
      transparent: true,
      roughness: 0.05,
      ior: 1.52,
      emissive: '#fef08a',
      emissiveIntensity: 0.9,
    }),

    underglowLed: new THREE.MeshStandardMaterial({
      color: '#1e293b',
      emissive: '#000000',
      emissiveIntensity: 0,
      roughness: 0.3,
    }),
  };
}
