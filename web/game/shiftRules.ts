import { readAccidents, type AccidentState } from './accidents.ts';

export const CLASSIC_DAY = 360;
export const TOUR_DAY = 660;
export const OWNER_DUE = 2000;
export const CONTRACT_PRICE = 1800;
export const COMMISSION = 150;
export const WAIT_SECONDS = 12;

export const profiles = [
  { id: 'balanced', floor: .85, ceiling: 1.35, tolerance: 100, seconds: 12, comfort: 80, tip: 100, timed: true },
  { id: 'rushed', floor: 1, ceiling: 1.65, tolerance: 0, seconds: 7, comfort: 50, tip: 150, timed: true },
  { id: 'careful', floor: .75, ceiling: 1.15, tolerance: 150, seconds: 0, comfort: 90, tip: 200, timed: false },
] as const;
export type Profile = typeof profiles[number];
const round = (n: number) => Math.round(n / 50) * 50;

export function quote(profile: Profile, distance: number, draw: number) {
  const fair = round(100 + distance * 1.2);
  const first = Math.max(100, round(fair * profile.floor));
  const cap = Math.max(first, round(fair * (profile.ceiling - .25 + draw * .25)));
  return { first, cap };
}

export function bargain(profile: Profile, price: number, cap: number) {
  if (price <= cap) return 'accept';
  return price - cap <= profile.tolerance ? 'counter' : 'leave';
}

export function ridePayment(profile: Profile, price: number, comfort: number, left: number) {
  const tip = comfort >= profile.comfort && (!profile.timed || left > 0) ? profile.tip : 0;
  const cut = comfort < 40 ? Math.min(price, 100) : 0;
  return { tip, cut, total: price + tip - cut };
}

export type Contract = 'available' | 'declined' | 'supplier' | 'decision' | 'wait' | 'backup'
  | 'delivery' | 'delivery-backup' | 'return' | 'return-backup' | 'paid';
export type ContractEvent = 'accept' | 'decline' | 'arrive' | 'wait' | 'detour' | 'ready';
const transitions: Partial<Record<Contract, Partial<Record<ContractEvent, Contract>>>> = {
  available: { accept: 'supplier', decline: 'declined' },
  supplier: { arrive: 'decision' },
  decision: { wait: 'wait', detour: 'backup' },
  wait: { ready: 'delivery' },
  backup: { arrive: 'delivery-backup' },
  delivery: { arrive: 'return' },
  'delivery-backup': { arrive: 'return-backup' },
  return: { arrive: 'paid' },
  'return-backup': { arrive: 'paid' },
  paid: {},
  declined: {},
};

export function contractTransition(state: Contract, event: ContractEvent) {
  const next = transitions[state]?.[event] ?? state;
  const payment = next === 'paid' && state !== next ? CONTRACT_PRICE - (state === 'return-backup' ? COMMISSION : 0) : 0;
  return { next, payment };
}

export function contractActive(state: Contract) {
  return state !== 'available' && state !== 'declined' && state !== 'paid';
}

export type Bank = { day: number; savings: number };
export type DayEnd = Bank & { rides: number; earned: number; fuel: number; owed: number; left: number; repairs?: number };
export type TourSave = Bank & {
  version: 1;
  circuit: string;
  contract: Contract;
  wait: number;
  time: number;
  earned: number;
  fuel: number;
  rides: number;
  pose: { x: number; z: number; heading: number };
  ride: { stop: number; profile: Profile['id']; price: number; comfort: number; left: number } | null;
  end: DayEnd | null;
  accidents?: AccidentState;
};

export function settleDay(bank: Bank, rides: number, earned: number, fuel: number, repairs = 0): DayEnd {
  const petrol = Math.round(fuel);
  const left = earned - petrol - OWNER_DUE - repairs;
  return { day: bank.day, rides, earned, fuel: petrol, owed: OWNER_DUE, left, savings: bank.savings + left, ...(repairs ? { repairs } : {}) };
}

export function dayAction(time: number, limit: number, inProgress: boolean) {
  return time < limit ? 'open' : inProgress ? 'finish-ride' : 'settle';
}

export function readBank(value: unknown): Bank {
  const data = value as Bank | null;
  return data && Number.isSafeInteger(data.day) && data.day > 0 && Number.isSafeInteger(data.savings)
    ? { day: data.day, savings: data.savings } : { day: 1, savings: 0 };
}

export function readTour(value: unknown, circuit: string, hasStop: (stop: number) => boolean): TourSave | null {
  const s = value as TourSave | null;
  const nonnegative = (n: number) => Number.isFinite(n) && n >= 0;
  if (!s || s.version !== 1 || s.circuit !== circuit || !Object.hasOwn(transitions, s.contract)
    || !s.pose || ![s.pose.x, s.pose.z, s.pose.heading].every(Number.isFinite) || Math.max(Math.abs(s.pose.x), Math.abs(s.pose.z)) > 250
    || ![s.time, s.wait, s.earned, s.fuel, s.rides].every(nonnegative)
    || !Number.isSafeInteger(s.earned) || !Number.isSafeInteger(s.rides) || s.wait > WAIT_SECONDS
    || readBank(s).day !== s.day || readBank(s).savings !== s.savings) return null;
  const accidents = readAccidents(s.accidents);
  if (!accidents) return null;
  if (s.ride !== null) {
    const r = s.ride;
    if (!r || contractActive(s.contract) || !Number.isInteger(r.stop) || !hasStop(r.stop)
      || !profiles.some((p) => p.id === r.profile) || !Number.isSafeInteger(r.price) || r.price < 100
      || !nonnegative(r.comfort) || r.comfort > 100 || !Number.isFinite(r.left)) return null;
  }
  if (s.end !== null) {
    if (!s.end || s.time < TOUR_DAY || s.ride || contractActive(s.contract)) return null;
    const end = settleDay(s, s.rides, s.earned, s.fuel, accidents.repairs);
    if ((s.end.repairs ?? 0) !== accidents.repairs) return null;
    if ((Object.keys(end) as (keyof DayEnd)[]).some((key) => s.end![key] !== end[key])) return null;
  }
  return s;
}
