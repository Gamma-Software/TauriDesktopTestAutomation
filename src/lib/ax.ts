// High-level accessibility API used by the studio.

import { captureRegion, runJxa } from "./backend";
import type { AppWindow, AxNode, Bounds, Step, StepResult } from "./flow";
import { appsScript, boundsScript, runnerScript, treeScript } from "./jxa";

function parse<T>(raw: string): T {
  const j = JSON.parse(raw);
  if (j && typeof j === "object" && "error" in j && j.error) throw new Error(String(j.error));
  return j as T;
}

export async function listApps(): Promise<AppWindow[]> {
  return parse<AppWindow[]>(await runJxa(appsScript()));
}

export async function getTree(
  proc: string,
  win: number,
): Promise<{ tree: AxNode; count: number }> {
  return parse(await runJxa(treeScript(proc, win)));
}

export async function getBounds(proc: string, win: number): Promise<Bounds> {
  return parse<Bounds>(await runJxa(boundsScript(proc, win)));
}

export async function screenshot(
  proc: string,
  win: number,
): Promise<{ bounds: Bounds; png: string }> {
  const bounds = await getBounds(proc, win);
  const png = await captureRegion(bounds.x, bounds.y, bounds.w, bounds.h);
  return { bounds, png };
}

export async function runFlow(
  proc: string,
  win: number,
  steps: Step[],
): Promise<StepResult[]> {
  const j = parse<{ results: StepResult[] }>(
    await runJxa(runnerScript(proc, win, steps), 300_000),
  );
  return j.results;
}
