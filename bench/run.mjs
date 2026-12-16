#!/usr/bin/env node
// Runs the same "first packing list" test with four runners on one iOS
// simulator, in two modes, and writes bench/results/results.json.
//
//   node bench/run.mjs --udid <sim> --app <path/to/BagginsPreview.app> [--runs 10] [--warmup 1] [--modes cold,warm] [--video]
//     [--flows first-packing-list,four-packing-lists] [--out results.json]
//
// Every run: reset (cold mode only: stop every daemon and runner), setup
// (terminate + uninstall + install the app), the runner's command (timed and
// split into phases from the tool's own timestamps), teardown.
// Cold: each runner starts its driver/daemon from nothing every run.
// Warm: each runner keeps whatever it can keep alive between runs.
// Rounds rotate the runner order; a round waits while the host is busy.
import { spawn, execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { parseArgs } from "node:util";

const { values: opts } = parseArgs({
  options: {
    udid: { type: "string" },
    app: { type: "string" },
    runs: { type: "string", default: "10" },
    warmup: { type: "string", default: "1" },
    modes: { type: "string", default: "cold,warm" },
    video: { type: "boolean", default: false },
    only: { type: "string" },
    maxLoad: { type: "string", default: "8" },
    flows: { type: "string", default: "first-packing-list" },
    out: { type: "string", default: "results.json" },
  },
});
if (!opts.udid || !opts.app) throw new Error("--udid and --app are required");

const UDID = opts.udid;
const BUNDLE_ID = "lol.cloin.expodemo.preview";
const benchDir = path.dirname(new URL(import.meta.url).pathname);
const flowsDir = path.join(benchDir, "flows");
const e2eDir = path.join(benchDir, "e2e");
const outDir = path.join(benchDir, "results");
// Logs of a run written to another --out file go in their own folder.
const logDir = path.join(
  outDir,
  "logs",
  opts.out === "results.json" ? "" : path.basename(opts.out, ".json"),
);
const videoDir = path.join(outDir, "videos");
const workDir = path.join(benchDir, ".build", "runs");
const stateAd = path.join(benchDir, ".state", "agent-device");
const stateE2e = path.join(benchDir, ".state", "e2e");
for (const d of [logDir, videoDir, workDir, stateAd, stateE2e])
  fs.mkdirSync(d, { recursive: true });

const maestroBin = path.join(os.homedir(), ".maestro/bin/maestro");
const e2eBin = path.join(e2eDir, "node_modules/.bin/e2e");
const e2eAgentDeviceBin = path.join(e2eDir, "node_modules/.bin/agent-device");
// Each tool gets its own agent-device state folder (its own daemon), and e2e's
// agent-device 0.21.45 gets its own runner app, so neither tool reuses or
// replaces the other's daemon or runner.
const E2E_RUNNER_BUNDLE = "dev.bench.e2e.agentdevice.runner";
const RUNNER_APPS = [
  "dev.mobile.maestro-driver-iosUITests.xctrunner",
  "com.callstack.agentdevice.runner.uitests.xctrunner",
  `${E2E_RUNNER_BUNDLE}.uitests.xctrunner`,
];
const baseEnv = {
  ...process.env,
  MAESTRO_CLI_NO_ANALYTICS: "1",
  MAESTRO_CLI_ANALYSIS_NOTIFICATION_DISABLED: "true",
  E2E_TELEMETRY_DISABLED: "1",
  DO_NOT_TRACK: "1",
  NO_COLOR: "1",
  SIM_UDID: UDID,
};
const adEnv = { ...baseEnv, AGENT_DEVICE_STATE_DIR: stateAd };
const e2eEnv = {
  ...baseEnv,
  AGENT_DEVICE_STATE_DIR: stateE2e,
  AGENT_DEVICE_IOS_BUNDLE_ID: E2E_RUNNER_BUNDLE,
};

const ms = (iso) => Date.parse(iso);
const localClock = (t0, hhmmss) => {
  const d = new Date(t0);
  const [h, m, s] = hhmmss.split(":");
  d.setHours(+h, +m, 0, 0);
  return d.getTime() + Math.round(parseFloat(s) * 1000);
};

function sh(cmd, env = baseEnv, cwd = benchDir) {
  try {
    return execFileSync(cmd[0], cmd.slice(1), {
      env,
      cwd,
      stdio: ["ignore", "pipe", "pipe"],
    }).toString();
  } catch (e) {
    return String(e.stdout ?? "") + String(e.stderr ?? "");
  }
}

function readNdjson(file) {
  return fs
    .readFileSync(file, "utf8")
    .split("\n")
    .filter(Boolean)
    .map((l) => JSON.parse(l));
}

function findFiles(dir, pred, acc = []) {
  if (!fs.existsSync(dir)) return acc;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) findFiles(p, pred, acc);
    else if (pred(e.name)) acc.push(p);
  }
  return acc;
}

// The earliest XCTest runner "listener ready" line written after t0 under an
// agent-device state folder: the moment its runner could take commands.
function runnerReadyAfter(stateDir, t0) {
  let best = null;
  for (const f of findFiles(
    path.join(stateDir, "sessions"),
    (n) => n === "runner.log",
  )) {
    for (const line of fs.readFileSync(f, "utf8").split("\n")) {
      if (!line.includes("AGENT_DEVICE_RUNNER_LISTENER_READY")) continue;
      const m = line.match(
        /^(\d{4}-\d\d-\d\d) (\d\d:\d\d:\d\d\.\d+)([+-]\d\d)(\d\d)/,
      );
      if (!m) continue;
      const t = Date.parse(`${m[1]}T${m[2].slice(0, 12)}${m[3]}:${m[4]}`);
      if (t >= t0 && (best === null || t < best)) best = t;
    }
  }
  return best;
}

function daemonReadyAfter(stateDir, t0) {
  const f = path.join(stateDir, "daemon.json");
  if (!fs.existsSync(f)) return null;
  const t = fs.statSync(f).mtimeMs;
  return t >= t0 ? t : null;
}

// Phase boundaries, all epoch ms:
//   t0 spawn, s1 driver start begins, s2 driver ready, launch first step,
//   first end of the "No trips yet" check, last end of the last check, t5 exit.
// a = (s1 - t0) + (launch - s2 if positive), b = s2 - s1,
// c = first - max(s2, launch), d = last - first, e = t5 - last.
function phases(p) {
  const s2 = Math.min(p.s2, p.first);
  const s1 = Math.min(p.s1, s2);
  const cStart = Math.max(s2, p.launch);
  const r = {
    a: s1 - p.t0 + Math.max(0, p.launch - s2),
    b: s2 - s1,
    c: p.first - cStart,
    d: p.last - p.first,
    e: p.t5 - p.last,
  };
  return Object.fromEntries(
    Object.entries(r).map(([k, v]) => [k, +(v / 1000).toFixed(3)]),
  );
}

const RUNNERS = {
  maestro: {
    label: "Classic Maestro",
    cmd: ({ dir, mode, flow }) => [
      maestroBin,
      "--device",
      UDID,
      "test",
      ...(mode === "warm" ? ["--no-reinstall-driver"] : []),
      "--debug-output",
      dir,
      "--flatten-debug-output",
      path.join(flowsDir, `${flow}.yaml`),
    ],
    env: baseEnv,
    cwd: flowsDir,
    timeline: ({ dir, t0, t5 }) => {
      const log = findFiles(dir, (n) => n === "maestro.log")
        .map((f) => fs.readFileSync(f, "utf8"))
        .join("\n");
      const install = log.match(
        /^(\d\d:\d\d:\d\d\.\d+) .*\[Start\] Install XCUITest runner/m,
      );
      const cmdsFile = findFiles(dir, (n) => /^commands.*\.json$/.test(n))[0];
      const cmds = JSON.parse(fs.readFileSync(cmdsFile, "utf8")).map((c) => ({
        kind: Object.keys(c.command)[0],
        start: c.metadata.timestamp,
        end: c.metadata.timestamp + c.metadata.duration,
      }));
      const launchIdx = cmds.findIndex((c) => c.kind === "launchAppCommand");
      const checks = cmds.filter((c) => c.kind === "assertConditionCommand");
      return {
        t0,
        s1: install ? localClock(t0, install[1]) : cmds[0].start,
        s2: cmds[0].start,
        launch: cmds[launchIdx].start,
        first: checks[0].end,
        last: checks[checks.length - 1].end,
        t5,
        notes: { driver: install ? "maestro.log" : "not found" },
      };
    },
  },
  "agent-device-maestro": {
    label: "agent-device --maestro",
    cmd: ({ dir, flow }) => [
      "agent-device",
      "test",
      `${flow}.yaml`,
      "--maestro",
      "--verbose",
      "--platform",
      "ios",
      "--udid",
      UDID,
      "--session",
      "bench-adm",
      "--artifacts-dir",
      dir,
    ],
    env: adEnv,
    cwd: flowsDir,
    timeline: (ctx) => agentDeviceTimeline(ctx, stateAd),
  },
  "agent-device-replay": {
    label: "agent-device .ad",
    cmd: ({ dir, flow }) => [
      "agent-device",
      "test",
      `${flow}.ad`,
      "--verbose",
      "--platform",
      "ios",
      "--udid",
      UDID,
      "--session",
      "bench-ad",
      "--artifacts-dir",
      dir,
    ],
    env: adEnv,
    cwd: flowsDir,
    timeline: (ctx) => agentDeviceTimeline(ctx, stateAd),
  },
  e2e: {
    label: "e2e (scripted)",
    cmd: ({ flow }) => [e2eBin, "run", `tests/${flow}.e2e.ts`],
    env: e2eEnv,
    cwd: e2eDir,
    timeline: ({ t0, t5, out }) => {
      const report = JSON.parse(
        fs.readFileSync(path.join(e2eDir, ".e2e/report.json"), "utf8"),
      ).run;
      const ran = report.results.find((r) => r.status !== "skipped");
      const steps = ran.attempts[0].steps.map((s) => ({
        kind: s.kind,
        start: ms(s.startedAt),
        end: ms(s.startedAt) + s.durationMs,
      }));
      const prepared = Number(
        out.match(/engine for target "ios" prepared ([\d.]+)s/)?.[1] ?? 0,
      );
      const prep = out.match(
        /boot ([\d.]+)s, iOS runner ([\d.]+)s, open \S+ ([\d.]+)s/,
      );
      const runStart = ms(report.startedAt);
      const checks = steps.filter((s) => s.kind === "assertion");
      return {
        t0,
        s1: runStart - prepared * 1000,
        s2: runStart,
        launch: steps[0].start,
        first: checks[0].end,
        last: checks[checks.length - 1].end,
        t5,
        notes: prep
          ? { boot: +prep[1], iosRunner: +prep[2], prepareOpenApp: +prep[3] }
          : {},
      };
    },
  },
};

function agentDeviceTimeline({ dir, t0, t5 }, stateDir) {
  const file = findFiles(dir, (n) => n === "replay-timing.ndjson")[0];
  const ev = readNdjson(file).map((e) => ({ ...e, t: ms(e.ts) }));
  const attempt = ev.find((e) => e.type === "replay_test_attempt_start").t;
  const stops = ev.filter((e) => e.type === "replay_action_stop");
  const starts = ev.filter((e) => e.type === "replay_action_start");
  const isCheck = (e) => e.command === "wait" || e.command === "assertVisible";
  const launch = starts.find(
    (e) => e.command === "open" || e.command === "launchApp",
  ).t;
  const checks = stops.filter(isCheck);
  const daemon = daemonReadyAfter(stateDir, t0);
  const runner = runnerReadyAfter(stateDir, t0);
  return {
    t0,
    // The XCTest runner starts in the background at the first command; the
    // first-screen check does not need it, the first tap waits for it. Its
    // wait stays inside the steps (d); runnerReadyAfterLaunch shows when it
    // became ready.
    s1: daemon ?? attempt,
    s2: attempt,
    launch,
    first: checks[0].t,
    last: checks[checks.length - 1].t,
    t5,
    notes: {
      daemonStarted: daemon !== null,
      runnerStarted: runner !== null,
      runnerReadyAfterLaunch:
        runner !== null ? +((runner - launch) / 1000).toFixed(3) : null,
    },
  };
}

function setup() {
  sh(["xcrun", "simctl", "terminate", UDID, BUNDLE_ID]);
  sh(["xcrun", "simctl", "uninstall", UDID, BUNDLE_ID]);
  execFileSync("xcrun", ["simctl", "install", UDID, opts.app]);
}

function liveDaemons() {
  const ps = sh(["ps", "-axo", "pid=,command="]);
  const daemons = ps
    .split("\n")
    .filter((l) => l.includes("internal/daemon.js"))
    .map((l) => {
      const pid = l.trim().split(/\s+/)[0];
      const env = sh(["ps", "eww", "-o", "command=", "-p", pid]);
      return {
        pid,
        stateDir:
          env.match(/AGENT_DEVICE_STATE_DIR=(\S+)/)?.[1] ?? "~/.agent-device",
      };
    })
    .filter(
      (d) =>
        d.stateDir.startsWith(path.join(benchDir, ".state")) ||
        d.stateDir.includes("agent-device-replay-daemon"),
    );
  const runners = ps
    .split("\n")
    .filter((l) => l.includes("xcodebuild") && l.includes(UDID))
    .map((l) => l.trim().split(/\s+/)[0]);
  return { daemons, runners };
}

// Cold mode: nothing of any tool survives into the next run.
function coldReset() {
  sh(["agent-device", "daemon", "stop"], adEnv);
  sh([e2eAgentDeviceBin, "daemon", "stop"], e2eEnv);
  for (const app of RUNNER_APPS)
    sh(["xcrun", "simctl", "terminate", UDID, app]);
  for (const pid of liveDaemons().runners) sh(["kill", pid]);
  const left = liveDaemons();
  for (const d of left.daemons) sh(["kill", d.pid]);
  return left;
}

function spawnTimed(cmd, env, cwd) {
  return new Promise((resolve) => {
    const t0 = Date.now();
    const child = spawn(cmd[0], cmd.slice(1), { env, cwd });
    let out = "";
    child.stdout.on("data", (d) => (out += d));
    child.stderr.on("data", (d) => (out += d));
    child.on("close", (code) => resolve({ code, out, t0, t5: Date.now() }));
  });
}

async function startVideo(file) {
  const child = spawn(
    "xcrun",
    ["simctl", "io", UDID, "recordVideo", "--codec", "h264", "--force", file],
    {
      stdio: ["ignore", "pipe", "pipe"],
    },
  );
  await new Promise((resolve) => {
    const onData = (d) => String(d).includes("Recording started") && resolve();
    child.stderr.on("data", onData);
    child.stdout.on("data", onData);
    setTimeout(resolve, 5000);
  });
  return child;
}

async function stopVideo(child) {
  child.kill("SIGINT");
  await new Promise((resolve) => child.on("close", resolve));
}

async function waitForQuiet() {
  const start = Date.now();
  while (os.loadavg()[0] > Number(opts.maxLoad) && Date.now() - start < 180_000)
    await new Promise((r) => setTimeout(r, 5000));
  return +((Date.now() - start) / 1000).toFixed(1);
}

async function once(name, { flow, mode, round, warmup, video }) {
  const r = RUNNERS[name];
  const flowTag = flow === "first-packing-list" ? "" : `${flow}-`;
  const tag = `${mode}-${flowTag}${name}-${video ? "video" : warmup ? `warmup${round}` : `run${round}`}`;
  const dir = path.join(workDir, tag);
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(dir, { recursive: true });

  let t = Date.now();
  const leftBefore = mode === "cold" ? coldReset() : null;
  const resetSeconds = (Date.now() - t) / 1000;
  const live = liveDaemons();
  t = Date.now();
  setup();
  const setupSeconds = (Date.now() - t) / 1000;

  const recorder = video
    ? await startVideo(path.join(videoDir, `${name}.mp4`))
    : null;
  const load = os.loadavg()[0];
  const { code, out, t0, t5 } = await spawnTimed(
    r.cmd({ dir, mode, flow }),
    r.env,
    r.cwd,
  );
  if (recorder) await stopVideo(recorder);

  t = Date.now();
  sh(["xcrun", "simctl", "terminate", UDID, BUNDLE_ID]);
  const teardownSeconds = (Date.now() - t) / 1000;
  fs.writeFileSync(path.join(logDir, `${tag}.log`), out);

  let timeline = null;
  let phaseSeconds = null;
  let timelineError = null;
  if (code === 0) {
    try {
      timeline = r.timeline({ dir, t0, t5, out });
      phaseSeconds = phases(timeline);
    } catch (e) {
      timelineError = String(e.message ?? e);
    }
  }
  const result = {
    mode,
    flow,
    runner: name,
    round,
    warmup,
    video,
    pass: code === 0,
    exitCode: code,
    resetSeconds: +resetSeconds.toFixed(2),
    setupSeconds: +setupSeconds.toFixed(2),
    testSeconds: +((t5 - t0) / 1000).toFixed(2),
    phases: phaseSeconds,
    timelineNotes: timeline?.notes ?? null,
    timelineError,
    teardownSeconds: +teardownSeconds.toFixed(2),
    loadAvg1m: +load.toFixed(2),
    loadAvg1mEnd: +os.loadavg()[0].toFixed(2),
    // Daemons of the bench's own state folders alive when the run started:
    // none in cold mode, the runner's own one in warm mode.
    daemonsAtStart: live.daemons.map((d) =>
      path.relative(benchDir, d.stateDir),
    ),
    runnersAtStart: live.runners.length,
    leftoverKilled: leftBefore
      ? leftBefore.daemons.length + leftBefore.runners.length
      : 0,
    failure:
      code === 0
        ? null
        : out
            .split("\n")
            .filter((l) => /FAILED|Error|not found|Divergence|✗|×/.test(l))
            .slice(0, 3)
            .join(" | "),
    startedAt: new Date(t0).toISOString(),
  };
  console.log(JSON.stringify(result));
  return result;
}

const names = opts.only ? opts.only.split(",") : Object.keys(RUNNERS);
const flows = opts.flows.split(",");
// One entry per runner and flow; every round runs them all, rotated.
const jobs = flows.flatMap((flow) => names.map((name) => ({ name, flow })));
const results = [];
const total = Number(opts.warmup) + Number(opts.runs);
for (const mode of opts.modes.split(",")) {
  if (mode === "warm") coldReset();
  for (let round = 0; round < total; round++) {
    const waited = await waitForQuiet();
    const order = jobs.map((_, i) => jobs[(i + round) % jobs.length]);
    for (const { name, flow } of order) {
      const res = await once(name, {
        flow,
        mode,
        round,
        warmup: round < Number(opts.warmup),
        video: false,
      });
      res.waitedForQuietSeconds = waited;
      results.push(res);
    }
  }
  if (opts.video && mode === "warm")
    for (const name of names)
      results.push(
        await once(name, {
          flow: flows[0],
          mode,
          round: total,
          warmup: false,
          video: true,
        }),
      );
}
coldReset();

// Steps timed in phase d: the flow's commands after its first check.
function stepsInFlow(flow) {
  const cmds = fs
    .readFileSync(path.join(flowsDir, `${flow}.yaml`), "utf8")
    .split("---")[1]
    .split("\n")
    .filter((l) => l.startsWith("- "));
  return (
    cmds.length - cmds.findIndex((l) => l.startsWith("- assertVisible")) - 1
  );
}

const pkgVersion = (name) =>
  JSON.parse(
    fs.readFileSync(
      path.join(e2eDir, "node_modules", name, "package.json"),
      "utf8",
    ),
  ).version;
const versions = {
  maestro: sh([maestroBin, "--version"]).trim().split("\n").pop(),
  agentDevice: sh(["agent-device", "--version"], adEnv).trim(),
  agentDevicePlugins: sh(["agent-device", "plugins", "list"], adEnv)
    .trim()
    .split("\n")
    .filter((l) => l.startsWith("@")),
  e2e: sh([e2eBin, "--version"]).trim(),
  e2ePackages: ["@e2e-dev/core", "@e2e-dev/mobile", "agent-device"].map(
    (n) => `${n}@${pkgVersion(n)}`,
  ),
  xcode: sh(["xcodebuild", "-version"]).trim().split("\n").join(" "),
  macOS: sh(["sw_vers", "-productVersion"]).trim(),
  host: os.hostname(),
  cpu: os.cpus()[0].model,
  cpus: os.cpus().length,
};
const device = JSON.parse(sh(["xcrun", "simctl", "list", "devices", "-j"]));
const sim = Object.entries(device.devices)
  .flatMap(([rt, ds]) => ds.map((d) => ({ ...d, runtime: rt })))
  .find((d) => d.udid === UDID);

fs.writeFileSync(
  path.join(outDir, opts.out),
  JSON.stringify(
    {
      generatedAt: new Date().toISOString(),
      runners: Object.fromEntries(names.map((n) => [n, RUNNERS[n].label])),
      modes: opts.modes.split(","),
      flows: Object.fromEntries(flows.map((f) => [f, stepsInFlow(f)])),
      maxLoad: Number(opts.maxLoad),
      versions,
      simulator: sim,
      results,
    },
    null,
    2,
  ),
);
