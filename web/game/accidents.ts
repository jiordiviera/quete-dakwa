// Effets non graphiques d'un choc provoqué par la conduite du joueur.
export const REPAIR_CAP = 600;
export const STOP_SECONDS = 2.5;
export const IMPACT_COOLDOWN = 5;

export type AccidentState = { repairs: number; paused: number; cooldown: number; release: boolean };
export const freshAccidents = (): AccidentState => ({ repairs: 0, paused: 0, cooldown: 0, release: false });

export function readAccidents(value: unknown): AccidentState | null {
  if (value === undefined) return freshAccidents(); // sauvegardes avant ce lot
  const s = value as AccidentState | null;
  if (!s || !Number.isSafeInteger(s.repairs) || s.repairs < 0 || s.repairs > REPAIR_CAP
      || !Number.isFinite(s.paused) || s.paused < 0 || s.paused > STOP_SECONDS
      || !Number.isFinite(s.cooldown) || s.cooldown < 0 || s.cooldown > IMPACT_COOLDOWN
      || typeof s.release !== 'boolean') return null;
  return { ...s };
}

export function tickAccidents(state: AccidentState, dt: number, throttle: number): AccidentState {
  return { ...state, paused: Math.max(0, state.paused - dt),
    cooldown: Math.max(0, state.cooldown - dt),
    release: state.release && throttle > 0 };
}
export const immobilized = (state: AccidentState) => state.paused > 0 || state.release;

/** L'impulsion normale perdue par le joueur, et non la poussée subie à l'arrêt. */
export function impactConsequence(state: AccidentState, normalSpeed: number, ownSpeed: number) {
  const force = Math.min(Math.abs(ownSpeed), normalSpeed);
  if (!Number.isFinite(force) || force < 2.5 || state.cooldown > 0 || immobilized(state))
    return { state, kind: 'none' as const, comfort: 0, fee: 0 };
  if (force < 6.7) return { state: { ...state, cooldown: 1.5 }, kind: 'minor' as const,
    comfort: Math.min(7, Math.round(force)), fee: 0 };
  const fee = Math.min(REPAIR_CAP - state.repairs, force >= 9 ? 250 : 150);
  return { state: { repairs: state.repairs + fee, paused: STOP_SECONDS, cooldown: IMPACT_COOLDOWN, release: true },
    kind: 'major' as const, comfort: Math.min(20, Math.round(force * 1.7)), fee };
}
