// Builds the PR comment row for pr-e2e.yml's Maestro job from the run's own job record
// (eas workflow:view) and the job's JUnit report. Sets the step output `row`.
import { execFileSync } from "node:child_process";

const runUrl = process.env.WORKFLOW_URL;
const runId = runUrl.split("/").filter(Boolean).at(-1);
const run = JSON.parse(
  execFileSync("npx", ["--yes", "eas-cli@latest", "workflow:view", runId, "--json", "--non-interactive"], {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "inherit"],
  }),
);
const job = run.jobs.find((j) => j.key === "maestro");

const seconds = (ms) => (ms > 0 ? `${(ms / 1000).toFixed(0)} s` : "–");
const result = { SUCCESS: "✅ pass", FAILURE: "❌ fail" }[job?.status] ?? `⚠️ ${job?.status?.toLowerCase() ?? "did not run"}`;

async function flowMs() {
  const report = job?.artifacts?.find((a) => a.id === job.outputs?.test_report_artifact_id);
  if (!report) {
    console.error("No JUnit report artifact on the Maestro job.");
    return 0;
  }
  try {
    const res = await fetch(report.downloadUrl, { signal: AbortSignal.timeout(20000) });
    if (!res.ok) {
      console.error(`JUnit report download failed: HTTP ${res.status}`);
      return 0;
    }
    const time = (await res.text()).match(/<testcase\b[^>]*\btime="([\d.]+)"/);
    if (!time) console.error("JUnit report has no testcase time.");
    return time ? Number(time[1]) * 1000 : 0;
  } catch (error) {
    console.error(`JUnit report not read: ${error.message}`);
    return 0;
  }
}

const jobMs = job ? Date.parse(job.updatedAt) - Date.parse(job.createdAt) : 0;
const evidence = (job?.artifacts ?? []).map((a) => a.name).join(", ") || "none";
const row = `| ${result} | ${seconds(await flowMs())} | ${seconds(jobMs)} | [run page](${runUrl}): ${evidence} |`;
console.log(row);
execFileSync("set-output", ["row", row], { stdio: "inherit" });
