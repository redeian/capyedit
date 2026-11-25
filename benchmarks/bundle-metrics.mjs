import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { performance } from "node:perf_hooks";
import { gzipSync } from "node:zlib";

function runBuildCommand(rootDir) {
  const started = performance.now();
  const npmCmd = process.platform === "win32" ? "npm.cmd" : "npm";
  execFileSync(npmCmd, ["run", "build"], {
    cwd: rootDir,
    stdio: "pipe",
    encoding: "utf8",
  });
  return Math.round((performance.now() - started) * 100) / 100;
}

export function collectBundleMetrics(rootDir, { runBuild = false } = {}) {
  const assetsDir = path.join(rootDir, "dist", "assets");
  let buildMs = null;

  if (runBuild || !existsSync(assetsDir)) {
    buildMs = runBuildCommand(rootDir);
  }

  if (!existsSync(assetsDir)) {
    throw new Error(`Bundle assets directory not found at ${assetsDir}`);
  }

  const chunks = readdirSync(assetsDir, { withFileTypes: true })
    .filter((entry) => entry.isFile() && /\.(js|css)$/.test(entry.name))
    .map((entry) => {
      const fullPath = path.join(assetsDir, entry.name);
      const buf = readFileSync(fullPath);
      const rawBytes = statSync(fullPath).size;
      const gzipBytes = gzipSync(buf, { level: 9 }).length;
      const ext = path.extname(entry.name).slice(1);
      return {
        name: entry.name,
        type: ext,
        rawBytes,
        gzipBytes,
      };
    })
    .sort((a, b) => b.rawBytes - a.rawBytes || a.name.localeCompare(b.name));

  const jsChunks = chunks.filter((c) => c.type === "js");
  const cssChunks = chunks.filter((c) => c.type === "css");
  const mainEntry = jsChunks.find((c) => /^index-.*\.js$/.test(c.name)) || null;

  const sumBy = (arr, key) => arr.reduce((sum, item) => sum + item[key], 0);

  return {
    buildMs,
    mainEntry,
    totalJsRawBytes: sumBy(jsChunks, "rawBytes"),
    totalJsGzipBytes: sumBy(jsChunks, "gzipBytes"),
    totalCssRawBytes: sumBy(cssChunks, "rawBytes"),
    totalCssGzipBytes: sumBy(cssChunks, "gzipBytes"),
    chunkCount: chunks.length,
    topChunks: chunks.slice(0, 10),
  };
}
