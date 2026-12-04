import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";

type Step = {
  name?: string;
  uses?: string;
  run?: string;
  with?: Record<string, unknown>;
};

type Job = {
  "runs-on"?: string;
  if?: string;
  needs?: unknown;
  permissions?: Record<string, string>;
  steps?: Step[];
};

type Workflow = {
  on: Record<string, unknown>;
  permissions?: Record<string, string>;
  jobs: Record<string, Job>;
};

const readText = (path: string): string =>
  readFileSync(new URL(path, import.meta.url), "utf8");

const loadWorkflow = (name: string): Workflow =>
  Bun.YAML.parse(readText(`../.github/workflows/${name}`)) as Workflow;

const rootManifest = JSON.parse(readText("../package.json")) as {
  scripts: Record<string, string>;
  packageManager: string;
};

const ci = loadWorkflow("ci.yml");
const publish = loadWorkflow("npm-publish.yml");

const stepsOf = (job: Job): Step[] => job.steps ?? [];
const allJobs = (workflow: Workflow): [string, Job][] =>
  Object.entries(workflow.jobs);
const scriptSteps = (script: string): string[] =>
  script.split("&&").map((part) => part.trim());

describe("workflow shape", () => {
  test("every job runs on the pinned Linux runner", () => {
    for (const workflow of [ci, publish]) {
      for (const [, job] of allJobs(workflow)) {
        expect(job["runs-on"]).toBe("ubuntu-26.04");
      }
    }
  });

  test("every checkout drops credentials", () => {
    for (const workflow of [ci, publish]) {
      for (const [, job] of allJobs(workflow)) {
        for (const step of stepsOf(job)) {
          if (step.uses?.startsWith("actions/checkout@")) {
            expect(step.with?.["persist-credentials"]).toBe(false);
          }
        }
      }
    }
  });

  test("pull requests and publish validation run the same Linux release gate", () => {
    const gate = "bun --bun run check:ci";
    const ciRuns = allJobs(ci).flatMap(([, job]) =>
      stepsOf(job).map((step) => step.run),
    );
    const validateRuns = stepsOf(publish.jobs["validate"]!).map(
      (step) => step.run,
    );
    expect(ciRuns).toContain(gate);
    expect(validateRuns).toContain(gate);
    expect(ci.on["pull_request"]).toBeDefined();
  });

  test("workflows never build or run an example app", () => {
    const text = [
      readText("../.github/workflows/ci.yml"),
      readText("../.github/workflows/npm-publish.yml"),
    ].join("\n");
    for (const forbidden of [
      "example:android",
      "example:ios",
      "example:prebuild",
      "example:smoke",
      "xcodebuild",
      "macos-",
      "eas build",
    ]) {
      expect(text).not.toContain(forbidden);
    }
  });

  test("only the publish job holds id-token and it runs on release events only", () => {
    expect(ci.permissions).toEqual({ contents: "read" });
    expect(publish.permissions).toEqual({ contents: "read" });
    for (const [name, job] of allJobs(publish)) {
      if (name === "publish") {
        expect(job.permissions).toEqual({
          contents: "read",
          "id-token": "write",
        });
        expect(job.if).toContain("github.event_name == 'release'");
      } else {
        expect(job.permissions?.["id-token"]).toBeUndefined();
      }
    }
    for (const [, job] of allJobs(ci)) {
      expect(job.permissions?.["id-token"]).toBeUndefined();
    }
  });

  test("workflows run Bun only; the npm CLI runs once, through bunx, to publish", () => {
    const publishCommand = 'bunx "npm@${NPM_VERSION}" publish --access public --tag "${DIST_TAG}" --provenance';
    // Echo and error messages may name npm; commands may not.
    const withoutMessages = (run: string): string =>
      run.replace(/^\s*echo .*$/gm, "").replace(/^\s*printf .*$/gm, "");
    for (const workflow of [ci, publish]) {
      for (const [name, job] of allJobs(workflow)) {
        for (const step of stepsOf(job)) {
          if (step.uses?.startsWith("actions/setup-node@")) {
            expect(workflow === publish && name === "publish").toBe(true);
          }
          if (step.run && step.run !== publishCommand) {
            expect(withoutMessages(step.run)).not.toMatch(/\b(npm|npx|node|yarn|pnpm)\b/);
          }
        }
      }
    }
    const publishRuns = stepsOf(publish.jobs["publish"]!).map((step) => step.run);
    expect(publishRuns).toContain(publishCommand);
  });

  test("the Bun version matches packageManager in both workflows", () => {
    const expected = rootManifest.packageManager.replace("bun@", "");
    for (const text of [
      readText("../.github/workflows/ci.yml"),
      readText("../.github/workflows/npm-publish.yml"),
    ]) {
      expect(text).toContain(`BUN_VERSION: "${expected}"`);
    }
  });
});

describe("speed and reliability", () => {
  test("every job has a timeout, so a hung step does not hold a runner for six hours", () => {
    for (const workflow of [ci, publish]) {
      for (const [, job] of allJobs(workflow)) {
        expect((job as { "timeout-minutes"?: number })["timeout-minutes"]).toBeGreaterThan(0);
      }
    }
  });

  test("a new push cancels the older run of a pull request, never a run on main", () => {
    const concurrency = (ci as unknown as { concurrency: Record<string, string> }).concurrency;
    expect(concurrency["cancel-in-progress"]).toBe("${{ github.event_name == 'pull_request' }}");
  });

  test("apt runs only when the image lacks the C++ tools", () => {
    for (const workflow of [ci, publish]) {
      for (const [, job] of allJobs(workflow)) {
        for (const step of stepsOf(job)) {
          if (step.run?.includes("apt-get install")) {
            expect(step.run).toContain("command -v clang");
          }
        }
      }
    }
  });

  test("the C++ tests compile on every core, and the plain run is optimized", () => {
    const script = readText("../packages/nitro-markdown/scripts/test-cpp.cjs");
    expect(script.includes("--parallel ${buildJobs}")).toBe(true);
    // Unoptimized, the tests at the 10 MiB cap took 75 of the 109 seconds of the gate.
    expect(script.includes('-DCMAKE_CXX_FLAGS="-O1"')).toBe(true);
  });
});

describe("dependency cache", () => {
  test("ci restores the Bun cache keyed on runner OS and bun.lock before install", () => {
    const steps = allJobs(ci).flatMap(([, job]) => stepsOf(job));
    const cacheIndex = steps.findIndex((step) =>
      step.uses?.startsWith("actions/cache@v6"),
    );
    const installIndex = steps.findIndex(
      (step) => step.run === "bun install --frozen-lockfile",
    );
    expect(cacheIndex).toBeGreaterThan(-1);
    expect(installIndex).toBeGreaterThan(cacheIndex);
    expect(steps[cacheIndex]!.uses).toBe("actions/cache@v6");
    expect(steps[cacheIndex]!.with).toEqual({
      path: "~/.bun/install/cache",
      key: "${{ runner.os }}-bun-${{ hashFiles('bun.lock') }}",
    });
  });

  test("setup-bun keeps its own cache disabled", () => {
    for (const [, job] of allJobs(ci)) {
      for (const step of stepsOf(job)) {
        if (step.uses?.startsWith("oven-sh/setup-bun@")) {
          expect(step.with?.["no-cache"]).toBe(true);
        }
      }
    }
  });

  test("publish workflows restore no cache", () => {
    for (const [, job] of allJobs(publish)) {
      for (const step of stepsOf(job)) {
        expect(step.uses?.startsWith("actions/cache@") ?? false).toBe(false);
      }
    }
  });
});

describe("release gate composition", () => {
  test("release:preflight adds the local example builds to check:ci", () => {
    expect(scriptSteps(rootManifest.scripts["release:preflight"]!)).toEqual([
      "bun run check:ci",
      "bun run example:ios:build",
      "bun run example:android:assemble",
    ]);
  });

  test("check:ci checks generated bindings, runs check, then audits the pack", () => {
    expect(scriptSteps(rootManifest.scripts["check:ci"]!)).toEqual([
      "bun run codegen:check",
      "bun run check",
      "bun run audit:package",
    ]);
  });
});
