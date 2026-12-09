// Table of contents: one big star per scene. Positions are % of the viewport (desktop).
// Pinned repos are static for now; later a build step can read them from GitHub.

export interface Link { label: string; href: string }
export interface Entry {
  id: string;
  star: string; // name shown next to the big star
  scene: string; // small caption, matches the motion scene
  title: string;
  lines: string[];
  chips?: string[];
  journey?: string[]; // a short timeline under the intro
  motto?: string; // one line that reads the scene's math as a way of working
  links: Link[];
  pos: [number, number];
}

export const toc: Entry[] = [
  {
    id: 'about',
    star: 'About',
    scene: 'Market Signal',
    title: 'Hi, I’m Yejun',
    lines: [
      '소프트웨어 엔지니어링과 AI로 금융과 기술을 잇는 풀스택 엔지니어입니다.',
      '경북대학교 소프트웨어공학 전공 · 경제통상학 복수전공',
    ],
    journey: [
      '2026 · Hugging Face LightEval 오픈소스 기여 (IFEval-Ko)',
      '2025 · BigData Artificial Intelligence (BDAI) 10기',
      '2025 · 소프트웨어공학과 학생회장',
      '2022–2024 · 대한민국 공군 운영·행정지원',
    ],
    links: [{ label: 'LightEval PR #1503', href: 'https://github.com/huggingface/lighteval/pull/1503' }],
    pos: [14, 16],
  },
  {
    id: 'github',
    star: 'GitHub',
    scene: 'Riemann Hypothesis',
    title: 'GitHub',
    motto: 'Engineering begins with the unknown.',
    lines: ['백엔드와 데이터, AI를 오가며 만듭니다.'],
    chips: ['Java', 'Python', 'SQL', 'Spring Boot', 'FastAPI', 'Redis', 'Hugging Face'],
    links: [{ label: 'github.com/joony0905', href: 'https://github.com/joony0905' }],
    pos: [40, 10],
  },
  {
    id: 'projects',
    star: 'Projects',
    scene: 'Black–Scholes',
    title: 'Projects',
    motto: 'Explore possibilities, not predictions.',
    lines: ['QAIMA · Quantitative Automated Investment Management Assistant', 'Java'],
    links: [{ label: 'QAIMA 저장소', href: 'https://github.com/joony0905/QAIMA' }],
    pos: [66, 9],
  },
  {
    id: 'blog',
    star: 'Blog',
    scene: 'Hessian Matrix',
    title: 'Dear Fintech. Blog',
    motto: 'Find structure within complexity.',
    lines: [
      'Exploring finance through engineering.',
      '최근 · 한국거래소는 불법 공매도를 어떻게 적발할까?',
      '최근 · Apache Flink의 Event Time과 Watermark',
    ],
    links: [{ label: 'dearfintech.dev', href: 'https://dearfintech.dev' }],
    pos: [90, 30],
  },
  {
    id: 'instagram',
    star: 'Instagram',
    scene: 'Dear Fintech.',
    title: '@dearfintech',
    lines: ['Finance · AI · Culture 이야기를 짧게 나눕니다.'],
    links: [{ label: 'instagram.com/dearfintech', href: 'https://instagram.com/dearfintech' }],
    pos: [86, 70],
  },
];
