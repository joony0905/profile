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
```

## 배포 (Cloudflare Pages)

1. Cloudflare 대시보드 → Workers & Pages → Create → Pages → Connect to Git → `joony0905/profile`
2. Framework preset: **Astro**, Build command: `npm run build`, Output directory: `dist`
3. 환경 변수 `NODE_VERSION=22`
4. 도메인은 추후 Custom domains에서 연결
