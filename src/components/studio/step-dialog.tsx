"use client";

import { useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import type { Selector, Step } from "@/lib/flow";

export type DialogRequest =
  | { kind: "fill"; role: string; label: string | null; selector: Selector }
  | {
      kind: "assertValue";
      role: string;
      label: string | null;
      selector: Selector;
      initial: string;
    }
  | { kind: "wait" };

const COPY: Record<DialogRequest["kind"], { title: string; desc: string; cta: string }> = {
  fill: {
    title: "Fill field",
    desc: "Typed as real key events (focus + keystroke), so controlled inputs fire onChange.",
    cta: "Add fill step",
  },
  assertValue: {
    title: "Assert value",
    desc: "Passes when the field's value equals the expected text.",
    cta: "Add assert step",
  },
  wait: {
    title: "Wait",
    desc: "Pause the flow for a fixed duration (milliseconds).",
    cta: "Add wait step",
  },
};

export function StepDialog(props: {
  request: DialogRequest | null;
  onClose: () => void;
  onAdd: (s: Step) => void;
}) {
  const { request, onClose, onAdd } = props;
  const [value, setValue] = useState("");

  useEffect(() => {
    if (!request) return;
    setValue(
      request.kind === "assertValue" ? request.initial : request.kind === "wait" ? "800" : "",
    );
  }, [request]);

  if (!request) return null;
  const copy = COPY[request.kind];

  const submit = () => {
    if (request.kind === "wait") {
      onAdd({ type: "wait", ms: Number(value) || 800 });
    } else if (request.kind === "fill") {
      const s: Step = { type: "fill", text: value, role: request.role };
      if (request.label) s.label = request.label;
      else s.selector = request.selector;
      onAdd(s);
    } else {
      const s: Step = { type: "assertValue", equals: value, role: request.role };
      if (request.label) s.label = request.label;
      else s.selector = request.selector;
      onAdd(s);
    }
    onClose();
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>{copy.title}</DialogTitle>
          <DialogDescription>{copy.desc}</DialogDescription>
        </DialogHeader>
        {"label" in request && request.label && (
          <p className="text-xs text-muted-foreground">
            Target: field after label <span className="font-medium">“{request.label}”</span>
          </p>
        )}
        <Input
          autoFocus
          type={request.kind === "wait" ? "number" : "text"}
          value={value}
          onChange={(e) => setValue(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && submit()}
          placeholder={request.kind === "wait" ? "800" : "Text…"}
        />
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={submit}>{copy.cta}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
