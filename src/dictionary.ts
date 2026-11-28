// Loads the event dictionary (YAML, TRK-001 stub structure) and exposes
// name -> {status, props(schema)} lookups. Fictional data only.
import * as fs from "fs";
import * as yaml from "yaml";

export interface EventSchema {
  type?: string | string[];
  properties?: Record<string, unknown>;
  required?: string[];
}

export interface DictEvent {
  name: string;
  status: "active" | "deprecated";
  auto_collected?: boolean;
  props?: EventSchema;
}

export interface Dictionary {
  /** All events keyed by name. */
  events: Map<string, DictEvent>;
  /** Active event names, for the unused-event diff. */
  activeNames: string[];
}

export function loadDictionary(path: string): Dictionary {
  const raw = fs.readFileSync(path, "utf-8");
  const doc = yaml.parse(raw) as {
    events?: Record<string, DictEvent>;
  } | null;

  if (!doc || !doc.events || typeof doc.events !== "object") {
    throw new Error(`dictionary file has no events map: ${path}`);
  }

  const events = new Map<string, DictEvent>();
  for (const ev of Object.values(doc.events)) {
    if (!ev || typeof ev.name !== "string") {
      continue;
    }
    // Fail closed: an unrecognized status value is a dictionary defect,
    // never silently treated as active.
    if (ev.status !== "active" && ev.status !== "deprecated") {
      throw new Error(
        `event "${ev.name}" has unrecognized status "${String(
          ev.status
        )}" (expected "active" or "deprecated") in ${path}`
      );
    }
    const status = ev.status === "deprecated" ? "deprecated" : "active";
    events.set(ev.name, { ...ev, status });
  }

  return {
    events,
    activeNames: [...events.values()].filter((e) => e.status === "active").map((e) => e.name),
  };
}
