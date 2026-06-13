# Encore

Maestro-style UI test studio for **native macOS apps** — AppKit, Tauri,
Electron, Catalyst, anything — driven entirely through the **accessibility
(AX) tree**. No pixel coordinates, no flaky offsets. Any app that ships AX
metadata (and most do — it's what VoiceOver uses) exposes its controls as
links, buttons and fields, so tests target elements by **role + name/label**,
exactly like Maestro targets by id/text. Webview-based apps (Tauri/Electron)
expose their whole DOM this way too.

> The name: running a flow *replays* the actions a user performed — an **encore**
> of the performance. Built originally to test a Tauri app, but the AX approach
> is framework-agnostic. Encore is itself a Tauri app (dogfooding).

```
┌─ Window ───────────────┐ ┌─ Inspector ──────┐ ┌─ Flow ───────────────┐
│ 📸 screenshot with     │ │ role/name/value  │ │ 1 tapOn Link "…"     │
│   clickable element    │ │ suggested        │ │ 2 fill [Name] ← "…"  │
│   boxes (overlay)      │ │   selector       │ │ 3 assertValue …      │
│ ──────────────────     │ │ [+Tap] [+Fill…]  │ │ ▶ Run  ✓✓✗           │
│ AX tree (filterable)   │ │ [+Assert…]       │ │ Export YAML / JSON   │
└────────────────────────┘ └──────────────────┘ └──────────────────────┘
```

## Stack

- **Desktop app**: Tauri v2 + Next.js 16 (static export) + Tailwind 4 +
  [shadcn/ui](https://ui.shadcn.com) (theme via [tweakcn](https://tweakcn.com)).
  Package manager: **bun**.
- **Rust backend**: two thin commands — `run_jxa(script)` (osascript) and
  `capture_region(x,y,w,h)` (screencapture). All JXA generation lives in
  TypeScript (`src/lib/jxa.ts`), so the automation logic stays in one language.
- **Browser fallback**: `legacy/server.mjs` (Node, zero deps) exposes the same
  engine over HTTP — useful for UI dev (`bun run dev` + `bun run server`).

## Quick start

```bash
bun install
bun run tauri:dev        # the Encore app (asks Accessibility permission once)

# or, browser mode (UI on :4478, AX engine on :4477):
bun run server & bun run dev
```

1. Pick the app/window (note: a Tauri **dev build's process name** may differ
   from the window title, e.g. process `app`, window "Myra Agents" — the
   dropdown shows both).
2. **Load tree** — full AX dump, filterable.
3. **Capture** — raises the app, screenshots its window, overlays clickable
   boxes on every interactive element. Click a box (or a tree row) to inspect.
4. In the Inspector: **Tap / Fill… / Assert** to append steps.
5. **▶ Run** — executes the flow (single osascript invocation), per-step ✓/✗.
6. Export **YAML** (Maestro-style, readable) or save/load **JSON** (re-runnable).

Try the **example flow** (with the Myra Agents app open): fills the New Schedule
modal and ends with **Cancel** — safe to replay, persists nothing.

## Permissions

- **Accessibility** (System Settings → Privacy & Security) for Encore (or the
  terminal/node in browser mode) — otherwise the tree comes back empty.
- **Screen Recording** for Capture (`screencapture`). Tree + runner work
  without it.

## Step types

| type | fields | notes |
|---|---|---|
| `tapOn` | `selector {role, name, nameContains, index}`, `delay?` | AXPress, never pixels |
| `fill` | `label` **or** `selector`, `text`, `role?`, `clear?` | focus + keystroke → real key events fire React `onChange` (`AXValue` alone doesn't) |
| `assertValue` | `label` or `selector`, `equals` or `contains` | reads AXValue back |
| `assertVisible` | `selector` | ≥1 match |
| `wait` | `ms` | |

`label` = "field after label": finds the first field of `role` appearing after
a static text starting with `label` in AX order — robust to layout shifts.
A failing step stops the flow (Maestro-like) unless `optional: true`.

## Design notes / gotchas (learned driving a real Tauri app)

- **One osascript invocation per flow run** — modals can close/re-render
  between separate invocations.
- **WKWebView swallows keys typed right after a focus change** — `fill` waits
  ≥0.4s after focusing, reads the value back, retries once (⌘A + retype).
- Virtualized lists render twice in the AX tree → dedup when asserting counts.
- `fill` **appends** unless `clear: true` (⌘A before typing).
- The runner raises the target app (`frontmost`) — keystrokes go to the
  frontmost app.
- Tree dump capped at 4000 nodes / depth 25 (huge apps like browsers).

## Repo layout

```
src/               Next.js frontend (app router)
  components/studio/   header, window (tree+shot), inspector, flow panels
  lib/jxa.ts           JXA script generators (the automation engine)
  lib/backend.ts       Tauri invoke ⇄ HTTP fallback transport
src-tauri/         Rust shell (run_jxa, capture_region)
legacy/            original zero-dep prototype (server + vanilla UI)
flows/             example flows
```

## Roadmap

- Record mode: poll AX focus/value changes → auto-generate steps.
- CLI runner (`encore run flow.yaml`) for CI on a Mac runner.
- Native YAML import; multi-window; per-step screenshots in reports.
- MCP server so agents can author/run flows directly.
