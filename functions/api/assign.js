// 自动分配被试编号：/api/assign → { id: "P14" }
// 计数器存 KV 键 autoNext（初始 14，P01/P10-P13 已用）。分配时先写占位条目再递推计数器，
// 被试随后上传真实数据会覆盖占位（submit 为覆盖式）。
// 局限：KV 无原子递增，两个被试同一瞬间同时开始可能拿到同号——试点一对一监督场景下可接受。
export async function onRequestGet(context) {
  const env = context.env;
  const raw = await env.SESSIONS.get('autoNext');
  let n = raw ? parseInt(raw, 10) : 14;
  if (!(n >= 1)) n = 14;
  const id = 'P' + n;
  await env.SESSIONS.put(id + '.json', JSON.stringify({
    participantId: id,
    reservedAt: new Date().toISOString(),
    reserved: true,
  }));
  await env.SESSIONS.put('autoNext', String(n + 1));
  return new Response(JSON.stringify({ id }), {
    headers: { 'Content-Type': 'application/json' },
  });
}
