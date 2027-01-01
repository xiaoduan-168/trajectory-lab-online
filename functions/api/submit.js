// 接收被试数据 → 存 Cloudflare KV（Pages Functions）
export async function onRequestPost(context) {
  try {
    const body = await context.request.json();
    const key = (body.participantId || 'anonymous') + '.json';
    // 冲突防护：同一编号已有【另一个会话】的数据（seed 不同）→ 拒绝覆盖，返回 409。
    // 同一会话的中途上传（seed 相同）正常覆盖更新；编号占位条目（无 seed）可被真实数据覆盖。
    const existing = await context.env.SESSIONS.get(key, 'json');
    if (existing && existing.seed !== undefined && body.seed !== undefined
        && existing.seed !== body.seed
        && Array.isArray(existing.attempts) && existing.attempts.length > 0) {
      return new Response(JSON.stringify({ ok: false, error: 'conflict' }),
        { status: 409, headers: { 'Content-Type': 'application/json' } });
    }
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
