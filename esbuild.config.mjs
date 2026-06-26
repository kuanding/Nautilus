import { build, context } from "esbuild";
import { copyFile, mkdir } from "node:fs/promises";

async function copyUnpackedFiles() {
  await mkdir("logseq-unpacked/dist", { recursive: true });
  await Promise.all([
    copyFile("package.json", "logseq-unpacked/package.json"),
    copyFile("icon.svg", "logseq-unpacked/icon.svg"),
    copyFile("dist/index.html", "logseq-unpacked/dist/index.html"),
    copyFile("dist/main.js", "logseq-unpacked/dist/main.js"),
  ]);
}

const opts = {
  entryPoints: ["src/main.ts"],
  bundle: true,
  outfile: "dist/main.js",
  format: "iife",
  platform: "browser",
  target: "es2018",
  sourcemap: true,
  logLevel: "info",
  plugins: [
    {
      name: "copy-unpacked-files",
      setup(build) {
        build.onEnd(async (result) => {
          if (result.errors.length === 0) await copyUnpackedFiles();
        });
      },
    },
  ],
};

if (process.argv.includes("--watch")) {
  const ctx = await context(opts);
  await ctx.watch();
  console.log("watching…");
} else {
  await build(opts);
}
