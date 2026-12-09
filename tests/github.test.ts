import { describe, expect, it } from 'vitest';
import { parsePinnedHtml, fromGraphQL, pinnedSnapshot } from '../src/data/github';

// trimmed from the shape of a GitHub profile's "Pinned" section
const item = (owner: string, repo: string, desc: string, lang: string, color: string, stars: string, forks: string) => `
<li class="mb-3 d-flex flex-content-stretch col-12 col-md-6 col-lg-6">
  <div class="Box d-flex pinned-item-list-item p-3 width-full public source">
    <div class="pinned-item-list-item-content">
      <div class="d-flex width-full position-relative">
        <span class="position-relative">
          <a href="/${owner}/${repo}" class="Link mr-1 text-bold wb-break-word" data-view-component="true">
            <span class="repo" title="${repo}">${repo}</span>
          </a>
        </span>
      </div>
      <p class="pinned-item-desc color-fg-muted text-small mt-2 mb-0">
        ${desc}
      </p>
      <p class="mb-0 f6 color-fg-muted">
        <span class="d-inline-block mr-3">
          <span class="repo-language-color" style="background-color: ${color}"></span>
          <span itemprop="programmingLanguage">${lang}</span>
        </span>
        <a href="/${owner}/${repo}/stargazers" class="pinned-item-meta Link--muted"><svg></svg>
          ${stars}
        </a>
        <a href="/${owner}/${repo}/forks" class="pinned-item-meta Link--muted"><svg></svg>
          ${forks}
        </a>
      </p>
    </div>
  </div>
</li>`;

const page = `<html><body><h2>Pinned</h2><ol>
${item('joony0905', 'QAIMA', 'QAIMA: Quantitative Automated Investment Management Assistant', 'Java', '#b07219', '1', '1')}
${item('huggingface', 'lighteval', 'Lighteval is your all-in-one toolkit &amp; more', 'Python', '#3572A5', '2.1k', '412')}
</ol></body></html>`;

describe('parsePinnedHtml', () => {
  const repos = parsePinnedHtml(page, 'joony0905');
  it('reads every pinned repo in order', () => {
    expect(repos.map((r) => r.href)).toEqual(['https://github.com/joony0905/QAIMA', 'https://github.com/huggingface/lighteval']);
  });
  it('names own repos plainly and others as owner/repo', () => {
    expect(repos.map((r) => r.name)).toEqual(['QAIMA', 'huggingface/lighteval']);
  });
  it('reads description, language, colour, stars and forks', () => {
    expect(repos[0]).toMatchObject({
      description: 'QAIMA: Quantitative Automated Investment Management Assistant',
      language: 'Java',
      color: '#b07219',
      stars: 1,
      forks: 1,
    });
    expect(repos[1]).toMatchObject({ description: 'Lighteval is your all-in-one toolkit & more', stars: 2100, forks: 412 });
  });
  it('returns nothing for a profile without pins', () => {
    expect(parsePinnedHtml('<html><body>no pins</body></html>')).toEqual([]);
  });
});

describe('fromGraphQL', () => {
  it('maps pinnedItems nodes', () => {
    const repos = fromGraphQL([
      { name: 'QAIMA', url: 'https://github.com/joony0905/QAIMA', description: null, stargazerCount: 3, forkCount: 0, owner: { login: 'joony0905' }, primaryLanguage: { name: 'Java', color: '#b07219' } },
      { name: 'x', url: 'https://github.com/a/x', description: 'd', stargazerCount: 0, forkCount: 0, owner: { login: 'a' }, primaryLanguage: null },
    ]);
    expect(repos[0]).toMatchObject({ name: 'QAIMA', description: '', language: 'Java', stars: 3 });
    expect(repos[1]).toMatchObject({ name: 'a/x', language: '', color: '' });
  });
});

describe('pinnedSnapshot', () => {
  it('points at GitHub', () => {
    for (const r of pinnedSnapshot) expect(r.href.startsWith('https://github.com/')).toBe(true);
  });
});
