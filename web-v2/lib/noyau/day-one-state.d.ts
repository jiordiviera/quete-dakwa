export type Produit = "eau" | "savon" | "biscuit" | "jus";
export type Commande = "safe" | "fragile";
export type EtatJour1 = {
  version: 1; stage: 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7; cash: number; savings: number; reputation: number;
  order: Commande | null; condition: number; deposit: number; receipt: boolean; water: number;
  earned: number; spent: number; deliveryEarned: number; passengerContribution: number;
  help: null | "decline" | "accepted" | "done"; allocation: null | "save" | "keep";
  packed: Record<Produit, number>; introSeen: boolean;
};
export type EvenementJour1 =
  | { type: "intro" | "pack-confirm" | "water-buy" | "water-give" | "deliver" }
  | { type: "offer"; order: Commande }
  | { type: "pack-item"; product: Produit; delta: 1 | -1 }
  | { type: "damage"; amount: number }
  | { type: "help-choice"; help: boolean }
  | { type: "settle"; save: boolean };
export const SAVE_KEY: string;
export const MOTO_TARGET: number;
export const OFFERS: Record<Commande, { label: string; pay: number; deposit: number; recipe: Record<Produit, number> }>;
export const fresh: () => EtatJour1;
export function load(storage: Pick<Storage, "getItem">): { state: EtatJour1; saved: boolean; notice?: string };
export function persist(storage: Pick<Storage, "setItem">, state: EtatJour1): boolean;
export function transition(state: EtatJour1, event: EvenementJour1): EtatJour1 | null;
export function valid(state: unknown): state is EtatJour1;
