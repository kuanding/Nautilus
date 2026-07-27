import { copyFile, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import "./generate-extension-icons.mjs";

const root = path.resolve(import.meta.dirname, "..");
const webDirectory = path.join(root, "html");
const extensionDirectory = path.join(root, "chrome-extension");

await Promise.all([
  copyFile(path.join(webDirectory, "app.js"), path.join(extensionDirectory, "app.js")),
  copyFile(
    path.join(webDirectory, "translations.js"),
    path.join(extensionDirectory, "translations.js"),
  ),
  copyFile(path.join(webDirectory, "styles.css"), path.join(extensionDirectory, "styles.css")),
  copyFile(path.join(root, "LICENSE"), path.join(extensionDirectory, "LICENSE")),
]);

const tabBar = `
      <nav class="panel-tabs" role="tablist" aria-label="Nautilus views">
        <button
          class="panel-tab"
          id="blocks-tab"
          type="button"
          role="tab"
          aria-controls="block-editor-panel"
          aria-selected="true"
          data-panel-tab="blocks"
          data-i18n="blocksTab"
        >Blocks</button>
        <button
          class="panel-tab"
          id="spiral-tab"
          type="button"
          role="tab"
          aria-controls="spiral-visual-panel"
          aria-selected="false"
          data-panel-tab="spiral"
          data-i18n="spiralTab"
        >Spiral</button>
      </nav>
`;

const agenda = `
          <section class="panel-agenda" aria-labelledby="panel-agenda-title">
            <h3 id="panel-agenda-title">Schedule</h3>
            <div class="panel-agenda-list" id="panel-agenda-list"></div>
          </section>

`;

let html = await readFile(path.join(webDirectory, "index.html"), "utf8");
html = html
  .replace("<title>Nautilus", "<title>Nautilus Side Panel")
  .replace(
    '<link rel="stylesheet" href="./styles.css" />',
    '<link rel="stylesheet" href="./styles.css" />\n    <link rel="stylesheet" href="./sidepanel.css" />',
  )
  .replace(
    '<script src="./app.js" defer></script>',
    '<script src="./app.js" defer></script>\n    <script src="./sidepanel.js" defer></script>',
  )
  .replace("<body>", '<body class="extension-shell" data-panel-view="blocks">')
  .replace('<main class="workspace">', `${tabBar}\n      <main class="workspace">`)
  .replace(
    '<section class="editor-panel" aria-labelledby="page-date-heading">',
    '<section class="editor-panel" id="block-editor-panel" role="tabpanel" aria-labelledby="blocks-tab">',
  )
  .replace(
    '<section class="visual-panel" aria-labelledby="now-label">',
    '<section class="visual-panel" id="spiral-visual-panel" role="tabpanel" aria-labelledby="spiral-tab">',
  )
  .replace(
    '          <section class="work-notes" aria-labelledby="work-notes-title">',
    `${agenda}          <section class="work-notes" aria-labelledby="work-notes-title">`,
  );
html = html.replace(/[ \t]+$/gm, "");

await writeFile(path.join(extensionDirectory, "sidepanel.html"), html);
