// 一次性建库：浏览器打开 /api/init?token=physgame2026（幂等，可重复执行）
export async function onRequestGet(context) {
  const url = new URL(context.request.url);
  if ((url.searchParams.get('token') || '') !== 'physgame2026') {
    return new Response('Unauthorized', { status: 401 });
  }
  const db = context.env.DB;
  await db.batch([
    db.prepare(`CREATE TABLE IF NOT EXISTS sessions (
      participant_id TEXT PRIMARY KEY,
      seed INTEGER,
      started_at TEXT,
      param_matrix TEXT,
      updated_at TEXT
    )`),
    db.prepare(`CREATE TABLE IF NOT EXISTS attempts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      participant_id TEXT NOT NULL,
      t INTEGER NOT NULL,
      data TEXT NOT NULL,
      UNIQUE(participant_id, t)
    )`),
    db.prepare(`CREATE INDEX IF NOT EXISTS idx_attempts_pid ON attempts(participant_id, id)`),
    db.prepare(`CREATE TABLE IF NOT EXISTS id_counter (name TEXT PRIMARY KEY, n INTEGER NOT NULL)`),
    db.prepare(`INSERT OR IGNORE INTO id_counter (name, n) VALUES ('pid', 13)`),
  ]);
  return new Response(JSON.stringify({ ok: true, schema: 'created' }),
    { headers: { 'Content-Type': 'application/json' } });
}
