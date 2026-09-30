import { performance } from "node:perf_hooks";
import { spawn } from "node:child_process";

const started = performance.now();
const child = spawn(process.execPath, ["dist/index.js", "--help"], {
  stdio: "ignore",
});

child.on("close", (code) => {
  const coldStartMs = Math.round(performance.now() - started);
  process.stdout.write(
    `${JSON.stringify({
      command: "api-quick --help",
      coldStartMs,
      exitCode: code,
      node: process.version,
      platform: process.platform,
      measuredAt: new Date().toISOString(),
    })}\n`,
  );
});
