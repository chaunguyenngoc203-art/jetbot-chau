import test from 'node:test';
import assert from 'node:assert/strict';
import {
  transpileBotScript,
  BotScriptRunner,
  BOT_SCRIPT_PRESETS,
  BotLogEntry,
  BotScriptStatus,
} from './botScriptEngine';

test('transpileBotScript converts Python control flow, comments, and robot calls', () => {
  const py = `
# Simple obstacle check
import time
speed = 0.6
if lidar.front() < 0.5 and not False:
    robot.left(speed, 0.2)
elif lidar.left() > 1.0:
    robot.right(0.4)
else:
    robot.forward(speed)
time.sleep(0.1)
`;
  const js = transpileBotScript(py);
  assert.ok(js.includes('// Simple obstacle check'));
  assert.ok(!js.includes('import time'));
  assert.ok(js.includes('let speed = 0.6;'));
  assert.ok(js.includes('if (lidar.front() < 0.5 && !false) {'));
  assert.ok(js.includes('await robot.left(speed, 0.2);'));
  assert.ok(js.includes('else if (lidar.left() > 1.0) {'));
  assert.ok(js.includes('await time.sleep(0.1);'));
});

test('transpileBotScript handles for-range loops and injects yield', () => {
  const py = `
for i in range(4):
    print(i)
`;
  const js = transpileBotScript(py);
  assert.ok(js.includes('for (let i = 0; i < (4); i++) { await __yield();'));
  assert.ok(js.includes('print(i);'));
});

test('transpileBotScript rejects empty script', () => {
  assert.throws(() => transpileBotScript('   \n  '));
});

test('BotScriptRunner executes presets and updates motors & logs', async () => {
  const commands: Array<[number, number]> = [];
  const logs: BotLogEntry[] = [];
  const statuses: BotScriptStatus[] = [];

  const runner = new BotScriptRunner({
    setWheelPowers: (l, r) => commands.push([l, r]),
    stop: () => commands.push([0, 0]),
    setHeadlights: () => {},
    setUnderglowColor: () => {},
    getLidarSectors: () => ({ front: 2.0, left: 1.5, right: 1.5, back: 3.0, min: 1.5 }),
    getScanPoints: () => [],
    getTelemetry: () => ({ x: 0.2, z: -0.4, headingDeg: 15, linearVelocity: 0.5, angularVelocity: 0 }),
    onLog: (entry) => logs.push(entry),
    onStatusChange: (s) => statuses.push(s),
  });

  await runner.run(`
import time
robot.forward(0.7, 0.03)
robot.set_motors(0.5, -0.5)
print("Done step", round(lidar.front(), 1))
robot.stop()
`);

  assert.equal(statuses[0], 'running');
  assert.equal(statuses[statuses.length - 1], 'idle');
  assert.ok(commands.some(([l, r]) => l === 0.7 && r === 0.7));
  assert.ok(commands.some(([l, r]) => l === 0.5 && r === -0.5));
  assert.equal(commands[commands.length - 1][0], 0);
  assert.equal(commands[commands.length - 1][1], 0);
  assert.ok(logs.some((entry) => entry.message.includes('Done step 2')));
});

test('BotScriptRunner cleanly stops infinite while True loops', async () => {
  let stoppedCalled = 0;
  const statuses: BotScriptStatus[] = [];

  const runner = new BotScriptRunner({
    setWheelPowers: () => {},
    stop: () => {
      stoppedCalled++;
    },
    setHeadlights: () => {},
    setUnderglowColor: () => {},
    getLidarSectors: () => ({ front: 2.0, left: 2.0, right: 2.0, back: 2.0, min: 2.0 }),
    getScanPoints: () => [],
    getTelemetry: () => ({ x: 0, z: 0, headingDeg: 0, linearVelocity: 0, angularVelocity: 0 }),
    onStatusChange: (s) => statuses.push(s),
  });

  const runPromise = runner.run(`
while True:
    robot.forward(0.5)
    time.sleep(0.05)
`);

  await new Promise((r) => setTimeout(r, 45));
  runner.stop();
  await runPromise;

  assert.ok(stoppedCalled >= 1);
  assert.equal(runner.getStatus(), 'stopped');
  assert.ok(statuses.includes('stopped'));
});

test('BotScriptRunner reports syntax errors without throwing unhandled exceptions', async () => {
  let errorMsg: string | undefined;
  const runner = new BotScriptRunner({
    setWheelPowers: () => {},
    stop: () => {},
    setHeadlights: () => {},
    setUnderglowColor: () => {},
    getLidarSectors: () => ({ front: 1, left: 1, right: 1, back: 1, min: 1 }),
    getScanPoints: () => [],
    getTelemetry: () => ({ x: 0, z: 0, headingDeg: 0, linearVelocity: 0, angularVelocity: 0 }),
    onStatusChange: (_s, err) => {
      if (err) errorMsg = err;
    },
  });

  await runner.run('if lidar.front( < 1.0:');
  assert.equal(runner.getStatus(), 'error');
  assert.ok(errorMsg && errorMsg.includes('Lỗi cú pháp'));
});

test('All BOT_SCRIPT_PRESETS transpile cleanly into valid async functions', () => {
  for (const preset of BOT_SCRIPT_PRESETS) {
    const js = transpileBotScript(preset.code);
    assert.ok(js.length > 0, `Preset ${preset.id} produced empty output`);
  }
  assert.ok(BOT_SCRIPT_PRESETS.some((p) => p.id === 'straight'));
  assert.ok(BOT_SCRIPT_PRESETS.some((p) => p.id === 'circle'));
  assert.ok(BOT_SCRIPT_PRESETS.some((p) => p.id === 'square'));
  assert.ok(BOT_SCRIPT_PRESETS.some((p) => p.id === 'line_follow'));
});

test('BotScriptRunner executes straight, circle, turn_deg and line API accurately', async () => {
  const commands: Array<[number, number]> = [];
  let headingDeg = 0;

  const runner = new BotScriptRunner({
    setWheelPowers: (l, r) => {
      commands.push([l, r]);
      if (Math.abs(r - l) > 0.1) {
        headingDeg += (r - l) * 28;
      }
    },
    stop: () => commands.push([0, 0]),
    setHeadlights: () => {},
    setUnderglowColor: () => {},
    getLidarSectors: () => ({ front: 3.0, left: 3.0, right: 3.0, back: 3.0, min: 3.0 }),
    getScanPoints: () => [],
    getTelemetry: () => ({ x: 0, z: 0, headingDeg, linearVelocity: 0, angularVelocity: 0 }),
    getLineSensor: () => ({
      sensors: [0, 0.2, 0.9, 0.4, 0],
      lineError: 0.18,
      lateralOffsetMeters: 0.02,
      headingErrorRad: 0,
      distanceToLine: 0.02,
      onTrack: true,
    }),
  });

  await runner.run(`
robot.straight(0.7, 0.03)
robot.circle(1.0, 0.7, 0.03)
robot.turn_deg(90, 0.5)
err = line.error()
print("Line err:", err)
`);

  assert.equal(runner.getStatus(), 'idle');
  assert.ok(commands.some(([l, r]) => l === 0.7 && r === 0.7));
  assert.ok(commands.some(([l, r]) => r > l && l > 0.4));
  assert.ok(Math.abs(headingDeg - 90) < 18);
});

