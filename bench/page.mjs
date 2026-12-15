#!/usr/bin/env node
// Builds bench/results/index.html from results.json, the flows and the videos
// in bench/results/videos/ (loaded by relative path).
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

const ORDER = ["maestro", "agent-device-maestro", "agent-device-replay", "e2e"];
const COLORS = {
  maestro: "#7c3aed",
  "agent-device-maestro": "#0a7cff",
  "agent-device-replay": "#00a862",
  e2e: "#e8590c",
};
const SOURCES = {
  maestro: [
    "flows/first-packing-list.yaml",
    "maestro --device $UDID test first-packing-list.yaml",
  ],
  "agent-device-maestro": [
    "flows/first-packing-list.yaml",
    "agent-device replay first-packing-list.yaml --maestro --platform ios --udid $UDID --session bench-adm",
  ],
  "agent-device-replay": [
    "flows/first-packing-list.ad",
    "agent-device replay first-packing-list.ad --platform ios --udid $UDID --session bench-ad",
  ],
  e2e: [
    ["e2e/tests/first-packing-list.e2e.ts", "e2e/e2e.config.ts"],
    "cd bench/e2e && SIM_UDID=$UDID node_modules/.bin/e2e run",
  ],
};

const median = (xs) => {
  const s = [...xs].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};
const f1 = (x) => (x == null ? "–" : x.toFixed(1));

const timed = data.results.filter((r) => !r.warmup && !r.video);
const stats = ORDER.filter((n) => data.runners[n]).map((n) => {
  const rs = timed.filter((r) => r.runner === n);
  const pass = rs.filter((r) => r.pass);
  const t = pass.map((r) => r.testSeconds);
  const internal = pass.map((r) => r.internalSeconds).filter((x) => x != null);
  const warm = data.results.find((r) => r.runner === n && r.warmup);
  return {
    n,
    label: data.runners[n],
    runs: rs.length,
    passes: pass.length,
    median: t.length ? median(t) : null,
    min: t.length ? Math.min(...t) : null,
    max: t.length ? Math.max(...t) : null,
    internal: internal.length ? median(internal) : null,
    setup: median(rs.map((r) => r.setupSeconds)),
    teardown: median(rs.map((r) => r.teardownSeconds)),
    warm: warm?.testSeconds,
    warmPass: warm?.pass,
  };
});
const fastest = [...stats]
  .filter((s) => s.median != null)
  .sort((a, b) => a.median - b.median)[0];
const slowest = [...stats]
  .filter((s) => s.median != null)
  .sort((a, b) => b.median - a.median)[0];
const headline =
  fastest && slowest && fastest !== slowest
    ? `${esc(fastest.label)} ran the test in a median ${f1(fastest.median)} s, ${(slowest.median / fastest.median).toFixed(1)}× faster than ${esc(slowest.label)} (${f1(slowest.median)} s)`
    : "Three runners, one test";

const maxT = Math.max(...timed.map((r) => r.testSeconds)) * 1.08;
const rounds = [...new Set(timed.map((r) => r.round))].sort((a, b) => a - b);

const bars = stats
  .map(
    (s) =>
      `<div class="bar"><span class="bl">${esc(s.label)}</span><span class="track"><span class="range" style="left:${(s.min / maxT) * 100}%;width:${((s.max - s.min) / maxT) * 100}%;background:${COLORS[s.n]}33"></span><span class="fill" style="width:${(s.median / maxT) * 100}%;background:${COLORS[s.n]}"></span></span><b>${f1(s.median)} s</b></div>`,
  )
  .join("");

const table = stats
  .map(
    (s) =>
      `<tr><td><i style="background:${COLORS[s.n]}"></i>${esc(s.label)}</td><td>${f1(s.median)}</td><td>${f1(s.min)}</td><td>${f1(s.max)}</td><td>${s.passes}/${s.runs}</td><td>${f1(s.internal)}</td><td>${f1(s.setup)}</td><td>${f1(s.teardown)}</td><td>${f1(s.warm)}${s.warmPass === false ? " ✗" : ""}</td></tr>`,
  )
  .join("");

const runRows = timed
  .map(
    (r) =>
      `<tr><td>${r.round}</td><td>${esc(data.runners[r.runner])}</td><td>${r.pass ? "pass" : '<b class="bad">fail</b>'}</td><td>${f1(r.testSeconds)}</td><td>${f1(r.internalSeconds)}</td><td>${f1(r.setupSeconds)}</td><td>${f1(r.teardownSeconds)}</td><td>${r.loadAvg1m}${r.loadAvg1mEnd != null ? ` → ${r.loadAvg1mEnd}` : ""}</td><td>${esc(r.failure ?? "")}</td></tr>`,
  )
  .join("");

const videos = ORDER.filter((n) =>
  fs.existsSync(path.join(outDir, "videos", `${n}.mp4`)),
)
  .map((n) => {
    const v = data.results.find((r) => r.runner === n && r.video);
    return `<figure><video src="videos/${n}.mp4" controls muted playsinline preload="metadata"></video><figcaption><i style="background:${COLORS[n]}"></i>${esc(data.runners[n])}<br><span>${v ? `${f1(v.testSeconds)} s, ${v.pass ? "pass" : "fail"}` : ""}</span></figcaption></figure>`;
  })
  .join("");

const sources = ORDER.filter((n) => data.runners[n])
  .map((n) => {
    const [files, cmd] = SOURCES[n];
    const pres = [files]
      .flat()
      .map((file) => {
        const src = fs.readFileSync(path.join(benchDir, file), "utf8");
        return `<p><code>${esc(file)}</code></p><div class="cp"><button type="button" data-copy>Copy</button><pre>${esc(src)}</pre></div>`;
      })
      .join("");
    return `<section class="src"><h3><i style="background:${COLORS[n]}"></i>${esc(data.runners[n])}</h3><p><code>${esc(cmd)}</code></p>${pres}</section>`;
  })
  .join("");

const v = data.versions;
const sim = data.simulator ?? {};
const runtime = (sim.runtime ?? "")
  .replace("com.apple.CoreSimulator.SimRuntime.", "")
  .replace(/-/g, " ")
  .replace(/^iOS (\d+) (\d+)/, "iOS $1.$2");

const html = `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Maestro vs agent-device</title>
<meta name="claude:search" content="A benchmark page that compares three ways to run the same iOS UI test: classic Maestro, a Maestro flow run by agent-device, and a native agent-device replay script. It shows a summary table of median, minimum and maximum test times and pass rates, a bar chart, a per-run dot chart, three recordings side by side, the test sources and method notes.">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;600&family=Space+Grotesk:wght@500;700&display=swap" rel="stylesheet">
<style>
:root{color-scheme:light dark;--bg:light-dark(#fff,#07130d);--ink:light-dark(#0b0b10,#eef3f0);--mute:light-dark(#5b6168,#9fb0a7);--line:light-dark(#e3e6e8,#1f3229);--band:light-dark(#00a862,#0b5c37);--mist:light-dark(#eafaf2,#0c1f16);--bad:light-dark(#c2261b,#ff7b70)}
:root[data-theme=light]{color-scheme:light}:root[data-theme=dark]{color-scheme:dark}
*{box-sizing:border-box;min-width:0}
body{margin:0;background:var(--bg);color:var(--ink);font:16px/1.55 Inter,system-ui,sans-serif;overflow-x:clip}
h1,h2,h3{font-family:"Space Grotesk",Inter,sans-serif;line-height:1.05;margin:0 0 .5em}
h1{font-size:clamp(30px,4.4vw,50px);font-weight:700;max-width:22ch}
h2{font-size:clamp(24px,3vw,34px);font-weight:700}h3{font-size:19px;font-weight:500;display:flex;align-items:center;gap:.5em}
.band{padding-block:clamp(28px,4vw,64px);padding-left:max(5vw,16px);padding-right:max(5vw,16px)}
.in{max-width:1240px;margin:0 auto}
.hero{background:var(--band);color:#fff}.hero p{max-width:68ch;margin:0 0 1.2em;color:#eafaf2}
.bars{display:grid;gap:14px;margin-top:24px}
.bar{display:grid;grid-template-columns:minmax(0,13em) minmax(0,1fr) 5em;align-items:center;gap:12px;font-weight:600}
.track{position:relative;height:30px;background:#ffffff22;border-radius:4px}
.fill{position:absolute;left:0;top:7px;height:16px;border-radius:3px;border:2px solid #fff}
.range{position:absolute;top:0;height:30px}
.bar b{font:700 22px "Space Grotesk",sans-serif;text-align:end}
.key{font-size:14px;color:#d9f5e6;margin-top:10px}
table{border-collapse:collapse;width:100%;font-variant-numeric:tabular-nums}
th,td{padding:8px 10px;border-bottom:1px solid var(--line);text-align:end;vertical-align:top}th:first-child,td:first-child{text-align:start}
th{font-weight:600;color:var(--mute);font-size:14px}td:first-child{white-space:nowrap}
td i,h3 i,figcaption i{display:inline-block;width:12px;height:12px;border-radius:2px;margin-right:8px;vertical-align:-1px;flex:none}
.bad{color:var(--bad)}
.scroll,pre{overflow-x:auto}
.mist{background:var(--mist)}
#chart{width:100%;height:300px;display:block}
.vids{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,240px),1fr));gap:20px}
figure{margin:0}video{width:100%;max-height:620px;background:#000;border-radius:10px;display:block}
figcaption{font-weight:600;margin-top:8px}figcaption span{font-weight:400;color:var(--mute)}
.srcs{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,340px),1fr));gap:24px}
pre{background:light-dark(#f4f6f5,#0f1d16);border:1px solid var(--line);border-radius:8px;padding:14px;font:13px/1.5 ui-monospace,Menlo,monospace;margin:0}
.cp{position:relative}.cp button{position:absolute;right:8px;top:8px;min-height:36px;padding:0 12px;border:1px solid var(--line);background:var(--bg);color:var(--ink);border-radius:6px;font:600 13px Inter,sans-serif;cursor:pointer}
button:focus-visible{outline:3px solid var(--band);outline-offset:2px}
code{overflow-wrap:anywhere;font-size:14px}
.facts{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,260px),1fr));gap:8px 32px}.facts div{border-top:1px solid var(--line);padding-top:8px}.facts dt{color:var(--mute);font-size:14px}.facts dd{margin:0}
.notes{max-width:78ch}.notes li{margin-bottom:.5em}
@media(max-width:600px){table{font-size:13px}.bar{grid-template-columns:minmax(0,1fr) 4.5em}.bar .track{grid-column:1/-1;grid-row:2}.stack thead{display:none}.stack tr{display:grid;padding-block:10px}.stack td{display:flow-root;border:0;padding:3px 0;padding-inline-start:8em;text-align:start}.stack td::before{content:attr(data-l);float:inline-start;width:7.5em;margin-inline-start:-8em;white-space:normal;color:var(--mute)}.stack td:empty{display:none}}
</style><script>new MutationObserver(()=>{for(const c of document.querySelectorAll('.stack td:not([data-l])')){let i=0,p=c;while(p=p.previousElementSibling)i+=p.colSpan;c.dataset.l=c.closest('table').rows[0].cells[i]?.textContent||''}}).observe(document,{childList:true,subtree:true})</script></head>
<body>
<header class="band hero"><div class="in">
<h1>${headline}</h1>
<p>One UI test on the Baggins app (colin-hunt/expo-demo, build <a style="color:#fff" href="https://expo.dev/accounts/cloin/projects/expo-demo/builds/156fc52a-35d8-4406-9e8d-47b2f1cdc98e">156fc52a</a>, commit 128953e): from a fresh install, create a weekend beach trip with the Beach tag and check that it opens with its suggested packing items. Each runner ran it ${stats[0]?.runs ?? 0} times on the same simulator, after one warm-up run. Times are the wall time of the runner's CLI process.</p>
<div class="bars">${bars}</div>
<p class="key">Bar: median test time of the passing runs. Pale band: min to max.</p>
</div></header>

<section class="band"><div class="in">
<h2>Summary</h2>
<div class="scroll"><table class="stack"><thead><tr><th>Runner</th><th>Median (s)</th><th>Min (s)</th><th>Max (s)</th><th>Pass</th><th>Runner's own step time (s)</th><th>Setup (s)</th><th>Teardown (s)</th><th>Warm-up run (s)</th></tr></thead><tbody>${table}</tbody></table></div>
<p style="color:var(--mute);font-size:14px">Median, min and max use passing timed runs only. "Runner's own step time" is the time agent-device reports for its replay steps (Maestro prints none). Setup is the reinstall of the app before every run (same for all). Teardown closes what the runner left open and stops the app.</p>
</div></section>

<section class="band mist"><div class="in">
<h2>Every run</h2>
<svg id="chart" role="img" aria-label="Test time of every timed run, by round and runner"></svg>
<details><summary>Run table</summary><div class="scroll"><table class="stack"><thead><tr><th>Round</th><th>Runner</th><th>Result</th><th>Test (s)</th><th>Own step time (s)</th><th>Setup (s)</th><th>Teardown (s)</th><th>Host load (1 min)</th><th>Failure</th></tr></thead><tbody>${runRows}</tbody></table></div></details>
</div></section>

<section class="band"><div class="in">
<h2>Recordings</h2>
<p>One extra run per runner, recorded with <code>xcrun simctl io recordVideo</code>, the same recorder for all four. Times include the recorder's overhead.</p>
<div class="vids">${videos}</div>
</div></section>

<section class="band mist"><div class="in">
<h2>Test source</h2>
<div class="srcs">${sources}</div>
</div></section>

<section class="band"><div class="in">
<h2>Setup and method</h2>
<dl class="facts">
<div><dt>Maestro</dt><dd>${esc(v.maestro)}</dd></div>
<div><dt>agent-device</dt><dd>${esc(v.agentDevice)}; plugins ${esc(v.agentDevicePlugins.filter((l) => l.startsWith("@")).join(", "))}</dd></div>
${v.e2e ? `<div><dt>e2e</dt><dd>${esc(v.e2e)}; ${esc(v.e2ePackages.join(", "))} (from npm)</dd></div>` : ""}
<div><dt>Simulator</dt><dd>${esc(sim.name ?? "")}: ${esc(sim.deviceTypeIdentifier?.split(".").pop()?.replace(/-/g, " ") ?? "")}, ${esc(runtime)}, slimmed (simslim)</dd></div>
<div><dt>Host</dt><dd>${esc(v.host)} (Mac mini, ${esc(v.cpu)}), macOS ${esc(v.macOS)}, ${esc(v.xcode)}</dd></div>
<div><dt>App</dt><dd>lol.cloin.expodemo.preview, EAS preview-simulator build 156fc52a</dd></div>
<div><dt>Generated</dt><dd>${esc(data.generatedAt)}</dd></div>
</dl>
<div class="notes">${notes}</div>
</div></section>

<script>{
const runs=${JSON.stringify(timed.map((r) => ({ round: r.round, runner: r.runner, t: r.testSeconds, pass: r.pass })))};
const colors=${JSON.stringify(COLORS)};const labels=${JSON.stringify(data.runners)};const rounds=${JSON.stringify(rounds)};
const svg=document.getElementById('chart');
const draw=()=>{const W=svg.clientWidth,H=svg.clientHeight,l=44,r=12,t=12,b=34;
const max=Math.ceil(Math.max(...runs.map(d=>d.t))*1.1);const x=i=>l+(i+.5)*(W-l-r)/rounds.length,y=v=>H-b-(v/max)*(H-t-b);
const ink=getComputedStyle(document.body).color;let s='';
for(let v=0;v<=max;v+=max>40?10:5){s+='<line x1="'+l+'" x2="'+(W-r)+'" y1="'+y(v)+'" y2="'+y(v)+'" stroke="currentColor" stroke-opacity=".12"/><text x="'+(l-8)+'" y="'+(y(v)+4)+'" text-anchor="end" font-size="12" fill="currentColor" fill-opacity=".7">'+v+' s</text>';}
rounds.forEach((rd,i)=>{s+='<text x="'+x(i)+'" y="'+(H-12)+'" text-anchor="middle" font-size="12" fill="currentColor" fill-opacity=".7">'+rd+'</text>';});
Object.keys(labels).forEach((n,k)=>{const pts=runs.filter(d=>d.runner===n);
s+='<polyline fill="none" stroke="'+colors[n]+'" stroke-width="2" stroke-opacity=".5" points="'+pts.map(d=>x(rounds.indexOf(d.round))+','+y(d.t)).join(' ')+'"/>';
pts.forEach(d=>{const cx=x(rounds.indexOf(d.round)),cy=y(d.t);s+=d.pass?'<circle cx="'+cx+'" cy="'+cy+'" r="5" fill="'+colors[n]+'"><title>'+labels[n]+', round '+d.round+': '+d.t+' s</title></circle>':'<path d="M'+(cx-6)+' '+(cy-6)+'l12 12m0-12l-12 12" stroke="'+colors[n]+'" stroke-width="3"><title>'+labels[n]+', round '+d.round+': failed after '+d.t+' s</title></path>';});
});
const ends=Object.keys(labels).map(n=>{const p=runs.filter(d=>d.runner===n);return{n,y:y(p[p.length-1].t)-12};}).sort((a,b)=>a.y-b.y);
ends.forEach((e,i)=>{if(i&&e.y-ends[i-1].y<15)e.y=ends[i-1].y+15;s+='<text x="'+(W-r)+'" y="'+e.y+'" text-anchor="end" font-size="12" font-weight="600" fill="'+colors[e.n]+'" stroke="var(--mist)" stroke-width="4" paint-order="stroke">'+labels[e.n]+'</text>';});
s+='<text x="'+l+'" y="'+(H-0)+'" font-size="12" fill="currentColor" fill-opacity=".7">round</text>';
svg.innerHTML=s;};
const ro=new ResizeObserver(draw);ro.observe(svg);
document.querySelectorAll('[data-copy]').forEach(b=>b.addEventListener('click',async()=>{try{await navigator.clipboard.writeText(b.nextElementSibling.textContent);b.textContent='Copied';}catch{b.textContent='Select and copy';}setTimeout(()=>b.textContent='Copy',1500);}));
}</script>
</body></html>
`;
fs.writeFileSync(path.join(outDir, "index.html"), html);
console.log(path.join(outDir, "index.html"));
