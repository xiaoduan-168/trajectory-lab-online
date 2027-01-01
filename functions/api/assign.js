// 自动分配被试编号：/api/assign → { id: "P14" }
// D1 事务 + RETURNING：原子递增，彻底无并发撞号
export async function onRequestGet(context) {
  const db = context.env.DB;
  // 计数器原子递增并返回新值（单条 SQL 原子操作）
  let row = await db.prepare(
    `UPDATE id_counter SET n = n + 1 WHERE name = 'pid' RETURNING n`).first();
  if (!row) {
    // 计数器不存在（未初始化）→ 建行后重试
    await db.prepare(
      `INSERT OR IGNORE INTO id_counter (name, n) VALUES ('pid', 13)`).run();
    row = await db.prepare(
      `UPDATE id_counter SET n = n + 1 WHERE name = 'pid' RETURNING n`).first();
  }
  const n = row ? row.n : 14;
  const id = 'P' + n;
  // 保留位（seed NULL）：被试随后上传真实数据时被覆盖
  await db.prepare(
    `INSERT INTO sessions (participant_id, seed, started_at, updated_at)
     VALUES (?, NULL, ?, ?)
     ON CONFLICT(participant_id) DO NOTHING`
  ).bind(id, new Date().toISOString(), new Date().toISOString()).run();
  return new Response(JSON.stringify({ id }),
    { headers: { 'Content-Type': 'application/json' } });
}
