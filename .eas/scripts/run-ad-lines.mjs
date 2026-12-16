// Runs an .ad script one line at a time as plain agent-device commands, for a daemon
// that refuses `replay` because it lacks the @agent-device/replay plugin.
//
//   node run-ad-lines.mjs <script.ad> <deadline ms> [extra agent-device flags…]
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";

const [script, deadlineMs, ...extra] = process.argv.slice(2);
const deadline = Date.now() + Number(deadlineMs);

function words(line) {
  const out = [];
  const re = /"((?:[^"\\]|\\.)*)"|(\S+)/g;
  for (const m of line.matchAll(re)) {
    out.push(m[1] !== undefined ? m[1].replace(/\\(.)/g, "$1") : m[2]);
  }
  return out;
}

const lines = readFileSync(script, "utf8").split("\n");
for (const [i, line] of lines.entries()) {
  if (!line.trim() || line.startsWith("#") || line.startsWith("context ")) continue;
  const left = deadline - Date.now();
  if (left <= 0) {
    console.log(`✗ line ${i + 1}: deadline of ${deadlineMs} ms passed`);
    process.exit(1);
  }
  const r = spawnSync("agent-device", [...words(line), "--platform", "ios", ...extra], {
    encoding: "utf8",
    timeout: left,
  });
  if (r.status !== 0) {
    console.log(`✗ line ${i + 1}: ${line}\n${r.stdout ?? ""}${r.stderr ?? ""}${r.error ? r.error.message : ""}`);
    process.exit(1);
  }
  console.log(`✓ line ${i + 1}: ${line}`);
}
