# 방콕 가족여행 플래너

2026.12.29 ~ 2027.01.03 방콕 가족여행용 모바일 웹앱. 지도 기반 일정, 후보 장소 그룹, 번역, 환율, 여행 회화, 날씨, 경비 관리를 한곳에서 다룬다.

## 실행

```bash
npm install
cp .env.example .env.local   # VITE_GOOGLE_MAPS_API_KEY 입력
npm run dev                  # http://localhost:8000 (키 리퍼러 제한 때문에 8000 고정)
```

## 기술 구성

| 영역 | 사용 |
|---|---|
| 앱 | Vite + React + TypeScript |
| 컴포넌트 | SEED (`@seed-design/react`, `seed-design/ui/*` 스니펫) |
| 스타일 기준 | `~/design-systems/awesome-design-md/design-md/airbnb/DESIGN.md` 의 색, 타입, 라운드를 SEED 토큰에 덮어씀 (`src/styles.css`) |
| 지도 | Google Maps JavaScript API (`@vis.gl/react-google-maps`), Routes API, Places API (New) |
| 정렬 | `@dnd-kit` (터치, 마우스, 키보드) + 위/아래 버튼 |
| 저장 | IndexedDB (실패 시 localStorage), JSON 백업/복원 |
| 번역 | MyMemory (무료, 키 불필요, 하루 사용량 제한) |
| 환율 | Frankfurter (유럽중앙은행 기준, 영업일 1회 갱신) |
| 날씨 | Open-Meteo (최대 16일 예보) |

## 데이터 원칙

- 초기 일정은 Notion "[2026] 태국여행" Bangkok DB 에서 옮겼다 (`src/data/seed.ts`). 최초 1회만 등록하고 `seeded` 플래그로 중복을 막는다.
- 좌표는 Notion 에 있던 Google 지도 링크 3곳(Brave Roasters, 에라완 사당, 빅씨 랏차담리점)만 직접 넣었다. 나머지는 이름으로 Places 검색을 한 번 해서 채우고 "자동 검색 위치 · 확인 필요"로 표시한다.
- 지출은 등록 당시 환율을 함께 저장해서, 나중에 환율이 바뀌어도 과거 금액이 변하지 않는다.

## 배포 (GitHub Pages)

`.github/workflows/deploy.yml` 이 main 브랜치 push 시 빌드, 배포한다. 저장소 Secrets 에 `VITE_GOOGLE_MAPS_API_KEY` 를 등록해야 지도가 나온다. 저장소가 공개라면 `VITE_FLIGHT_BOOKING_REF` 는 등록하지 말고 앱의 여행 정보 화면에서 직접 입력하는 것을 권한다.

## 가족 공유

- 가족은 배포 링크로 접속한다. 데이터는 각 폰에 저장된다.
- 관리자(eva)가 여행 정보 화면에서 "가족에게 업데이트 보내기"를 누르면 일정, 메모, 사진, 항공, 숙소(예약번호, 연락처 포함), 경비를 **가족 비밀번호로 AES-GCM 암호화**해서 `public/shared.json`, `public/p/<id>.bin` 으로 커밋한다 (커밋 1개, Pages 재배포 1~2분). 레포가 공개라도 내용은 암호문만 남는다.
- 가족 폰은 앱을 열 때 공유본을 확인하고, 처음 한 번 가족 비밀번호를 입력하면 이후 자동으로 받는다. 사람별 체크리스트와 그 폰에서 등록한 지출은 유지된다.
- 관리자 토큰: 이 레포 Contents 읽기/쓰기만 있는 fine-grained PAT. 토큰과 가족 비밀번호는 각 기기의 localStorage 에만 저장한다.
