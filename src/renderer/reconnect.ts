// Auto-reconnect: pure decisions, kept apart from the DOM so they can be tested.
//
// OpenVPN reports a dropped tunnel by exiting while connected; the main process
// turns that into { phase: 'disconnected', message: 'Connection closed' }.
// A user's Disconnect (or switching servers) always passes through
// 'disconnecting' first and carries no message, so it never matches.

export interface PhaseLike {
  phase: string;
  message?: string;
}

export interface ServerLike {
  id: string;
  countryShort: string;
}

export const DROP_MESSAGE = 'Connection closed';
/** Servers tried after a drop, the lost one included. */
export const RECONNECT_TRIES = 3;
/** Pause before the first attempt, so the old tunnel is fully gone. */
export const RECONNECT_DELAY_MS = 2000;

/** True when a working tunnel went down without the user asking for it. */
export function isUnexpectedDrop(previousPhase: string | undefined, next: PhaseLike): boolean {
  return previousPhase === 'connected' && next.phase === 'disconnected' && next.message === DROP_MESSAGE;
}

/**
 * Which VPN Gate servers to try after a drop: the same server first, then the
 * best others in the same country, then the best elsewhere. `ranked` is the
 * server list best-first; the lost server is used as given if the list no
 * longer has it.
 */
export function reconnectPlan<T extends ServerLike>(lost: T, ranked: T[], max = RECONNECT_TRIES): T[] {
  const same = ranked.find((s) => s.id === lost.id) ?? lost;
  const others = ranked.filter((s) => s.id !== lost.id);
  const sameCountry = others.filter((s) => s.countryShort === lost.countryShort);
  const elsewhere = others.filter((s) => s.countryShort !== lost.countryShort);
  return [same, ...sameCountry, ...elsewhere].slice(0, Math.max(1, max));
}

/** Log line once auto-reconnect has brought the tunnel back. */
export function reconnectedMessage(
  server: { countryLong?: string; hostName?: string } | undefined,
  elapsedMs: number,
): string {
  const where = server?.hostName ? ` to ${server.countryLong ? `${server.countryLong} · ` : ''}${server.hostName}` : '';
  const secs = Math.max(1, Math.round(elapsedMs / 1000));
  return `✓ Reconnected${where} after ${secs} s.`;
}
