// One packing journey, written out as Maestro YAML and as an agent-device .ad script.
// Edit the steps here, then run `node e2e/journey.mjs` and commit both outputs.
import { writeFileSync } from "node:fs";

const APP = "lol.cloin.expodemo.preview";

const trips = [
  {
    tag: "🏖️, Beach",
    name: "Beach Weekend",
    suggested: ["Beach towel", "Flip flops", "Snorkel", "Sunscreen", "Swimsuit", "Sunglasses"],
    remove: "Snorkel",
    pack: ["Beach towel", "Sunscreen"],
    row: "Beach Weekend, Beach, Swimming, Warm Weather, 2/5, Forward",
  },
  {
    tag: "✈️, Air Travel",
    name: "Flight Out",
    suggested: ["Earplugs", "Eye mask", "Passport", "Power adapter", "Travel pillow"],
    remove: "Power adapter",
    pack: ["Passport", "Earplugs"],
    row: "Flight Out, Air Travel, 2/4, Forward",
  },
  {
    tag: "🥶, Cold Weather",
    name: "Ski Week",
    suggested: ["Beanie", "Ski gloves", "Ski jacket", "Ski pants"],
    count: 6,
    remove: "Ski pants",
    pack: ["Beanie", "Ski gloves"],
    row: "Ski Week, Cold Weather, 2/5, Forward",
  },
];

const catalogueItems = ["Dry bag", "Luggage tag", "Neck wallet"];

const unpackedRow = (item) => `Circle, ${item}, Decrease quantity, 1, Increase quantity`;
const packedRow = (item) => `selected, ${item}, Decrease quantity, 1, Increase quantity`;

const steps = [
  { launch: APP },
  { see: "No trips yet" },
];

trips.forEach((trip, i) => {
  const count = trip.count ?? trip.suggested.length;
  const left = count - 1;
  const stillUnpacked = trip.suggested.find((s) => s !== trip.remove && !trip.pack.includes(s));
  steps.push(
    { tap: "New trip", role: "button" },
    { settle: true },
    { tap: trip.tag },
    { tap: "Iceland Weekend", field: "text-field" },
    { type: trip.name },
    { enter: true },
    { see: trip.name },
    ...trip.suggested.map((s) => ({ see: `${s}, remove` })),
    { see: `Lock in list (${count})` },
    { tap: `${trip.remove}, remove` },
    { tap: "Remove", role: "button" },
    { see: `Lock in list (${left})` },
    { notSee: `${trip.remove}, remove` },
    { tap: `Lock in list (${left})` },
    { see: `0 of ${left} packed` },
    ...trip.pack.map((p) => ({ tap: unpackedRow(p) })),
    { see: `2 of ${left} packed` },
    { tap: "Unpacked", role: "button" },
    ...trip.pack.map((p) => ({ notSee: packedRow(p) })),
    { see: unpackedRow(stillUnpacked) },
    { tap: "All", role: "button" },
    { see: packedRow(trip.pack[0]) },
    { tap: "Trips", role: "button", selected: false },
    { see: trip.row },
    ...(i > 0 ? [{ see: trips[i - 1].row }] : []),
  );
});

for (const item of catalogueItems) {
  steps.push(
    { tap: "Items", role: "button" },
    { tap: "New item" },
    { tap: "Toothbrush", field: "text-field" },
    { type: item },
    { tap: "Save", role: "button" },
    { tap: "Search items, tags, and notes", field: "search" },
    { type: item.toLowerCase() },
    { see: `${item}, Untagged, Forward` },
    { tap: `${item}, Untagged, Forward` },
    { scroll: true },
    { scroll: true },
    { tap: "Delete item" },
    { tap: "Delete", role: "button" },
    { see: "No matches" },
    { tap: "Close", role: "button" },
    { tap: "Trips", role: "button" },
    ...trips.map((t) => ({ see: t.row })),
  );
}

const regex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const yamlString = (s) => JSON.stringify(s);

function maestro(step) {
  if (step.launch) return "- launchApp";
  if (step.see) return `- assertVisible: ${yamlString(regex(step.see))}`;
  if (step.notSee) return `- assertNotVisible: ${yamlString(regex(step.notSee))}`;
  if (step.tap && step.selected === false)
    return `- tapOn:\n    text: ${yamlString(regex(step.tap))}\n    selected: false`;
  if (step.tap) return `- tapOn: ${yamlString(regex(step.tap))}`;
  if (step.type) return `- inputText: ${yamlString(step.type)}`;
  if (step.enter) return "- pressKey: Enter";
  if (step.scroll) return "- scroll";
  if (step.settle) return "- waitForAnimationToEnd";
  throw new Error(`unknown step ${JSON.stringify(step)}`);
}

const adQuote = (s) => `"${s.replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"`;
function adSelector(step) {
  const parts = [];
  if (step.role) parts.push(`role="${step.role}"`);
  parts.push(`${step.field ? "text" : "label"}=${adQuote(step.tap ?? step.see ?? step.notSee)}`);
  if (step.selected === false) parts.push("selected=false");
  return adQuote(parts.join(" "));
}

const WAIT_MS = 10000;
function ad(step) {
  if (step.launch) return `open ${adQuote(step.launch)}`;
  if (step.see) return `wait ${adSelector(step)} ${WAIT_MS}`;
  if (step.notSee) return `wait absent ${adSelector(step)} ${WAIT_MS}`;
  if (step.tap && step.field)
    return `wait ${adQuote(`role="${step.field}"`)} ${WAIT_MS}\nwait stable 300 ${WAIT_MS}\npress ${adSelector(step)}`;
  if (step.tap) return `wait ${adSelector(step)} ${WAIT_MS}\npress ${adSelector(step)}`;
  if (step.type) return `type ${adQuote(step.type)}`;
  if (step.enter) return "keyboard enter";
  if (step.scroll) return "scroll down";
  if (step.settle) return `wait stable 300 ${WAIT_MS}`;
  throw new Error(`unknown step ${JSON.stringify(step)}`);
}

const header = `Generated by e2e/journey.mjs from ${steps.length} steps. Do not edit by hand.`;

writeFileSync(
  new URL("packing-journey.yaml", import.meta.url),
  [
    `# ${header}`,
    `appId: ${APP}`,
    "name: Packing journey",
    "---",
    ...steps.map(maestro),
    "",
  ].join("\n"),
);

writeFileSync(
  new URL("packing-journey.ad", import.meta.url),
  [`# ${header}`, "context platform=ios", ...steps.map(ad), ""].join("\n"),
);

console.log(`${steps.length} steps written to e2e/packing-journey.yaml and e2e/packing-journey.ad`);
