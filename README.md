# profile

Yejun의 3D 자기소개 사이트 (Dear Fintech). 현재는 **모션그래픽 프리비즈** 단계로, 세부 UI/UX는 컨펌 후 추가합니다.

## 프리비즈 구성

하나의 입자 필드가 스크롤에 따라 여섯 가지 형태로 모프합니다.

| # | 장면 | 형태 |
|---|---|---|
| 01 | Market Signal | 끊어진 리본 링 + 먼지 헤일로 |
| 02 | Price in Motion | 차등 회전 소용돌이 + 속도 streak |
| 03 | Data Nodes | 5개 클러스터 노드 네트워크 |
| 04 | Nonlinear Systems | 로렌츠 어트랙터 (스크롤로 그려짐) |
| 05 | Knowledge Graph | 옵시디언식 force layout 그래프 |
| 06 | Dear Fintech. | 은하 링 |

- `src/three/shapes.ts` 형태 생성기 (입자 i는 모든 형태에서 같은 인덱스)
- `src/three/shaders.ts` 모프/streak/별 셰이더
- `src/three/timeline.ts` 스크롤 → 모프 값, 카메라 키프레임
- `src/components/Scene.tsx` R3F 장면, 성능 등급(high/mid/low), 블룸

## 개발

```bash
npm install
npm run dev      # http://localhost:4321
npm run build    # dist/
npm test         # 수치 계산(제타, 정규분포, 블랙-숄즈), 스크롤 타임라인, 성능 단계 테스트
```

- `?quality=high|mid|low` 를 주소에 붙이면 품질 단계를 고정하고 자동 하향을 끕니다(캡처·테스트용).
- 품질은 GPU 이름(WebGL renderer)·화면 폭·코어·메모리로 먼저 정하고, 실제 프레임이 느리면 해상도 → 후처리 → 입자 수 순서로 낮춥니다.
- 블로그 카드는 RSS(`https://dearfintech.dev/rss`)를 읽어요. 빌드할 때 최신 6개를 페이지에 넣고, 배포된 사이트에서는 `functions/api/posts.ts`(Cloudflare Pages Function, 30분 캐시)로 새 글을 다시 받아와 재배포 없이 갱신돼요. 피드를 못 읽으면 `src/data/posts-snapshot.ts`를 씁니다.
- Projects 카드는 GitHub 프로필의 Pinned 저장소를 같은 방식으로 동기화해요(빌드 시 + `functions/api/pinned.ts`). Pages 환경 변수에 `GITHUB_TOKEN`(권한 없는 토큰이면 충분)을 넣으면 GraphQL로 정확히 읽고, 없으면 공개 프로필 페이지를 읽습니다.
- 화면 모양에 따라 세 가지 배치를 써요(`src/three/layout.ts`, CSS와 같은 기준). 가로 화면은 카드가 가운데, 세로 화면(휴대폰·세운 태블릿)은 그래프가 위·카드가 아래이고 수식은 세로용으로 다시 배치돼요. 높이가 낮은 가로 화면(가로로 든 휴대폰)은 카드가 오른쪽으로 갑니다. 좁거나 낮은 화면에서는 별 목차가 위쪽 한 줄로 접히고, 캐러셀 화살표는 카드 안 아래 줄로 내려가며 스와이프도 돼요. 화면보다 긴 카드는 안에서 스크롤됩니다.
- WebGL을 쓸 수 없거나 3D가 실패하면 정적 모드로 바뀌어 스크롤로 카드가 그대로 보이고, JS가 꺼져 있으면 카드가 목록으로 보입니다.

## 배포 (Cloudflare Pages)

1. Cloudflare 대시보드 → Workers & Pages → Create → Pages → Connect to Git → `joony0905/profile`
2. Framework preset: **Astro**, Build command: `npm run build`, Output directory: `dist`
3. 환경 변수 `NODE_VERSION=22`
4. 도메인은 추후 Custom domains에서 연결
