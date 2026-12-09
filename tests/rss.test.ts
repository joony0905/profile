import { describe, expect, it } from 'vitest';
import { parseRss, excerpt, kstDate, decode } from '../src/data/rss';
import { snapshot } from '../src/data/posts-snapshot';

// shaped like the Tistory feed at dearfintech.dev/rss
const feed = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0"><channel>
<title>Dear Fintech.</title><link>https://dearfintech.dev/</link>
<item>
  <title>한국거래소는 불법 공매도를 어떻게 적발할까? : 공매도 중앙점검시스템(NSDS)과 금융 시장감시 아키텍처</title>
  <link>https://dearfintech.dev/entry/%ED%95%9C%EA%B5%AD</link>
  <description>&lt;p data-ke-size="size16"&gt;매일 &lt;b&gt;공매도&lt;/b&gt; 통계를 &amp;nbsp;집계하는 파이프라인을 만들면서, 거래소는 이 데이터를 어떻게 검증하는지 궁금해졌다. 이 글에서는 그 구조를 따라가 본다.&lt;/p&gt;&lt;figure&gt;&lt;img src="x.png"&gt;&lt;figcaption&gt;캡션&lt;/figcaption&gt;&lt;/figure&gt;</description>
  <category>Finance &amp;amp; FinTech/Financial Technology</category>
  <author>Joony01</author>
  <guid isPermaLink="true">https://dearfintech.dev/47</guid>
  <pubDate>Wed, 9 Dec 2026 10:36:04 +0900</pubDate>
</item>
<item>
  <title><![CDATA[API 명세와 실제 서버의 동작이 다르다면? : QAIMA의 OpenAPI 도입]]></title>
  <link>https://dearfintech.dev/entry/API</link>
  <description><![CDATA[<p>Swagger 명세와 실제 응답이 달랐다.</p>]]></description>
  <pubDate>Mon, 7 Dec 2026 23:30:00 +0900</pubDate>
</item>
<item>
  <title>제목만 있는 글</title>
  <link>https://dearfintech.dev/entry/plain</link>
  <pubDate>Sun, 6 Dec 2026 16:00:00 GMT</pubDate>
</item>
<item><title>링크 없는 항목</title></item>
</channel></rss>`;

describe('parseRss', () => {
  const posts = parseRss(feed);
  it('reads every item that has a title and an absolute link', () => {
    expect(posts.map((p) => p.href)).toEqual([
      'https://dearfintech.dev/entry/%ED%95%9C%EA%B5%AD',
      'https://dearfintech.dev/entry/API',
      'https://dearfintech.dev/entry/plain',
    ]);
  });
  it('splits "question : subtitle" titles', () => {
    expect(posts[0].title).toBe('한국거래소는 불법 공매도를 어떻게 적발할까?');
    expect(posts[0].subtitle).toBe('공매도 중앙점검시스템(NSDS)과 금융 시장감시 아키텍처');
    expect(posts[2]).toMatchObject({ title: '제목만 있는 글', subtitle: '', excerpt: '' });
  });
  it('handles CDATA titles and descriptions', () => {
    expect(posts[1].title).toBe('API 명세와 실제 서버의 동작이 다르다면?');
    expect(posts[1].excerpt).toBe('Swagger 명세와 실제 응답이 달랐다.');
  });
  it('turns escaped HTML into a clean, short excerpt without figures', () => {
    expect(posts[0].excerpt).not.toMatch(/[<>&]|캡션|nbsp/);
    expect(posts[0].excerpt.startsWith('매일 공매도 통계를 집계하는')).toBe(true);
    expect(posts[0].excerpt.length).toBeLessThanOrEqual(91);
  });
  it('cuts long text at a word boundary with an ellipsis', () => {
    const long = excerpt('<p>' + '가나다라 마바사 '.repeat(30) + '</p>', 40);
    expect(long.length).toBeLessThanOrEqual(41);
    expect(long.endsWith('…')).toBe(true);
    expect(long).not.toMatch(/\s…$/);
  });
  it('dates posts in Korea time, as the blog shows them', () => {
    expect(posts.map((p) => p.date)).toEqual(['2026.12.09', '2026.12.07', '2026.12.07']);
  });
  it('respects the limit', () => {
    expect(parseRss(feed, 2)).toHaveLength(2);
  });
  it('returns nothing for a non-feed', () => {
    expect(parseRss('<html><body>503</body></html>')).toEqual([]);
  });
});

describe('helpers', () => {
  it('decodes named and numeric entities', () => {
    expect(decode('A &amp; B &lt;3 &#39;x&#39; &#x2014;')).toBe("A & B <3 'x' —");
  });
  it('keeps short text whole', () => {
    expect(excerpt('<p>짧은 글</p>')).toBe('짧은 글');
  });
  it('rejects bad dates', () => {
    expect(kstDate('not a date')).toBe('');
  });
});

describe('snapshot', () => {
  it('holds six posts on dearfintech.dev, newest first', () => {
    expect(snapshot).toHaveLength(6);
    for (const p of snapshot) expect(p.href.startsWith('https://dearfintech.dev/entry/')).toBe(true);
    const dates = snapshot.map((p) => p.date);
    expect([...dates].sort().reverse()).toEqual(dates);
  });
});
