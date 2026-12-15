#!/usr/bin/env node
// Runs the same "first packing list" test with three runners on one iOS
// simulator and writes bench/results/results.json.
//
//   node bench/run.mjs --udid <sim> --app <path/to/BagginsPreview.app> [--runs 10] [--warmup 1] [--video]
//
// Each run: setup (terminate + uninstall + install, so the app starts fresh),
// test (the runner's CLI process, wall time), teardown (close what the runner
// left open, terminate the app). Rounds rotate the runner order so slow
// periods on the host spread across all three.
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
    video: { type: "boolean", default: false },
    only: { type: "string" },
  },
});
if (!opts.udid || !opts.app) throw new Error("--udid and --app are required");

const BUNDLE_ID = "lol.cloin.expodemo.preview";
const benchDir = path.dirname(new URL(import.meta.url).pathname);
const flowsDir = path.join(benchDir, "flows");
const outDir = path.join(benchDir, "results");
const logDir = path.join(outDir, "logs");
const videoDir = path.join(outDir, "videos");
fs.mkdirSync(logDir, { recursive: true });
fs.mkdirSync(videoDir, { recursive: true });

const maestroBin = path.join(os.homedir(), ".maestro/bin/maestro");
const env = {
  ...process.env,
  MAESTRO_CLI_NO_ANALYTICS: "1",
  MAESTRO_CLI_ANALYSIS_NOTIFICATION_DISABLED: "true",
  E2E_TELEMETRY_DISABLED: "1",
  DO_NOT_TRACK: "1",
  NO_COLOR: "1",
  SIM_UDID: opts.udid,
};

const RUNNERS = {
  maestro: {
    label: "Classic Maestro",
    cmd: [maestroBin, "--device", opts.udid, "test", "first-packing-list.yaml"],
    internalSeconds: () => null,
  },
  "agent-device-maestro": {
    label: "agent-device --maestro",
    cmd: [
      "agent-device",
      "replay",
      "first-packing-list.yaml",
      "--maestro",
      "--platform",
      "ios",
      "--udid",
      opts.udid,
      "--session",
      "bench-adm",
    ],
    internalSeconds: (log) => matchSeconds(log),
    // A Maestro flow has no close step, so replay leaves its session (and the
    // replay daemon it started) alive; close it here.
    teardown: (log) => {
      const stateDir = log.match(/--state-dir (\S+) --session/)?.[1];
      if (stateDir)
        run([
          "agent-device",
          "close",
          "--session",
          "bench-adm",
          "--state-dir",
          stateDir,
        ]);
    },
  },
  "agent-device-replay": {
    label: "agent-device replay (.ad)",
    cmd: [
      "agent-device",
      "replay",
      "first-packing-list.ad",
      "--platform",
      "ios",
      "--udid",
      opts.udid,
      "--session",
      "bench-ad",
    ],
    internalSeconds: (log) => matchSeconds(log),
  },
  e2e: {
    label: "e2e (scripted)",
    cwd: path.join(benchDir, "e2e"),
    cmd: [path.join(benchDir, "e2e/node_modules/.bin/e2e"), "run"],
    internalSeconds: (log) => {
      const m = log.match(/Duration\s+([\d.]+)s/);
      return m ? Number(m[1]) : null;
    },
  },
};

function matchSeconds(log) {
  const m = log.match(/Replayed \d+ steps in ([\d.]+)s/);
  return m ? Number(m[1]) : null;
}

function run(cmd) {
  try {
    return execFileSync(cmd[0], cmd.slice(1), {
      env,
      cwd: flowsDir,
      stdio: ["ignore", "pipe", "pipe"],
    }).toString();
  } catch (e) {
    return String(e.stdout ?? "") + String(e.stderr ?? "");
  }
}

function timed(fn) {
  const t = performance.now();
  fn();
  return (performance.now() - t) / 1000;
}

function spawnTimed(cmd, cwd = flowsDir) {
  return new Promise((resolve) => {
    const t = performance.now();
    const child = spawn(cmd[0], cmd.slice(1), { env, cwd });
    let out = "";
    child.stdout.on("data", (d) => (out += d));
    child.stderr.on("data", (d) => (out += d));
    child.on("close", (code) =>
      resolve({ code, out, seconds: (performance.now() - t) / 1000 }),
    );
  });
}

function setup() {
  run(["xcrun", "simctl", "terminate", opts.udid, BUNDLE_ID]);
  run(["xcrun", "simctl", "uninstall", opts.udid, BUNDLE_ID]);
  const out = execFileSync("xcrun", ["simctl", "install", opts.udid, opts.app]);
  return out;
}

async function startVideo(file) {
  const child = spawn(
    "xcrun",
    [
      "simctl",
      "io",
      opts.udid,
      "recordVideo",
      "--codec",
      "h264",
      "--force",
      file,
    ],
    { stdio: ["ignore", "pipe", "pipe"] },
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

async function once(name, { round, warmup, video }) {
  const r = RUNNERS[name];
  const setupSeconds = timed(setup);
  const videoFile = video ? path.join(videoDir, `${name}.mp4`) : null;
  const recorder = videoFile ? await startVideo(videoFile) : null;
  const load = os.loadavg()[0];
  const { code, out, seconds } = await spawnTimed(r.cmd, r.cwd);
  if (recorder) await stopVideo(recorder);
  const crashed = /is not running/.test(out);
  const teardownSeconds = timed(() => {
    r.teardown?.(out);
    run(["xcrun", "simctl", "terminate", opts.udid, BUNDLE_ID]);
  });
  const tag = video ? "video" : warmup ? `warmup${round}` : `run${round}`;
  fs.writeFileSync(path.join(logDir, `${name}-${tag}.log`), out);
  const result = {
    runner: name,
    round,
    warmup,
    video,
    pass: code === 0,
    exitCode: code,
    setupSeconds: +setupSeconds.toFixed(2),
    testSeconds: +seconds.toFixed(2),
    internalSeconds: r.internalSeconds(out),
    teardownSeconds: +teardownSeconds.toFixed(2),
    loadAvg1m: +load.toFixed(2),
    loadAvg1mEnd: +os.loadavg()[0].toFixed(2),
    appCrashed: crashed,
    failure:
      code === 0
        ? null
        : out
            .split("\n")
            .filter((l) => /FAILED|Error|not found|Divergence/.test(l))
            .slice(0, 3)
            .join(" | "),
    startedAt: new Date().toISOString(),
  };
  console.log(JSON.stringify(result));
  return result;
}

const names = opts.only ? opts.only.split(",") : Object.keys(RUNNERS);
const results = [];
const total = Number(opts.warmup) + Number(opts.runs);
for (let round = 0; round < total; round++) {
  const order = names.map((_, i) => names[(i + round) % names.length]);
  for (const name of order) {
    results.push(
      await once(name, {
        round,
        warmup: round < Number(opts.warmup),
        video: false,
      }),
    );
  }
}
if (opts.video) {
  for (const name of names)
    results.push(
      await once(name, { round: total, warmup: false, video: true }),
    );
}

const versions = {
  maestro: run([maestroBin, "--version"]).trim().split("\n").pop(),
  agentDevice: run(["agent-device", "--version"]).trim(),
  agentDevicePlugins: run(["agent-device", "plugins", "list"])
    .trim()
    .split("\n"),
  xcode: run(["xcodebuild", "-version"]).trim().split("\n").join(" "),
  macOS: run(["sw_vers", "-productVersion"]).trim(),
  host: os.hostname(),
  cpu: os.cpus()[0].model,
  e2e: run([
    path.join(benchDir, "e2e/node_modules/.bin/e2e"),
    "--version",
  ]).trim(),
  e2ePackages: ["@e2e-dev/core", "@e2e-dev/mobile", "agent-device"].map(
    (name) =>
      `${name}@${JSON.parse(fs.readFileSync(path.join(benchDir, "e2e/node_modules", name, "package.json"), "utf8")).version}`,
  ),
};
const device = JSON.parse(run(["xcrun", "simctl", "list", "devices", "-j"]));
const sim = Object.entries(device.devices)
  .flatMap(([rt, ds]) => ds.map((d) => ({ ...d, runtime: rt })))
  .find((d) => d.udid === opts.udid);

fs.writeFileSync(
  path.join(outDir, "results.json"),
  JSON.stringify(
    {
      generatedAt: new Date().toISOString(),
      runners: Object.fromEntries(names.map((n) => [n, RUNNERS[n].label])),
      versions,
      simulator: sim,
      results,
    },
    null,
    2,
  ),
);
