# AURORA-7

스타크래프트풍 **자원 채굴 → 테크트리 건설 → 웨이브 방어** 모바일 세로형 웹 게임. (브랜치: `feat/aurora-7`)
모든 명칭은 오리지널 — 스타크래프트 IP 미사용.

- 순수 HTML / CSS / JavaScript (빌드 도구 없음)
- 390×844 세로 화면 기준, 한 손 조작
- 채굴 드론이 자동 왕복 채굴, 정제소 → 관측소 테크트리로 실드·궤도 폭격 해금
- 10웨이브 클리어 + 무한 모드, 웨이브 단위 자동 저장(localStorage)
- 광맥 위치는 매 판 랜덤

## 실행

정적 파일이라 서버만 띄우면 됨:

```bash
cd aurora-7
python3 -m http.server 8080   # http://localhost:8080
```

## 구조

```
index.html        화면 골격 (HUD / 전장 canvas / 커맨드 덱)
style.css         모바일 세로형 레이아웃 · 다크 네온 테마
js/config.js      게임 데이터 (유닛·건물·업그레이드·웨이브 밸런스)
js/core.js        게임 상태 · 시뮬레이션 (DOM 없음, node 테스트 공용)
js/renderer.js    Canvas 렌더러 (전장·유닛·이펙트)
js/ui.js          커맨드 덱 · HUD · 입력
js/main.js        부트스트랩 · 루프 · 세이브
test/core.test.mjs  코어 로직·밸런스 테스트 (node test/core.test.mjs)
```

기획서: Drive "craft 웹게임 테마 시안" 폴더의 "AURORA-7 기획서".
