# 덕지덕지

디자이너들이 작업물을 포스터로 붙이고 스티커를 겹겹이 붙이는, 모두가 함께 쓰는 벽입니다.

## 내 컴퓨터에서 열기

Node 22 이상이 필요합니다.

```
npm install
npm run dev
```

## 인터넷에 올리기 (Cloudflare Workers)

이미지를 받아 저장하는 서버가 있어서 GitHub Pages만으로는 돌아가지 않습니다.

1. Cloudflare 대시보드의 Workers & Pages에서 이 저장소를 가져옵니다.
2. Build command에 `npm run build`, Deploy command에 `npx wrangler deploy`를 넣습니다.

데이터베이스는 처음 배포할 때 만들어지고, 표는 사이트가 처음 열릴 때 만들어집니다. 그 뒤로는 `main`에 올릴 때마다 사이트가 바뀝니다. 터미널에서 바로 올리려면 `npm run deploy`를 씁니다.

## 벽 관리자

`사이트 주소/#owner=열쇠`로 들어가면 어떤 작업물이든 뗄 수 있습니다. 저장소에는 열쇠의 SHA-256만 있습니다. 열쇠를 바꾸려면 길고 무작위인 새 열쇠를 만들어 그 해시를 `wrangler.jsonc`의 `OWNER_KEY_SHA256`에 넣습니다.

```
printf '%s' '새 열쇠' | shasum -a 256
```

## 어디를 고치나

| 바꿀 것 | 파일 |
| --- | --- |
| 벽 화면과 붙이는 동작 | `src/Wall.tsx`, `src/styles.css` |
| 예시 포스터와 스티커, 사라지는 기준 개수 | `src/samples.tsx` |
| 이미지 줄이기, 스티커 오려내기 | `src/image.ts` |
| 저장, 고치기, 떼기 | `worker/` |

이미지는 D1 데이터베이스에 한 장당 최대 950KB로 줄여 저장합니다.
