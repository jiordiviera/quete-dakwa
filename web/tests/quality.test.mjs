import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveQuality, renderProfile, reduceBudget, qualityHref, sceneProfile, reduceSceneDetail, viewRange, recoverSceneDetail, recoverBudget, isGameplaySample } from '../game/quality.ts';
import { classifyStartupError, STARTUP_IDLE_MS } from '../game/startup.ts';

test('le choix graphique explicite prime sur la préférence enregistrée', () => {
  assert.equal(resolveQuality('light', 'auto'), 'light');
  assert.equal(resolveQuality('auto', 'light'), 'auto');
  assert.equal(resolveQuality('unknown', 'light'), 'light');
  assert.equal(resolveQuality(null, null), 'auto');
});

test('la qualité du lien préserve le mode de jeu', () => {
  assert.equal(qualityHref('/jouer', 'light'), '/jouer?quality=light');
  assert.equal(qualityHref('/jouer?mode=benskin', 'light'), '/jouer?mode=benskin&quality=light');
});

test('profil léger : moins de pixels, d’ombres, de squelettes et de détails', () => {
  const full = renderProfile('auto', false, 2, null);
  const light = renderProfile('light', false, 2, '1');
  assert.equal(full.shadows, true);
  assert.equal(light.shadows, false);
  assert.equal(light.antialias, false);
  assert.ok(light.pixelRatio < full.pixelRatio);
  assert.ok(light.bonesMax < full.bonesMax);
  assert.ok(light.crowdDistance < full.crowdDistance);
  assert.ok(light.lodMid < full.lodMid);
  assert.ok(light.hideTiny < full.hideTiny);
  assert.ok(light.anisotropy < full.anisotropy);
});

test('sur mobile le mode auto réduit déjà la résolution et désactive les ombres', () => {
  const mobile = renderProfile('auto', true, 3, null);
  assert.equal(mobile.shadows, false);
  assert.equal(mobile.antialias, false);
  assert.equal(mobile.pixelRatio, 1);
  assert.equal(renderProfile('auto', false, 2, '0').shadows, false);
});

test('adaptation : désactive les ombres, puis réduit le DPR sans jamais descendre sous le plancher', () => {
  const original = { shadows: true, pixelRatio: 1.25 };
  assert.strictEqual(reduceBudget(original, 60), original);
  const noShadows = reduceBudget(original, 25);
  assert.deepEqual(noShadows, { shadows: false, pixelRatio: 1.25 });
  const reduced = reduceBudget(noShadows, 25);
  assert.equal(reduced.shadows, false);
  assert.ok(reduced.pixelRatio < noShadows.pixelRatio);
  assert.equal(reduceBudget({ shadows: false, pixelRatio: 0.7 }, 10).pixelRatio, 0.65);
  assert.equal(reduceBudget({ shadows: false, pixelRatio: 0.65 }, 10).pixelRatio, 0.65);
  assert.equal(reduceBudget(original, 25, true).shadows, true);
});

test('erreur WebGL : message spécifique au lieu d’un chargement infini', () => {
  assert.equal(classifyStartupError(new Error('Error creating WebGL context.')), 'webgl');
  assert.equal(classifyStartupError('WebGL2 is not supported'), 'webgl');
  assert.equal(classifyStartupError(new Error('Failed to fetch')), 'load');
  assert.equal(classifyStartupError('404'), 'load');
  assert.equal(STARTUP_IDLE_MS, 90_000);
});

test('le détail adaptatif limite la profondeur et le coût géométrique sans modifier le mode de jeu', () => {
  const normal = sceneProfile('normal', false);
  const light = sceneProfile('light', false);
  const min = sceneProfile('minimum', false);
  assert.ok(normal.viewDistance > light.viewDistance && light.viewDistance > min.viewDistance);
  assert.ok(normal.lodMid > light.lodMid && light.lodMid > min.lodMid);
  assert.ok(normal.crowdDistance > light.crowdDistance && light.crowdDistance > min.crowdDistance);
  assert.ok(normal.bonesMax > light.bonesMax && light.bonesMax > min.bonesMax);
  assert.equal(reduceSceneDetail('normal', 60), 'normal');
  assert.equal(reduceSceneDetail('normal', 24), 'light');
  assert.equal(reduceSceneDetail('normal', 2), 'minimum');
  assert.equal(reduceSceneDetail('light', 12), 'minimum');
  assert.equal(reduceSceneDetail('minimum', 60), 'minimum');
});

test('la portée reste suffisante pour voir le quartier en survol', () => {
  assert.equal(viewRange(90, 2), 90);
  assert.equal(viewRange(90, 100), 180);
  assert.equal(viewRange(160, 200), 360);
  assert.equal(viewRange(620, 250), 620);
  assert.equal(viewRange(90, NaN), 90);
});

test('ignore les mesures de fenêtres en arrière-plan, non focalisées ou suspendues', () => {
  assert.equal(isGameplaySample(false, true, 3500), false);
  assert.equal(isGameplaySample(true, false, 3500), false);
  assert.equal(isGameplaySample(true, true, 12500), false);
  assert.equal(isGameplaySample(true, true, 3500), true);
});

test('la qualité remonte lorsque le débit redevient stable, sans dépasser le choix du joueur', () => {
  assert.equal(recoverSceneDetail('minimum', 'normal', 60), 'light');
  assert.equal(recoverSceneDetail('light', 'normal', 60), 'normal');
  assert.equal(recoverSceneDetail('light', 'light', 60), 'light');
  assert.equal(recoverSceneDetail('minimum', 'normal', 40), 'minimum');
  const low = { shadows:false, pixelRatio:0.65 };
  const full = { shadows:true, pixelRatio:1 };
  assert.strictEqual(recoverBudget(low, full, 40, true), low);
  assert.ok(recoverBudget(low, full, 60, false).pixelRatio > low.pixelRatio);
  assert.equal(recoverBudget({shadows:false,pixelRatio:1}, full, 60, false).shadows, false);
  assert.equal(recoverBudget({shadows:false,pixelRatio:1}, full, 60, true).shadows, true);
  assert.equal(recoverBudget({shadows:false,pixelRatio:1}, {shadows:false,pixelRatio:1}, 60, true).shadows, false);
});
