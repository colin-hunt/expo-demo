// Builds the PR comment rows for the three e2e jobs of pr-e2e.yml from the run's own
// job records (eas workflow:view) and the maestro job's JUnit report.
// Sets one step output per job: row_maestro_job, row_maestro_sim, row_ad_sim.
import { execFileSync } from "node:child_process";

const runUrl = process.env.WORKFLOW_URL;
const runId = runUrl.split("/").filter(Boolean).at(-1);
const run = JSON.parse(
  execFileSync("npx", ["--yes", "eas-cli@latest", "workflow:view", runId, "--json", "--non-interactive"], {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "inherit"],
  }),
);
const job = (key) => run.jobs.find((j) => j.key === key);

const seconds = (ms) => (ms > 0 ? `${(ms / 1000).toFixed(0)} s` : "–");
const jobTime = (j) => (j ? seconds(Date.parse(j.updatedAt) - Date.parse(j.createdAt)) : "–");
const verdict = { pass: "✅ pass", fail: "❌ fail", blocked: "⚠️ blocked" };

function setOutput(name, value) {
  execFileSync("set-output", [name, value], { stdio: "inherit" });
}

async function maestroFlowMs(j) {
  const report = j?.artifacts?.find((a) => a.filename?.endsWith(".xml"));
  if (!report) return 0;
  const xml = await (await fetch(report.downloadUrl)).text();
  const time = xml.match(/<testcase\b[^>]*\btime="([\d.]+)"/);
  return time ? Number(time[1]) * 1000 : 0;
}

const maestroJob = job("maestro_job");
const maestroJobStatus =
  maestroJob?.status === "SUCCESS" ? "pass" : maestroJob?.status === "SKIPPED" || !maestroJob ? null : "fail";
setOutput(
  "row_maestro_job",
  `| 1. Real Maestro, EAS Workflows \`type: maestro\` job | ${maestroJobStatus ? verdict[maestroJobStatus] : "⚠️ did not run"} | ${jobTime(maestroJob)} | ${seconds(await maestroFlowMs(maestroJob))} | [run page](${runUrl}): Screen Recording, Maestro Test Results, JUnit |`,
);

for (const [key, title, env] of [
  ["maestro_sim", "2. Maestro YAML on Expo Simulators", "MAESTRO_SIM"],
  ["ad_sim", "3. agent-device `.ad` on Expo Simulators", "AD_SIM"],
]) {
  const status = process.env[`${env}_STATUS`];
  const how = process.env[`${env}_HOW`];
  const session = process.env[`${env}_SESSION`];
  const evidence = [session && `[session page](${session})`, `[artifact](${runUrl})`].filter(Boolean).join(", ");
  setOutput(
    `row_${key}`,
    `| ${title}${how ? ` (${how})` : ""} | ${verdict[status] ?? "⚠️ did not run"} | ${jobTime(job(key))} | ${seconds(Number(process.env[`${env}_TEST_MS`]))} | ${evidence} |`,
  );
}
