// Pinned repositories from the GitHub profile, kept in sync like the blog feed:
// read at build time (baked into the page) and by the Pages Function at /api/pinned.
// With a GITHUB_TOKEN the GraphQL API gives the exact pinned list; without one the
// public profile page is read instead.

export const GH_USER = 'joony0905';

export interface Repo {
  name: string; // "QAIMA", or "owner/repo" when it belongs to someone else
  href: string;
  description: string;
  language: string;
  color: string; // language colour, '' if unknown
  stars: number;
  forks: number;
}

const UA = { 'user-agent': 'dearfintech-profile (+https://dearfintech.dev)' };

const ENT: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
const decode = (s: string) =>
  s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e: string) =>
    e[0] === '#' ? String.fromCodePoint(e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10)) : ENT[e.toLowerCase()] ?? m,
  );
const text = (html: string) => decode(html.replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();
const count = (s: string) => {
  const m = s.trim().match(/^([\d.,]+)\s*(k)?$/i);
  if (!m) return 0;
  const n = parseFloat(m[1].replace(/,/g, ''));
  return Math.round(m[2] ? n * 1000 : n);
};

/** Reads the "Pinned" section of a public GitHub profile page. */
export function parsePinnedHtml(html: string, user = GH_USER): Repo[] {
  const blocks = html.split(/class="[^"]*\bpinned-item-list-item-content\b[^"]*"/).slice(1);
  const repos: Repo[] = [];
  for (const block of blocks) {
    const link = block.match(/<a[^>]+href="\/([\w.-]+)\/([\w.-]+)"/);
    if (!link) continue;
    const [, owner, repo] = link;
    const desc = block.match(/class="[^"]*\bpinned-item-desc\b[^"]*"[^>]*>([\s\S]*?)<\/p>/);
    const lang = block.match(/itemprop="programmingLanguage"[^>]*>([^<]*)</);
    const color = block.match(/repo-language-color"[^>]*style="background-color:\s*(#[0-9a-f]{3,8})/i);
    const stars = block.match(/href="\/[\w.-]+\/[\w.-]+\/stargazers"[^>]*>([\s\S]*?)<\/a>/);
    const forks = block.match(/href="\/[\w.-]+\/[\w.-]+\/(?:forks|network\/members)"[^>]*>([\s\S]*?)<\/a>/);
    repos.push({
      name: owner.toLowerCase() === user.toLowerCase() ? repo : `${owner}/${repo}`,
      href: `https://github.com/${owner}/${repo}`,
      description: desc ? text(desc[1]) : '',
      language: lang ? decode(lang[1].trim()) : '',
      color: color ? color[1] : '',
      stars: stars ? count(text(stars[1])) : 0,
      forks: forks ? count(text(forks[1])) : 0,
    });
  }
  return repos;
}

const QUERY = `query($login:String!){user(login:$login){pinnedItems(first:6,types:[REPOSITORY]){nodes{... on Repository{
  name url description stargazerCount forkCount owner{login} primaryLanguage{name color}}}}}}`;

interface GqlRepo {
  name: string; url: string; description: string | null; stargazerCount: number; forkCount: number;
  owner: { login: string }; primaryLanguage: { name: string; color: string | null } | null;
}

export function fromGraphQL(nodes: GqlRepo[], user = GH_USER): Repo[] {
  return nodes.filter((n) => n && n.url).map((n) => ({
    name: n.owner.login.toLowerCase() === user.toLowerCase() ? n.name : `${n.owner.login}/${n.name}`,
    href: n.url,
    description: n.description ?? '',
    language: n.primaryLanguage?.name ?? '',
    color: n.primaryLanguage?.color ?? '',
    stars: n.stargazerCount,
    forks: n.forkCount,
  }));
}

/** Pinned repos, or null on any failure so callers can fall back. */
export async function fetchPinned(token?: string, user = GH_USER, timeoutMs = 6000): Promise<Repo[] | null> {
  try {
    if (token) {
      const res = await fetch('https://api.github.com/graphql', {
        method: 'POST',
        signal: AbortSignal.timeout(timeoutMs),
        headers: { ...UA, authorization: `bearer ${token}`, 'content-type': 'application/json' },
        body: JSON.stringify({ query: QUERY, variables: { login: user } }),
      });
      if (res.ok) {
        const json = (await res.json()) as { data?: { user?: { pinnedItems?: { nodes: GqlRepo[] } } } };
        const nodes = json.data?.user?.pinnedItems?.nodes;
        if (nodes?.length) return fromGraphQL(nodes, user);
      }
    }
    const res = await fetch(`https://github.com/${user}`, { signal: AbortSignal.timeout(timeoutMs), headers: { ...UA, accept: 'text/html' } });
    if (!res.ok) return null;
    const repos = parsePinnedHtml(await res.text(), user);
    return repos.length ? repos : null;
  } catch {
    return null;
  }
}

/** Last known pinned repos (2026-12-10), used only when GitHub can't be reached at build time. */
export const pinnedSnapshot: Repo[] = [
  {
    name: 'QAIMA',
    href: 'https://github.com/joony0905/QAIMA',
    description: 'QAIMA: Quantitative Automated Investment Management Assistant',
    language: 'Java',
    color: '#b07219',
    stars: 1,
    forks: 1,
  },
  {
    name: 'Hugging-Face-KREW/lighteval',
    href: 'https://github.com/Hugging-Face-KREW/lighteval',
    description: 'K-LLM Eval Sprint 작업용 포크. 안내와 규칙은 Hugging-Face-KREW/k-llm-eval-sprint를 봐 주세요.',
    language: 'Python',
    color: '#3572A5',
    stars: 0,
    forks: 0,
  },
];
