// 接收被试数据 → 存 Cloudflare KV（Pages Functions）
export async function onRequestPost(context) {
  try {
    const body = await context.request.json();
    const key = (body.participantId || 'anonymous') + '_' +
      Date.now() + '.json';
    await context.env.SESSIONS.put(key, JSON.stringify(body));
    return new Response(JSON.stringify({ ok: true, key }), {
      headers: { 'Content-Type': 'application/json' },
    });
  } catch (e) {
    return new Response(JSON.stringify({ ok: false, error: e.message }),
      { status: 500, headers: { 'Content-Type': 'application/json' } });
  }
}
