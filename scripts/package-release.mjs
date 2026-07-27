import { copyFile, mkdir, readFile, rm, writeFile } from "node:fs/promises";

const sourcePackage = JSON.parse(await readFile("package.json", "utf8"));
const releaseRoot = "release";
const releaseDir = `${releaseRoot}/logseq-nautilus`;

await rm(releaseDir, { recursive: true, force: true });
await mkdir(`${releaseDir}/dist`, { recursive: true });

const publicPackage = {
  name: sourcePackage.name,
  version: sourcePackage.version,
  description: sourcePackage.description,
  main: sourcePackage.main,
  logseq: sourcePackage.logseq,
  keywords: sourcePackage.keywords,
  license: sourcePackage.license,
};

await writeFile(`${releaseDir}/package.json`, `${JSON.stringify(publicPackage, null, 2)}\n`);

await Promise.all([
  copyFile("icon.svg", `${releaseDir}/icon.svg`),
  copyFile("LICENSE", `${releaseDir}/LICENSE`),
  copyFile("CHANGELOG.md", `${releaseDir}/CHANGELOG.md`),
  copyFile("README.md", `${releaseDir}/README.md`),
  copyFile("README.zh-TW.md", `${releaseDir}/README.zh-TW.md`),
  copyFile("dist/index.html", `${releaseDir}/dist/index.html`),
  copyFile("dist/main.js", `${releaseDir}/dist/main.js`),
]);

console.log(`Created ${releaseDir}`);
