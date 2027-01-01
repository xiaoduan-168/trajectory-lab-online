// 断点续传：/api/resume?key=P14.json&token=physgame2026
// 返回该编号的已存会话（不存在时返回 {"notFound":true}），客户端据此恢复进度。
export async function onRequestGet(context) {
  const url = new URL(context.request.url);
  const token = url.searchParams.get('token') || '';
  const key = url.searchParams.get('key') || '';
  if (token !== 'physgame2026') {
    return new Response('Unauthorized', { status: 401 });
  }
  if (!key || !/^[A-Za-z0-9_.-]+\.json$/.test(key)) {
    return new Response('Bad key', { status: 400 });
  }
  const raw = await context.env.SESSIONS.get(key);
  if (raw === null) {
    return new Response('{"notFound":true}',
      { headers: { 'Content-Type': 'application/json' } });
  }
  return new Response(raw, { headers: { 'Content-Type': 'application/json' } });
}
