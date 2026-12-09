// Cloudflare Pages Function: GET /api/posts → the blog's latest posts as JSON.
// The page bakes in the posts it saw at build time and asks this endpoint for
// fresher ones, so a new post shows up without a redeploy. Cached at the edge.
import { fetchPosts } from '../../src/data/rss';

const TTL = 60 * 30; // 30 minutes

export const onRequestGet = async (ctx: { request: Request; waitUntil: (p: Promise<unknown>) => void }) => {
  const cache = (caches as unknown as { default: Cache }).default;
  const key = new Request(new URL('/api/posts', ctx.request.url).toString());
  const hit = await cache.match(key);
  if (hit) return hit;

  const posts = await fetchPosts(6);
  if (!posts) return new Response(JSON.stringify({ posts: [] }), { status: 502, headers: { 'content-type': 'application/json' } });
  const res = new Response(JSON.stringify({ posts, at: new Date().toISOString() }), {
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': `public, max-age=${TTL}` },
  });
  ctx.waitUntil(cache.put(key, res.clone()));
  return res;
};
