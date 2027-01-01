// 实验员查看数据清单（口令保护）——一次聚合查询
export async function onRequestGet(context) {
  const url = new URL(context.request.url);
  const token = url.searchParams.get('token') || '';
  if (token !== 'physgame2026') {
    return new Response('Unauthorized', { status: 401 });
  }
  const db = context.env.DB;
  const rows = await db.prepare(
    `SELECT s.participant_id, s.seed, s.started_at, COUNT(a.id) AS attempts
     FROM sessions s LEFT JOIN attempts a ON a.participant_id = s.participant_id
     GROUP BY s.participant_id ORDER BY s.participant_id`).all();
  const out = rows.results.map(r => ({
    key: r.participant_id + '.json',
    participantId: r.participant_id,
    seed: r.seed,
    startedAt: r.started_at,
    attempts: r.attempts,
  }));
  return new Response(JSON.stringify(out, null, 1),
    { headers: { 'Content-Type': 'application/json' } });
}
