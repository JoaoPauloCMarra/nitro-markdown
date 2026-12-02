"use strict";

const fs = require("node:fs");
const path = require("node:path");
const {
  createPackageDocLifecycle,
  LifecycleError,
} = require("../../../scripts/package-doc-lifecycle.js");

const repoRoot = path.resolve(__dirname, "../../..");
const packageRoot = path.resolve(__dirname, "..");
// The guides that ship in the package, so that a reader of node_modules has them.
const guides = [
  "llms.txt",
  "docs/README.md",
  "docs/api.md",
  "docs/markdown-support.md",
  "docs/theming.md",
  "docs/streaming.md",
  "docs/headless.md",
  "docs/native-libraries.md",
  "docs/design/incremental-parsing.md",
];

const lifecycle = createPackageDocLifecycle({
  repoRoot,
  packageRoot,
  entries: [
    ...guides.map((file) => ({ source: file, target: file, persistent: false })),
    { source: "README.md", target: "README.md", persistent: false },
    { source: "CHANGELOG.md", target: "CHANGELOG.md", persistent: false },
    { source: "LICENSE", target: "LICENSE", persistent: false },
    { source: "SECURITY.md", target: "SECURITY.md", persistent: false },
    {
      source: "THIRD_PARTY_NOTICES.md",
      target: "THIRD_PARTY_NOTICES.md",
      persistent: false,
    },
  ],
});

// The lifecycle removes the files that it copied, not the folders that it made for them.
function removeEmptyGuideFolders() {
  const folders = new Set(
    guides.flatMap((file) => {
      const parts = path.dirname(file).split("/");
      return parts[0] === "." ? [] : parts.map((_, index) => parts.slice(0, index + 1).join("/"));
    }),
  );
  // Deepest first. `rmdirSync` removes only an empty folder.
  for (const folder of [...folders].sort((a, b) => b.length - a.length)) {
    try {
      fs.rmdirSync(path.join(packageRoot, folder));
    } catch (error) {
      if (!["ENOENT", "ENOTEMPTY", "EEXIST"].includes(error.code)) throw error;
    }
  }
}

const mode = process.argv[2];
try {
  if (mode === "prepare") lifecycle.prepare();
  else if (mode === "cleanup") {
    lifecycle.cleanup();
    removeEmptyGuideFolders();
  }
  else if (mode === "sync") lifecycle.sync();
  else if (mode === "--check") lifecycle.check();
  else
    throw new LifecycleError(
      "Usage: node scripts/sync-package-docs.cjs <prepare|cleanup|sync|--check>",
    );
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
}
