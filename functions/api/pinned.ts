// Cloudflare Pages Function: GET /api/pinned → the GitHub profile's pinned repos as JSON.
// Set GITHUB_TOKEN (read-only, no scopes needed) in the Pages project for the GraphQL path;
// without it the public profile page is read. Cached at the edge.
import { fetchPinned } from '../../src/data/github';

const TTL = 60 * 30; // 30 minutes

export const onRequestGet = async (ctx: {
  request: Request;
  env: { GITHUB_TOKEN?: string };
  waitUntil: (p: Promise<unknown>) => void;
}) => {
  const cache = (caches as unknown as { default: Cache }).default;
  const key = new Request(new URL('/api/pinned', ctx.request.url).toString());
  const hit = await cache.match(key);
  if (hit) return hit;

  const repos = await fetchPinned(ctx.env.GITHUB_TOKEN);
  if (!repos) return new Response(JSON.stringify({ repos: [] }), { status: 502, headers: { 'content-type': 'application/json' } });
  const res = new Response(JSON.stringify({ repos, at: new Date().toISOString() }), {
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': `public, max-age=${TTL}` },
  });
  ctx.waitUntil(cache.put(key, res.clone()));
  return res;
};
