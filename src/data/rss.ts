// Latest posts from the Dear Fintech. blog (Tistory RSS 2.0).
// Used three ways: at build time (baked into the page), by the Cloudflare
// Pages Function at /api/posts (live, cached), and by tests.

export const FEED_URL = 'https://dearfintech.dev/rss';

export interface Post {
  title: string; // the question, before " : "
  subtitle: string; // what the post is about, after " : "
  href: string;
  date: string; // YYYY.MM.DD in KST, as the blog shows it
  excerpt: string;
}

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
export function decode(s: string): string {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e: string) => {
    if (e[0] === '#') {
      const code = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return Number.isFinite(code) ? String.fromCodePoint(code) : m;
    }
    return ENTITIES[e.toLowerCase()] ?? m;
  });
}

const cdata = (s: string) => s.replace(/^\s*<!\[CDATA\[([\s\S]*?)\]\]>\s*$/, '$1');
function tag(item: string, name: string): string {
  const m = item.match(new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)</${name}>`, 'i'));
  return m ? cdata(m[1]).trim() : '';
}

/** HTML → one line of plain text, cut at a word boundary. */
export function excerpt(html: string, max = 90): string {
  const text = decode(
    decode(html) // descriptions are often entity-escaped HTML
      .replace(/<(script|style|figure|table)[\s\S]*?<\/\1>/gi, ' ')
      .replace(/<[^>]+>/g, ' '),
  )
    .replace(/\s+/g, ' ')
    .trim();
  if (text.length <= max) return text;
  const cut = text.slice(0, max);
  const at = cut.lastIndexOf(' ');
  return (at > max * 0.6 ? cut.slice(0, at) : cut).replace(/[\s,.:;·-]+$/, '') + '…';
}

/** RFC 822 date → "YYYY.MM.DD" in Korea time (where the blog is written). */
export function kstDate(rfc: string): string {
  const t = Date.parse(rfc);
  if (Number.isNaN(t)) return '';
  const d = new Date(t + 9 * 3600 * 1000);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getUTCFullYear()}.${p(d.getUTCMonth() + 1)}.${p(d.getUTCDate())}`;
}

export function parseRss(xml: string, limit = 6): Post[] {
  const items = xml.match(/<item[\s>][\s\S]*?<\/item>/gi) ?? [];
  const posts: Post[] = [];
  for (const item of items) {
    const full = decode(tag(item, 'title'));
    const href = decode(tag(item, 'link'));
    if (!full || !/^https?:\/\//.test(href)) continue;
    const at = full.indexOf(' : ');
    posts.push({
      title: at > 0 ? full.slice(0, at).trim() : full,
      subtitle: at > 0 ? full.slice(at + 3).trim() : '',
      href,
      date: kstDate(tag(item, 'pubDate')),
      excerpt: excerpt(tag(item, 'description')),
    });
    if (posts.length >= limit) break;
  }
  return posts;
}

/** Fetches and parses the feed; null on any failure so callers can fall back. */
export async function fetchPosts(limit = 6, timeoutMs = 6000): Promise<Post[] | null> {
  try {
    const res = await fetch(FEED_URL, { signal: AbortSignal.timeout(timeoutMs), headers: { accept: 'application/rss+xml, application/xml, text/xml' } });
    if (!res.ok) return null;
    const posts = parseRss(await res.text(), limit);
    return posts.length ? posts : null;
  } catch {
    return null;
  }
}
