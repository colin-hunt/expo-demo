#!/usr/bin/env node
// Builds bench/results/index.html from results.json, the test sources,
// notes.html and the videos in bench/results/videos/ (loaded by relative path).
import fs from "node:fs";
import path from "node:path";

const benchDir = path.dirname(new URL(import.meta.url).pathname);
const outDir = path.join(benchDir, "results");
const data = JSON.parse(
  fs.readFileSync(path.join(outDir, "results.json"), "utf8"),
);
const notes = fs.readFileSync(path.join(benchDir, "notes.html"), "utf8");
const esc = (s) =>
  String(s).replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );

const ORDER = [
  "maestro",
  "agent-device-maestro",
  "agent-device-replay",
  "e2e",
].filter((n) => data.runners[n]);
const COLORS = {
  maestro: "#7c3aed",
  "agent-device-maestro": "#0a7cff",
  "agent-device-replay": "#00a862",
  e2e: "#e8590c",
};
const PHASES = [
  ["a", "Tool start-up", "#8a8f98"],
  ["b", "Driver / daemon start", "#ff4f00"],
  ["c", "App launch to first screen", "#0a7cff"],
  ["d", "Test steps and checks", "#00a862"],
  ["e", "Shutdown", "#b9a3ff"],
];
const SOURCES = {
  maestro: [
    ["flows/first-packing-list.yaml"],
    "maestro --device $UDID test [--no-reinstall-driver] first-packing-list.yaml",
  ],
  "agent-device-maestro": [
    ["flows/first-packing-list.yaml"],
    "AGENT_DEVICE_STATE_DIR=bench/.state/agent-device agent-device test first-packing-list.yaml --maestro --verbose --platform ios --udid $UDID",
  ],
  "agent-device-replay": [
    ["flows/first-packing-list.ad"],
    "AGENT_DEVICE_STATE_DIR=bench/.state/agent-device agent-device test first-packing-list.ad --verbose --platform ios --udid $UDID",
  ],
  e2e: [
    ["e2e/tests/first-packing-list.e2e.ts", "e2e/e2e.config.ts"],
    "cd bench/e2e && AGENT_DEVICE_STATE_DIR=../.state/e2e AGENT_DEVICE_IOS_BUNDLE_ID=dev.bench.e2e.agentdevice.runner SIM_UDID=$UDID node_modules/.bin/e2e run",
  ],
};
const MODE_TEXT = {
  cold: "Every run starts each tool's driver or daemon from nothing: before each run the harness stops every agent-device daemon, quits every runner app and kills every leftover xcodebuild on the simulator.",
  warm: "Each tool keeps what it can between runs, using only documented options: agent-device keeps its daemon and XCTest runner (a fixed AGENT_DEVICE_STATE_DIR); e2e keeps its daemon but starts its iOS runner again in every run's prepare step; Maestro gets --no-reinstall-driver but still starts its XCTest driver in every run.",
};

const median = (xs) => {
  const s = [...xs].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length ? (s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2) : null;
};
const f1 = (x) => (x == null ? "–" : x.toFixed(1));
const f2 = (x) => (x == null ? "–" : x.toFixed(2));

const modes = data.modes.filter((m) => data.results.some((r) => r.mode === m));
const timedRuns = (mode, n) =>
  data.results.filter(
    (r) => r.mode === mode && r.runner === n && !r.warmup && !r.video,
  );

function stats(mode, n) {
  const rs = timedRuns(mode, n);
  const ok = rs.filter((r) => r.pass && r.phases);
  const ph = Object.fromEntries(
    PHASES.map(([k]) => {
      const v = ok.map((r) => r.phases[k]);
      return [k, { med: median(v), min: Math.min(...v), max: Math.max(...v) }];
    }),
  );
  const t = rs.filter((r) => r.pass).map((r) => r.testSeconds);
  const runner = ok
    .map((r) => r.timelineNotes?.runnerReadyAfterLaunch)
    .filter((x) => x != null);
  const iosRunner = ok
    .map((r) => r.timelineNotes?.iosRunner)
    .filter((x) => x != null);
  const prepOpen = ok
    .map((r) => r.timelineNotes?.prepareOpenApp)
    .filter((x) => x != null);
  const restarted = ok.filter((r) => r.timelineNotes?.runnerStarted);
  const kept = ok.filter(
    (r) => r.timelineNotes && r.timelineNotes.runnerStarted === false,
  );
  return {
    n,
    label: data.runners[n],
    runs: rs.length,
    passes: rs.filter((r) => r.pass).length,
    total: { med: median(t), min: Math.min(...t), max: Math.max(...t) },
    ph,
    runnerReady: median(runner),
    iosRunner: median(iosRunner),
    prepOpen: median(prepOpen),
    restarts: restarted.length,
    keptTotal: median(kept.map((r) => r.testSeconds)),
    keptRuns: kept.length,
  };
}

const ST = Object.fromEntries(
  modes.map((m) => [m, ORDER.map((n) => stats(m, n))]),
);

function sentence(mode, s) {
  const p = s.ph;
  const total = f1(s.total.med);
  const steps = f1(p.d.med);
  if (s.n === "maestro")
    return `${f1(p.b.med)} s of its ${total} s goes to starting the XCTest driver${mode === "warm" ? " (it starts again in every run; --no-reinstall-driver only skips the reinstall)" : ""}, ${f1(p.a.med)} s to the JVM and CLI start and ${f1(p.e.med)} s to stopping the driver. The test itself is launch ${f1(p.c.med)} s and steps ${steps} s.`;
  if (s.n === "e2e")
    return `${f1(p.b.med)} s of its ${total} s is e2e's prepare step: it starts its iOS runner (${f1(s.iosRunner)} s) and opens the app once (${f1(s.prepOpen)} s) in every run${mode === "warm" ? ", even with its daemon kept" : ""}. Then launch ${f1(p.c.med)} s and steps ${steps} s; start-up and shutdown are under a second.`;
  const head = `Tool and daemon start take ${f1(p.a.med + p.b.med)} s and shutdown ${f1(p.e.med)} s; the rest of its ${total} s is the test: launch ${f1(p.c.med)} s, steps ${steps} s.`;
  if (mode === "cold")
    return `${head} Its XCTest runner starts in the background and is ready ${f1(s.runnerReady)} s after the launch, so the first tap waits for it inside the steps.`;
  return `${head} The runner stayed up in ${s.keptRuns} of ${s.runs} runs (median total ${f1(s.keptTotal)} s). It had to start again in ${s.restarts} runs, nearly always right after a Maestro or e2e run had used the simulator; then the first tap waited for it.`;
}

function stackedBars(mode) {
  const rows = ST[mode];
  const max =
    Math.max(
      ...rows.map((s) => PHASES.reduce((a, [k]) => a + (s.ph[k].med ?? 0), 0)),
    ) * 1.05;
  return rows
    .map((s) => {
      const segs = PHASES.map(([k, name, color]) => {
        const v = s.ph[k].med ?? 0;
        const w = (v / max) * 100;
        return `<span class="seg" style="width:${w}%;background:${color}" title="${esc(name)}: ${f2(v)} s">${w > 7 ? f1(v) : ""}</span>`;
      }).join("");
      return `<div class="sb"><span class="bl"><i style="background:${COLORS[s.n]}"></i>${esc(s.label)}</span><span class="stack-track">${segs}</span><b>${f1(s.total.med)} s</b></div><p class="say">${esc(sentence(mode, s))}</p>`;
    })
    .join("");
}

function phaseTable(mode) {
  const head = PHASES.map(
    ([k, name]) => `<th>${k}. ${esc(name)} (s)</th>`,
  ).join("");
  const body = ST[mode]
    .map(
      (s) =>
        `<tr><td><i style="background:${COLORS[s.n]}"></i>${esc(s.label)}</td>${PHASES.map(([k]) => `<td>${f2(s.ph[k].med)}<small>${f1(s.ph[k].min)}–${f1(s.ph[k].max)}</small></td>`).join("")}<td><b>${f1(s.total.med)}</b><small>${f1(s.total.min)}–${f1(s.total.max)}</small></td><td>${s.passes}/${s.runs}</td></tr>`,
    )
    .join("");
  return `<div class="scroll"><table class="stack"><thead><tr><th>Runner</th>${head}<th>Total (s)</th><th>Pass</th></tr></thead><tbody>${body}</tbody></table></div>`;
}

function runTable(mode) {
  const rows = data.results
    .filter((r) => r.mode === mode && !r.warmup && !r.video)
    .map(
      (r) =>
        `<tr><td>${r.round}</td><td>${esc(data.runners[r.runner])}</td><td>${r.pass ? "pass" : '<b class="bad">fail</b>'}</td><td>${f1(r.testSeconds)}</td>${PHASES.map(([k]) => `<td>${r.phases ? f2(r.phases[k]) : "–"}</td>`).join("")}<td>${f1(r.setupSeconds)}</td><td>${f1(r.teardownSeconds)}</td><td>${r.loadAvg1m} → ${r.loadAvg1mEnd}</td><td>${esc((r.daemonsAtStart ?? []).join(", ") || "none")}</td><td>${esc(r.failure ?? r.timelineError ?? "")}</td></tr>`,
    )
    .join("");
  return `<details><summary>Every ${mode} run</summary><div class="scroll"><table class="stack"><thead><tr><th>Round</th><th>Runner</th><th>Result</th><th>Total (s)</th>${PHASES.map(([k]) => `<th>${k}</th>`).join("")}<th>Setup (s)</th><th>Teardown (s)</th><th>Host load</th><th>Bench daemons at start</th><th>Failure</th></tr></thead><tbody>${rows}</tbody></table></div></details>`;
}

const chartData = Object.fromEntries(
  modes.map((m) => [
    m,
    data.results
      .filter((r) => r.mode === m && !r.warmup && !r.video)
      .map((r) => ({
        round: r.round,
        runner: r.runner,
        t: r.testSeconds,
        pass: r.pass,
      })),
  ]),
);

const modeSections = modes
  .map(
    (
      m,
      i,
    ) => `<section class="band${i % 2 ? " mist" : ""}" id="${m}"><div class="in">
<h2>${m === "cold" ? "Cold" : "Warm"}: ${esc(m === "cold" ? "every run starts its driver from nothing" : "each tool keeps what it can between runs")}</h2>
<p class="lead">${esc(MODE_TEXT[m])}</p>
<div class="key">${PHASES.map(([k, name, color]) => `<span><i style="background:${color}"></i>${k}. ${esc(name)}</span>`).join("")}</div>
<div class="sbs">${stackedBars(m)}</div>
<p class="small">Bars: the median of each phase over the passing timed runs, so the segments can add up to a little more or less than the median total at the end of the bar.</p>
<h3>Medians per phase (min–max)</h3>
${phaseTable(m)}
<h3>Every run</h3>
<svg class="chart" data-mode="${m}" role="img" aria-label="Total time of every timed ${m} run, by round and runner"></svg>
${runTable(m)}
</div></section>`,
  )
  .join("");

const videos = ORDER.filter((n) =>
  fs.existsSync(path.join(outDir, "videos", `${n}.mp4`)),
)
  .map((n) => {
    const v = data.results.find((r) => r.runner === n && r.video);
    return `<figure><video src="videos/${n}.mp4" controls muted playsinline preload="metadata"></video><figcaption><i style="background:${COLORS[n]}"></i>${esc(data.runners[n])}<br><span>${v ? `warm, ${f1(v.testSeconds)} s, ${v.pass ? "pass" : "fail"}` : ""}</span></figcaption></figure>`;
  })
  .join("");

const sources = ORDER.map((n) => {
  const [files, cmd] = SOURCES[n];
  const pres = files
    .map((file) => {
      const src = fs.readFileSync(path.join(benchDir, file), "utf8");
      return `<p><code>${esc(file)}</code></p><div class="cp"><button type="button" data-copy>Copy</button><pre>${esc(src)}</pre></div>`;
    })
    .join("");
  return `<section class="src"><h3><i style="background:${COLORS[n]}"></i>${esc(data.runners[n])}</h3><p><code>${esc(cmd)}</code></p>${pres}</section>`;
}).join("");

const v = data.versions;
const sim = data.simulator ?? {};
const runtime = (sim.runtime ?? "")
  .replace("com.apple.CoreSimulator.SimRuntime.", "")
  .replace(/-/g, " ")
  .replace(/^iOS (\d+) (\d+)/, "iOS $1.$2");
const loadText = modes
  .map((m) => {
    const rs = data.results.filter((r) => r.mode === m);
    const l = rs.map((r) => r.loadAvg1m);
    const waits = [
      ...new Set(
        rs.map((r) => r.waitedForQuietSeconds).filter((x) => x != null),
      ),
    ];
    return `${m}: ${f1(Math.min(...l))} to ${f1(Math.max(...l))}, median ${f1(median(l))}; waited ${Math.round(Math.min(...waits))}–${Math.round(Math.max(...waits))} s before each round`;
  })
  .join(". ");
const passAll = data.results.filter((r) => r.pass).length;

// Fixed cost vs step rate. Model: total = fixed + steps × perStep.
const FIT_PAIRS = [
  ["maestro", "agent-device-maestro"],
  ["maestro", "agent-device-replay"],
  ["e2e", "agent-device-maestro"],
  ["e2e", "agent-device-replay"],
];
const coldStats = ST.cold && Object.fromEntries(ST.cold.map((s) => [s.n, s]));

// First estimate, from the cold medians above: fixed = a + b + c + e, and
// the steps of the short test (d) repeat k times in a test k times as long,
// so perStep here is per short test.
function firstEstimate(n, moveRunnerWait) {
  const p = coldStats[n].ph;
  let fixed = p.a.med + p.b.med + p.c.med + p.e.med;
  let d = p.d.med;
  if (moveRunnerWait && coldStats[n].runnerReady != null) {
    const wait = coldStats[n].runnerReady - p.c.med;
    fixed += wait;
    d -= wait;
  }
  return { fixed, perStep: d };
}

// Where the line of x (fixed + perStep × length) meets the line of y.
//   overtakes: x starts behind and is faster per step, so it finishes first after n.
//   never: x starts behind and is not faster per step.
//   ahead: x starts ahead and is not slower per step.
//   loses: x starts ahead, is slower per step, and y finishes first after n.
function crossing(x, y) {
  const dFixed = x.fixed - y.fixed;
  const dStep = y.perStep - x.perStep;
  if (dFixed > 0)
    return dStep > 0
      ? { kind: "overtakes", n: dFixed / dStep }
      : { kind: "never", n: null };
  return dStep < 0
    ? { kind: "loses", n: dFixed / dStep }
    : { kind: "ahead", n: null };
}

const two = fs.existsSync(path.join(outDir, "results-two-lengths.json"))
  ? JSON.parse(
      fs.readFileSync(path.join(outDir, "results-two-lengths.json"), "utf8"),
    )
  : null;
const [SHORT, LONG] = two ? Object.keys(two.flows) : [];
const twoTimed = two
  ? two.results.filter((r) => r.mode === "cold" && !r.warmup && !r.video)
  : [];
const ROUNDS = [...new Set(twoTimed.map((r) => r.round))];

function rng(seed) {
  return () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 2 ** 32;
  };
}
const quantile = (xs, q) => {
  const v = [...xs].sort((a, b) => a - b);
  return v[Math.min(v.length - 1, Math.floor(q * v.length))];
};

// d with agent-device's background runner wait (ready - c) taken out.
const dLessWait = (r) => {
  const ready = r.timelineNotes?.runnerReadyAfterLaunch;
  return ready == null
    ? r.phases.d
    : r.phases.d - Math.max(0, ready - r.phases.c);
};

function fitFrom(runs, n, dOf = (r) => r.phases.d) {
  const ok = runs.filter((r) => r.runner === n && r.pass && r.phases);
  const S = ok.filter((r) => r.flow === SHORT);
  const L = ok.filter((r) => r.flow === LONG);
  const nS = two.flows[SHORT];
  const nL = two.flows[LONG];
  const dS = median(S.map(dOf));
  const dL = median(L.map(dOf));
  const perStep = (dL - dS) / (nL - nS);
  const totalS = median(S.map((r) => r.testSeconds));
  const totalL = median(L.map((r) => r.testSeconds));
  return {
    dS,
    dL,
    totalS,
    totalL,
    perStep,
    fixed: totalS - perStep * nS,
    fixedFromLong: totalL - perStep * nL,
    runsS: S.length,
    runsL: L.length,
  };
}

// Bootstrap by whole rounds: each resample draws rounds with replacement and
// keeps every runner's runs of both lengths from those rounds, so the runners
// and the two lengths stay paired as they ran.
const BOOT = (() => {
  if (!two) return [];
  const rand = rng(153);
  return Array.from({ length: 2000 }, () => {
    const runs = ROUNDS.flatMap(() => {
      const rd = ROUNDS[Math.floor(rand() * ROUNDS.length)];
      return twoTimed.filter((r) => r.round === rd);
    });
    return Object.fromEntries(
      ORDER.map((n) => [
        n,
        { plain: fitFrom(runs, n), lessWait: fitFrom(runs, n, dLessWait) },
      ]),
    );
  });
})();

const FIT =
  two &&
  Object.fromEntries(
    ORDER.map((n) => {
      const runs = twoTimed.filter((r) => r.runner === n);
      const ok = runs.filter((r) => r.pass && r.phases);
      const ready = (flow) =>
        median(
          ok
            .filter((r) => r.flow === flow)
            .map((r) => r.timelineNotes?.runnerReadyAfterLaunch)
            .filter((x) => x != null),
        );
      return [
        n,
        {
          ...fitFrom(twoTimed, n),
          lessWait: fitFrom(twoTimed, n, dLessWait),
          allS: runs.filter((r) => r.flow === SHORT).length,
          allL: runs.filter((r) => r.flow === LONG).length,
          readyS: ready(SHORT),
          readyL: ready(LONG),
        },
      ];
    }),
  );

// Crossing in steps, with how often each outcome came up in the bootstrap and
// a 90% range of n over the resamples that gave the same outcome.
function measuredCrossing(x, y, which = "plain") {
  const get = (f) => (which === "plain" ? f : f.lessWait);
  const point = crossing(get(FIT[x]), get(FIT[y]));
  const boots = BOOT.map((b) => crossing(b[x][which], b[y][which]));
  const same = boots.filter((b) => b.kind === point.kind);
  const ns = same.map((b) => b.n).filter((v) => v != null);
  return {
    ...point,
    share: same.length / boots.length,
    lo: ns.length ? quantile(ns, 0.05) : null,
    hi: ns.length ? quantile(ns, 0.95) : null,
  };
}

const OUTCOME = {
  overtakes: (m, nS) =>
    `<b>after ${Math.round(m.n)} steps</b> (${f1(m.n / nS)}×)<small>90% of those resamples: ${Math.round(m.lo)}–${Math.round(m.hi)} steps</small>`,
  never: () => "<b>none</b>",
  ahead: () => "<b>ahead at every length</b>",
  loses: (m, nS) =>
    `<b>ahead until ${Math.round(m.n)} steps</b> (${f1(m.n / nS)}×)`,
};
const outcomeCell = (m, nS) =>
  `${OUTCOME[m.kind](m, nS)}<small>same outcome in ${Math.round(m.share * 100)}% of resamples</small>`;

function fitSection() {
  if (!coldStats || !two) return "";
  const nS = two.flows[SHORT];
  const nL = two.flows[LONG];
  const kText = (c) =>
    c.kind === "overtakes"
      ? `${f1(c.n)}×`
      : c.kind === "never"
        ? "none"
        : c.kind;
  const firstRows = FIT_PAIRS.map(([x, y]) => {
    const raw = crossing(firstEstimate(x, false), firstEstimate(y, false));
    const moved = crossing(firstEstimate(x, true), firstEstimate(y, true));
    return `<tr><td><i style="background:${COLORS[x]}"></i>${esc(data.runners[x])} vs ${esc(data.runners[y])}</td><td>${kText(raw)}</td><td>${kText(moved)}</td><td>${outcomeCell(measuredCrossing(x, y), nS)}</td><td>${outcomeCell(measuredCrossing(x, y, "lessWait"), nS)}</td></tr>`;
  }).join("");

  const range = (vals, f) =>
    `${f(quantile(vals, 0.05))}–${f(quantile(vals, 0.95))}`;
  const fitRows = ORDER.map((n) => {
    const F = FIT[n];
    const per = BOOT.map((b) => b[n].plain.perStep);
    const fx = BOOT.map((b) => b[n].plain.fixed);
    const perW = BOOT.map((b) => b[n].lessWait.perStep);
    const waitCol =
      F.readyS == null ? "–" : `${f1(F.readyS)} / ${f1(F.readyL)}`;
    const lessWaitCol =
      F.readyS == null
        ? "same"
        : `<b>${f2(F.lessWait.perStep)}</b><small>${range(perW, f2)}; fixed ${f1(F.lessWait.fixed)}</small>`;
    return `<tr><td><i style="background:${COLORS[n]}"></i>${esc(data.runners[n])}</td><td>${f2(F.dS)}</td><td>${f2(F.dL)}</td><td><b>${f2(F.perStep)}</b><small>${range(per, f2)}</small></td><td>${f1(F.totalS)}</td><td>${f1(F.totalL)}</td><td><b>${f1(F.fixed)}</b><small>${range(fx, f1)}; from long ${f1(F.fixedFromLong)}</small></td><td>${waitCol}</td><td>${lessWaitCol}</td><td>${F.runsS}/${F.allS}, ${F.runsL}/${F.allL}</td></tr>`;
  }).join("");

  const verdicts = FIT_PAIRS.map(([x, y]) => [x, y, measuredCrossing(x, y)]);
  const lessWaitVerdicts = FIT_PAIRS.map(([x, y]) =>
    measuredCrossing(x, y, "lessWait"),
  );
  const allNever =
    verdicts.every(([, , m]) => m.kind === "never") &&
    lessWaitVerdicts.every((m) => m.kind === "never");
  const answer = allNever
    ? `No crossover for this kind of test. Measured at ${nS} and ${nL} steps, agent-device is faster per step than Maestro and e2e as well as cheaper to start, so the fitted lines do not cross at any length.`
    : `Partly. ${verdicts
        .map(([x, y, m]) =>
          m.kind === "overtakes"
            ? `${esc(data.runners[x])} overtakes ${esc(data.runners[y])} after about ${Math.round(m.n)} steps (${f1(m.n / nS)}× this test)`
            : `${esc(data.runners[x])} does not overtake ${esc(data.runners[y])}`,
        )
        .join("; ")}.`;

  const lines = Object.fromEntries(
    ORDER.map((n) => [n, { fixed: FIT[n].fixed, perStep: FIT[n].perStep }]),
  );
  const pts = Object.fromEntries(
    ORDER.map((n) => [
      n,
      twoTimed
        .filter((r) => r.runner === n && r.pass)
        .map((r) => [two.flows[r.flow], r.testSeconds]),
    ]),
  );

  const runRows = twoTimed
    .map(
      (r) =>
        `<tr><td>${r.round}</td><td>${r.flow === SHORT ? `short (${nS})` : `long (${nL})`}</td><td>${esc(data.runners[r.runner])}</td><td>${r.pass ? "pass" : '<b class="bad">fail</b>'}</td><td>${f1(r.testSeconds)}</td>${PHASES.map(([k]) => `<td>${r.phases ? f2(r.phases[k]) : "–"}</td>`).join("")}<td>${r.timelineNotes?.runnerReadyAfterLaunch ?? "–"}</td><td>${r.loadAvg1m}</td><td>${esc(r.failure ?? r.timelineError ?? "")}</td></tr>`,
    )
    .join("");
  const loads = two.results.map((r) => r.loadAvg1m);
  const passes = twoTimed.filter((r) => r.pass).length;
  const failed = twoTimed.filter((r) => !r.pass);
  const failText = failed.length
    ? ` The failures: ${failed
        .map(
          (r) =>
            `${esc(data.runners[r.runner])}, ${r.flow === SHORT ? "short" : "long"} flow, round ${r.round}`,
        )
        .join("; ")}. ${
        // Read from the logs: line 21 is the Air Travel tag press.
        failed.every(
          (r) =>
            r.runner === "agent-device-replay" &&
            /four-packing-lists\.ad:21\)/.test(r.failure ?? ""),
        )
          ? "agent-device stopped at the Air Travel tag because another element covered it at that moment and it refuses to tap a covered element; Maestro and e2e tap without that check. "
          : ""
      }The fit uses the passing runs only.`
    : "";

  return `<section class="band" id="fit"><div class="in">
<h2>Fixed cost vs step rate</h2>
<p class="lead answer"><b>${answer}</b></p>
<p class="lead">The question: Maestro and e2e pay their start-up once and look faster per step, so does a long enough test make them faster than agent-device? Model: a run takes <i>fixed + steps × per-step cost</i>. Cold mode only.</p>
<svg class="chart fitchart" role="img" aria-label="Total run time against number of steps for each runner: measured runs at ${nS} and ${nL} steps, and the fitted line through them"></svg>
<p class="small">Dots: every passing timed cold run of the two tests, run in the same rounds (${nS} and ${nL} steps). Lines: <i>fixed + steps × per-step cost</i> from the fit below, drawn out to ${nL * 4} steps. Beyond ${nL} steps the lines are a projection, valid for tests made of the same kind of steps.</p>
<h3>First estimate: subtracting medians</h3>
<p>From the cold medians below, take a+b+c+e as the fixed cost and d as the step cost, and make the test k times as long. Subtracting medians this way puts the break-even at the k in the first column. But agent-device's XCTest runner starts in the background: it is ready ${f1(coldStats["agent-device-maestro"].runnerReady)} s (YAML) and ${f1(coldStats["agent-device-replay"].runnerReady)} s (.ad) after the launch starts, and the first tap waits for it. So in the short test about ${f1(coldStats["agent-device-maestro"].runnerReady - coldStats["agent-device-maestro"].ph.c.med)} s (YAML) and ${f1(coldStats["agent-device-replay"].runnerReady - coldStats["agent-device-replay"].ph.c.med)} s (.ad) of agent-device's runner start is counted in the steps (d), and k multiplies it too. Moving that wait from d to the fixed cost gives the second column. Both are guesses from one test length; the last two columns are measured.</p>
<h3>Measured: the same steps at two lengths</h3>
<p>A second flow, <code>four-packing-lists</code>, makes four trips (Beach, Air Travel, Cold Weather, Camping) instead of one, with the same kinds of steps, waits and settings for each runner: ${nL} steps after the first check against ${nS}. The one addition is a tap on the Trips back button between trips (selected=false, so it is not the Trips tab); the .ad script has no extra wait before it, as the step before it already waited for the trip screen. The .ad script keeps its explicit waits before taps, so it runs 51 commands for the same ${nL} steps. Both flows ran in the same session: 1 warm-up and 10 timed rounds, every runner and flow in each round, order rotated, every driver and daemon stopped and the app reinstalled before each run; ${passes} of ${twoTimed.length} timed runs passed.${failText}</p>
<p>Per-step cost = (d<sub>long</sub> − d<sub>short</sub>) / ${nL - nS}; fixed = total<sub>short</sub> − per-step × ${nS} (the medians of each). For agent-device, the short test's d still holds the wait for its runner. The difference removes it from the per-step cost only as far as the wait is the same in both lengths; it is close (median ready time in the table) but not equal run by run. So a second fit takes each run's own wait (ready − c) out of d before the medians: the "runner wait taken out" column. Ranges: 5th–95th percentile of 2,000 bootstrap resamples of whole rounds (all runners and both lengths of a round together).</p>
<div class="scroll"><table class="stack"><thead><tr><th>Runner</th><th>d short (s)</th><th>d long (s)</th><th>Per step (s)</th><th>Total short (s)</th><th>Total long (s)</th><th>Fixed (s)</th><th>Runner ready after launch, short / long (s)</th><th>Per step, runner wait taken out (s)</th><th>Runs used, short, long</th></tr></thead><tbody>${fitRows}</tbody></table></div>
<h3>Break-even test length</h3>
<p>How long a test must be before the runner on the left finishes first. "none": the fitted lines never cross, because the runner on the left is slower to start and not faster per step. "Same outcome" says how often a bootstrap resample gave the same answer.</p>
<div class="scroll"><table class="stack"><thead><tr><th>Pair</th><th>First estimate, d as is (× short test)</th><th>First estimate, runner wait moved to fixed</th><th>Measured</th><th>Measured, runner wait taken out per run</th></tr></thead><tbody>${firstRows}</tbody></table></div>
<details><summary>Every timed run of both lengths</summary><div class="scroll"><table class="stack"><thead><tr><th>Round</th><th>Flow (steps)</th><th>Runner</th><th>Result</th><th>Total (s)</th>${PHASES.map(([k]) => `<th>${k}</th>`).join("")}<th>Runner ready after launch (s)</th><th>Host load</th><th>Failure</th></tr></thead><tbody>${runRows}</tbody></table></div></details>
<p class="small">Host load at run start: ${f1(Math.min(...loads))} to ${f1(Math.max(...loads))}, median ${f1(median(loads))}. Generated ${esc(two.generatedAt)}; data in <code>bench/results/results-two-lengths.json</code>.</p>
<script type="application/json" id="fitdata">${JSON.stringify({ lines, pts, maxSteps: nL * 4 }).replace(/</g, "\\u003c")}</script>
</div></section>`;
}

const fastest = (m) => [...ST[m]].sort((a, b) => a.total.med - b.total.med)[0];
const headline =
  modes.length === 2 && fastest("cold").n === fastest("warm").n
    ? `${esc(fastest("cold").label)} is fastest in both modes (${f1(fastest("cold").total.med)} s cold, ${f1(fastest("warm").total.med)} s warm); Maestro and e2e spend 6 to 10 s of every run starting their XCTest driver or runner`
    : "Where each runner spends its time";

const html = `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Maestro vs agent-device</title>
<meta name="claude:search" content="A benchmark page that compares four ways to run the same iOS UI test: classic Maestro, a Maestro flow run by agent-device, a native agent-device script, and e2e in scripted mode. For a cold and a warm mode it shows stacked bars of where each runner's time goes (tool start-up, driver start, app launch, test steps, shutdown), tables of medians, per-run charts, four recordings, the test sources and the method.">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;600&family=Space+Grotesk:wght@500;700&display=swap" rel="stylesheet">
<style>
:root{color-scheme:light dark;--bg:light-dark(#fff,#07130d);--ink:light-dark(#0b0b10,#eef3f0);--mute:light-dark(#5b6168,#9fb0a7);--line:light-dark(#e3e6e8,#1f3229);--band:light-dark(#00a862,#0b5c37);--mist:light-dark(#eafaf2,#0c1f16);--bad:light-dark(#c2261b,#ff7b70)}
:root[data-theme=light]{color-scheme:light}:root[data-theme=dark]{color-scheme:dark}
*{box-sizing:border-box;min-width:0}
body{margin:0;background:var(--bg);color:var(--ink);font:16px/1.55 Inter,system-ui,sans-serif;overflow-x:clip}
h1,h2,h3{font-family:"Space Grotesk",Inter,sans-serif;line-height:1.1;margin:0 0 .5em}
h1{font-size:clamp(28px,4vw,46px);font-weight:700;max-width:28ch}
h2{font-size:clamp(24px,3vw,34px);font-weight:700}h3{font-size:19px;font-weight:500;display:flex;align-items:center;gap:.5em;margin-top:1.6em}
.band{padding-block:clamp(28px,4vw,64px);padding-left:max(5vw,16px);padding-right:max(5vw,16px)}
.in{max-width:1240px;margin:0 auto}
.hero{background:var(--band);color:#fff}.hero p{max-width:72ch;margin:0 0 1em;color:#eafaf2}.hero a{color:#fff}
.nav{display:flex;flex-wrap:wrap;gap:8px 18px;margin-top:14px}.nav a{color:#fff;font-weight:600}
.lead{max-width:78ch}
.key{display:flex;flex-wrap:wrap;gap:6px 18px;font-size:14px;margin:12px 0 16px}.key i,td i,h3 i,figcaption i,.bl i{display:inline-block;width:12px;height:12px;border-radius:2px;margin-right:6px;vertical-align:-1px;flex:none}
.sb{display:grid;grid-template-columns:minmax(0,13em) minmax(0,1fr) 4.5em;align-items:center;gap:12px;font-weight:600;margin-top:14px}
.stack-track{display:flex;height:30px;border-radius:4px;overflow:hidden;background:var(--line)}
.seg{display:flex;align-items:center;justify-content:center;color:#fff;font-size:13px;font-weight:600;white-space:nowrap;overflow:hidden}
.sb b{font:700 20px "Space Grotesk",sans-serif;text-align:end}
.say{margin:4px 0 0;color:var(--mute);font-size:15px;max-width:90ch}
.small{color:var(--mute);font-size:14px}
table{border-collapse:collapse;width:100%;font-variant-numeric:tabular-nums}
th,td{padding:8px 10px;border-bottom:1px solid var(--line);text-align:end;vertical-align:top}th:first-child,td:first-child{text-align:start;white-space:nowrap}
th{font-weight:600;color:var(--mute);font-size:13px}td small{display:block;color:var(--mute);font-size:12px}
.bad{color:var(--bad)}.scroll,pre{overflow-x:auto}.mist{background:var(--mist)}
.chart{width:100%;height:260px;display:block;margin-top:8px}.fitchart{height:300px}.answer{font-size:19px}
.vids{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,220px),1fr));gap:20px}
figure{margin:0}video{width:100%;max-height:560px;background:#000;border-radius:10px;display:block}
figcaption{font-weight:600;margin-top:8px}figcaption span{font-weight:400;color:var(--mute)}
.srcs{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,340px),1fr));gap:24px}
pre{background:light-dark(#f4f6f5,#0f1d16);border:1px solid var(--line);border-radius:8px;padding:14px;font:13px/1.5 ui-monospace,Menlo,monospace;margin:0}
.cp{position:relative}.cp button{position:absolute;right:8px;top:8px;min-height:36px;padding:0 12px;border:1px solid var(--line);background:var(--bg);color:var(--ink);border-radius:6px;font:600 13px Inter,sans-serif;cursor:pointer}
button:focus-visible,a:focus-visible,summary:focus-visible{outline:3px solid var(--band);outline-offset:2px}
summary{cursor:pointer;font-weight:600;margin-top:12px}
code{overflow-wrap:anywhere;font-size:14px}
.facts{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,260px),1fr));gap:8px 32px}.facts div{border-top:1px solid var(--line);padding-top:8px}.facts dt{color:var(--mute);font-size:14px}.facts dd{margin:0}
.notes{max-width:84ch}.notes li{margin-bottom:.5em}.notes table{margin:8px 0 16px;font-size:14px}.notes td,.notes th{text-align:start}
@media(max-width:600px){table{font-size:13px}.sb{grid-template-columns:minmax(0,1fr) 4.5em}.sb .stack-track{grid-column:1/-1;grid-row:2}.stack thead{display:none}.stack tr{display:grid;padding-block:10px}.stack td{display:flow-root;border:0;padding:3px 0;padding-inline-start:9em;text-align:start}.stack td::before{content:attr(data-l);float:inline-start;width:8.5em;margin-inline-start:-9em;white-space:normal;color:var(--mute)}.stack td:empty{display:none}}
</style><script>new MutationObserver(()=>{for(const c of document.querySelectorAll('.stack td:not([data-l])')){let i=0,p=c;while(p=p.previousElementSibling)i+=p.colSpan;c.dataset.l=c.closest('table').rows[0].cells[i]?.textContent||''}}).observe(document,{childList:true,subtree:true})</script></head>
<body>
<header class="band hero"><div class="in">
<h1>${headline}</h1>
<p>One UI test on the Baggins app (colin-hunt/expo-demo, build <a href="https://expo.dev/accounts/cloin/projects/expo-demo/builds/156fc52a-35d8-4406-9e8d-47b2f1cdc98e">156fc52a</a>, commit 128953e): from a fresh install, create a weekend beach trip with the Beach tag and check that it opens with its suggested packing items. Four runners, two modes (cold and warm), 1 warm-up and 10 timed runs per runner per mode, the app reinstalled before every run, the order rotated every round. Each run's wall time is split into five phases from each tool's own timestamps. ${passAll} of ${data.results.length} runs passed.</p>
<div class="nav">${two ? '<a href="#fit">Fixed cost vs step rate</a>' : ""}${modes.map((m) => `<a href="#${m}">${m === "cold" ? "Cold" : "Warm"} mode</a>`).join("")}<a href="#videos">Recordings</a><a href="#source">Test source</a><a href="#method">Method</a></div>
</div></header>
${fitSection()}
${modeSections}
<section class="band" id="videos"><div class="in">
<h2>Recordings</h2>
<p>One extra warm run per runner, recorded with <code>xcrun simctl io recordVideo</code>, the same recorder for all four. Times include the recorder's overhead.</p>
<div class="vids">${videos}</div>
</div></section>
<section class="band mist" id="source"><div class="in">
<h2>Test source</h2>
<div class="srcs">${sources}</div>
</div></section>
<section class="band" id="method"><div class="in">
<h2>Method</h2>
<dl class="facts">
<div><dt>Maestro</dt><dd>${esc(v.maestro)}</dd></div>
<div><dt>agent-device</dt><dd>${esc(v.agentDevice)}; plugins ${esc((v.agentDevicePlugins ?? []).join(", "))}</dd></div>
<div><dt>e2e</dt><dd>${esc(v.e2e)}; ${esc((v.e2ePackages ?? []).join(", "))} (from npm)</dd></div>
<div><dt>Simulator</dt><dd>${esc(sim.name ?? "")}: ${esc(sim.deviceTypeIdentifier?.split(".").pop()?.replace(/-/g, " ") ?? "")}, ${esc(runtime)}, slimmed (simslim)</dd></div>
<div><dt>Host</dt><dd>${esc(v.host)} (Mac mini, ${esc(v.cpu)}, ${v.cpus} cores), macOS ${esc(v.macOS)}, ${esc(v.xcode)}</dd></div>
<div><dt>Host load (1-minute average at each run's start)</dt><dd>${esc(loadText)}</dd></div>
<div><dt>Generated</dt><dd>${esc(data.generatedAt)}</dd></div>
</dl>
<div class="notes">${notes}</div>
</div></section>
<script>{
const runs=${JSON.stringify(chartData)};
const colors=${JSON.stringify(COLORS)};const labels=${JSON.stringify(data.runners)};
const draw=(svg)=>{const pts0=runs[svg.dataset.mode]||[];const rounds=[...new Set(pts0.map(d=>d.round))].sort((a,b)=>a-b);
const W=svg.clientWidth,H=svg.clientHeight,l=44,r=12,t=12,b=30;
const max=Math.ceil(Math.max(...pts0.map(d=>d.t))*1.1);const x=i=>l+(i+.5)*(W-l-r)/rounds.length,y=v=>H-b-(v/max)*(H-t-b);let s='';
for(let v=0;v<=max;v+=5){s+='<line x1="'+l+'" x2="'+(W-r)+'" y1="'+y(v)+'" y2="'+y(v)+'" stroke="currentColor" stroke-opacity=".12"/><text x="'+(l-8)+'" y="'+(y(v)+4)+'" text-anchor="end" font-size="12" fill="currentColor" fill-opacity=".7">'+v+' s</text>';}
rounds.forEach((rd,i)=>{s+='<text x="'+x(i)+'" y="'+(H-10)+'" text-anchor="middle" font-size="12" fill="currentColor" fill-opacity=".7">'+rd+'</text>';});
const ends=[];
Object.keys(labels).forEach(n=>{const pts=pts0.filter(d=>d.runner===n);if(!pts.length)return;
s+='<polyline fill="none" stroke="'+colors[n]+'" stroke-width="2" stroke-opacity=".5" points="'+pts.map(d=>x(rounds.indexOf(d.round))+','+y(d.t)).join(' ')+'"/>';
pts.forEach(d=>{const cx=x(rounds.indexOf(d.round)),cy=y(d.t);s+=d.pass?'<circle cx="'+cx+'" cy="'+cy+'" r="4.5" fill="'+colors[n]+'"><title>'+labels[n]+', round '+d.round+': '+d.t+' s</title></circle>':'<path d="M'+(cx-6)+' '+(cy-6)+'l12 12m0-12l-12 12" stroke="'+colors[n]+'" stroke-width="3"><title>'+labels[n]+', round '+d.round+': failed</title></path>';});
ends.push({n,y:y(pts[pts.length-1].t)-10});});
ends.sort((a,b)=>a.y-b.y).forEach((e,i,arr)=>{if(i&&e.y-arr[i-1].y<15)e.y=arr[i-1].y+15;s+='<text x="'+(W-r)+'" y="'+e.y+'" text-anchor="end" font-size="12" font-weight="600" fill="'+colors[e.n]+'" stroke="var(--bg)" stroke-width="4" paint-order="stroke">'+labels[e.n]+'</text>';});
svg.innerHTML=s;};
const fitEl=document.getElementById('fitdata');const fit=fitEl&&JSON.parse(fitEl.textContent);
const drawFit=(svg)=>{const W=svg.clientWidth,H=svg.clientHeight,l=44,r=12,t=12,b=30;const N=fit.maxSteps;
const ends=Object.entries(fit.lines).map(([n,f])=>f.fixed+f.perStep*N);const max=Math.ceil(Math.max(...ends)/20)*20;
const x=v=>l+v/N*(W-l-r),y=v=>H-b-(v/max)*(H-t-b);let s='';
for(let v=0;v<=max;v+=20){s+='<line x1="'+l+'" x2="'+(W-r)+'" y1="'+y(v)+'" y2="'+y(v)+'" stroke="currentColor" stroke-opacity=".12"/><text x="'+(l-8)+'" y="'+(y(v)+4)+'" text-anchor="end" font-size="12" fill="currentColor" fill-opacity=".7">'+v+' s</text>';}
for(let v=0;v<=N;v+=20)s+='<text x="'+x(v)+'" y="'+(H-10)+'" text-anchor="middle" font-size="12" fill="currentColor" fill-opacity=".7">'+v+(v===N?' steps':'')+'</text>';
const lab=[];
Object.entries(fit.lines).forEach(([n,f])=>{s+='<line x1="'+x(0)+'" y1="'+y(f.fixed)+'" x2="'+x(N)+'" y2="'+y(f.fixed+f.perStep*N)+'" stroke="'+colors[n]+'" stroke-width="2"/>';
(fit.pts[n]||[]).forEach(([st,v])=>{s+='<circle cx="'+x(st)+'" cy="'+y(v)+'" r="3.5" fill="'+colors[n]+'" fill-opacity=".6"><title>'+labels[n]+', '+st+' steps: '+v+' s</title></circle>';});
lab.push({n,y:y(f.fixed+f.perStep*N)-8});});
lab.sort((a,b)=>a.y-b.y).forEach((e,i,arr)=>{if(i&&e.y-arr[i-1].y<15)e.y=arr[i-1].y+15;s+='<text x="'+(W-r)+'" y="'+e.y+'" text-anchor="end" font-size="12" font-weight="600" fill="'+colors[e.n]+'" stroke="var(--bg)" stroke-width="4" paint-order="stroke">'+labels[e.n]+'</text>';});
svg.innerHTML=s;};
const svgs=[...document.querySelectorAll('svg.chart:not(.fitchart)')];const fitSvgs=[...document.querySelectorAll('svg.fitchart')];
const ro=new ResizeObserver(()=>{svgs.forEach(draw);if(fit)fitSvgs.forEach(drawFit);});svgs.forEach(sv=>ro.observe(sv));fitSvgs.forEach(sv=>ro.observe(sv));
document.querySelectorAll('[data-copy]').forEach(b=>b.addEventListener('click',async()=>{try{await navigator.clipboard.writeText(b.nextElementSibling.textContent);b.textContent='Copied';}catch{b.textContent='Select and copy';}setTimeout(()=>b.textContent='Copy',1500);}));
}</script>
</body></html>
`;
fs.writeFileSync(path.join(outDir, "index.html"), html);
console.log(path.join(outDir, "index.html"));
