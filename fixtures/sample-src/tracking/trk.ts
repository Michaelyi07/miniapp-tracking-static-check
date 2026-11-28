// Tracking SDK stub (TRK-005/006/007 are out of scope for this ticket).
// Shape aligned with the family SDK: init + manual track. Fictional data only.
export interface TrkInitOptions {
  endpoint: string;
  appVersion: string;
  siteId: string;
  autoCollect?: boolean;
  debug?: boolean;
  whitelist?: string[];
  onEvent?: (e: Record<string, unknown>) => void;
}

export function init(_options: TrkInitOptions): void {
  /* stub — real transport lands with TRK-005 */
}

export function track(_event: string, _props?: Record<string, unknown>): void {
  /* stub — real transport lands with TRK-005 */
}
