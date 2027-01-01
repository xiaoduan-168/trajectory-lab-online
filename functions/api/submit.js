// 接收被试数据 → 存 Cloudflare KV（Pages Functions）
export async function onRequestPost(context) {
  try {
    const body = await context.request.json();
    const key = (body.participantId || 'anonymous') + '.json';
    // 覆盖式：每被试一条最新数据（中途自动上传会不断更新）
    await context.env.SESSIONS.put(key, JSON.stringify(body));
    return new Response(JSON.stringify({ ok: true, key }), {
      headers: { 'Content-Type': 'application/json' },
    });
  } catch (e) {
    return new Response(JSON.stringify({ ok: false, error: e.message }),
      { status: 500, headers: { 'Content-Type': 'application/json' } });
  }
}
