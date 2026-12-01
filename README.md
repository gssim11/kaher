# 대한건강운동재활협회 공식 홈페이지

Korea Association of Health & Exercise Rehabilitation (K.A.H.E.R)

순수 HTML/CSS/JS 정적 사이트입니다. **일방향 정보 제공(공시·홍보)** 목적으로 설계되어
서버, 데이터베이스, 회원 기능이 없으며 GitHub + Vercel로 바로 배포됩니다.

---

## 1. 폴더 구성

```
├── index.html          메인
├── about.html          협회소개 (소개 / 인사말 / 조직도·임원 명부)
├── certificates.html   자격과정 (공인 자격 4종 상세)
├── rules.html          협회규정 (정관 전문 / 교육강사부장 운영규정 전문)
├── notice.html         공지사항 (공시형, 펼침 목록)
├── css/style.css       디자인 (:root 변수에서 색상 변경)
├── js/data.js          ★ 내용 수정은 대부분 이 파일 ★
├── js/main.js          렌더링 스크립트 (수정 불필요)
├── assets/             로고·직인 이미지
├── robots.txt / sitemap.xml
```

## 2. 내용 수정 (js/data.js)

| 바꾸고 싶은 것 | 수정 위치 |
|---|---|
| 임원 명부 (회장/이사·감사/자문위원/교육강사부장) | `CHAIRMAN`, `DIRECTORS`, `ADVISORS`, `INSTRUCTORS` |
| 명부 기준일 | `ORG_DATE` |
| 자격과정 4종 내용 | `CERTS` |
| 공지사항 | `NOTICES` 맨 위에 추가 |
| 연락처·주소·고유번호·카카오톡 채널 | `SITE` (bizNo·kakaoChannel·kakaoChat) |
| 메인 "협회가 하는 일" | `BUSINESS` |
| 자격 구분 배지 | `CERTS`의 `reg` ("registered"=등록 민간자격, "association"=협회 인증) |
| 자격증 견본 이미지 | `assets/certs/` 폴더 + `CERTS`의 `image` 경로 |

새 공지 예시 — `NOTICES` 맨 위에:
```js
{ date: "2026-09-01", title: "공지 제목", body: "공지 내용 문단." },
```

저작권 연도는 자동 갱신됩니다(설립연도–현재연도). 정관·운영규정 본문을 고칠 일이 있으면
`rules.html` 에서 직접 수정합니다.

GitHub 웹에서 직접 수정: 저장소 → `js/data.js` → 연필 아이콘 → 수정 → **Commit changes**
→ 약 1분 내 Vercel 자동 반영.

## 3. 배포

```bash
cd kaher-site
git init && git add . && git commit -m "협회 홈페이지"
git branch -M main
git remote add origin https://github.com/<계정명>/kaher-site.git
git push -u origin main
```

Vercel: https://vercel.com → Add New → Project → 저장소 Import →
Framework **Other**, 기본값 그대로 → Deploy.

### ⚠️ 배포 직후 1회 작업: 도메인 치환

SEO 태그(canonical/OG)와 sitemap에 임시 주소 `https://kaher-site.vercel.app` 가 들어 있습니다.
실제 발급된 주소(또는 협회 도메인)로 한 번에 치환하세요:

- VS Code: 전체 검색(Ctrl+Shift+F)으로 `kaher-site.vercel.app` → 실제 도메인 바꾸기
- 대상 파일: html 5개, robots.txt, sitemap.xml

## 4. 설계 원칙 (유지 시 참고)

- 게시판·신청 폼·로그인 등 **양방향 기능은 의도적으로 없음** — 오해 방지를 위해 추가하지 말 것
- 자격과정 안내에는 "의료행위·진단·치료를 표방하지 않음" 문구를 유지할 것 (법적 과장 방지)
- 공지는 시간이 지나도 유효한 공시 위주로 작성
- 자격증 견본 이미지는 개인정보(생년월일)를 블러 처리하고 SAMPLE 워터마크를 넣은 가공본만 게시할 것 (원본 업로드 금지)
- 자격증 원본은 `certs/`에 **암호화한 파일만** 둘 것 — 평문 PDF·복호화 키·SQL은 이 저장소에 올리지 않는다
- MPI만 등록 민간자격이며, 나머지 3종은 협회 인증 자격 — 표기를 섞지 말 것

## 5. 자격증 진위확인·온라인 내려받기 (verify.html)

- **발급번호 형식**: 증서 표기 그대로 `KHER-[자격코드]-[연도 2자리]-[순번]` (예: `KHER-P-25-4`).
  자격코드 P 모던필라테스지도자 · B 체형분석 운동지도자 · F 소도구 기능운동 전문가 · T 기능 테이핑 전문가.
  0을 붙인 표기(`KHER-P-2025-0004`)·소문자·띄어쓰기·`KAHER` 오타도 같은 번호로 조회된다.
- **발급 기록의 기준**은 Supabase 원장 `certificates`(로그인 관리자만) → 트리거로 공개표 `public_certificates`(성명 일부 가림).
  `verify-data.json`은 서버 장애·미등록 때만 쓰는 공개 폴백 목록이다.
- **내려받기**: `certs/<무작위ID>.bin`은 자격증 원본 PDF를 증서마다 다른 키(AES-256-GCM)로 암호화한 파일이다.
  키는 Supabase 비공개 표 `certificate_files`에만 있고, 함수 `request_cert_download`가
  발급번호·성명(한글 또는 영문)·생년월일이 모두 맞을 때만 키를 돌려준다(같은 번호 1시간 5회 실패 시 1시간 제한).
  브라우저가 파일을 받아 직접 풀어 저장하므로 서버에 평문 원본이 남지 않는다.
- **새 자격증을 발급하면**: 원장에 등록하고, 원본 PDF를 암호화해 `certs/`에 넣은 뒤 키를 `certificate_files`에 등록한다.
  도구와 안내는 협회 Cowork 폴더 `2025년-2026년 대한건강운동재활협회 자격증 발급\온라인_내려받기_설정`에 있다.

## 6. 학술 브리핑 (briefing.html · js/briefing.js)

- PT 지식허브(https://pt-knowledge-hub.vercel.app)가 매일 아침 만드는 `manifest.json`을 브라우저가 직접 읽어
  목록과 메인 '최신 학술 브리핑' 3건을 그린다. 홈페이지 쪽에서 따로 갱신할 일은 없다.
- 상세(`briefing.html?id=…`)는 허브 보고서 HTML에서 **글자만** 뽑아 협회 디자인으로 다시 그린다(외부 스크립트·스타일 미사용).
  허브 보고서 형식(요약 4칸·기전 단계·신호등·수치 막대)이 크게 바뀌면 `js/briefing.js`의 `extract`·`renderReport`를 손본다.
  뽑기에 실패하면 요약과 원 보고서·PubMed 링크만 보여 준다.
- 분야 이름은 `js/briefing.js`의 `STREAMS`, 분야 색은 `css/style.css`의 `--s-clinical` 등에서 바꾼다.
- 'AI 요약·참고용, 협회 공식 견해·의료적 판단 근거 아님' 고지는 지우지 않는다(의료행위 비표방 원칙).
