// trk-lint scanner: parses TS/JS sources with the TypeScript Compiler API
// (pure syntax layer — ts.createSourceFile, no Program/TypeChecker needed for
// call-shape matching, per the official Compiler API wiki) and validates every
// track(...) call against the event dictionary.
//
// Recognition rule (syntax-level import binding resolution): a call is a
// track call when the callee identifier is `track` itself, a *local alias*
// bound to `track` (`import { track as tr }`, `const t = track;`), a
// property/element access whose *suffix* name is `track` (covers
// `trk.track(...)`, `a?.track(...)`, `list["track"](...)`, and namespace
// imports `import * as trk; trk.track(...)`). Remaining limitation, declared
// in the README: dynamically generated call sites (the function passed
// around in non-trivial ways) are not recognized — never silently hidden.
//
// Dynamic event names (identifiers, interpolated template literals) are
// reported as *uncheckable* errors rather than silently skipped.
import * as fs from "fs";
import * as path from "path";
import * as ts from "typescript";
import {
  Dictionary,
  EventSchema,
} from "./dictionary";
import {
  Diagnostic,
  E_DEPRECATED_EVENT,
  E_UNKNOWN_EVENT,
  E_UNKNOWN_PROP,
  S_COMPUTED_KEY,
  S_SPREAD_KEYS,
  U_DYNAMIC_NAME,
  U_TEMPLATE_NAME,
  W_UNUSED_EVENT,
} from "./types";

const SCAN_EXTENSIONS = new Set([".ts", ".tsx", ".js", ".jsx"]);

/**
 * Local names bound to `track` in this file, at the syntax layer:
 * - `import { track } from "..."` / `import { track as tr } from "..."`
 * - `import track from "..."` (default binding named track)
 * - `const t = track;` / `let t = track;` / `var t = track;`
 */
function collectTrackLocalNames(sf: ts.SourceFile): Set<string> {
  const names = new Set<string>();
  const walkForBindings = (node: ts.Node) => {
    if (ts.isImportDeclaration(node)) {
      const clause = node.importClause;
      if (clause) {
        if (clause.name && clause.name.text === "track") {
          names.add(clause.name.text);
        }
        const named = clause.namedBindings;
        if (named && ts.isNamedImports(named)) {
          for (const el of named.elements) {
            // propertyName = imported name; name = local alias.
            const importedName = el.propertyName
              ? el.propertyName.text
              : el.name.text;
            if (importedName === "track") {
              names.add(el.name.text);
            }
          }
        }
      }
    } else if (
      ts.isVariableDeclaration(node) &&
      ts.isIdentifier(node.name) &&
      node.initializer &&
      ts.isIdentifier(node.initializer) &&
      node.initializer.text === "track"
    ) {
      names.add(node.name.text);
    }
    ts.forEachChild(node, walkForBindings);
  };
  walkForBindings(sf);
  return names;
}

function collectFiles(root: string): string[] {
  const out: string[] = [];
  const walk = (dir: string) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (entry.name === "node_modules" || entry.name.startsWith(".")) {
        continue;
      }
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        walk(full);
      } else if (
        SCAN_EXTENSIONS.has(path.extname(entry.name)) &&
        !entry.name.endsWith(".d.ts")
      ) {
        out.push(full);
      }
    }
  };
  const stat = fs.statSync(root);
  if (stat.isDirectory()) {
    walk(root);
  } else if (SCAN_EXTENSIONS.has(path.extname(root))) {
    out.push(root);
  }
  return out.sort();
}

interface SourcePos {
  line: number; // 1-based
  column: number; // 1-based
}

/** getLineAndCharacterOfPosition is 0-based (official); report +1. */
function posOf(sf: ts.SourceFile, node: ts.Node): SourcePos {
  const { line, character } = sf.getLineAndCharacterOfPosition(node.getStart(sf));
  return { line: line + 1, column: character + 1 };
}

/** Callee suffix name for the four recognized shapes, else null. */
function calleeSuffixName(expression: ts.Expression): string | null {
  if (ts.isIdentifier(expression)) {
    return expression.text;
  }
  if (ts.isPropertyAccessExpression(expression)) {
    return expression.name.text; // covers `trk.track(...)` and `a?.track(...)`
  }
  if (ts.isElementAccessExpression(expression)) {
    const arg = expression.argumentExpression;
    if (ts.isStringLiteral(arg)) {
      return arg.text; // `list["track"](...)`
    }
  }
  return null;
}

/** Top-level literal keys of an object literal; skipped keys produce warnings. */
function objectLiteralKeys(
  obj: ts.ObjectLiteralExpression,
  sf: ts.SourceFile,
  file: string,
  report: (d: Diagnostic) => void
): { literalKeys: string[]; hasUnverifiableKeys: boolean } {
  const literalKeys: string[] = [];
  let hasUnverifiableKeys = false;

  for (const prop of obj.properties) {
    if (ts.isSpreadAssignment(prop)) {
      hasUnverifiableKeys = true;
      const p = posOf(sf, prop);
      report({
        severity: "warning",
        code: S_SPREAD_KEYS,
        message: "spread properties cannot be verified; keys are skipped (not falsely flagged)",
        file,
        line: p.line,
        column: p.column,
      });
      continue;
    }
    if (ts.isPropertyAssignment(prop) || ts.isShorthandPropertyAssignment(prop)) {
      if (
        prop.name &&
        prop.name.kind === ts.SyntaxKind.ComputedPropertyName
      ) {
        hasUnverifiableKeys = true;
        const p = posOf(sf, prop);
        report({
          severity: "warning",
          code: S_COMPUTED_KEY,
          message: "computed property name cannot be verified; key is skipped (not falsely flagged)",
          file,
          line: p.line,
          column: p.column,
        });
        continue;
      }
      // Identifier (`{ foo }` shorthand included) or string/numeric literal key.
      literalKeys.push(prop.name.getText(sf).replace(/^['"]|['"]$/g, ""));
      continue;
    }
    // Method/get/set accessors in an object literal: not data props, ignore.
  }

  return { literalKeys, hasUnverifiableKeys };
}

function schemaAllowsKey(schema: EventSchema | undefined, key: string): boolean {
  if (!schema || !schema.properties) {
    return false; // no schema properties declared -> any literal key is unknown
  }
  return Object.prototype.hasOwnProperty.call(schema.properties, key);
}

function isTrackCallee(node: ts.CallExpression, localNames: Set<string>): boolean {
  const expr = node.expression;
  if (ts.isIdentifier(expr)) {
    return expr.text === "track" || localNames.has(expr.text);
  }
  const suffix = calleeSuffixName(expr);
  return suffix === "track" || (suffix !== null && localNames.has(suffix));
}

function checkCall(
  node: ts.CallExpression,
  sf: ts.SourceFile,
  file: string,
  dict: Dictionary,
  localNames: Set<string>,
  report: (d: Diagnostic) => void
): void {
  if (!isTrackCallee(node, localNames)) {
    return;
  }
  const p = posOf(sf, node);

  // --- event name (arguments[0]; typeArguments never shifts arguments) ---
  const nameArg = node.arguments[0];
  if (!nameArg) {
    report({
      severity: "error",
      code: E_UNKNOWN_EVENT,
      message: "track() called without an event name argument",
      file,
      line: p.line,
      column: p.column,
    });
    return;
  }

  let eventName: string | null = null;
  if (ts.isStringLiteral(nameArg) || ts.isNoSubstitutionTemplateLiteral(nameArg)) {
    eventName = nameArg.text;
  } else if (ts.isTemplateExpression(nameArg)) {
    report({
      severity: "uncheckable",
      code: U_TEMPLATE_NAME,
      message: "interpolated template-literal event name cannot be checked statically (not silently skipped)",
      file,
      line: p.line,
      column: p.column,
    });
    return;
  } else {
    report({
      severity: "uncheckable",
      code: U_DYNAMIC_NAME,
      message: "dynamic event name cannot be checked statically (not silently skipped)",
      file,
      line: p.line,
      column: p.column,
    });
    return;
  }

  // --- dictionary checks ---
  const dictEvent = dict.events.get(eventName);
  if (!dictEvent) {
    report({
      severity: "error",
      code: E_UNKNOWN_EVENT,
      message: `unknown event "${eventName}" (not in the dictionary)`,
      file,
      line: p.line,
      column: p.column,
    });
  } else if (dictEvent.status === "deprecated") {
    report({
      severity: "error",
      code: E_DEPRECATED_EVENT,
      message: `event "${eventName}" is deprecated (do not use in new code)`,
      file,
      line: p.line,
      column: p.column,
    });
  }

  // --- props key checks (top-level literal keys only) ---
  const propsArg = node.arguments[1];
  if (propsArg && ts.isObjectLiteralExpression(propsArg)) {
    const { literalKeys } = objectLiteralKeys(propsArg, sf, file, report);
    for (const key of literalKeys) {
      if (dictEvent && !schemaAllowsKey(dictEvent.props, key)) {
        const kp = posOf(sf, propsArg);
        report({
          severity: "error",
          code: E_UNKNOWN_PROP,
          message: `unknown prop key "${key}" for event "${eventName}" (not in the event schema)`,
          file,
          line: kp.line,
          column: kp.column,
        });
      }
    }
  }
}

function visit(
  node: ts.Node,
  sf: ts.SourceFile,
  file: string,
  dict: Dictionary,
  localNames: Set<string>,
  report: (d: Diagnostic) => void
): void {
  if (ts.isCallExpression(node)) {
    checkCall(node, sf, file, dict, localNames, report);
  }
  ts.forEachChild(node, (child) => visit(child, sf, file, dict, localNames, report));
}

export interface ScanResult {
  diagnostics: Diagnostic[];
  /** All literal event names found in code (for the unused diff). */
  calledEvents: Set<string>;
}

export function scanSourceText(
  fileName: string,
  text: string,
  dict: Dictionary
): { diagnostics: Diagnostic[]; calledEvents: Set<string> } {
  const sf = ts.createSourceFile(fileName, text, ts.ScriptTarget.Latest, true);
  const diagnostics: Diagnostic[] = [];
  const calledEvents = new Set<string>();
  const report = (d: Diagnostic) => diagnostics.push(d);
  const localNames = collectTrackLocalNames(sf);

  visit(sf, sf, fileName, dict, localNames, report);

  // Collect literal names in a second pass so uncheckable calls never pollute
  // the called set (a dynamic name cannot prove an event is "called").
  const collect = (node: ts.Node) => {
    if (ts.isCallExpression(node) && isTrackCallee(node, localNames)) {
      const nameArg = node.arguments[0];
      if (ts.isStringLiteral(nameArg) || ts.isNoSubstitutionTemplateLiteral(nameArg)) {
        calledEvents.add(nameArg.text);
      }
    }
    ts.forEachChild(node, collect);
  };
  collect(sf);

  return { diagnostics, calledEvents };
}

/** Scan one root WITHOUT the unused-event diff (call-level diagnostics only). */
export function scanRoot(root: string, dict: Dictionary): ScanResult {
  const diagnostics: Diagnostic[] = [];
  const called = new Set<string>();

  for (const file of collectFiles(root)) {
    const text = fs.readFileSync(file, "utf-8");
    const r = scanSourceText(file, text, dict);
    diagnostics.push(...r.diagnostics);
    for (const name of r.calledEvents) {
      called.add(name);
    }
  }

  return { diagnostics, calledEvents: called };
}

/**
 * Dictionary active events never called in code -> warning (not an error).
 * Applied ONCE over the aggregate of all scanned roots (multi-root CLI runs
 * must not produce per-root false "never called" warnings).
 */
export function unusedEventDiagnostics(
  dict: Dictionary,
  called: Set<string>
): Diagnostic[] {
  const diagnostics: Diagnostic[] = [];
  for (const name of dict.activeNames) {
    if (!called.has(name)) {
      diagnostics.push({
        severity: "warning",
        code: W_UNUSED_EVENT,
        message: `active dictionary event "${name}" is never called in the scanned source`,
        file: "(dictionary)",
        line: 0,
        column: 0,
      });
    }
  }
  return diagnostics;
}

/** Convenience single-root scan including the unused-event diff. */
export function scan(root: string, dict: Dictionary): ScanResult {
  const r = scanRoot(root, dict);
  const diagnostics = [
    ...r.diagnostics,
    ...unusedEventDiagnostics(dict, r.calledEvents),
  ];
  return { diagnostics, calledEvents: r.calledEvents };
}
