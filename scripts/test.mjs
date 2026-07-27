import { build } from "esbuild";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";

const tempDir = await mkdtemp(join(tmpdir(), "nautilus-tests-"));
const outfile = join(tempDir, "core.test.cjs");

try {
  await build({
    entryPoints: ["tests/core.test.ts"],
    outfile,
    bundle: true,
    format: "cjs",
    platform: "node",
    target: "node18",
    logLevel: "silent",
  });
  const result = spawnSync(process.execPath, [outfile], { stdio: "inherit" });
  if (result.error) throw result.error;
  process.exitCode = result.status ?? 1;
} finally {
  await rm(tempDir, { recursive: true, force: true });
}
