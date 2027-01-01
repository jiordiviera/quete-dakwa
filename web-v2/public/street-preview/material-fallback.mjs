/** Reuse the material already provided by the reviewed scene. Load the external
 * fallback texture set only when the material is actually absent. */
export async function resolveRoadMaterial(primary, loadFallback) {
  return primary ?? await loadFallback();
}
