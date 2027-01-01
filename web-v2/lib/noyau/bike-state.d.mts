export type Point = { x: number; z: number };
export type Boite = { id: string; minX: number; maxX: number; minZ: number; maxZ: number };
export type PoseMoto = Point & {
  yaw: number; speed: number; steer: number; distance: number; wheelAngle: number; health: number;
  contacts: number; hole: string | null; collision: string | null;
  events?: { type: "pothole" | "collision"; id: string; speed: number; damage: number }[];
};
export type Terrain = { road?: Omit<Boite, "id">; colliders?: Boite[]; potholes?: (Point & { id: string; rx: number; rz: number })[]; canStand?: (p: Point) => boolean };
export type EtatJour2 = {
  career?: {history: {day:number;cash:number;savings:number;reputation:number;earned:number;rent:number;damage:number;purchase:number;owned:boolean;health:number;outcomes:string[];emergencyEarned?:number}[];results:("completed"|"cancelled")[];closed:boolean;leg?:number};
  emergencyJob?: "carrying" | "done"; recoveredOwned?: true;
  version: 1; revision: number; cash: number; savings: number; reputation: number;
  access: "none" | "rented" | "owned"; owned: boolean; rentUsed: boolean; riding: boolean;
  rentPaid: number; purchasePaid: number; deposit: number; depositLost: number; fareEarned: number;
  course: "available" | "accepted" | "aboard" | "completed" | "cancelled";
  bike: PoseMoto; checkpoint: Point & { yaw: number }; origin: import("./day-one-state.js").EtatJour1;
};
export type EvenementJour2 =
  | { type: "reserve-to-cash" | "cash-to-reserve"; amount: number }
  | { type:"foot-back";steer?:number }
  | { type: "rent" | "purchase" | "mount" | "dismount" | "push-back" | "accept-course" | "pickup" | "drop" | "cancel-course" | "return-rental" | "recover-rental" | "recover-owned" | "start-emergency-job" | "finish-emergency-job" | "record-incident" | "checkpoint" | "next-day" | "next-course" | "close-shift" | "stopover" };
export type Contexte = { walker?: Point; world?: Terrain };
export type Stockage = Pick<Storage, "getItem" | "setItem">;
export const SAVE_KEY: string;
export const TERMS: Readonly<{ purchase: number; rent: number; deposit: number; fare: number }>;
export function read(storage: Stockage): { state: EtatJour2 | null; saved?: boolean; notice?: string };
export function begin(storage: Stockage): { state: EtatJour2 | null; saved?: boolean; notice?: string };
export function commit(storage: Stockage, state: EtatJour2, event: EvenementJour2, ctx?: Contexte):
  { ok: true; state: EtatJour2; walker?: Point } | { ok: false; state: EtatJour2; reason: string };

export type EntreeMoto = { steer?: number; throttle?: number; brake?: number; paused?: boolean };
export const COURSE: Readonly<{ id:string; label:string; pickup:Point; drop:Point; park:Point & {yaw:number}; fee:number; pickupRadius:number; dropRadius:number }>;
export function simulate(s: EtatJour2,input: EntreeMoto,dt:number,world:Terrain): EtatJour2;
export function resume(s: EtatJour2,world:Terrain): { state: EtatJour2 | null; blocked: string | null; retry?: boolean };
export function valid(s:unknown): s is EtatJour2;
export function bikeBox(p:PoseMoto): Boite;

export const DAILY_COURSES: readonly (typeof COURSE & {client:string;from:string;to:string})[];
export function dayNumber(s:EtatJour2):number;
export function currentCourse(s:EtatJour2):typeof COURSE & {client?:string;from?:string;to?:string;via?:Point};
export function hasNextCourse(s:EtatJour2):boolean;
export function dayClosed(s:EtatJour2):boolean;
export const EMERGENCY: Readonly<{pickup:Point;drop:Point;fee:number;radius:number}>;
export function emergencyEarned(s:EtatJour2):number;
export function needsEmergencyJob(s:EtatJour2):boolean;

export function targetStop(s:EtatJour2):Point;
export function hasStopover(s:EtatJour2):boolean;
export const LONG_COURSES: readonly (typeof COURSE & {client:string;from:string;to:string;via?:Point})[];

export const POTHOLES: readonly (Point & {id:string;rx:number;rz:number})[];
