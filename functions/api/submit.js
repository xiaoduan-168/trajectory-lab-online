// 接收被试数据 → 存 D1（SQLite）
// 每次上传：1 次会话 UPSERT + 若干条 attempt INSERT OR IGNORE（按 (participant_id, t) 幂等去重）
// 冲突防护：会话行已存在且 seed 不同（非保留行）→ 拒绝覆盖，返回 409
export async function onRequestPost(context) {
  try {
    const body = await context.request.json();
    const pid = body.participantId || 'anonymous';
    const seed = body.seed;
    const db = context.env.DB;

    // 会话行 UPSERT：保留行（seed IS NULL）或同 seed 会话可更新；异 seed 有数据 → 拒绝
    const upsert = await db.prepare(
      `INSERT INTO sessions (participant_id, seed, started_at, param_matrix, updated_at)
       VALUES (?, ?, ?, ?, ?)
       ON CONFLICT(participant_id) DO UPDATE SET
         seed = excluded.seed,
         started_at = excluded.started_at,
         param_matrix = excluded.param_matrix,
         updated_at = excluded.updated_at
       WHERE sessions.seed IS NULL OR sessions.seed = excluded.seed`
    ).bind(pid, seed, body.startedAt || null,
      JSON.stringify(body.paramMatrix || null),
      new Date().toISOString()).run();

    if (upsert.meta && upsert.meta.changes === 0) {
      // 更新被 WHERE 拦截（或同毫秒幂等重传）→ 核对现有行的 seed 区分两种情况
      const existing = await db.prepare(
        'SELECT seed FROM sessions WHERE participant_id = ?').bind(pid).first();
      if (!existing || existing.seed !== seed) {
        // 已有他人数据（seed 不同）→ 不覆盖
        return new Response(JSON.stringify({ ok: false, error: 'conflict' }),
          { status: 409, headers: { 'Content-Type': 'application/json' } });
      }
      // seed 相同 = 同会话幂等重传 → 继续（下方 INSERT OR IGNORE 会去重）
    }

    // 逐条 attempt 插入（幂等：已存在的 (pid, t) 跳过）
    const stmt = db.prepare(
      `INSERT OR IGNORE INTO attempts (participant_id, t, data) VALUES (?, ?, ?)`);
    const batch = [];
    for (const a of body.attempts || []) {
      if (a && typeof a.t === 'number') batch.push(stmt.bind(pid, a.t, JSON.stringify(a)));
    }
    if (batch.length > 0) await db.batch(batch);

    return new Response(JSON.stringify({ ok: true, key: pid + '.json' }),
      { headers: { 'Content-Type': 'application/json' } });
  } catch (e) {
    return new Response(JSON.stringify({ ok: false, error: e.message }),
      { status: 500, headers: { 'Content-Type': 'application/json' } });
  }
}
