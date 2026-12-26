import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveQuality, renderProfile, reduceBudget, qualityHref } from '../game/quality.ts';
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
