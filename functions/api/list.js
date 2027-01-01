// 实验员查看数据清单（口令保护）
export async function onRequestGet(context) {
  const url = new URL(context.request.url);
  const token = url.searchParams.get('token') || '';
  if (token !== 'physgame2026') {
    return new Response('Unauthorized', { status: 401 });
  }
  const list = await context.env.SESSIONS.list();
  const out = [];
  for (const k of list.keys) {
    if (k.name === 'autoNext') continue;   // 内部计数器，不进清单
    try {
      const raw = await context.env.SESSIONS.get(k.name, 'json');
      out.push({ key: k.name, participantId: raw ? raw.participantId : '?',
        attempts: raw && raw.attempts ? raw.attempts.length : 0 });
    } catch (e) { out.push({ key: k.name, error: e.message }); }
  }
  return new Response(JSON.stringify(out, null, 1), {
    headers: { 'Content-Type': 'application/json' },
  });
}
