# 덕지덕지

작업물을 포스터로 붙이고 스티커를 겹겹이 붙여보는 벽입니다.

사이트: https://younjunjang23.github.io/deokji-wall/

서버가 없는 사이트라서 붙인 것은 붙인 사람의 브라우저에만 남습니다. 다른 사람이나 다른 기기에서는 보이지 않고, 브라우저의 사이트 데이터를 지우면 함께 사라집니다.

## 고치기

Node 22 이상이 필요합니다.

```
npm install
npm run dev
```

`main`에 올리면 GitHub Actions가 사이트를 새로 올립니다.

| 바꿀 것 | 파일 |
| --- | --- |
| 벽 화면과 붙이는 동작 | `src/Wall.tsx`, `src/styles.css` |
| 예시 포스터와 스티커, 사라지는 기준 개수 | `src/samples.tsx` |
| 이미지 줄이기, 스티커 오려내기 | `src/image.ts` |
| 브라우저에 저장하기 | `src/store.ts` |

저장소 이름을 바꾸면 `vite.config.ts`의 `base`와 `index.html`의 이미지 주소도 함께 바꿉니다.
