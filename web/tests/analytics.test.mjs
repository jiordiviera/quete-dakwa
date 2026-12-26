import test from 'node:test';
import assert from 'node:assert/strict';
import { createUsage } from '../game/analytics.ts';
import worker from '../worker/analytics.ts';

const dimensions = { mode: 'benskin', quality: 'light', device: 'touch' };
const base = { event: 'played', ...dimensions };
function harness() {
  let time = 0;
  const events = [];
  const usage = createUsage(dimensions, e => events.push(e), () => time);
  return { usage, events, advance(ms) { time += ms; } };
}

test('ready et joué sont distincts et ne sont émis qu’une fois', () => {
  const { usage, events } = harness();
  usage.input();
  usage.ready(); usage.ready();
  usage.input(); usage.input();
  usage.close(); usage.close();
  assert.deepEqual(events.map(e => e.event), ['launch', 'ready', 'played']);
});

test('temps actif : ignore le fond et l’inactivité, ne compte pas deux fois', () => {
  const { usage, events, advance } = harness();
  usage.ready(); usage.input();
  advance(10_000); usage.flush();
  advance(40_000); usage.flush(); // 20s restantes avant inactivité
  usage.visibility(false);
  advance(100_000); usage.input(); usage.flush();
  usage.visibility(true);
  advance(5000); usage.input();
  advance(3000); usage.close();
  assert.deepEqual(events.filter(e => e.event === 'active_seconds').map(e => e.seconds), [10, 20, 3]);
});

test('échec de lancement catégorisé et jamais compté comme partie', () => {
  const { usage, events } = harness();
  usage.error('webgl'); usage.error('webgl'); usage.ready(); usage.input(); usage.close();
  assert.deepEqual(events.map(e => e.event), ['launch', 'error']);
  assert.equal(events[1].error, 'webgl');
});

const url = 'https://akwa.example/api/analytics';
const request = (body, headers = {}, method = 'POST') => new Request(url, {
  method, headers: { Origin: 'https://akwa.example', 'Content-Type': 'application/json', ...headers },
  ...(method === 'POST' ? { body: JSON.stringify(body) } : {}),
});
function bindings() {
  const points = [];
  return { points, env: { GAME_ANALYTICS: { writeDataPoint(point) { points.push(point); } },
    ASSETS: { fetch: async req => new Response(new URL(req.url).pathname) } } };
}

test('Worker : liste fermée de dimensions, comptage sans identifiant et assets préservés', async () => {
  const { env, points } = bindings();
  assert.equal((await worker.fetch(request(base), env)).status, 204);
  assert.deepEqual(points, [{ indexes: ['played'], blobs: ['played','benskin','light','touch',''], doubles: [0] }]);
  assert.equal(await (await worker.fetch(new Request('https://akwa.example/jouer/'), env)).text(), '/jouer/');
  assert.equal((await worker.fetch(request({...base, event:'active_seconds', seconds:12}), env)).status, 204);
  assert.equal(points.at(-1).doubles[0], 12);
});

test('Worker : refuse autres origines, données libres, taille excessive et durées invalides', async () => {
  const { env, points } = bindings();
  assert.equal((await worker.fetch(request(base, {Origin:'https://else.example'}), env)).status, 403);
  assert.equal((await worker.fetch(request(base, {'Sec-Fetch-Site':'cross-site'}), env)).status, 403);
  assert.equal((await worker.fetch(request({...base, playerId:'abc'}), env)).status, 400);
  assert.equal((await worker.fetch(request({...base, event:'error', error:'texte libre'}), env)).status, 400);
  assert.equal((await worker.fetch(request({...base, event:'active_seconds', seconds:121}), env)).status, 400);
  assert.equal((await worker.fetch(request({...base, extra:'x'.repeat(800)}), env)).status, 413);
  assert.equal((await worker.fetch(request(base, {}, 'GET'), env)).status, 405);
  assert.equal((await worker.fetch(request(base, {'Sec-GPC':'1'}), env)).status, 204);
  assert.equal((await worker.fetch(request(base, {'DNT':'1'}), env)).status, 204);
  assert.equal(points.length, 0);
});

test('Worker : indisponibilité de la mesure sans donnée ni erreur non gérée', async () => {
  const { env } = bindings();
  env.GAME_ANALYTICS.writeDataPoint = () => { throw new Error('test'); };
  assert.equal((await worker.fetch(request(base), env)).status, 503);
});
