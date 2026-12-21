import {
  LidarScanPoint,
  LidarSectors,
  TrackSensorReading,
  computeCircleWheelPowers,
} from './kinematics';
import { TagState } from './apriltag';

export type BotScriptStatus = 'idle' | 'running' | 'stopped' | 'error';

export interface BotLogEntry {
  id: number;
  time: string;
  level: 'info' | 'warn' | 'error';
  message: string;
}

export interface BotScriptPreset {
  id: string;
  title: string;
  description: string;
  code: string;
}

export interface BotTelemetrySnapshot {
  x: number;
  z: number;
  headingDeg: number;
  linearVelocity: number;
  angularVelocity: number;
}

export interface BotScriptBridge {
  setWheelPowers: (left: number, right: number) => void;
  stop: () => void;
  setHeadlights: (enabled: boolean, highBeam?: boolean) => void;
  setUnderglowColor: (hex: string) => void;
  getLidarSectors: () => LidarSectors;
  getScanPoints: () => LidarScanPoint[];
  getTelemetry: () => BotTelemetrySnapshot;
  getLineSensor?: () => TrackSensorReading;
  getAprilTagState?: () => TagState;
  onLog?: (entry: BotLogEntry) => void;
  onStatusChange?: (status: BotScriptStatus, errorMessage?: string) => void;
}

export const BOT_SCRIPT_PRESETS: BotScriptPreset[] = [
  {
    id: 'apriltag_maze',
    title: '4 Trạm AprilTag',
    description: 'Quét tìm và bám lần lượt TAG 0 → 1 → 2 → 3 kết hợp né vật cản.',
    code: `# Bài học Tiết 31-34: Điều hướng 4 trạm AprilTag (tag36h11)
import time

WAYPOINTS = [
    (0, "left", 0.40),
    (1, "right", 0.40),
    (2, "left", 0.40),
    (3, "left", 0.30),
]

for tag_id, direction, desired_z in WAYPOINTS:
    print("Đang tìm TAG", tag_id)
    while True:
        if lidar.front() < 0.38:
            if lidar.left() >= lidar.right():
                robot.set_motors(-0.15, 0.35)
            else:
                robot.set_motors(0.35, -0.15)
            time.sleep(0.06)
            continue

        if not apriltag.seen() or apriltag.id() != tag_id:
            if direction == "left":
                robot.set_motors(-0.22, 0.22)
            else:
                robot.set_motors(0.22, -0.22)
        else:
            x_m = apriltag.x()
            z_m = apriltag.z()
            if abs(x_m) > 0.10:
                if x_m > 0:
                    robot.set_motors(0.18, -0.18)
                else:
                    robot.set_motors(-0.18, 0.18)
            elif abs(z_m - desired_z) <= 0.06:
                robot.stop()
                print("Đạt TAG", tag_id, "tại z =", round(z_m, 2))
                break
            elif z_m > desired_z:
                robot.forward(0.32)
            else:
                robot.backward(0.22)

        time.sleep(0.05)

    time.sleep(0.6)

robot.stop()
print("Hoàn thành 4 trạm AprilTag!")
`,
  },
  {
    id: 'straight',
    title: 'Đường Thẳng',
    description: 'Chạy thẳng tiến & lùi theo tốc độ và thời gian chuẩn xác.',
    code: `# Chạy đường thẳng tiến lên và lùi về vị trí ban đầu
import time

robot.headlights(True, False)
robot.underglow("#10b981")
print("Chạy thẳng tiến 2.2 giây...")
robot.straight(0.70, 2.2)

time.sleep(0.3)
robot.underglow("#f59e0b")
print("Chạy thẳng lùi 2.2 giây...")
robot.backward(0.70, 2.2)

robot.stop()
print("Hoàn thành quỹ đạo đường thẳng!")
`,
  },
  {
    id: 'circle',
    title: 'Đường Tròn',
    description: 'Điều khiển hai bánh vi sai chạy vòng tròn bán kính R = 1.0m.',
    code: `# Chạy theo quỹ đạo đường tròn mượt bán kính 1.0m
import time

robot.headlights(True, True)
robot.underglow("#06b6d4")
print("Bắt đầu chạy đường tròn (bán kính 1.0m)...")

robot.circle(1.0, 0.72, 5.2)

robot.underglow("#22c55e")
robot.stop()
print("Hoàn thành vòng tròn!")
`,
  },
  {
    id: 'square',
    title: 'Hình Vuông',
    description: 'Chạy 4 cạnh vuông vức nhờ quay góc kín 90° theo cảm biến góc lái.',
    code: `# Chạy quỹ đạo hình vuông 4 cạnh chính xác
import time

robot.headlights(True, False)
robot.underglow("#22c55e")
print("Khởi động lộ trình hình vuông...")

for i in range(4):
    print("Cạnh số", i + 1)
    robot.straight(0.65, 1.35)
    time.sleep(0.15)
    print("Xoay góc 90 độ")
    robot.turn_deg(90, 0.48)
    time.sleep(0.15)

robot.stop()
print("Hoàn thành hình vuông!")
`,
  },
  {
    id: 'avoid',
    title: 'Né Vật Cản',
    description: 'Đọc RPLiDAR 360° liên tục để tự né vật cản phía trước.',
    code: `# Tự hành né chướng ngại vật bằng RPLiDAR A1 360°
import time

robot.headlights(True, False)
robot.underglow("#06b6d4")
print("Bắt đầu né chướng ngại vật bằng LiDAR!")

while True:
    front = lidar.front()
    left = lidar.left()
    right = lidar.right()

    if front < 0.35:
        robot.underglow("#ef4444")
        robot.backward(0.45, 0.32)
        if left >= right:
            robot.left(0.55, 0.35)
        else:
            robot.right(0.55, 0.35)
    elif front < 0.85:
        robot.underglow("#f59e0b")
        if left >= right:
            robot.left(0.5)
        else:
            robot.right(0.5)
    else:
        robot.underglow("#10b981")
        robot.forward(0.65)

    time.sleep(0.08)
`,
  },
  {
    id: 'line_follow',
    title: 'Bám Vạch 5D',
    description: 'Kết hợp 5 mắt hồng ngoại dò vạch và LiDAR né chướng ngại vật.',
    code: `# Bám vạch đường chạy 5D kết hợp LiDAR né vật cản
import time

robot.headlights(True, True)
print("Kích hoạt dò vạch IR + Né vật cản LiDAR!")

while True:
    if lidar.front() < 0.65:
        robot.underglow("#ef4444")
        if lidar.left() >= lidar.right():
            robot.set_motors(0.15, 0.65)
        else:
            robot.set_motors(0.65, 0.15)
    else:
        robot.underglow("#06b6d4")
        err = line.error()
        base = 0.62
        turn = err * 0.42
        robot.set_motors(base + turn, base - turn)

    time.sleep(0.04)
`,
  },
];

/**
 * Replaces Python-style tokens outside single/double/backtick string literals.
 */
function transformOutsideStrings(
  line: string,
  replacer: (segment: string) => string
): string {
  let result = '';
  let i = 0;
  let buffer = '';

  const flush = () => {
    if (buffer.length > 0) {
      result += replacer(buffer);
      buffer = '';
    }
  };

  while (i < line.length) {
    const ch = line[i];
    if (ch === '"' || ch === "'" || ch === '`') {
      flush();
      const quote = ch;
      let str = ch;
      i++;
      while (i < line.length) {
        const c = line[i];
        str += c;
        if (c === '\\' && i + 1 < line.length) {
          i++;
          str += line[i];
        } else if (c === quote) {
          i++;
          break;
        }
        i++;
      }
      result += str;
    } else if (ch === '#') {
      flush();
      result += '//' + line.slice(i + 1);
      break;
    } else if (ch === '/' && line[i + 1] === '/') {
      flush();
      result += line.slice(i);
      break;
    } else {
      buffer += ch;
      i++;
    }
  }
  flush();
  return result;
}

function replacePythonOperators(segment: string): string {
  return segment
    .replace(/\bTrue\b/g, 'true')
    .replace(/\bFalse\b/g, 'false')
    .replace(/\bNone\b/g, 'null')
    .replace(/\band\b/g, '&&')
    .replace(/\bor\b/g, '||')
    .replace(/\bnot\s+/g, '!')
    .replace(/\bstr\(/g, 'String(')
    .replace(/\bint\(/g, 'Math.trunc(')
    .replace(/\bfloat\(/g, 'Number(')
    .replace(/\blen\(([^)]+)\)/g, '($1).length')
    .replace(
      /(^|[^\w.])(robot\.(?:forward|backward|left|right|straight|circle|turn_deg)\s*\(|time\.sleep\s*\(|sleep\s*\()/g,
      (match, prefix, call) => {
        return `${prefix}await ${call}`;
      }
    );
}

function parseForRange(header: string): string | null {
  const m = header.match(
    /^for\s+([A-Za-z_]\w*)\s+in\s+range\s*\((.+)\)\s*:$/
  );
  if (!m) return null;
  const varName = m[1];
  const args = m[2].split(',').map((s) => s.trim());
  if (args.length === 1) {
    return `for (let ${varName} = 0; ${varName} < (${args[0]}); ${varName}++) { await __yield();`;
  }
  if (args.length === 2) {
    return `for (let ${varName} = (${args[0]}); ${varName} < (${args[1]}); ${varName}++) { await __yield();`;
  }
  if (args.length === 3) {
    const step = args[2];
    return `for (let ${varName} = (${args[0]}); (${step}) >= 0 ? ${varName} < (${args[1]}) : ${varName} > (${args[1]}); ${varName} += (${step})) { await __yield();`;
  }
  return null;
}

function parseForIn(header: string): string | null {
  const m = header.match(/^for\s+([A-Za-z_]\w*)\s+in\s+(.+)\s*:$/);
  if (!m) return null;
  const varName = m[1];
  const iterable = transformOutsideStrings(m[2].trim(), replacePythonOperators);
  return `for (const ${varName} of (${iterable})) { await __yield();`;
}

/**
 * Transpiles Python-like Waveshare JetBot scripts (or raw async JS) into executable async JS.
 * Automatically injects cooperative `await __yield();` in loops so infinite loops can always stop cleanly.
 */
export function transpileBotScript(source: string): string {
  const trimmed = source.trim();
  if (!trimmed) {
    throw new Error('Mã điều khiển đang trống. Hãy nhập lệnh hoặc chọn một mẫu có sẵn.');
  }

  // Detect explicit JS block syntax (curly braces used for control flow / functions)
  const hasJsBraces = /(?:^|\s)(?:if|else|while|for|function)\b[^{;\n]*\{/.test(trimmed) ||
    /(?:async\s+function|=>\s*\{)/.test(trimmed);

  if (hasJsBraces) {
    // Strip python-style comment lines if any and inject __yield() into JS while/for loops
    const jsLines = source.split(/\r?\n/).map((line) =>
      transformOutsideStrings(line, (seg) =>
        seg.replace(/(await\s+)?(robot\.(?:forward|backward|left|right|straight|circle|turn_deg)\s*\(|time\.sleep\s*\(|sleep\s*\()/g, (m, aw, call) => {
          return aw ? m : `await ${call}`;
        })
      )
    );
    return jsLines
      .join('\n')
      .replace(/((?:while|for)\s*\([^)]*\)\s*\{)/g, '$1 await __yield();');
  }

  const lines = source.split(/\r?\n/);
  const out: string[] = [];
  const indentStack: number[] = [0];
  const scopeDeclared: Set<string>[] = [new Set([
    'robot', 'lidar', 'line', 'apriltag', 'telemetry', 'time', 'sleep', 'print', 'round', 'abs', 'min', 'max', 'Math',
  ])];

  const closeBlocksTo = (targetIndent: number) => {
    while (indentStack.length > 1 && indentStack[indentStack.length - 1] > targetIndent) {
      indentStack.pop();
      scopeDeclared.pop();
      out.push(' '.repeat(indentStack[indentStack.length - 1]) + '}');
    }
  };

  for (let lineIdx = 0; lineIdx < lines.length; lineIdx++) {
    const rawLine = lines[lineIdx];
    const expanded = rawLine.replace(/\t/g, '    ');
    const cleanComment = transformOutsideStrings(expanded, (s) => s).trim();

    if (!cleanComment || cleanComment.startsWith('//')) {
      if (cleanComment) out.push(expanded.replace(/^\s*#/, (m) => m.slice(0, -1) + '//'));
      continue;
    }

    // Separate trailing comment for cleaner block matching
    let codePart = expanded;
    let commentPart = '';
    const withComments = transformOutsideStrings(expanded, (s) => s);
    const commentMarker = withComments.indexOf('//');
    if (commentMarker !== -1) {
      codePart = withComments.slice(0, commentMarker);
      commentPart = ' ' + withComments.slice(commentMarker).trim();
    } else {
      codePart = withComments;
    }

    const indent = codePart.search(/\S/);
    if (indent === -1) continue;
    const stmt = codePart.trim();

    // Ignore Python import boilerplate & Robot() constructor
    if (
      /^import\s+/.test(stmt) ||
      /^from\s+\S+\s+import\s+/.test(stmt) ||
      /^robot\s*=\s*Robot\s*\(\s*\)$/.test(stmt)
    ) {
      continue;
    }

    closeBlocksTo(indent);
    const pad = ' '.repeat(indent);

    if (stmt === 'pass') {
      continue;
    }
    if (stmt === 'break' || stmt === 'continue') {
      out.push(`${pad}${stmt};${commentPart}`);
      continue;
    }

    // `def name(args):`
    const defMatch = stmt.match(/^def\s+([A-Za-z_]\w*)\s*\(([^)]*)\)\s*:$/);
    if (defMatch) {
      const fnName = defMatch[1];
      const args = defMatch[2].trim();
      scopeDeclared[scopeDeclared.length - 1].add(fnName);
      out.push(`${pad}async function ${fnName}(${args}) {${commentPart}`);
      indentStack.push(indent + 1);
      const fnScope = new Set<string>();
      for (const arg of args.split(',')) {
        const cleanArg = arg.trim().split('=')[0].trim();
        if (cleanArg) fnScope.add(cleanArg);
      }
      scopeDeclared.push(fnScope);
      continue;
    }

    // `if cond:`
    const ifMatch = stmt.match(/^if\s+(.+)\s*:$/);
    if (ifMatch) {
      const cond = transformOutsideStrings(ifMatch[1].trim(), replacePythonOperators);
      out.push(`${pad}if (${cond}) {${commentPart}`);
      indentStack.push(indent + 1);
      scopeDeclared.push(new Set());
      continue;
    }

    // `elif cond:`
    const elifMatch = stmt.match(/^elif\s+(.+)\s*:$/);
    if (elifMatch) {
      const cond = transformOutsideStrings(elifMatch[1].trim(), replacePythonOperators);
      out.push(`${pad}else if (${cond}) {${commentPart}`);
      indentStack.push(indent + 1);
      scopeDeclared.push(new Set());
      continue;
    }

    // `else:`
    if (/^else\s*:$/.test(stmt)) {
      out.push(`${pad}else {${commentPart}`);
      indentStack.push(indent + 1);
      scopeDeclared.push(new Set());
      continue;
    }

    // `while cond:`
    const whileMatch = stmt.match(/^while\s+(.+)\s*:$/);
    if (whileMatch) {
      const cond = transformOutsideStrings(whileMatch[1].trim(), replacePythonOperators);
      out.push(`${pad}while (${cond}) { await __yield();${commentPart}`);
      indentStack.push(indent + 1);
      scopeDeclared.push(new Set());
      continue;
    }

    // `for x in range(...):` or `for x in items:`
    const rangeLoop = parseForRange(stmt);
    if (rangeLoop) {
      const varMatch = stmt.match(/^for\s+([A-Za-z_]\w*)/);
      out.push(`${pad}${rangeLoop}${commentPart}`);
      indentStack.push(indent + 1);
      const loopScope = new Set<string>();
      if (varMatch) loopScope.add(varMatch[1]);
      scopeDeclared.push(loopScope);
      continue;
    }

    const inLoop = parseForIn(stmt);
    if (inLoop) {
      const varMatch = stmt.match(/^for\s+([A-Za-z_]\w*)/);
      out.push(`${pad}${inLoop}${commentPart}`);
      indentStack.push(indent + 1);
      const loopScope = new Set<string>();
      if (varMatch) loopScope.add(varMatch[1]);
      scopeDeclared.push(loopScope);
      continue;
    }

    // Normalize body statement
    let jsStmt = transformOutsideStrings(stmt, replacePythonOperators).trim();

    // Auto-declare first assignment to a bare identifier with `let`
    const assignMatch = jsStmt.match(/^([A-Za-z_]\w*)\s*=(?!=)\s*(.+)$/);
    if (assignMatch) {
      const varName = assignMatch[1];
      const alreadyDeclared = scopeDeclared.some((s) => s.has(varName));
      if (!alreadyDeclared) {
        scopeDeclared[scopeDeclared.length - 1].add(varName);
        jsStmt = `let ${jsStmt}`;
      }
    }

    if (!jsStmt.endsWith(';')) {
      jsStmt += ';';
    }
    out.push(`${pad}${jsStmt}${commentPart}`);
  }

  closeBlocksTo(0);
  return out.join('\n');
}

const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor as new (
  ...args: string[]
) => (...args: unknown[]) => Promise<void>;

class ScriptCancelledError extends Error {
  constructor() {
    super('Script stopped');
    this.name = 'ScriptCancelledError';
  }
}

export class BotScriptRunner {
  private bridge: BotScriptBridge;
  private runToken = 0;
  private status: BotScriptStatus = 'idle';
  private logCounter = 0;
  private activeTimer: ReturnType<typeof setTimeout> | null = null;
  private rejectSleep: ((err: Error) => void) | null = null;

  constructor(bridge: BotScriptBridge) {
    this.bridge = bridge;
  }

  public getStatus(): BotScriptStatus {
    return this.status;
  }

  private emitLog(level: BotLogEntry['level'], message: string) {
    const now = new Date();
    const time = now.toTimeString().slice(0, 8);
    this.bridge.onLog?.({
      id: ++this.logCounter,
      time,
      level,
      message,
    });
  }

  private setStatus(status: BotScriptStatus, errorMessage?: string) {
    this.status = status;
    this.bridge.onStatusChange?.(status, errorMessage);
  }

  public stop() {
    this.runToken++;
    if (this.activeTimer !== null) {
      clearTimeout(this.activeTimer);
      this.activeTimer = null;
    }
    if (this.rejectSleep) {
      this.rejectSleep(new ScriptCancelledError());
      this.rejectSleep = null;
    }
    this.bridge.stop();
    if (this.status === 'running') {
      this.setStatus('stopped');
      this.emitLog('warn', 'Đã dừng chương trình và ngắt động cơ.');
    }
  }

  public async run(code: string): Promise<void> {
    // Cancel any previous run cleanly
    this.stop();

    const myToken = ++this.runToken;
    let compiledBody: string;
    try {
      compiledBody = transpileBotScript(code);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      this.setStatus('error', msg);
      this.emitLog('error', msg);
      return;
    }

    let executable: (...args: unknown[]) => Promise<void>;
    try {
      executable = new AsyncFunction(
        'robot',
        'lidar',
        'line',
        'apriltag',
        'telemetry',
        'time',
        'sleep',
        'print',
        'round',
        'abs',
        'min',
        'max',
        '__yield',
        compiledBody
      );
    } catch (err) {
      const rawMsg = err instanceof Error ? err.message : String(err);
      const msg = `Lỗi cú pháp: ${rawMsg}`;
      this.setStatus('error', msg);
      this.emitLog('error', msg);
      return;
    }

    const ensureActive = () => {
      if (this.runToken !== myToken) {
        throw new ScriptCancelledError();
      }
    };

    const sleepSeconds = (sec: number): Promise<void> => {
      ensureActive();
      const ms = Math.max(0, Math.min(30000, Number(sec) * 1000 || 0));
      return new Promise((resolve, reject) => {
        this.rejectSleep = reject;
        this.activeTimer = setTimeout(() => {
          this.activeTimer = null;
          this.rejectSleep = null;
          if (this.runToken !== myToken) {
            reject(new ScriptCancelledError());
          } else {
            resolve();
          }
        }, ms);
      });
    };

    const yieldLoop = (): Promise<void> => {
      ensureActive();
      return new Promise((resolve, reject) => {
        this.rejectSleep = reject;
        this.activeTimer = setTimeout(() => {
          this.activeTimer = null;
          this.rejectSleep = null;
          if (this.runToken !== myToken) {
            reject(new ScriptCancelledError());
          } else {
            resolve();
          }
        }, 16);
      });
    };

    const clampSpeed = (val: number) => Math.max(-1, Math.min(1, Number(val) || 0));

    const robotApi = {
      set_motors: (left: number, right: number) => {
        ensureActive();
        this.bridge.setWheelPowers(clampSpeed(left), clampSpeed(right));
      },
      forward: async (speed = 0.5, durationSec?: number) => {
        ensureActive();
        const s = clampSpeed(speed);
        this.bridge.setWheelPowers(s, s);
        if (durationSec !== undefined) {
          await sleepSeconds(durationSec);
          this.bridge.stop();
        }
      },
      backward: async (speed = 0.5, durationSec?: number) => {
        ensureActive();
        const s = clampSpeed(speed);
        this.bridge.setWheelPowers(-s, -s);
        if (durationSec !== undefined) {
          await sleepSeconds(durationSec);
          this.bridge.stop();
        }
      },
      left: async (speed = 0.5, durationSec?: number) => {
        ensureActive();
        const s = clampSpeed(speed);
        this.bridge.setWheelPowers(-s, s);
        if (durationSec !== undefined) {
          await sleepSeconds(durationSec);
          this.bridge.stop();
        }
      },
      right: async (speed = 0.5, durationSec?: number) => {
        ensureActive();
        const s = clampSpeed(speed);
        this.bridge.setWheelPowers(s, -s);
        if (durationSec !== undefined) {
          await sleepSeconds(durationSec);
          this.bridge.stop();
        }
      },
      straight: async (speed = 0.6, durationSec?: number) => {
        ensureActive();
        const s = clampSpeed(speed);
        this.bridge.setWheelPowers(s, s);
        if (durationSec !== undefined) {
          await sleepSeconds(durationSec);
          this.bridge.stop();
        }
      },
      circle: async (radiusMeters = 1.0, speed = 0.68, durationSec?: number) => {
        ensureActive();
        const { leftPower, rightPower } = computeCircleWheelPowers(
          Number(radiusMeters) || 1.0,
          clampSpeed(speed)
        );
        this.bridge.setWheelPowers(leftPower, rightPower);
        if (durationSec !== undefined) {
          await sleepSeconds(durationSec);
          this.bridge.stop();
        }
      },
      turn_deg: async (angleDeg = 90, speed = 0.45) => {
        ensureActive();
        const targetDelta = Number(angleDeg) || 0;
        if (Math.abs(targetDelta) < 0.5) return;
        const maxPower = Math.max(0.22, Math.min(0.95, Math.abs(Number(speed) || 0.45)));
        let prevHeading = this.bridge.getTelemetry().headingDeg;
        let turnedDeg = 0;
        const maxWaitMs = Math.max(450, Math.abs(targetDelta) * 28 + 600);
        const startMs = Date.now();

        while (Date.now() - startMs < maxWaitMs) {
          ensureActive();
          const currentHeading = this.bridge.getTelemetry().headingDeg;
          let delta = currentHeading - prevHeading;
          while (delta > 180) delta -= 360;
          while (delta < -180) delta += 360;
          turnedDeg += delta;
          prevHeading = currentHeading;

          const remaining = targetDelta - turnedDeg;
          if (Math.abs(remaining) <= 1.8) break;

          const dir = remaining > 0 ? 1 : -1;
          const ramp = Math.min(1, Math.max(0.35, Math.abs(remaining) / 24));
          const pwr = maxPower * ramp;
          this.bridge.setWheelPowers(-dir * pwr, dir * pwr);
          await yieldLoop();
        }
        this.bridge.stop();
      },
      stop: () => {
        ensureActive();
        this.bridge.stop();
      },
      headlights: (enabled: boolean, highBeam = false) => {
        ensureActive();
        this.bridge.setHeadlights(Boolean(enabled), Boolean(highBeam));
      },
      underglow: (hex: string) => {
        ensureActive();
        if (typeof hex === 'string' && hex.trim()) {
          this.bridge.setUnderglowColor(hex.trim());
        }
      },
    };

    const lidarApi = {
      front: () => this.bridge.getLidarSectors().front,
      left: () => this.bridge.getLidarSectors().left,
      right: () => this.bridge.getLidarSectors().right,
      back: () => this.bridge.getLidarSectors().back,
      min: () => this.bridge.getLidarSectors().min,
      scan: () => this.bridge.getScanPoints(),
    };

    const defaultReading: TrackSensorReading = {
      sensors: [0, 0, 1, 0, 0],
      lineError: 0,
      lateralOffsetMeters: 0,
      headingErrorRad: 0,
      distanceToLine: 0,
      onTrack: true,
    };

    const lineApi = {
      error: () => (this.bridge.getLineSensor ? this.bridge.getLineSensor().lineError : defaultReading.lineError),
      offset: () => (this.bridge.getLineSensor ? this.bridge.getLineSensor().lateralOffsetMeters : defaultReading.lateralOffsetMeters),
      sensors: () => (this.bridge.getLineSensor ? this.bridge.getLineSensor().sensors : defaultReading.sensors),
      on_track: () => (this.bridge.getLineSensor ? this.bridge.getLineSensor().onTrack : defaultReading.onTrack),
    };

    const emptyTag: TagState = { seen: false, tagId: -1, centerX: 0, xM: 0, yM: 0, zM: 0 };
    const apriltagApi = {
      seen: () => (this.bridge.getAprilTagState ? this.bridge.getAprilTagState().seen : emptyTag.seen),
      id: () => (this.bridge.getAprilTagState ? this.bridge.getAprilTagState().tagId : emptyTag.tagId),
      x: () => (this.bridge.getAprilTagState ? this.bridge.getAprilTagState().xM : emptyTag.xM),
      z: () => (this.bridge.getAprilTagState ? this.bridge.getAprilTagState().zM : emptyTag.zM),
      center_x: () => (this.bridge.getAprilTagState ? this.bridge.getAprilTagState().centerX : emptyTag.centerX),
    };

    const telemetryApi = {
      x: () => this.bridge.getTelemetry().x,
      z: () => this.bridge.getTelemetry().z,
      heading: () => this.bridge.getTelemetry().headingDeg,
      speed: () => this.bridge.getTelemetry().linearVelocity,
    };

    const timeApi = {
      sleep: sleepSeconds,
    };

    const printFn = (...args: unknown[]) => {
      ensureActive();
      const formatted = args
        .map((a) => (typeof a === 'object' && a !== null ? JSON.stringify(a) : String(a)))
        .join(' ');
      this.emitLog('info', formatted);
    };

    const roundFn = (n: number, digits = 0) => {
      const factor = Math.pow(10, digits);
      return Math.round(n * factor) / factor;
    };

    this.setStatus('running');
    this.emitLog('info', 'Đang chạy code điều khiển JetBot...');

    try {
      await executable(
        robotApi,
        lidarApi,
        lineApi,
        apriltagApi,
        telemetryApi,
        timeApi,
        sleepSeconds,
        printFn,
        roundFn,
        Math.abs,
        Math.min,
        Math.max,
        yieldLoop
      );
      if (this.runToken === myToken) {
        this.bridge.stop();
        this.setStatus('idle');
        this.emitLog('info', 'Chương trình đã thực thi xong.');
      }
    } catch (err) {
      if (err instanceof ScriptCancelledError || this.runToken !== myToken) {
        return;
      }
      this.bridge.stop();
      const msg = err instanceof Error ? err.message : String(err);
      this.setStatus('error', `Lỗi thực thi: ${msg}`);
      this.emitLog('error', `Lỗi thực thi: ${msg}`);
    }
  }
}
