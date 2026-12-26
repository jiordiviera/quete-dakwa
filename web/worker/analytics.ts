// Ce Worker ne lit ni ne conserve IP, user-agent, cookie, referrer ni identifiant.
type AnalyticsEnv = {
  GAME_ANALYTICS: { writeDataPoint(point: { indexes: string[]; blobs: string[]; doubles: number[] }): void };
  ASSETS: { fetch(request: Request): Promise<Response> };
};
const PATH = '/api/analytics';
const MAX_BYTES = 512;
const events = ['launch', 'ready', 'played', 'active_seconds', 'error'];
const errors = ['webgl', 'context-lost', 'load', 'timeout'];
const reply = (status: number) => new Response(null, { status, headers: { 'Cache-Control': 'no-store' } });
function record(input: unknown) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return;
  const value = input as Record<string, unknown>;
  if (Object.keys(value).some(key => !['event', 'mode', 'quality', 'device', 'seconds', 'error'].includes(key))) return;
  if (typeof value.event !== 'string' || !events.includes(value.event) ||
      (value.mode !== 'walk' && value.mode !== 'benskin') ||
      (value.quality !== 'auto' && value.quality !== 'light') ||
      (value.device !== 'touch' && value.device !== 'keyboard')) return;
  if (value.event === 'active_seconds') {
    if (typeof value.seconds !== 'number' || !Number.isInteger(value.seconds) || value.seconds < 1 || value.seconds > 120 || value.error !== undefined) return;
  } else if (value.seconds !== undefined) return;
  if (value.event === 'error') {
    if (typeof value.error !== 'string' || !errors.includes(value.error)) return;
  } else if (value.error !== undefined) return;
  return {
    indexes: [value.event],
    blobs: [value.event, value.mode, value.quality, value.device, typeof value.error === 'string' ? value.error : ''],
    doubles: [typeof value.seconds === 'number' ? value.seconds : 0],
  };
}

const worker = {
  async fetch(request: Request, env: AnalyticsEnv): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname !== PATH) return env.ASSETS.fetch(request);
    if (request.method !== 'POST') return reply(405);
    // Même origine uniquement ; ne protège pas des clients HTTP qui falsifient
    // les en-têtes, donc ces statistiques restent indicatives et non comptables.
    if (request.headers.get('Origin') !== url.origin) return reply(403);
    const site = request.headers.get('Sec-Fetch-Site');
    if (site && site !== 'same-origin') return reply(403);
    if (request.headers.get('Sec-GPC') === '1' || request.headers.get('DNT') === '1') return reply(204);
    if (request.headers.get('Content-Type')?.split(';')[0].trim().toLowerCase() !== 'application/json') return reply(415);
    if (Number(request.headers.get('Content-Length')) > MAX_BYTES || !request.body) return reply(413);
    try {
      const reader = request.body.getReader();
      const decoder = new TextDecoder();
      let length = 0, text = '';
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        length += value.byteLength;
        if (length > MAX_BYTES) { await reader.cancel(); return reply(413); }
        text += decoder.decode(value, { stream: true });
      }
      text += decoder.decode();
      const data = record(JSON.parse(text));
      if (!data) return reply(400);
      try { env.GAME_ANALYTICS.writeDataPoint(data); } catch { return reply(503); }
      return reply(204);
    } catch { return reply(400); }
  },
};

export default worker;
