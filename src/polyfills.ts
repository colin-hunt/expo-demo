/**
 * Globals the static web render needs, installed before anything else runs.
 *
 * Expo Router renders every web route in Node to produce static HTML, and Node
 * has no `requestAnimationFrame`. `react-native-worklets` 0.13.0 — the version
 * SDK 58 pins — calls it unguarded from `flushUIQueue`, which `KeyboardProvider`
 * reaches as the tree mounts, so `expo export --platform web` dies on the first
 * route. Version 0.10.1 fell back to a timer when the global was missing; 0.12.2
 * and 0.13.0 both dropped that fallback. The fix (software-mansion/
 * react-native-reanimated#10667) is merged but not yet in a worklets release.
 * Delete this file, and its import, once a release includes it.
 *
 * Native and the browser both supply these already, so this is a no-op there.
 */

/** Roughly one frame at 60Hz. Nothing animates during a static render. */
const FRAME_MS = 16;

if (typeof globalThis.requestAnimationFrame !== 'function') {
  globalThis.requestAnimationFrame = (callback) =>
    setTimeout(() => callback(Date.now()), FRAME_MS) as unknown as number;
  globalThis.cancelAnimationFrame = (handle) => clearTimeout(handle);
}
