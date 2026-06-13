// Transport layer. Inside the Tauri app, scripts run through the Rust
// `run_jxa` / `capture_region` commands. In a plain browser (next dev,
// preview), they fall back to the legacy Node server (legacy/server.mjs,
// `bun run server`) on :4477 — same engine, useful for UI development.

const LEGACY = "http://localhost:4477";

export function isTauri(): boolean {
  return typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
}

async function legacyPost(path: string, body: unknown): Promise<string> {
  let r: Response;
  try {
    r = await fetch(`${LEGACY}${path}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
  } catch {
    throw new Error(
      "Legacy server unreachable — run `bun run server` (browser mode needs it), or use the Tauri app.",
    );
  }
  const j = await r.json();
  if (j.error) throw new Error(j.error);
  return j.out as string;
}

/** Run a JXA script, return raw stdout. */
export async function runJxa(script: string, timeoutMs = 120_000): Promise<string> {
  if (isTauri()) {
    const { invoke } = await import("@tauri-apps/api/core");
    return invoke<string>("run_jxa", { script, timeoutMs });
  }
  return legacyPost("/api/jxa", { script, timeoutMs });
}

/** Capture a screen region, return base64 PNG. */
export async function captureRegion(
  x: number,
  y: number,
  w: number,
  h: number,
): Promise<string> {
  if (isTauri()) {
    const { invoke } = await import("@tauri-apps/api/core");
    return invoke<string>("capture_region", { x, y, w, h });
  }
  return legacyPost("/api/capture", { x, y, w, h });
}
