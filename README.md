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
> is framework-agnostic.

```
┌─ Window ───────────────┐ ┌─ Inspector ──────┐ ┌─ Flow ───────────────┐
│ 📸 screenshot with     │ │ role/name/value  │ │ 1 tapOn Link "…"     │
│   clickable element    │ │ suggested        │ │ 2 fill [Name] ← "…"  │
│   boxes (overlay)      │ │   selector       │ │ 3 assertValue …      │
│ ──────────────────     │ │ [+Tap] [+Fill…]  │ │ ▶ Run  ✓✓✗           │
│ AX tree (filterable)   │ │ [+Assert…]       │ │ Export YAML / JSON   │
└────────────────────────┘ └──────────────────┘ └──────────────────────┘
```

## Quick start

```bash
node server.mjs          # → http://localhost:4477
```

1. Pick the app/window (note: a Tauri **dev build's process name** may differ
   from the window title, e.g. process `app`, window "Myra Agents" — the
   dropdown shows both).
2. **Load tree** — full AX dump, filterable.
3. **📸 Capture** — raises the app, screenshots its window, overlays clickable
   boxes on every interactive element. Click a box (or a tree row) to inspect.
4. In the Inspector: **+ Tap / + Fill… / + Assert** to append steps.
5. **▶ Run** — executes the flow (single osascript invocation), per-step ✓/✗.
6. Export **YAML** (Maestro-style, readable) or save/load **JSON** (re-runnable).

Try **Example** (with the Myra Agents app open): fills the New Schedule modal
and ends with **Cancel** — safe to replay, persists nothing.

## Permissions

- **Accessibility** (System Settings → Privacy & Security) for the terminal /
  node binary — otherwise the tree comes back empty.
- **Screen Recording** for 📸 Capture (`screencapture`). Tree + runner work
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
- Virtualized lists render twice in the AX tree → dedup when asserting counts.
- `fill` **appends** unless `clear: true` (⌘A before typing).
- The runner raises the target app (`frontmost`) — keystrokes go to the
  frontmost app.
- Tree dump capped at 4000 nodes / depth 25 (huge apps like browsers).

## Roadmap (post-proto)

- Record mode: poll AX focus/value changes → auto-generate steps.
- CLI runner (`encore run flow.yaml`) for CI on a Mac runner.
- Native YAML import; multi-window; per-step screenshots in reports.
- Package as a Tauri app itself (dogfooding) or expose as an MCP server so
  agents can author/run flows directly.
