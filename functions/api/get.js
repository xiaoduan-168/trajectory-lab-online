// 下载某被试的完整数据：/api/get?key=P14.json&token=physgame2026
// 从 D1 重建完整会话 JSON（与客户端 session 对象同构）
export async function onRequestGet(context) {
  const url = new URL(context.request.url);
  const token = url.searchParams.get('token') || '';
  const key = url.searchParams.get('key') || '';
  if (token !== 'physgame2026') {
    return new Response('Unauthorized', { status: 401 });
  }
  const m = key.match(/^([A-Za-z0-9_.-]+)\.json$/);
  if (!m) return new Response('Bad key', { status: 400 });
  const db = context.env.DB;
  const s = await db.prepare('SELECT * FROM sessions WHERE participant_id = ?').bind(m[1]).first();
  if (!s) return new Response('Not found', { status: 404 });
  const rows = await db.prepare(
    'SELECT data FROM attempts WHERE participant_id = ? ORDER BY id').bind(m[1]).all();
  const session = {
    participantId: s.participant_id,
    startedAt: s.started_at,
    seed: s.seed,
    paramMatrix: s.param_matrix ? JSON.parse(s.param_matrix) : null,
    attempts: rows.results.map(r => JSON.parse(r.data)),
  };
  return new Response(JSON.stringify(session), {
    headers: { 'Content-Type': 'application/json',
      'Content-Disposition': 'attachment; filename="' + key + '"' },
  });
}
