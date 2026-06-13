"use client";

import { Eye, Keyboard, MousePointerClick, ScanSearch, SquareCheck } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Separator } from "@/components/ui/separator";
import type { AxNode, Step } from "@/lib/flow";
import { nearestLabel, suggestSelector } from "@/lib/flow";

import type { DialogRequest } from "./step-dialog";

const FIELD_ROLE = /TextField|TextArea|ComboBox/;

function Row({ k, v }: { k: string; v: React.ReactNode }) {
  return (
    <div className="flex gap-3 border-b py-1.5 text-xs last:border-0">
      <span className="w-14 shrink-0 text-muted-foreground">{k}</span>
      <span className="min-w-0 break-words">{v}</span>
    </div>
  );
}

export function InspectorPanel(props: {
  node: AxNode | null;
  flat: AxNode[];
  onAdd: (s: Step) => void;
  onDialog: (r: DialogRequest) => void;
}) {
  const { node, flat, onAdd, onDialog } = props;

  if (!node)
    return (
      <div className="flex h-full flex-col">
        <PanelTitle />
        <div className="flex flex-1 flex-col items-center justify-center gap-2 px-6 text-center text-muted-foreground">
          <ScanSearch className="size-6 opacity-60" />
          <p className="text-xs leading-relaxed">
            Select an element — in the tree or by clicking a screenshot box — to inspect
            it and add steps to the flow.
          </p>
        </div>
      </div>
    );

  const selector = suggestSelector(node, flat);
  const label = nearestLabel(node, flat);
  const isField = FIELD_ROLE.test(node.role);

  return (
    <div className="flex h-full min-h-0 flex-col">
      <PanelTitle />
      <ScrollArea className="min-h-0 flex-1 px-4">
        <div className="rounded-lg border bg-card px-3 py-1 shadow-sm">
          <Row k="role" v={<Badge variant="secondary">{node.role}</Badge>} />
          <Row k="name" v={node.name ?? "—"} />
          <Row k="desc" v={node.desc ?? "—"} />
          <Row k="value" v={node.value ?? "—"} />
          <Row k="pos" v={node.pos ? node.pos.join(", ") : "—"} />
          <Row k="size" v={node.size ? node.size.join(" × ") : "—"} />
          <Row
            k="label"
            v={
              label ? (
                <>
                  {label}{" "}
                  <span className="text-muted-foreground">(nearest preceding text)</span>
                </>
              ) : (
                "—"
              )
            }
          />
        </div>
        <pre className="mt-3 overflow-auto rounded-lg border bg-muted/60 p-3 font-mono text-[11px] leading-relaxed">
          {`selector: ${JSON.stringify(selector)}`}
        </pre>
      </ScrollArea>
      <Separator />
      <div className="flex flex-wrap gap-2 p-4">
        <Button size="sm" onClick={() => onAdd({ type: "tapOn", selector })}>
          <MousePointerClick className="size-4" />
          Tap
        </Button>
        {isField && (
          <Button
            size="sm"
            onClick={() =>
              onDialog({ kind: "fill", role: node.role, label, selector })
            }
          >
            <Keyboard className="size-4" />
            Fill…
          </Button>
        )}
        <Button
          size="sm"
          variant="outline"
          onClick={() => onAdd({ type: "assertVisible", selector })}
        >
          <Eye className="size-4" />
          Assert visible
        </Button>
        {isField && (
          <Button
            size="sm"
            variant="outline"
            onClick={() =>
              onDialog({
                kind: "assertValue",
                role: node.role,
                label,
                selector,
                initial: node.value ?? "",
              })
            }
          >
            <SquareCheck className="size-4" />
            Assert value…
          </Button>
        )}
      </div>
    </div>
  );
}

function PanelTitle() {
  return (
    <div className="px-4 pt-3 pb-1.5">
      <h2 className="text-[11px] font-medium uppercase tracking-widest text-muted-foreground">
        Inspector
      </h2>
    </div>
  );
}
