// Encore — local server bridging the browser UI to the macOS accessibility
// tree via osascript (JXA). No dependencies, Node 18+.
//
// Endpoints:
//   GET  /api/apps                      → running apps + window titles
//   GET  /api/tree?proc=X&win=0         → full AX tree of a window (JSON)
//   GET  /api/screenshot?proc=X&win=0   → window bounds + PNG (base64)
//   POST /api/run {proc, win, steps}    → execute a flow, per-step results
//
// Flows run as ONE osascript invocation (modals can close/re-render between
// separate invocations). React/controlled inputs are filled with
// focus + keystroke so real key events fire onChange.

import http from 'node:http';
import { execFile } from 'node:child_process';
import { readFile, writeFile, unlink } from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';

// server.mjs lives in legacy/ — the repo root holds flows/
const LEGACY_DIR = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.dirname(LEGACY_DIR);
const PORT = Number(process.env.PORT || 4477);

// ---------------------------------------------------------------- osascript
function jxa(script, timeoutMs = 120000) {
  return new Promise((resolve, reject) => {
    const tmp = path.join(os.tmpdir(), `encore-${process.pid}-${Math.random().toString(36).slice(2)}.js`);
    writeFile(tmp, script, 'utf8')
      .then(() => {
        execFile('osascript', ['-l', 'JavaScript', tmp],
          { timeout: timeoutMs, maxBuffer: 64 * 1024 * 1024 },
          (err, stdout, stderr) => {
            unlink(tmp).catch(() => {});
            if (err) reject(new Error((stderr || err.message).trim()));
            else resolve(stdout.trim());
          });
      })
      .catch(reject);
  });
}

// Shared JXA helpers injected into every generated script.
const JXA_HELPERS = `
  const se = Application("System Events");
  se.includeStandardAdditions = true;
  const safe = fn => { try { return fn(); } catch (e) { return null; } };
  const roleOf = el => safe(() => el.role());
  const nameOf = el => safe(() => el.name());
  const descOf = el => safe(() => el.description());
  const valOf  = el => safe(() => { const v = el.value(); return (v !== null && typeof v !== "object") ? String(v) : null; });
  const kidsOf = el => safe(() => el.uiElements()) || [];
  function flatten(el, depth, acc) {
    if (depth > 28 || acc.length > 5000) return acc;
    acc.push(el);
    const ks = kidsOf(el);
    for (let i = 0; i < ks.length; i++) flatten(ks[i], depth + 1, acc);
    return acc;
  }
`;

function appsScript() {
  return `function run() {
  ${JXA_HELPERS}
  const procs = se.processes.whose({ backgroundOnly: false })();
  const out = [];
  for (let i = 0; i < procs.length; i++) {
    const nm = safe(() => procs[i].name());
    if (!nm) continue;
    const wins = safe(() => procs[i].windows()) || [];
    const titles = [];
    for (let j = 0; j < wins.length; j++) titles.push(safe(() => wins[j].name()) || "(untitled)");
    if (titles.length) out.push({ proc: nm, windows: titles });
  }
  return JSON.stringify(out);
}`;
}

function treeScript(proc, win) {
  return `function run() {
  ${JXA_HELPERS}
  const proc = se.processes.byName(${JSON.stringify(proc)});
  const w = proc.windows[${win}];
  if (!safe(() => w.role())) return JSON.stringify({ error: "window not found" });
  let count = 0;
  function node(el, depth, p) {
    if (depth > 25 || count > 4000) return null;
    count++;
    const pos = safe(() => el.position());
    const size = safe(() => el.size());
    const kids = kidsOf(el);
    const children = [];
    for (let i = 0; i < kids.length; i++) {
      const c = node(kids[i], depth + 1, p.concat(i));
      if (c) children.push(c);
    }
    return {
      role: roleOf(el) || "?",
      name: nameOf(el),
      desc: descOf(el),
      value: (v => v === null ? null : v.slice(0, 200))(valOf(el)),
      pos, size, path: p, children,
    };
  }
  return JSON.stringify({ tree: node(w, 0, []), count });
}`;
}

function boundsScript(proc, win) {
  return `function run() {
  ${JXA_HELPERS}
  const proc = se.processes.byName(${JSON.stringify(proc)});
  proc.frontmost = true;
  delay(0.35);
  const w = proc.windows[${win}];
  if (!safe(() => w.role())) return JSON.stringify({ error: "window not found" });
  const p = w.position(), s = w.size();
  return JSON.stringify({ x: p[0], y: p[1], w: s[0], h: s[1] });
}`;
}

function runnerScript(proc, win, steps) {
  return `function run() {
  ${JXA_HELPERS}
  const STEPS = ${JSON.stringify(steps)};
  const proc = se.processes.byName(${JSON.stringify(proc)});
  proc.frontmost = true;
  delay(0.4);
  const win = proc.windows[${win}];
  if (!safe(() => win.role())) return JSON.stringify({ error: "window not found" });

  function matches(el, sel) {
    if (sel.role && roleOf(el) !== sel.role) return false;
    const n = nameOf(el), d = descOf(el);
    if (sel.name !== undefined && n !== sel.name && d !== sel.name) return false;
    if (sel.nameContains) {
      const hay = [n, d, valOf(el)].filter(Boolean).join(" ");
      if (hay.indexOf(sel.nameContains) === -1) return false;
    }
    return true;
  }
  function findAll(sel) { return flatten(win, 0, []).filter(el => matches(el, sel)); }
  // first field of wantRole appearing after a static text whose value starts
  // with label — robust against layout shifts, no coordinates involved
  function fieldAfterLabel(label, wantRole) {
    const ordered = flatten(win, 0, []);
    let seen = false;
    for (let i = 0; i < ordered.length; i++) {
      const el = ordered[i];
      if (!seen) {
        const v = valOf(el);
        if (roleOf(el) === "AXStaticText" && v && v.indexOf(label) === 0) seen = true;
        continue;
      }
      if (roleOf(el) === wantRole) return el;
    }
    return null;
  }
  function resolveField(st, defRole) {
    if (st.label) return fieldAfterLabel(st.label, st.role || defRole);
    return findAll(st.selector || {})[0] || null;
  }

  const results = [];
  for (let s = 0; s < STEPS.length; s++) {
    const st = STEPS[s];
    let ok = false, info = "";
    try {
      if (st.type === "tapOn") {
        const found = findAll(st.selector);
        const el = found[st.selector.index || 0];
        if (!el) throw new Error("no element matches " + JSON.stringify(st.selector));
        el.actions["AXPress"].perform();
        ok = true;
        info = "pressed " + (nameOf(el) || descOf(el) || st.selector.name || roleOf(el)) + " (" + found.length + " match)";
        delay(st.delay != null ? st.delay : 0.8);
      } else if (st.type === "fill") {
        const el = resolveField(st, "AXTextField");
        if (!el) throw new Error("field not found");
        // WKWebView swallows keys typed right after a focus *change* — wait
        // after focusing, verify the value landed, retry once (select-all
        // replace) if not
        let v = "";
        for (let attempt = 0; attempt < 2 && !ok; attempt++) {
          el.focused = true;
          delay(attempt ? 0.7 : 0.4);
          if (st.clear || attempt) { se.keystroke("a", { using: "command down" }); delay(0.15); }
          se.keystroke(st.text);
          delay(0.35);
          v = valOf(el) || "";
          ok = v === st.text || v.indexOf(st.text) !== -1;
        }
        info = "value='" + v + "'";
      } else if (st.type === "assertVisible") {
        const found = findAll(st.selector);
        ok = found.length > 0;
        info = found.length + " match(es)";
      } else if (st.type === "assertValue") {
        const el = resolveField(st, "AXTextField");
        if (!el) throw new Error("field not found");
        const v = valOf(el) || "";
        ok = st.equals !== undefined ? v === st.equals : v.indexOf(st.contains || "") !== -1;
        info = "value='" + v + "'";
      } else if (st.type === "wait") {
        delay((st.ms || 500) / 1000);
        ok = true;
        info = (st.ms || 500) + "ms";
      } else {
        throw new Error("unknown step type: " + st.type);
      }
    } catch (e) {
      ok = false;
      info = String(e && e.message ? e.message : e);
    }
    results.push({ index: s, type: st.type, ok, info });
    if (!ok && st.optional !== true) break;
  }
  return JSON.stringify({ results });
}`;
}

// ---------------------------------------------------------------- screenshot
async function screenshot(proc, win) {
  const bounds = JSON.parse(await jxa(boundsScript(proc, win)));
  if (bounds.error) throw new Error(bounds.error);
  const tmp = path.join(os.tmpdir(), `encore-shot-${Date.now()}.png`);
  await new Promise((res, rej) =>
    execFile('screencapture', ['-x', '-R', `${bounds.x},${bounds.y},${bounds.w},${bounds.h}`, tmp],
      e => (e ? rej(new Error('screencapture failed — grant Screen Recording permission?')) : res())));
  const png = await readFile(tmp);
  await unlink(tmp).catch(() => {});
  return { bounds, png: png.toString('base64') };
}

// ---------------------------------------------------------------- http
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png' };

function send(res, code, body, type = 'application/json') {
  res.writeHead(code, {
    'content-type': type,
    // the Next dev frontend (:4478) calls this server cross-origin
    'access-control-allow-origin': '*',
    'access-control-allow-headers': 'content-type',
  });
  if (Buffer.isBuffer(body) || typeof body === 'string') res.end(body);
  else res.end(JSON.stringify(body));
}

async function readBody(req) {
  const chunks = [];
  for await (const c of req) chunks.push(c);
  return JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}');
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://localhost:${PORT}`);
  try {
    if (req.method === 'OPTIONS') return send(res, 204, '');
    // generic endpoints used by the Next/Tauri frontend in browser mode
    if (url.pathname === '/api/jxa' && req.method === 'POST') {
      const { script, timeoutMs = 120000 } = await readBody(req);
      if (!script) return send(res, 400, { error: 'script required' });
      return send(res, 200, { out: await jxa(script, timeoutMs) });
    }
    if (url.pathname === '/api/capture' && req.method === 'POST') {
      const { x, y, w, h } = await readBody(req);
      const tmp = path.join(os.tmpdir(), `encore-shot-${Date.now()}.png`);
      await new Promise((res2, rej) =>
        execFile('screencapture', ['-x', '-R', `${x},${y},${w},${h}`, tmp],
          e => (e ? rej(new Error('screencapture failed — grant Screen Recording permission?')) : res2())));
      const png = await readFile(tmp);
      await unlink(tmp).catch(() => {});
      return send(res, 200, { out: png.toString('base64') });
    }
    if (url.pathname === '/api/apps') {
      return send(res, 200, JSON.parse(await jxa(appsScript())));
    }
    if (url.pathname === '/api/tree') {
      const proc = url.searchParams.get('proc');
      if (!proc) return send(res, 400, { error: 'proc required' });
      const win = Number(url.searchParams.get('win') || 0);
      return send(res, 200, JSON.parse(await jxa(treeScript(proc, win))));
    }
    if (url.pathname === '/api/screenshot') {
      const proc = url.searchParams.get('proc');
      if (!proc) return send(res, 400, { error: 'proc required' });
      const win = Number(url.searchParams.get('win') || 0);
      return send(res, 200, await screenshot(proc, win));
    }
    if (url.pathname === '/api/run' && req.method === 'POST') {
      const { proc, win = 0, steps = [] } = await readBody(req);
      if (!proc || !steps.length) return send(res, 400, { error: 'proc + steps required' });
      return send(res, 200, JSON.parse(await jxa(runnerScript(proc, win, steps), 300000)));
    }
    // static: / (legacy UI) and /flows/*
    let file = url.pathname === '/' ? '/legacy/index.html' : url.pathname;
    if (!file.startsWith('/legacy/') && !file.startsWith('/flows/')) file = '/legacy' + file;
    const full = path.normalize(path.join(ROOT, file));
    if (!full.startsWith(ROOT)) return send(res, 403, { error: 'forbidden' });
    const data = await readFile(full);
    return send(res, 200, data, MIME[path.extname(full)] || 'application/octet-stream');
  } catch (e) {
    if (e.code === 'ENOENT') return send(res, 404, { error: 'not found' });
    return send(res, 500, { error: String(e.message || e) });
  }
});

server.listen(PORT, () => {
  console.log(`Encore → http://localhost:${PORT}`);
  console.log('Grant Accessibility permission to your terminal/node if the tree comes back empty.');
});
