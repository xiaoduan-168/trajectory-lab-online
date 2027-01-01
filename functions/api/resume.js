// 断点续传：/api/resume?key=P14.json&token=physgame2026
// 从 D1 重建完整会话 JSON（与客户端 session 对象同构），不存在时返回 {"notFound":true}
async function rebuild(db, pid) {
  const s = await db.prepare('SELECT * FROM sessions WHERE participant_id = ?').bind(pid).first();
  if (!s) return null;
  const rows = await db.prepare(
    'SELECT data FROM attempts WHERE participant_id = ? ORDER BY id').bind(pid).all();
  return {
    participantId: s.participant_id,
    startedAt: s.started_at,
    seed: s.seed,
    paramMatrix: s.param_matrix ? JSON.parse(s.param_matrix) : null,
    attempts: rows.results.map(r => JSON.parse(r.data)),
  };
}

export async function onRequestGet(context) {
  const url = new URL(context.request.url);
  const token = url.searchParams.get('token') || '';
  const key = url.searchParams.get('key') || '';
  if (token !== 'physgame2026') {
    return new Response('Unauthorized', { status: 401 });
  }
  const m = key.match(/^([A-Za-z0-9_.-]+)\.json$/);
  if (!m) return new Response('Bad key', { status: 400 });
  const session = await rebuild(context.env.DB, m[1]);
  if (!session || session.attempts.length === 0) {
    return new Response('{"notFound":true}',
      { headers: { 'Content-Type': 'application/json' } });
  }
  return new Response(JSON.stringify(session),
    { headers: { 'Content-Type': 'application/json' } });
}
