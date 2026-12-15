# Maestro vs agent-device benchmark

The same UI test on Baggins, run four ways on one iOS simulator, timed:

1. Classic Maestro: `maestro test flows/first-packing-list.yaml`
2. The same YAML through agent-device's Maestro layer: `agent-device replay flows/first-packing-list.yaml --maestro`
3. agent-device's own replay script: `agent-device replay flows/first-packing-list.ad`
4. e2e in its scripted mode (locators and `expect`, no agent steps, no model): `e2e/tests/first-packing-list.e2e.ts`

The test is `tasks/main.yaml` ("Make a first packing list", PR #152) without AI steps: from a fresh
install, create a trip named Beach Weekend with the Beach tag, and check that it opens with its suggested
packing items (Beach towel, Sunscreen, Swimsuit, "Lock in list (6)").

Results (2026-12-15, m6, iPhone 17 Pro simulator, iOS 27.2, slimmed; all four runners in the same
rounds; Maestro 2.14.0, agent-device 0.22.4, e2e 0.26.1 with @e2e-dev/mobile 0.13.1 on agent-device 0.21.45):

| Runner                    | Median | Min    | Max    | Pass  |
| ------------------------- | ------ | ------ | ------ | ----- |
| Classic Maestro           | 16.8 s | 14.4 s | 18.4 s | 10/10 |
| agent-device `--maestro`  | 11.6 s | 10.5 s | 12.2 s | 10/10 |
| agent-device `.ad` replay | 10.9 s | 10.4 s | 12.3 s | 10/10 |
| e2e (scripted)            | 15.1 s | 13.8 s | 19.3 s | 10/10 |

The full page (chart, videos, method) is `results/index.html`; `notes.html` holds its method notes.
`results/results-first-run-3-runners.json` is the first run, before e2e was added.

## Run it

```sh
# build 156fc52a (preview-simulator profile), unpacked to bench/.build/
xcrun simctl create agent-bench-maestro-agent-device com.apple.CoreSimulator.SimDeviceType.iPhone-17-Pro com.apple.CoreSimulator.SimRuntime.iOS-27-2
simslim on <udid>
agent-device plugins add @agent-device/maestro && agent-device plugins add @agent-device/replay
(cd bench/e2e && npm ci)   # e2e 0.26.1, @e2e-dev/core 0.26.1, @e2e-dev/mobile 0.13.1, pinned
node bench/run.mjs --udid <udid> --app bench/.build/BagginsPreview.app --runs 10 --warmup 1 --video
node bench/page.mjs
```

`results/videos/` is not committed (16 MB); `run.mjs --video` makes it again.

## App bug found on the way

Tapping Create while the Name field of New Trip still has focus can crash the app:
`NSInternalInconsistencyException: The first responder contained inside of a deleted section or item
refused to resign` (2 of 5 tries, under agent-device and agent-device `--maestro`). The flows create the
trip with Return from the Name field instead, so the benchmark measures the runners, not this crash.
