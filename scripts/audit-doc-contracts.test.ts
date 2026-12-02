import { expect, test } from "bun:test";
import { existsSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const repoRoot = fileURLToPath(new URL("..", import.meta.url));

/** The pages that users and AI assistants read. Each relative link in them must resolve. */
const DOC_PAGES = [
  "README.md",
  "CONTRIBUTING.md",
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

const withoutCode = (markdown: string): string =>
  markdown.replace(/^```[\s\S]*?^```/gm, "").replace(/`[^`\n]*`/g, "");

/** The anchor that GitHub gives a heading. */
const headingAnchor = (heading: string): string =>
  heading
    .trim()
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s_-]/gu, "")
    .replace(/\s/g, "-");

const anchorsOf = (path: string): Set<string> => {
  // Headings keep the text of their inline code, so only fenced blocks are removed here.
  const text = readFileSync(path, "utf8").replace(/^```[\s\S]*?^```/gm, "");
  return new Set([...text.matchAll(/^#{1,6}\s+(.+)$/gm)].map((match) => headingAnchor(match[1]!)));
};

test.each(DOC_PAGES)("%s links to files and headings that exist", (page) => {
  const pagePath = resolve(repoRoot, page);
  const broken: string[] = [];
  for (const [, target] of withoutCode(readFileSync(pagePath, "utf8")).matchAll(/\]\(([^)\s]+)\)/g)) {
    if (/^[a-z][a-z0-9+.-]*:/i.test(target!)) continue;
    const [file, anchor] = target!.split("#") as [string, string | undefined];
    const filePath = file === "" ? pagePath : resolve(dirname(pagePath), file);
    if (!existsSync(filePath)) broken.push(target!);
    else if (anchor !== undefined && !anchorsOf(filePath).has(anchor)) broken.push(target!);
  }
  expect(broken).toEqual([]);
});

test.each([
  ["copies", "packages/nitro-markdown/scripts/sync-package-docs.cjs"],
  ["audits", "scripts/publish.js"],
])("the pack step %s llms.txt and every page in docs", (_verb, script) => {
  const source = readFileSync(resolve(repoRoot, script), "utf8");
  const shipped = DOC_PAGES.filter((page) => page === "llms.txt" || page.startsWith("docs/"));
  for (const page of shipped) expect(source).toContain(`"${page}"`);
});

const packageManifest = JSON.parse(
  readFileSync(
    new URL("../packages/nitro-markdown/package.json", import.meta.url),
    "utf8",
  ),
) as { version: string };
const securityPolicy = readFileSync(new URL("../SECURITY.md", import.meta.url), "utf8");

test("security support table matches the package's current rolling minor", () => {
  const [major, minor] = packageManifest.version.split(".");
  const currentMinor = `${major}.${minor}.x`;
  const supportedLines = [...securityPolicy.matchAll(/^\|\s*(\d+\.\d+\.x)\s*\|\s*✅\s*\|$/gm)].map(
    (match) => match[1],
  );

  expect(supportedLines).toEqual([currentMinor]);
  expect(securityPolicy).toMatch(
    /only the latest minor release\s+line receives security fixes\./,
  );
});
