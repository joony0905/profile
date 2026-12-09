// Table of contents: one big star per stop. Positions are % of the viewport (desktop).
// Pinned repos are static for now; the blog card reads the RSS feed (see rss.ts).

export interface Link { label: string; href: string; external?: boolean }
export interface Entry {
  id: string;
  star: string; // name shown next to the big star
  title: string;
  kicker?: string; // small line above the title
  motto?: string; // one line that reads the scene's math as a way of working
  lines?: string[];
  timeline?: [string, string, string][]; // [when, what, detail]
  chips?: string[];
  posts?: boolean; // the blog carousel
  links: Link[];
  pos: [number, number];
}

export const toc: Entry[] = [
  {
    id: 'about',
    star: 'About',
    title: 'Hi, I’m Yejun 👋',
    lines: ['I’m interested in bridging finance and technology through software engineering and AI.'],
    links: [],
    pos: [12, 18],
  },
  {
    id: 'experience',
    star: 'Experience',
    title: 'Experience',
    timeline: [
      ['2025', 'Student Council President', 'Software Engineering, Kyungpook National Univ.'],
      ['2025', 'BigData Artificial Intelligence (BDAI) · 10th cohort', '2025.03 – 2025.08'],
      ['2022 – 2024', 'Republic of Korea Air Force', 'Operations & Administrative Support · 2022.07 – 2024.04'],
      ['2021 – 2027', 'Kyungpook National University', 'Software Engineering · double major in Economics & Trade · 2021.03 – 2027.02'],
    ],
    links: [],
    pos: [30, 9],
  },
  {
    id: 'skills',
    star: 'Skills',
    title: 'Skills',
    motto: 'Engineering begins with the unknown.',
    lines: ['백엔드와 데이터, AI를 오가며 만듭니다.'],
    chips: ['Java', 'Python', 'SQL', 'Spring Boot', 'FastAPI', 'Redis', 'Hugging Face', 'Git'],
    links: [],
    pos: [52, 14],
  },
  {
    id: 'projects',
    star: 'Projects',
    title: 'Projects',
    motto: 'Explore possibilities, not predictions.',
    lines: ['QAIMA · Quantitative Automated Investment Management Assistant', 'Java'],
    links: [
      { label: 'QAIMA 저장소', href: 'https://github.com/joony0905/QAIMA', external: true },
      { label: 'github.com/joony0905', href: 'https://github.com/joony0905', external: true },
    ],
    pos: [74, 8],
  },
  {
    id: 'blog',
    star: 'Blog',
    title: 'Writing & Open Source',
    motto: 'Find structure within complexity.',
    posts: true,
    lines: ['🤗 Hugging Face LightEval · IFEval-Ko 기여 (PR #1503)'],
    links: [
      { label: 'dearfintech.dev', href: 'https://dearfintech.dev', external: true },
      { label: 'Instagram @dearfintech', href: 'https://instagram.com/dearfintech', external: true },
      { label: 'LightEval PR #1503', href: 'https://github.com/huggingface/lighteval/pull/1503', external: true },
    ],
    pos: [90, 30],
  },
  {
    id: 'contact',
    star: 'Contact',
    kicker: 'Contact',
    title: 'Dear Fintech.',
    lines: ['Finance / AI / Culture'],
    links: [
      { label: 'Email · ss939552@gmail.com', href: 'mailto:ss939552@gmail.com' },
      { label: 'Instagram · @dearfintech', href: 'https://instagram.com/dearfintech', external: true },
    ],
    pos: [86, 70],
  },
];
