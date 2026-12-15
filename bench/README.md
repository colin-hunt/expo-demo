# Maestro vs agent-device benchmark

The same UI test on Baggins, run three ways on one iOS simulator, timed:

1. Classic Maestro: `maestro test flows/first-packing-list.yaml`
2. The same YAML through agent-device's Maestro layer: `agent-device replay flows/first-packing-list.yaml --maestro`
3. agent-device's own replay script: `agent-device replay flows/first-packing-list.ad`

The test is `tasks/main.yaml` ("Make a first packing list", PR #152) without AI steps: from a fresh
install, create a trip named Beach Weekend with the Beach tag, and check that it opens with its suggested
packing items (Beach towel, Sunscreen, Swimsuit, "Lock in list (6)").

Results (2026-12-15, m6, iPhone 17 Pro simulator, iOS 27.2, slimmed; Maestro 2.14.0, agent-device 0.22.4):

| Runner                    | Median | Min    | Max    | Pass  |
| ------------------------- | ------ | ------ | ------ | ----- |
| Classic Maestro           | 18.5 s | 16.3 s | 20.9 s | 10/10 |
| agent-device `--maestro`  | 12.3 s | 10.6 s | 13.7 s | 10/10 |
| agent-device `.ad` replay | 11.4 s | 10.3 s | 13.1 s | 10/10 |

The full page (chart, videos, method) is `results/index.html`; `notes.html` holds its method notes.

## Run it

```sh
# build 156fc52a (preview-simulator profile), unpacked to bench/.build/
xcrun simctl create agent-bench-maestro-agent-device com.apple.CoreSimulator.SimDeviceType.iPhone-17-Pro com.apple.CoreSimulator.SimRuntime.iOS-27-2
simslim on <udid>
agent-device plugins add @agent-device/maestro && agent-device plugins add @agent-device/replay
node bench/run.mjs --udid <udid> --app bench/.build/BagginsPreview.app --runs 10 --warmup 1 --video
node bench/page.mjs
```

`results/videos/` is not committed (16 MB); `run.mjs --video` makes it again.

## App bug found on the way

Tapping Create while the Name field of New Trip still has focus can crash the app:
`NSInternalInconsistencyException: The first responder contained inside of a deleted section or item
refused to resign` (2 of 5 tries, under agent-device and agent-device `--maestro`). The flows create the
trip with Return from the Name field instead, so the benchmark measures the runners, not this crash.
