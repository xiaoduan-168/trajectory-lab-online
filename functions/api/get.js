// 下载某被试的完整数据：/api/get?key=P01.json&token=physgame2026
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
  if (raw === null) return new Response('Not found', { status: 404 });
  return new Response(raw, {
    headers: { 'Content-Type': 'application/json',
      'Content-Disposition': 'attachment; filename="' + key + '"' },
  });
}
