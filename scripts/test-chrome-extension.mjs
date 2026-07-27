import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const root = path.resolve(import.meta.dirname, "..");
const extensionDirectory = path.join(root, "chrome-extension");
const manifest = JSON.parse(
  await readFile(path.join(extensionDirectory, "manifest.json"), "utf8"),
);

assert.equal(manifest.manifest_version, 3);
assert.equal(manifest.minimum_chrome_version, "114");
assert.deepEqual(manifest.permissions, ["sidePanel"]);
assert.deepEqual(manifest.optional_permissions, ["clipboardWrite"]);
assert.equal(manifest.side_panel.default_path, "sidepanel.html");
assert.equal(manifest.background.service_worker, "service-worker.js");
console.log("✓ uses a minimal Chrome 114+ Manifest V3 side-panel configuration");

const referencedFiles = new Set([
  manifest.side_panel.default_path,
  manifest.background.service_worker,
  ...Object.values(manifest.icons),
  ...Object.values(manifest.action.default_icon),
]);
await Promise.all(
  [...referencedFiles].map((file) => readFile(path.join(extensionDirectory, file))),
);
console.log("✓ includes every manifest-referenced extension asset");

for (const file of ["app.js", "styles.css", "translations.js"]) {
  const [webSource, extensionCopy] = await Promise.all([
    readFile(path.join(root, "html", file)),
    readFile(path.join(extensionDirectory, file)),
  ]);
  assert.deepEqual(extensionCopy, webSource, `${file} is out of sync; run npm run build:chrome`);
}
console.log("✓ keeps the extension's planner core synchronized with the web edition");

const html = await readFile(path.join(extensionDirectory, "sidepanel.html"), "utf8");
assert.match(html, /class="panel-tabs"/);
assert.match(html, /id="panel-agenda-list"/);
assert.match(html, /id="page-date-heading"/);
assert.doesNotMatch(html, /id="spiral-title"/);
assert.ok(
  html.indexOf('id="add-block"') < html.indexOf('id="completed-block-list"'),
  "completed blocks must render below Add block",
);
assert.doesNotMatch(html, /<script[^>]+src=["']https?:/i);
assert.doesNotMatch(html, /<iframe\b/i);
console.log("✓ ships local-only side-panel scripts with compact view navigation");

const extensionApp = await readFile(path.join(extensionDirectory, "app.js"), "utf8");
assert.match(extensionApp, /className = "block-delete"/);
assert.match(extensionApp, /formatDateHeading/);
assert.match(extensionApp, /copyEndOfDaySummary/);
assert.match(extensionApp, /targetList\.append\(row\)/);
console.log("✓ exposes localized date headings and direct block deletion");

const i18n = require(path.join(root, "html", "translations.js"));
const expectedKeys = Object.keys(i18n.dictionaries.en).sort();
for (const locale of i18n.supported) {
  assert.deepEqual(
    Object.keys(i18n.dictionaries[locale]).sort(),
    expectedKeys,
    `${locale} translation keys differ from English`,
  );
}
console.log("✓ includes matching strings for all five supported locales");

const planner = require(path.join(root, "html", "app.js"));
const normalized = planner.normalizeState({
  journals: {
    "2026-07-27": {
      blocks: [],
      notes: "Decision and handoff notes",
    },
  },
});
assert.equal(normalized.journals["2026-07-27"].notes, "Decision and handoff notes");
const carried = planner.carryOverBlocks([
  { id: "open", text: "TODO Continue this 30m", indent: 0 },
  { id: "done", text: "DONE Finished 20m d17:00", indent: 0 },
  { id: "meeting", text: "13:00-14:00 Review", indent: 0 },
]);
assert.deepEqual(carried.map((block) => block.text), ["TODO Continue this 30m"]);
console.log("✓ persists daily notes and carries only unfinished tasks forward");

for (const size of [16, 32, 48, 128]) {
  const png = await readFile(path.join(extensionDirectory, "icons", `icon-${size}.png`));
  assert.deepEqual([...png.subarray(0, 8)], [137, 80, 78, 71, 13, 10, 26, 10]);
  assert.equal(png.readUInt32BE(16), size);
  assert.equal(png.readUInt32BE(20), size);
}
console.log("✓ provides valid PNG icons at all Chrome manifest sizes");

console.log("\nChrome extension checks passed.");
