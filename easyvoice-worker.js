/**
 * AutoReel AI — وسيط EasyVoice على Cloudflare Worker (خطة Free، بدون كارت)
 * Secrets: EASYVOICE_API_KEY و AR_TOKEN
 * Var: ALLOW_ORIGIN = origin الموقع المسموح
 * ملاحظة: التوكن موجود في صفحة الموقع العامة، فهو مش سر حقيقي — هدفه رفع سقف
 * البوتات اللي بتلف على روابط workers.dev، مش منع دخول مقصود.
 */
const MAX_CHARS = 1200;
const MAX_BODY = 8000;

export default {
  async fetch(request, env) {
    const allowOrigin = env.ALLOW_ORIGIN || 'https://since23102008-bit.github.io';
    const cors = {
      'Access-Control-Allow-Origin': allowOrigin,
      'Access-Control-Allow-Methods': 'POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, x-ar-token',
      'Access-Control-Max-Age': '86400',
      'Vary': 'Origin'
    };
    const origin = request.headers.get('Origin');

    if (request.method === 'OPTIONS') {
      if (origin !== allowOrigin) return new Response(null, { status: 403, headers: cors });
      return new Response(null, { status: 204, headers: cors });
    }
    if (request.method !== 'POST') return json({ error: 'Method not allowed' }, 405, cors);

    // 1) فحص الـOrigin داخل الهاندلر — هيدر CORS لوحده مش تحكم في الوصول
    if (!origin || origin !== allowOrigin) return json({ error: 'origin not allowed' }, 403, cors);

    // 2) توكن مشترك في هيدر
    const token = request.headers.get('x-ar-token') || '';
    if (!env.AR_TOKEN || token !== env.AR_TOKEN) return json({ error: 'unauthorized' }, 401, cors);

    // 3) سقف حجم الجسم
    const len = Number(request.headers.get('content-length') || 0);
    if (len > MAX_BODY) return json({ error: 'body too large', max: MAX_BODY }, 413, cors);

    let body;
    try { body = await request.json(); } catch (e) { return json({ error: 'invalid JSON' }, 400, cors); }

    const raw = String(body.text || '');
    if (raw.length > MAX_CHARS) return json({ error: 'text too long', max: MAX_CHARS }, 413, cors);
    const text = raw.trim();
    if (!text) return json({ error: 'text required' }, 400, cors);
    const voice = String(body.voice || 'ar_m1');
    const speed = Math.min(2, Math.max(0.5, Number(body.speed) || 1));
    if (!env.EASYVOICE_API_KEY) return json({ error: 'EASYVOICE_API_KEY secret not set on the Worker' }, 500, cors);

    const r = await fetch('https://easyvoice.ae/api/v1/audio/speech', {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + env.EASYVOICE_API_KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify({ model: 'kokoro-82m', input: text, voice, response_format: 'mp3', speed })
    });

    const buf = await r.arrayBuffer();
    const ct = r.headers.get('content-type') || 'audio/mpeg';
    if (!r.ok) {
      // نرجّع رسالة المزوّد زي ما هي (فيها الحد المتبقي أو سبب الرفض)
      return new Response(buf, { status: r.status, headers: { ...cors, 'Content-Type': ct } });
    }
    return new Response(buf, { status: 200, headers: { ...cors, 'Content-Type': ct, 'Cache-Control': 'no-store' } });
  }
};

function json(obj, status, cors) {
  return new Response(JSON.stringify(obj), { status, headers: { ...cors, 'Content-Type': 'application/json' } });
}
