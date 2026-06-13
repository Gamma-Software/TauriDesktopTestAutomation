"use client";

import {
  ArrowDown,
  ArrowUp,
  CircleCheck,
  CircleX,
  Download,
  Eraser,
  FileJson,
  FolderOpen,
  ListChecks,
  Play,
  Sparkles,
  Timer,
  X,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Separator } from "@/components/ui/separator";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import type { Step, StepResult } from "@/lib/flow";
import { stepSummary } from "@/lib/flow";
import { cn } from "@/lib/utils";

function IconBtn(props: {
  tip: string;
  onClick: () => void;
  children: React.ReactNode;
  disabled?: boolean;
}) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          variant="ghost"
          size="icon-sm"
          className="size-6"
          onClick={props.onClick}
          disabled={props.disabled}
        >
          {props.children}
        </Button>
      </TooltipTrigger>
      <TooltipContent>{props.tip}</TooltipContent>
    </Tooltip>
  );
}

export function FlowPanel(props: {
  steps: Step[];
  results: StepResult[];
  runOut: string;
  running: boolean;
  onRun: () => void;
  onMove: (i: number, dir: -1 | 1) => void;
  onRemove: (i: number) => void;
  onClear: () => void;
  onWait: () => void;
  onYaml: () => void;
  onSave: () => void;
  onLoad: () => void;
  onExample: () => void;
}) {
  const { steps, results, runOut, running } = props;

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex items-center justify-between px-4 pt-3 pb-1.5">
        <h2 className="text-[11px] font-medium uppercase tracking-widest text-muted-foreground">
          Flow
        </h2>
        {steps.length > 0 && (
          <span className="text-[11px] tabular-nums text-muted-foreground">
            {steps.length} step{steps.length > 1 ? "s" : ""}
          </span>
        )}
      </div>

      <ScrollArea className="mx-4 min-h-0 flex-1">
        {steps.length ? (
          <div className="space-y-1.5 pb-2">
            {steps.map((s, i) => {
              const r = results.find((x) => x.index === i);
              return (
                <div
                  key={`${i}-${stepSummary(s)}`}
                  className={cn(
                    "group flex items-center gap-2 rounded-lg border bg-card px-2.5 py-1.5 shadow-sm",
                    r && (r.ok ? "border-emerald-500/40" : "border-destructive/50"),
                  )}
                >
                  <span className="flex w-5 shrink-0 justify-center">
                    {r ? (
                      r.ok ? (
                        <CircleCheck className="size-4 text-emerald-500" />
                      ) : (
                        <CircleX className="size-4 text-destructive" />
                      )
                    ) : (
                      <span className="text-[11px] tabular-nums text-muted-foreground">
                        {i + 1}
                      </span>
                    )}
                  </span>
                  <span
                    className="min-w-0 flex-1 truncate font-mono text-[11.5px]"
                    title={JSON.stringify(s)}
                  >
                    {stepSummary(s)}
                  </span>
                  <span className="flex shrink-0 opacity-0 transition-opacity group-hover:opacity-100">
                    <IconBtn tip="Move up" onClick={() => props.onMove(i, -1)} disabled={i === 0}>
                      <ArrowUp className="size-3.5" />
                    </IconBtn>
                    <IconBtn
                      tip="Move down"
                      onClick={() => props.onMove(i, 1)}
                      disabled={i === steps.length - 1}
                    >
                      <ArrowDown className="size-3.5" />
                    </IconBtn>
                    <IconBtn tip="Remove" onClick={() => props.onRemove(i)}>
                      <X className="size-3.5" />
                    </IconBtn>
                  </span>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="flex flex-col items-center justify-center gap-2 py-10 text-center text-muted-foreground">
            <ListChecks className="size-6 opacity-60" />
            <p className="px-6 text-xs leading-relaxed">
              No steps yet. Inspect an element, then “Tap” / “Fill…” — or load the example
              flow.
            </p>
            <Button size="sm" variant="outline" onClick={props.onExample}>
              <Sparkles className="size-4" />
              Load example
            </Button>
          </div>
        )}
      </ScrollArea>

      <Separator className="mt-2" />
      <div className="flex flex-wrap items-center gap-2 px-4 py-3">
        <Button size="sm" onClick={props.onRun} disabled={running || !steps.length}>
          <Play className={cn("size-4", running && "animate-pulse")} />
          {running ? "Running…" : "Run"}
        </Button>
        <Button size="sm" variant="outline" onClick={props.onWait}>
          <Timer className="size-4" />
          Wait
        </Button>
        <span className="ml-auto flex gap-1">
          <IconBtn tip="Export YAML" onClick={props.onYaml}>
            <Download className="size-4" />
          </IconBtn>
          <IconBtn tip="Save JSON" onClick={props.onSave}>
            <FileJson className="size-4" />
          </IconBtn>
          <IconBtn tip="Load flow file" onClick={props.onLoad}>
            <FolderOpen className="size-4" />
          </IconBtn>
          <IconBtn tip="Load example flow" onClick={props.onExample}>
            <Sparkles className="size-4" />
          </IconBtn>
          <IconBtn tip="Clear flow" onClick={props.onClear}>
            <Eraser className="size-4" />
          </IconBtn>
        </span>
      </div>

      {runOut && (
        <pre className="mx-4 mb-4 max-h-40 overflow-auto rounded-lg border bg-muted/60 p-3 font-mono text-[11px] leading-relaxed whitespace-pre-wrap text-muted-foreground">
          {runOut}
        </pre>
      )}
    </div>
  );
}
