// Flow model + pure helpers shared by the studio panels.

export type Selector = {
  role?: string;
  name?: string;
  nameContains?: string;
  index?: number;
};

export type Step =
  | { type: "tapOn"; selector: Selector; delay?: number; optional?: boolean }
  | {
      type: "fill";
      text: string;
      label?: string;
      selector?: Selector;
      role?: string;
      clear?: boolean;
      optional?: boolean;
    }
  | { type: "assertVisible"; selector: Selector; optional?: boolean }
  | {
      type: "assertValue";
      equals?: string;
      contains?: string;
      label?: string;
      selector?: Selector;
      role?: string;
      optional?: boolean;
    }
  | { type: "wait"; ms: number; optional?: boolean };

export type StepResult = { index: number; type: string; ok: boolean; info: string };

export type AxNode = {
  id: string;
  role: string;
  name: string | null;
  desc: string | null;
  value: string | null;
  pos: [number, number] | null;
  size: [number, number] | null;
  path: number[];
  children: AxNode[];
};

export type AppWindow = { proc: string; windows: string[] };
export type Bounds = { x: number; y: number; w: number; h: number };

export const INTERACTIVE_ROLE =
  /Button|Link|TextField|TextArea|CheckBox|RadioButton|ComboBox|PopUp|Tab/;

export function clientMatches(n: AxNode, s: Selector): boolean {
  if (s.role && n.role !== s.role) return false;
  if (s.name !== undefined && n.name !== s.name && n.desc !== s.name) return false;
  if (s.nameContains) {
    const hay = [n.name, n.desc, n.value].filter(Boolean).join(" ");
    if (!hay.includes(s.nameContains)) return false;
  }
  return true;
}

export function suggestSelector(n: AxNode, flat: AxNode[]): Selector {
  const s: Selector = { role: n.role };
  if (n.name) s.name = n.name;
  else if (n.desc) s.name = n.desc;
  else if (n.value) s.nameContains = String(n.value).slice(0, 30);
  const m = flat.filter((x) => clientMatches(x, s));
  if (m.length > 1) s.index = m.indexOf(n);
  return s;
}

// nearest preceding meaningful static text = the field's label
export function nearestLabel(n: AxNode, flat: AxNode[]): string | null {
  const i = flat.indexOf(n);
  for (let k = i - 1; k > i - 15 && k >= 0; k--) {
    const m = flat[k];
    if (
      m.role === "AXStaticText" &&
      m.value &&
      m.value.trim().length > 2 &&
      !/^[*()\s]+$/.test(m.value.trim())
    )
      return m.value.replace(/\s*\*\s*$/, "").trim();
  }
  return null;
}

export function selStr(s?: Selector): string {
  if (!s) return "?";
  let t = s.role ? s.role.replace(/^AX/, "") : "*";
  if (s.name) t += ` "${s.name}"`;
  if (s.nameContains) t += ` ~"${s.nameContains}"`;
  if (s.index) t += ` [${s.index}]`;
  return t;
}

export function stepSummary(s: Step): string {
  switch (s.type) {
    case "tapOn":
      return `tapOn ${selStr(s.selector)}`;
    case "fill":
      return `fill ${s.label ? `[${s.label}]` : selStr(s.selector)} ← "${s.text}"`;
    case "assertVisible":
      return `assertVisible ${selStr(s.selector)}`;
    case "assertValue":
      return `assertValue ${s.label ? `[${s.label}]` : selStr(s.selector)} == "${s.equals ?? s.contains}"`;
    case "wait":
      return `wait ${s.ms}ms`;
  }
}

export function toYaml(app: string | null, steps: Step[]): string {
  let y = `# Encore flow\napp: ${JSON.stringify(app || "")}\nsteps:\n`;
  for (const s of steps) {
    y += `  - ${s.type}:\n`;
    const o: Record<string, unknown> = { ...s };
    delete o.type;
    const emit = (obj: Record<string, unknown>, ind: string) => {
      for (const [k, v] of Object.entries(obj)) {
        if (v && typeof v === "object") {
          y += `${ind}${k}:\n`;
          emit(v as Record<string, unknown>, `${ind}  `);
        } else y += `${ind}${k}: ${JSON.stringify(v)}\n`;
      }
    };
    emit(o, "      ");
  }
  return y;
}
