// Diagnostic types shared by the parser and the reporter.
export type Severity = "error" | "warning" | "uncheckable";

export interface Diagnostic {
  severity: Severity;
  /** Stable machine-readable code. */
  code: string;
  /** Human-readable message. */
  message: string;
  /** File path as passed to the scanner. */
  file: string;
  /** 1-based line number. */
  line: number;
  /** 1-based column number. */
  column: number;
}

// Error codes (fail CI — exit non-zero)
export const E_UNKNOWN_EVENT = "E-UNKNOWN-EVENT"; // event not in dictionary
export const E_DEPRECATED_EVENT = "E-DEPRECATED-EVENT"; // event status: deprecated
export const E_UNKNOWN_PROP = "E-UNKNOWN-PROP"; // literal key not in event schema

// Uncheckable reports (fail CI by default, --allow-dynamic downgrades them)
export const U_TEMPLATE_NAME = "U-TEMPLATE-NAME"; // `event_${x}` style name
export const U_DYNAMIC_NAME = "U-DYNAMIC-NAME"; // identifier / non-literal name

// Warnings (never fail CI — exit 0)
export const W_UNUSED_EVENT = "W-UNUSED-EVENT"; // active dict event never called
export const S_COMPUTED_KEY = "S-COMPUTED-KEY"; // computed prop key skipped
export const S_SPREAD_KEYS = "S-SPREAD-KEYS"; // spread prop keys skipped
