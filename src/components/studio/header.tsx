"use client";

import { Camera, ListTree, RefreshCw, Repeat2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { Switch } from "@/components/ui/switch";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import type { AppWindow } from "@/lib/flow";
import { cn } from "@/lib/utils";

export function Header(props: {
  tauri: boolean;
  apps: AppWindow[];
  selKey: string;
  onSelKey: (v: string) => void;
  busy: string | null;
  onRefreshApps: () => void;
  onLoadTree: () => void;
  onCapture: () => void;
  filter: string;
  onFilter: (v: string) => void;
  interactiveOnly: boolean;
  onInteractiveOnly: (v: boolean) => void;
}) {
  const {
    tauri,
    apps,
    selKey,
    onSelKey,
    busy,
    onRefreshApps,
    onLoadTree,
    onCapture,
    filter,
    onFilter,
    interactiveOnly,
    onInteractiveOnly,
  } = props;

  return (
    <header
      data-tauri-drag-region
      className={cn(
        "flex h-13 shrink-0 items-center gap-3 border-b bg-card/60 px-4 backdrop-blur",
        tauri && "pl-22", // room for the macOS traffic lights (Overlay title bar)
      )}
    >
      <div data-tauri-drag-region className="flex items-center gap-2">
        <span className="flex size-7 items-center justify-center rounded-lg bg-primary/15 text-primary">
          <Repeat2 className="size-4.5" />
        </span>
        <h1 className="text-sm font-semibold tracking-tight">Encore</h1>
        <span className="hidden text-xs text-muted-foreground xl:inline">
          UI test studio for native macOS apps
        </span>
      </div>

      <Separator orientation="vertical" className="!h-6" />

      <Select value={selKey} onValueChange={onSelKey}>
        <SelectTrigger size="sm" className="w-64 min-w-40">
          <SelectValue placeholder="Pick a running app…" />
        </SelectTrigger>
        <SelectContent>
          {apps.flatMap((a) =>
            a.windows.map((w, i) => (
              <SelectItem key={`${a.proc}:${i}`} value={JSON.stringify([a.proc, i])}>
                <span className="font-medium">{a.proc}</span>
                <span className="text-muted-foreground"> — {w}</span>
              </SelectItem>
            )),
          )}
        </SelectContent>
      </Select>

      <Tooltip>
        <TooltipTrigger asChild>
          <Button
            variant="ghost"
            size="icon-sm"
            onClick={onRefreshApps}
            disabled={busy === "apps"}
          >
            <RefreshCw className={cn("size-4", busy === "apps" && "animate-spin")} />
          </Button>
        </TooltipTrigger>
        <TooltipContent>Refresh app list</TooltipContent>
      </Tooltip>

      <Button size="sm" onClick={onLoadTree} disabled={busy === "tree" || !selKey}>
        <ListTree className={cn("size-4", busy === "tree" && "animate-pulse")} />
        Load tree
      </Button>

      <Tooltip>
        <TooltipTrigger asChild>
          <Button
            size="sm"
            variant="secondary"
            onClick={onCapture}
            disabled={busy === "shot"}
          >
            <Camera className={cn("size-4", busy === "shot" && "animate-pulse")} />
            Capture
          </Button>
        </TooltipTrigger>
        <TooltipContent>
          Raises the app, captures its window, overlays clickable element boxes
        </TooltipContent>
      </Tooltip>

      <div className="ml-auto flex items-center gap-3">
        <div className="flex items-center gap-2">
          <Switch
            id="inter"
            checked={interactiveOnly}
            onCheckedChange={onInteractiveOnly}
          />
          <Label htmlFor="inter" className="text-xs text-muted-foreground">
            interactive only
          </Label>
        </div>
        <Input
          type="search"
          value={filter}
          onChange={(e) => onFilter(e.target.value)}
          placeholder="Filter tree…"
          className="h-8 w-44 text-xs"
        />
      </div>
    </header>
  );
}
