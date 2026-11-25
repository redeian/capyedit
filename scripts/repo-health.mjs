#!/usr/bin/env node

import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";

const ROOT = process.cwd();
const HOTSPOT_WARNING_LOC = 500;
const HOTSPOT_CRITICAL_LOC = 1000;
const BUNDLE_MAIN_LIMIT_BYTES = 1024 * 1024;
const DOC_DRIFT_WARN_COMMITS = 5;

function toPosix(relPath) {
  return relPath.split(path.sep).join("/");
}

function walkFiles(dirPath, filterFn, acc = []) {
  if (!existsSync(dirPath)) return acc;
  const entries = readdirSync(dirPath, { withFileTypes: true });
  for (const entry of entries) {
    const fullPath = path.join(dirPath, entry.name);
    if (entry.isDirectory()) {
      walkFiles(fullPath, filterFn, acc);
    } else if (entry.isFile() && filterFn(fullPath)) {
      acc.push(fullPath);
    }
  }
  return acc;
}

function countLines(filePath) {
  const content = readFileSync(filePath, "utf8");
  if (content.length === 0) return 0;
  return content.split(/\r?\n/).length;
}

function formatBytes(bytes) {
  if (bytes >= 1024 * 1024) {
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  }
  if (bytes >= 1024) {
    return `${(bytes / 1024).toFixed(1)} KB`;
  }
  return `${bytes} B`;
}

function isSourceCodeFile(filePath) {
  const rel = toPosix(path.relative(ROOT, filePath));
  if (rel.startsWith("src/test/")) return false;
  if (/\.test\.(ts|tsx)$/.test(rel)) return false;
  if (/\.d\.ts$/.test(rel)) return false;
  return /\.(ts|tsx|rs)$/.test(rel);
}

function collectHotspotsAndHygiene() {
  const sourceRoots = [path.join(ROOT, "src"), path.join(ROOT, "src-tauri", "src")];
  const files = sourceRoots.flatMap((dir) => walkFiles(dir, isSourceCodeFile));

  const hotspots = [];
  let fontsDataAsset = null;
  let todoCount = 0;
  let fixmeCount = 0;

  for (const filePath of files) {
    const rel = toPosix(path.relative(ROOT, filePath));
    const content = readFileSync(filePath, "utf8");
    const bytes = statSync(filePath).size;

    if (rel === "src/lib/fonts.data.ts") {
      fontsDataAsset = {
        path: rel,
        bytes,
        formattedSize: formatBytes(bytes),
      };
      continue;
    }

    const lines = content.length === 0 ? 0 : content.split(/\r?\n/).length;
    if (lines >= HOTSPOT_WARNING_LOC) {
      hotspots.push({
        path: rel,
        lines,
        bytes,
        severity: lines >= HOTSPOT_CRITICAL_LOC ? "critical" : "warning",
      });
    }

    const todoMatches = content.match(/\bTODO\b/g);
    const fixmeMatches = content.match(/\bFIXME\b/g);
    if (todoMatches) todoCount += todoMatches.length;
    if (fixmeMatches) fixmeCount += fixmeMatches.length;
  }

  hotspots.sort((a, b) => b.lines - a.lines || a.path.localeCompare(b.path));

  const unitTestFiles = walkFiles(path.join(ROOT, "src"), (f) =>
    /\.test\.(ts|tsx)$/.test(f),
  ).length;
  const e2eTestFiles = walkFiles(path.join(ROOT, "e2e"), (f) =>
    /\.spec\.ts$/.test(f),
  ).length;

  return {
    hotspots,
    fontsDataAsset,
    hygiene: {
      todoCount,
      fixmeCount,
      unitTestFiles,
      e2eTestFiles,
    },
  };
}

function collectUntestedModules() {
  const targetDirs = [
    path.join(ROOT, "src", "lib"),
    path.join(ROOT, "src", "hooks"),
    path.join(ROOT, "src", "extensions"),
  ];
  const untested = [];

  for (const dir of targetDirs) {
    if (!existsSync(dir)) continue;
    const files = walkFiles(dir, (f) => {
      const rel = toPosix(path.relative(ROOT, f));
      if (/\.test\.(ts|tsx)$/.test(rel)) return false;
      if (/\.d\.ts$/.test(rel)) return false;
      if (/\.data\.(ts|tsx)$/.test(rel)) return false;
      return /\.(ts|tsx)$/.test(rel);
    });

    for (const filePath of files) {
      const dirName = path.dirname(filePath);
      const base = path.basename(filePath, path.extname(filePath));
      const hasTsTest = existsSync(path.join(dirName, `${base}.test.ts`));
      const hasTsxTest = existsSync(path.join(dirName, `${base}.test.tsx`));
      if (!hasTsTest && !hasTsxTest) {
        untested.push({
          path: toPosix(path.relative(ROOT, filePath)),
          lines: countLines(filePath),
        });
      }
    }
  }

  untested.sort((a, b) => b.lines - a.lines || a.path.localeCompare(b.path));
  return untested;
}

function collectBundleSnapshot() {
  const assetsDir = path.join(ROOT, "dist", "assets");
  if (!existsSync(assetsDir)) {
    return {
      bundleBuilt: false,
      mainEntryChunk: null,
      mainEntryOverLimit: false,
      topAssets: [],
    };
  }

  const assetEntries = readdirSync(assetsDir, { withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => {
      const fullPath = path.join(assetsDir, entry.name);
      const bytes = statSync(fullPath).size;
      return {
        name: entry.name,
        bytes,
        formattedSize: formatBytes(bytes),
      };
    })
    .sort((a, b) => b.bytes - a.bytes || a.name.localeCompare(b.name));

  const mainEntryChunk =
    assetEntries.find((asset) => /^index-.*\.js$/.test(asset.name)) || null;

  return {
    bundleBuilt: true,
    mainEntryChunk,
    mainEntryOverLimit: Boolean(
      mainEntryChunk && mainEntryChunk.bytes > BUNDLE_MAIN_LIMIT_BYTES,
    ),
    topAssets: assetEntries.slice(0, 8),
  };
}

function runGit(args) {
  return execFileSync("git", args, {
    cwd: ROOT,
    encoding: "utf8",
    stdio: ["ignore", "pipe", "ignore"],
  }).trim();
}

function collectDocDrift() {
  const docFiles = ["PRD.md", "CHANGELOG.md"];
  const results = [];

  for (const docFile of docFiles) {
    const fullPath = path.join(ROOT, docFile);
    if (!existsSync(fullPath)) {
      results.push({ file: docFile, exists: false, lastCommitDate: null, commitsBehind: null });
      continue;
    }

    try {
      const logLine = runGit(["log", "-1", "--format=%H|%cs", "--", docFile]);
      if (!logLine) {
        results.push({ file: docFile, exists: true, lastCommitDate: null, commitsBehind: null });
        continue;
      }
      const [hash, date] = logLine.split("|");
      const countRaw = runGit(["rev-list", "--count", `${hash}..HEAD`]);
      const commitsBehind = Number.parseInt(countRaw, 10);
      results.push({
        file: docFile,
        exists: true,
        lastCommitHash: hash.slice(0, 7),
        lastCommitDate: date,
        commitsBehind: Number.isNaN(commitsBehind) ? null : commitsBehind,
      });
    } catch {
      results.push({
        file: docFile,
        exists: true,
        lastCommitDate: null,
        commitsBehind: null,
      });
    }
  }

  return results;
}

function toPackageName(specifier) {
  if (!specifier || specifier.startsWith(".") || specifier.startsWith("/")) {
    return null;
  }
  if (specifier.startsWith("@")) {
    const parts = specifier.split("/");
    return parts.length >= 2 ? `${parts[0]}/${parts[1]}` : specifier;
  }
  return specifier.split("/")[0];
}

function collectDependencyHygiene() {
  const pkgPath = path.join(ROOT, "package.json");
  const pkg = JSON.parse(readFileSync(pkgPath, "utf8"));
  const runtimeDeps = Object.keys(pkg.dependencies ?? {});

  const scanFiles = [
    ...walkFiles(path.join(ROOT, "src"), (f) => /\.(ts|tsx|css)$/.test(f)),
    path.join(ROOT, "index.html"),
    path.join(ROOT, "vite.config.ts"),
  ].filter((f) => existsSync(f));

  const referencedPackages = new Set();
  const importPattern =
    /(?:from\s+|import\s*\(\s*|import\s+|@import\s+)["']([^"'\n]+)["']/g;

  for (const filePath of scanFiles) {
    const content = readFileSync(filePath, "utf8");
    for (const match of content.matchAll(importPattern)) {
      const pkgName = toPackageName(match[1]);
      if (pkgName) referencedPackages.add(pkgName);
    }
  }

  const potentiallyUnusedDependencies = runtimeDeps
    .filter((dep) => !referencedPackages.has(dep))
    .sort((a, b) => a.localeCompare(b));

  return {
    runtimeDependencyCount: runtimeDeps.length,
    potentiallyUnusedDependencies,
  };
}

function buildPrioritizedActions({ hotspots, bundle, docDrift, untestedModules, dependencies }) {
  const actions = [];

  const criticalHotspots = hotspots.filter((h) => h.severity === "critical");
  if (criticalHotspots.length > 0) {
    const top = criticalHotspots[0];
    actions.push({
      priority: 1,
      workflow: "structural-simplifier",
      target: top.path,
      reason: `${top.lines} LOC (${criticalHotspots.length} critical files >= 1000 LOC)`,
    });
  } else if (hotspots.length > 0) {
    const top = hotspots[0];
    actions.push({
      priority: 1,
      workflow: "structural-simplifier",
      target: top.path,
      reason: `${top.lines} LOC (>= 500 LOC warning threshold)`,
    });
  }

  if (bundle.bundleBuilt && bundle.mainEntryOverLimit && bundle.mainEntryChunk) {
    actions.push({
      priority: actions.length + 1,
      workflow: "bundle-optimizer (System 2 candidate)",
      target: `dist/assets/${bundle.mainEntryChunk.name}`,
      reason: `Main JS chunk is ${bundle.mainEntryChunk.formattedSize} (> 1.00 MB limit)`,
    });
  }

  const driftedDocs = docDrift.filter(
    (d) => typeof d.commitsBehind === "number" && d.commitsBehind >= DOC_DRIFT_WARN_COMMITS,
  );
  if (driftedDocs.length > 0) {
    const topDoc = driftedDocs.sort((a, b) => b.commitsBehind - a.commitsBehind)[0];
    actions.push({
      priority: actions.length + 1,
      workflow: "doc-and-prd-sync",
      target: topDoc.file,
      reason: `${topDoc.commitsBehind} commits behind HEAD (last updated ${topDoc.lastCommitDate})`,
    });
  }

  if (actions.length < 3 && untestedModules.length > 0) {
    const topUntested = untestedModules[0];
    actions.push({
      priority: actions.length + 1,
      workflow: "test-coverage-expander",
      target: topUntested.path,
      reason: `No dedicated unit test (${topUntested.lines} LOC; ${untestedModules.length} untested modules total)`,
    });
  }

  if (actions.length < 3 && dependencies?.potentiallyUnusedDependencies?.length > 0) {
    actions.push({
      priority: actions.length + 1,
      workflow: "dependency-hygiene",
      target: "package.json",
      reason: `${dependencies.potentiallyUnusedDependencies.length} potentially unused runtime dependencies: ${dependencies.potentiallyUnusedDependencies.join(", ")}`,
    });
  }

  return actions.slice(0, 3);
}

function renderMarkdown(report) {
  const lines = [];
  lines.push("# CapyEdit Repository Health Report");
  lines.push("");
  lines.push(`Generated: ${report.generatedAt}`);
  lines.push("");

  lines.push("## Prioritized Next Actions");
  if (report.prioritizedActions.length === 0) {
    lines.push("- No urgent maintenance actions detected.");
  } else {
    for (const action of report.prioritizedActions) {
      lines.push(
        `${action.priority}. **${action.workflow}** -> \`${action.target}\` (${action.reason})`,
      );
    }
  }
  lines.push("");

  lines.push("## File Size Hotspots (>= 500 LOC, excluding tests and `fonts.data.ts`)");
  if (report.hotspots.length === 0) {
    lines.push("- None");
  } else {
    lines.push("| Severity | File | LOC |");
    lines.push("| :--- | :--- | ---: |");
    for (const h of report.hotspots) {
      lines.push(`| ${h.severity} | \`${h.path}\` | ${h.lines} |`);
    }
  }
  if (report.fontsDataAsset) {
    lines.push("");
    lines.push(
      `> Excluded generated data asset: \`${report.fontsDataAsset.path}\` (${report.fontsDataAsset.formattedSize})`,
    );
  }
  lines.push("");

  lines.push("## Untested Modules (`src/lib/`, `src/hooks/`, `src/extensions/`)");
  if (report.untestedModules.length === 0) {
    lines.push("- All target modules have dedicated test files.");
  } else {
    lines.push("| Module | LOC |");
    lines.push("| :--- | ---: |");
    for (const mod of report.untestedModules) {
      lines.push(`| \`${mod.path}\` | ${mod.lines} |`);
    }
  }
  lines.push("");

  lines.push("## Bundle Size Snapshot");
  if (!report.bundle.bundleBuilt) {
    lines.push("- `dist/assets/` not found (run `npm run build` first).");
  } else {
    if (report.bundle.mainEntryChunk) {
      const flag = report.bundle.mainEntryOverLimit ? "OVER 1 MB LIMIT" : "OK";
      lines.push(
        `- Main entry chunk: \`${report.bundle.mainEntryChunk.name}\` (${report.bundle.mainEntryChunk.formattedSize}) — **${flag}**`,
      );
    }
    lines.push("");
    lines.push("| Asset | Size |");
    lines.push("| :--- | ---: |");
    for (const asset of report.bundle.topAssets) {
      lines.push(`| \`${asset.name}\` | ${asset.formattedSize} |`);
    }
  }
  lines.push("");

  lines.push("## Documentation Drift");
  lines.push("| File | Last Commit | Commits Behind HEAD |");
  lines.push("| :--- | :--- | ---: |");
  for (const doc of report.docDrift) {
    const commitInfo = doc.lastCommitDate
      ? `${doc.lastCommitDate} (\`${doc.lastCommitHash}\`)`
      : "unknown";
    const behind = doc.commitsBehind === null ? "unknown" : String(doc.commitsBehind);
    lines.push(`| \`${doc.file}\` | ${commitInfo} | ${behind} |`);
  }
  lines.push("");

  lines.push("## Static Hygiene");
  lines.push(`- Unit test files (\`src/**/*.test.{ts,tsx}\`): ${report.hygiene.unitTestFiles}`);
  lines.push(`- E2E test specs (\`e2e/*.spec.ts\`): ${report.hygiene.e2eTestFiles}`);
  lines.push(`- \`TODO\` markers (non-test source): ${report.hygiene.todoCount}`);
  lines.push(`- \`FIXME\` markers (non-test source): ${report.hygiene.fixmeCount}`);
  lines.push("");

  lines.push("## Dependency Hygiene");
  lines.push(`- Runtime dependencies (\`package.json\`): ${report.dependencies.runtimeDependencyCount}`);
  if (report.dependencies.potentiallyUnusedDependencies.length === 0) {
    lines.push("- Potentially unused runtime dependencies: none detected");
  } else {
    lines.push(
      `- Potentially unused runtime dependencies (verify peer requirements before removal): ${report.dependencies.potentiallyUnusedDependencies.map((d) => `\`${d}\``).join(", ")}`,
    );
  }
  lines.push("");

  return lines.join("\n");
}

function main() {
  const args = new Set(process.argv.slice(2));
  const outputJson = args.has("--json");
  const writeReport = args.has("--write");

  const { hotspots, fontsDataAsset, hygiene } = collectHotspotsAndHygiene();
  const untestedModules = collectUntestedModules();
  const bundle = collectBundleSnapshot();
  const docDrift = collectDocDrift();
  const dependencies = collectDependencyHygiene();

  const report = {
    generatedAt: new Date().toISOString(),
    hotspots,
    fontsDataAsset,
    untestedModules,
    bundle,
    docDrift,
    hygiene,
    dependencies,
    prioritizedActions: [],
  };

  report.prioritizedActions = buildPrioritizedActions(report);

  const markdown = renderMarkdown(report);
  if (writeReport) {
    const reportPath = path.join(ROOT, ".agents", "reports", "health-report.md");
    mkdirSync(path.dirname(reportPath), { recursive: true });
    writeFileSync(reportPath, markdown, "utf8");
  }

  if (outputJson) {
    process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
  } else {
    process.stdout.write(markdown);
  }
}

main();
