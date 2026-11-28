#!/usr/bin/env node
// trk-lint CLI.
//   Exit 0 : no errors (warnings only, or nothing at all)
//   Exit 1 : at least one error (or uncheckable, unless --allow-dynamic)
//   Exit 2 : usage / IO problem
import * as path from "path";
import { loadDictionary } from "./dictionary";
import { scanRoot, unusedEventDiagnostics } from "./scanner";

interface CliOptions {
  dict: string;
  src: string[];
  maxWarnings: number | null;
  allowDynamic: boolean;
}

function parseArgs(argv: string[]): CliOptions {
  const opts: CliOptions = {
    dict: "",
    src: [],
    maxWarnings: null,
    allowDynamic: false,
  };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--dict") {
      opts.dict = argv[++i] ?? "";
    } else if (a === "--src") {
      const v = argv[++i];
      if (v) {
        opts.src.push(v);
      }
    } else if (a === "--max-warnings") {
      const n = Number(argv[++i]);
      opts.maxWarnings = Number.isFinite(n) ? n : null;
    } else if (a === "--allow-dynamic") {
      opts.allowDynamic = true;
    } else {
      console.error(`trk-lint: unknown argument "${a}"`);
      process.exit(2);
    }
  }
  if (!opts.dict || opts.src.length === 0) {
    console.error(
      "usage: trk-lint --dict <event_dictionary.yaml> --src <dir-or-file> [--src more...] [--max-warnings N] [--allow-dynamic]"
    );
    process.exit(2);
  }
  return opts;
}

function main(): void {
  const opts = parseArgs(process.argv.slice(2));

  let dict;
  try {
    dict = loadDictionary(path.resolve(opts.dict));
  } catch (e) {
    console.error(`trk-lint: cannot load dictionary: ${(e as Error).message}`);
    process.exit(2);
  }

  // Aggregate called-event names across ALL roots first, then compute the
  // unused-event diff once — per-root diffs would produce false
  // "never called" warnings when an event is called in another root.
  const all: ReturnType<typeof scanRoot>["diagnostics"] = [];
  const calledAll = new Set<string>();
  for (const root of opts.src) {
    const r = scanRoot(path.resolve(root), dict);
    all.push(...r.diagnostics);
    for (const name of r.calledEvents) {
      calledAll.add(name);
    }
  }
  all.push(...unusedEventDiagnostics(dict, calledAll));

  const order = { error: 0, uncheckable: 1, warning: 2 } as const;
  all.sort(
    (a, b) =>
      order[a.severity] - order[b.severity] ||
      a.file.localeCompare(b.file) ||
      a.line - b.line
  );

  for (const d of all) {
    const loc =
      d.line > 0 ? `${d.file}:${d.line}:${d.column}` : d.file;
    console.log(`${d.severity}  ${loc}  ${d.message}  (${d.code})`);
  }

  const errors = all.filter((d) => d.severity === "error");
  const uncheckable = all.filter((d) => d.severity === "uncheckable");
  // With --allow-dynamic, uncheckable names no longer fail the job and are
  // reported in the warnings count (their printed severity stays "uncheckable").
  const warnings = all.filter(
    (d) => d.severity === "warning" || (opts.allowDynamic && d.severity === "uncheckable")
  );

  console.log(
    `trk-lint: ${errors.length + (opts.allowDynamic ? 0 : uncheckable.length)} error(s), ${warnings.length} warning(s)` +
      (opts.allowDynamic && uncheckable.length > 0
        ? `, ${uncheckable.length} uncheckable (allowed)`
        : "")
  );

  if (errors.length > 0 || (opts.allowDynamic === false && uncheckable.length > 0)) {
    process.exitCode = 1;
  } else if (
    opts.maxWarnings !== null &&
    warnings.length > opts.maxWarnings
  ) {
    process.exitCode = 1;
  } else {
    process.exitCode = 0;
  }
}

main();
