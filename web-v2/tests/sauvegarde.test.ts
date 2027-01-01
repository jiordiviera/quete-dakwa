import assert from "node:assert/strict";
import { test } from "node:test";
import { initiale, relire } from "../lib/sauvegarde.ts";

test("des préférences importées sont vérifiées", () => {
  assert.deepEqual(relire(JSON.stringify(initiale)), initiale);
  assert.equal(relire("n'importe quoi"), null);
  assert.equal(relire(JSON.stringify({ ...initiale, version: 2 })), null);
  assert.equal(relire(JSON.stringify({ ...initiale, reglages: { ...initiale.reglages, musique: "fort" } }))?.reglages.musique, 70);
  assert.equal(relire(JSON.stringify({ ...initiale, reglages: { ...initiale.reglages, coque: 9 } }))?.reglages.coque, 0);
});
