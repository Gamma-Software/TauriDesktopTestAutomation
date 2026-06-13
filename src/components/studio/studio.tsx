"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";

import {
  ResizableHandle,
  ResizablePanel,
  ResizablePanelGroup,
} from "@/components/ui/resizable";
import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { listApps, runFlow, screenshot, getTree } from "@/lib/ax";
import { isTauri } from "@/lib/backend";
import type { AppWindow, AxNode, Bounds, Step, StepResult } from "@/lib/flow";
import { toYaml } from "@/lib/flow";

import { FlowPanel } from "./flow-panel";
import { Header } from "./header";
import { InspectorPanel } from "./inspector-panel";
import { StepDialog, type DialogRequest } from "./step-dialog";
import { WindowPanel } from "./window-panel";

export type Shot = { png: string; bounds: Bounds };

function download(name: string, text: string, mime: string) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([text], { type: mime }));
  a.download = name;
  a.click();
}

export function Studio() {
  const [tauri, setTauri] = useState(false);
  const [apps, setApps] = useState<AppWindow[]>([]);
  const [selKey, setSelKey] = useState<string>("");
  const [target, setTarget] = useState<{ proc: string; win: number } | null>(null);
  const [flat, setFlat] = useState<AxNode[]>([]);
  const [selected, setSelected] = useState<AxNode | null>(null);
  const [shot, setShot] = useState<Shot | null>(null);
  const [steps, setSteps] = useState<Step[]>([]);
  const [results, setResults] = useState<StepResult[]>([]);
  const [runOut, setRunOut] = useState("");
  const [filter, setFilter] = useState("");
  const [interactiveOnly, setInteractiveOnly] = useState(true);
  const [busy, setBusy] = useState<"apps" | "tree" | "shot" | "run" | null>(null);
  const [dialog, setDialog] = useState<DialogRequest | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => setTauri(isTauri()), []);

  const refreshApps = useCallback(async () => {
    setBusy("apps");
    try {
      const a = await listApps();
      setApps(a);
      if (!a.length) toast.warning("No app with windows found.");
    } catch (e) {
      toast.error("Cannot list apps — Accessibility permission missing?", {
        description: String((e as Error).message),
      });
    } finally {
      setBusy(null);
    }
  }, []);

  useEffect(() => {
    refreshApps();
  }, [refreshApps]);

  const loadTree = useCallback(async () => {
    if (!selKey) return toast.warning("Pick an app first.");
    const [proc, win] = JSON.parse(selKey) as [string, number];
    setBusy("tree");
    try {
      const j = await getTree(proc, win);
      const acc: AxNode[] = [];
      (function walk(n: AxNode | null) {
        if (!n) return;
        n.id = n.path.join(".");
        acc.push(n);
        n.children.forEach(walk);
      })(j.tree);
      setTarget({ proc, win });
      setFlat(acc);
      setSelected(null);
      toast.success(`Tree loaded — ${j.count} elements`, { description: proc });
    } catch (e) {
      toast.error("Tree dump failed", { description: String((e as Error).message) });
    } finally {
      setBusy(null);
    }
  }, [selKey]);

  const capture = useCallback(async () => {
    if (!target) return toast.warning("Load a tree first.");
    setBusy("shot");
    try {
      const j = await screenshot(target.proc, target.win);
      setShot(j);
      toast.success("Window captured", {
        description: "Click a box to select the element.",
      });
    } catch (e) {
      toast.error("Capture failed", { description: String((e as Error).message) });
    } finally {
      setBusy(null);
    }
  }, [target]);

  const addStep = useCallback((s: Step) => {
    setSteps((prev) => [...prev, s]);
    setResults([]);
  }, []);

  const run = useCallback(async () => {
    if (!target) return toast.warning("Load a tree first.");
    if (!steps.length) return toast.warning("Empty flow.");
    setBusy("run");
    setResults([]);
    setRunOut(`Running ${steps.length} step(s)… the target app comes to front.`);
    try {
      const r = await runFlow(target.proc, target.win, steps);
      setResults(r);
      const pass = r.every((x) => x.ok) && r.length === steps.length;
      setRunOut(
        r.map((x) => `${x.ok ? "✓" : "✗"} #${x.index + 1} ${x.type} — ${x.info}`).join("\n"),
      );
      if (pass) toast.success(`PASS — ${r.length}/${steps.length} steps`);
      else toast.error(`FAIL — stopped at step ${r.length}/${steps.length}`);
    } catch (e) {
      setRunOut(`Run error: ${(e as Error).message}`);
      toast.error("Run error", { description: String((e as Error).message) });
    } finally {
      setBusy(null);
    }
  }, [target, steps]);

  const loadExample = useCallback(async () => {
    try {
      const r = await fetch("/flows/example-myra-new-schedule.json");
      const j = await r.json();
      setSteps(j.steps ?? []);
      setResults([]);
      toast.success(`Example loaded — “${j.name}”`, {
        description: `${j.steps.length} steps, ends with Cancel (safe replay).`,
      });
    } catch (e) {
      toast.error("Cannot load example", { description: String((e as Error).message) });
    }
  }, []);

  const onLoadFile = useCallback(async (f: File) => {
    try {
      const j = JSON.parse(await f.text());
      setSteps(j.steps ?? []);
      setResults([]);
      toast.success(`Loaded ${j.steps?.length ?? 0} step(s)`, {
        description: `app: ${j.app ?? "?"}`,
      });
    } catch (e) {
      toast.error("Invalid flow file", { description: String((e as Error).message) });
    }
  }, []);

  const procName = target?.proc ?? null;
  const visible = useMemo(() => {
    const q = filter.toLowerCase();
    if (!q) return flat;
    return flat.filter((n) =>
      `${n.role} ${n.name || n.desc || ""} ${n.value || ""}`.toLowerCase().includes(q),
    );
  }, [flat, filter]);

  return (
    <TooltipProvider delayDuration={300}>
      <div className="flex h-screen flex-col bg-background text-foreground">
        <Header
          tauri={tauri}
          apps={apps}
          selKey={selKey}
          onSelKey={setSelKey}
          busy={busy}
          onRefreshApps={refreshApps}
          onLoadTree={loadTree}
          onCapture={capture}
          filter={filter}
          onFilter={setFilter}
          interactiveOnly={interactiveOnly}
          onInteractiveOnly={setInteractiveOnly}
        />
        <ResizablePanelGroup orientation="horizontal" className="min-h-0 flex-1">
          <ResizablePanel defaultSize="38%" minSize="280px">
            <WindowPanel
              flat={visible}
              allFlat={flat}
              shot={shot}
              selected={selected}
              onSelect={setSelected}
              interactiveOnly={interactiveOnly}
              busy={busy}
            />
          </ResizablePanel>
          <ResizableHandle withHandle />
          <ResizablePanel defaultSize="28%" minSize="240px">
            <InspectorPanel
              node={selected}
              flat={flat}
              onAdd={addStep}
              onDialog={setDialog}
            />
          </ResizablePanel>
          <ResizableHandle withHandle />
          <ResizablePanel defaultSize="34%" minSize="280px">
            <FlowPanel
              steps={steps}
              results={results}
              runOut={runOut}
              running={busy === "run"}
              onRun={run}
              onMove={(i, d) => {
                setSteps((p) => {
                  const n = [...p];
                  const j = i + d;
                  if (j < 0 || j >= n.length) return p;
                  [n[i], n[j]] = [n[j], n[i]];
                  return n;
                });
                setResults([]);
              }}
              onRemove={(i) => {
                setSteps((p) => p.filter((_, k) => k !== i));
                setResults([]);
              }}
              onClear={() => {
                setSteps([]);
                setResults([]);
              }}
              onWait={() => setDialog({ kind: "wait" })}
              onYaml={() =>
                steps.length
                  ? download("flow.yaml", toYaml(procName, steps), "text/yaml")
                  : toast.warning("Empty flow.")
              }
              onSave={() =>
                steps.length
                  ? download(
                      "flow.json",
                      JSON.stringify({ app: procName, steps }, null, 2),
                      "application/json",
                    )
                  : toast.warning("Empty flow.")
              }
              onLoad={() => fileRef.current?.click()}
              onExample={loadExample}
            />
          </ResizablePanel>
        </ResizablePanelGroup>
        <input
          ref={fileRef}
          type="file"
          accept=".json"
          hidden
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) onLoadFile(f);
            e.target.value = "";
          }}
        />
        <StepDialog request={dialog} onClose={() => setDialog(null)} onAdd={addStep} />
        <Toaster richColors position="bottom-right" />
      </div>
    </TooltipProvider>
  );
}
