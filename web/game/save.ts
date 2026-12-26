// Sauvegarde locale au navigateur : position et orientation du joueur.
import { clearMission } from './mission';

export type Save = { x: number; z: number; yaw: number };
const KEY = 'quete-dakwa:position';

export function loadSave(): Save | null {
  try {
    const data = JSON.parse(localStorage.getItem(KEY) ?? 'null');
    return data && [data.x, data.z, data.yaw].every(Number.isFinite) ? data : null;
  } catch {
    return null;
  }
}

export function writeSave(save: Save) {
  try { localStorage.setItem(KEY, JSON.stringify(save)); } catch { /* stockage refusé */ }
}

export const clearSave = () => {
  try { localStorage.removeItem(KEY); } catch { /* stockage refusé */ }
  clearMission();   // nouvelle partie : la mission repart aussi
};
