"use client";

import { useEffect, useRef, useState } from "react";
import { AppWindow, MousePointerClick } from "lucide-react";

import { ScrollArea } from "@/components/ui/scroll-area";
import type { AxNode } from "@/lib/flow";
import { INTERACTIVE_ROLE } from "@/lib/flow";
import { cn } from "@/lib/utils";

import type { Shot } from "./studio";

function ShotOverlay(props: {
  shot: Shot;
  flat: AxNode[];
  selected: AxNode | null;
  interactiveOnly: boolean;
  onSelect: (n: AxNode) => void;
}) {
  const { shot, flat, selected, interactiveOnly, onSelect } = props;
  const imgRef = useRef<HTMLImageElement>(null);
  const [scale, setScale] = useState(0);

  useEffect(() => {
    const img = imgRef.current;
    if (!img) return;
    const update = () => setScale(img.clientWidth / shot.bounds.w);
    update();
    const ro = new ResizeObserver(update);
    ro.observe(img);
    return () => ro.disconnect();
  }, [shot]);

  const boxes = flat
    .filter(
      (n) =>
        n.pos &&
        n.size &&
        n.size[0] > 2 &&
        n.size[1] > 2 &&
        (!interactiveOnly || INTERACTIVE_ROLE.test(n.role)),
    )
    // big first so small boxes stay clickable on top
    .sort((a, b) => b.size![0] * b.size![1] - a.size![0] * a.size![1]);

  return (
    <div className="relative">
      {/** biome-ignore lint: base64 screenshot */}
      <img
        ref={imgRef}
        src={`data:image/png;base64,${shot.png}`}
        alt="window capture"
        className="block w-full select-none"
        draggable={false}
      />
      {scale > 0 &&
        boxes.map((n) => (
          <button
            key={n.id}
            type="button"
            title={`${n.role} ${n.name || n.desc || n.value || ""}`}
            onClick={(e) => {
              e.stopPropagation();
              onSelect(n);
            }}
            className={cn(
              "absolute rounded-[3px] border border-primary/50 transition-colors hover:bg-primary/15",
              selected?.id === n.id && "border-2 border-emerald-400 bg-emerald-400/15",
            )}
            style={{
              left: (n.pos![0] - shot.bounds.x) * scale,
              top: (n.pos![1] - shot.bounds.y) * scale,
              width: n.size![0] * scale,
              height: n.size![1] * scale,
            }}
          />
        ))}
    </div>
  );
}

export function WindowPanel(props: {
  flat: AxNode[]; // filtered list (search applied)
  allFlat: AxNode[];
  shot: Shot | null;
  selected: AxNode | null;
  onSelect: (n: AxNode) => void;
  interactiveOnly: boolean;
  busy: string | null;
}) {
  const { flat, allFlat, shot, selected, onSelect, interactiveOnly } = props;

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex items-center justify-between px-4 pt-3 pb-1.5">
        <h2 className="text-[11px] font-medium uppercase tracking-widest text-muted-foreground">
          Window
        </h2>
        {allFlat.length > 0 && (
          <span className="text-[11px] tabular-nums text-muted-foreground">
            {flat.length}/{allFlat.length} elements
          </span>
        )}
      </div>

      <div className="mx-4 mb-2 max-h-[44%] shrink-0 overflow-auto rounded-lg border bg-card shadow-sm">
        {shot && allFlat.length ? (
          <ShotOverlay
            shot={shot}
            flat={allFlat}
            selected={selected}
            interactiveOnly={interactiveOnly}
            onSelect={onSelect}
          />
        ) : (
          <div className="flex min-h-24 flex-col items-center justify-center gap-1.5 p-4 text-muted-foreground">
            <AppWindow className="size-5 opacity-60" />
            <p className="text-xs">
              {allFlat.length
                ? "Capture to overlay clickable element boxes"
                : "Pick an app, then Load tree"}
            </p>
          </div>
        )}
      </div>

      <ScrollArea className="mx-4 mb-4 min-h-0 flex-1 rounded-lg border bg-card shadow-sm">
        <div className="py-1.5">
          {flat.length ? (
            flat.map((n) => (
              <button
                key={n.id}
                type="button"
                onClick={() => onSelect(n)}
                style={{ paddingLeft: n.path.length * 10 + 12 }}
                className={cn(
                  "block w-full truncate pr-3 py-px text-left font-mono text-[11.5px] leading-5 hover:bg-muted/70",
                  selected?.id === n.id && "bg-primary/15 hover:bg-primary/15",
                )}
              >
                <span className="text-primary">{n.role.replace(/^AX/, "")}</span>
                {(n.name || n.desc) && <span> {n.name || n.desc}</span>}
                {n.value && (
                  <span className="text-muted-foreground">
                    {" "}
                    · {String(n.value).slice(0, 40)}
                  </span>
                )}
              </button>
            ))
          ) : (
            <div className="flex flex-col items-center justify-center gap-1.5 py-10 text-muted-foreground">
              <MousePointerClick className="size-5 opacity-60" />
              <p className="text-xs">
                {allFlat.length ? "No element matches the filter." : "No tree loaded yet."}
              </p>
            </div>
          )}
        </div>
      </ScrollArea>
    </div>
  );
}
