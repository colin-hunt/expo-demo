# Maestro vs agent-device benchmark

The same UI test on Baggins, run four ways on one iOS simulator, timed:

1. Classic Maestro: `maestro test flows/first-packing-list.yaml`
2. The same YAML through agent-device's Maestro layer: `agent-device test flows/first-packing-list.yaml --maestro`
3. agent-device's own script: `agent-device test flows/first-packing-list.ad`
4. e2e in its scripted mode (locators and `expect`, no agent steps, no model): `e2e/tests/first-packing-list.e2e.ts`

The test is `tasks/main.yaml` ("Make a first packing list", PR #152) without AI steps: from a fresh
install, create a trip named Beach Weekend with the Beach tag, and check that it opens with its suggested
packing items (Beach towel, Sunscreen, Swimsuit, "Lock in list (6)").

Results (2026-12-15, m6, iPhone 17 Pro simulator, iOS 27.2, slimmed; Maestro 2.14.0, agent-device 0.22.4,
e2e 0.26.1 with @e2e-dev/mobile 0.13.1 on agent-device 0.21.45). Two modes, 1 warm-up and 10 timed runs
per runner per mode, all four runners in the same rounds, order rotated, app reinstalled before every
run. Each run is split into five phases from the tools' own timestamps (`notes.html` says how):
a tool start-up, b driver/daemon start, c app launch to first screen, d test steps and checks, e shutdown.
Medians in seconds:

Cold (every driver and daemon stopped before each run):

| Runner                   | a    | b    | c    | d    | e    | Total | Pass  |
| ------------------------ | ---- | ---- | ---- | ---- | ---- | ----- | ----- |
| Classic Maestro          | 1.45 | 6.01 | 3.24 | 6.73 | 1.82 | 19.5  | 10/10 |
| agent-device `--maestro` | 0.24 | 0.24 | 3.22 | 8.71 | 0.44 | 12.8  | 10/10 |
| agent-device `.ad`       | 0.21 | 0.21 | 3.03 | 7.27 | 0.43 | 11.3  | 10/10 |
| e2e (scripted)           | 0.72 | 6.21 | 2.68 | 6.24 | 0.44 | 16.4  | 10/10 |

Warm (each tool keeps what its documented options allow; Maestro and e2e still start their XCTest
driver or runner in every run):

| Runner                   | a    | b     | c    | d    | e    | Total | Pass  |
| ------------------------ | ---- | ----- | ---- | ---- | ---- | ----- | ----- |
| Classic Maestro          | 2.19 | 10.38 | 4.27 | 7.27 | 1.99 | 27.1  | 10/10 |
| agent-device `--maestro` | 0.38 | 0.00  | 4.52 | 7.82 | 0.46 | 14.1  | 10/10 |
| agent-device `.ad`       | 0.27 | 0.00  | 3.23 | 4.86 | 0.43 | 9.1   | 10/10 |
| e2e (scripted)           | 0.90 | 6.52  | 3.17 | 6.51 | 0.51 | 17.3  | 9/10  |

The warm rounds ran at higher host load (median 12.8 vs 9.0), so compare runners within a mode. In warm
mode agent-device's runner was usually ended by a Maestro or e2e run just before it (one XCTest UI session
per simulator), so it started again in 8 of 10 `--maestro` and 3 of 10 `.ad` runs.

Each tool gets its own agent-device state folder (`AGENT_DEVICE_STATE_DIR`: `bench/.state/agent-device`,
`bench/.state/e2e`), and e2e's agent-device builds its runner under its own bundle id
(`AGENT_DEVICE_IOS_BUNDLE_ID=dev.bench.e2e.agentdevice.runner`).

The full page (stacked bars, per-run charts, videos, method) is `results/index.html`; `notes.html` holds
its method notes. `results/results-first-run-3-runners.json` and `results/results-second-run-4-runners.json`
are the earlier runs, which timed only the whole command.

## Run it

```sh
# build 156fc52a (preview-simulator profile), unpacked to bench/.build/
xcrun simctl create agent-bench-maestro-agent-device com.apple.CoreSimulator.SimDeviceType.iPhone-17-Pro com.apple.CoreSimulator.SimRuntime.iOS-27-2
simslim on <udid>
agent-device plugins add @agent-device/maestro && agent-device plugins add @agent-device/replay
(cd bench/e2e && npm ci)   # e2e 0.26.1, @e2e-dev/core 0.26.1, @e2e-dev/mobile 0.13.1, pinned
node bench/run.mjs --udid <udid> --app bench/.build/BagginsPreview.app --runs 10 --warmup 1 --modes cold,warm --maxLoad 10 --video
node bench/page.mjs
```

`results/videos/` is not committed (16 MB); `run.mjs --video` makes it again.

## App bug found on the way

Tapping Create while the Name field of New Trip still has focus can crash the app:
`NSInternalInconsistencyException: The first responder contained inside of a deleted section or item
refused to resign` (2 of 5 tries, under agent-device and agent-device `--maestro`). The flows create the
trip with Return from the Name field instead, so the benchmark measures the runners, not this crash.
