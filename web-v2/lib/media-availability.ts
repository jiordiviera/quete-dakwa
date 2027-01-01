export type MediaAvailability = { version: 1; mode: "preview" | "local-audition" | "release"; narration: boolean; music: boolean; voicePaths: string[] };
const fallback: MediaAvailability = { version: 1, mode: "preview", narration: false, music: false, voicePaths: [] };
export async function lireMediaDisponibles(): Promise<MediaAvailability> {
  try {
    const r = await fetch("/street-preview/media-availability.json", { cache: "no-store" });
    if (!r.ok) return fallback;
    const v = await r.json();
    if (v.version !== 1 || !["preview", "local-audition", "release"].includes(v.mode)) return fallback;
    return { version: 1, mode: v.mode, narration: v.narration === true, music: v.music === true, voicePaths: Array.isArray(v.voicePaths) ? v.voicePaths.filter((p: unknown): p is string => typeof p === "string" && p.startsWith("./assets/voices-local/")) : [] };
  } catch { return fallback; }
}
