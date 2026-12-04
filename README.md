# craft

개인 실험용 웹 게임 프로토타입 저장소입니다.

## STAR DEFENSE

스타크래프트풍 **자원 채굴 → 테크트리 건설 → 웨이브 방어** 모바일 세로형 웹 게임 프로토타입.
(브랜치: `feat/star-defense`)

- 순수 HTML / CSS / JavaScript — 빌드 도구, 외부 라이브러리 없음
- 390×844 세로 화면 기준, 한 손 엄지 조작
- SCV가 실제로 왕복 채굴하고, 테크트리 선행 조건에 따라 병력·건물이 해금됩니다
- 10 웨이브 클리어 후 무한 모드

| 전장 | 테크트리 | 교전 |
|---|---|---|
| ![전장](docs/screenshots/01-board.png) | ![테크트리](docs/screenshots/02-tech.png) | ![교전](docs/screenshots/03-combat.png) |

### 실행

```bash
python3 -m http.server 8080
```

브라우저에서 <http://localhost:8080> 을 엽니다.
(휴대폰에서 보려면 같은 Wi-Fi에서 `http://<PC IP>:8080`)

### 조작

1. 하단 `유닛 / 건설 / 업글` 탭에서 카드를 고릅니다.
2. 전장 격자의 빈 칸을 탭해 배치합니다. (`배치 취소 ✕`로 해제)
3. 배치된 유닛·건물을 탭하면 선택되고, 다른 빈 칸을 탭하면 **재배치**됩니다.
4. SCV는 자동으로 미네랄을 캡니다. 리파이너리를 지으면 가스도 캡니다.
5. 10 웨이브를 막아내면 클리어, 이후 무한 모드로 이어집니다.

### 구조

```
index.html        화면 골격 (HUD / 전장 canvas / 커맨드 덱 / 오버레이)
style.css         모바일 세로형 레이아웃 · 다크 SF 테마
js/config.js      게임 데이터 (유닛·건물·업그레이드·적·웨이브 밸런스)
js/game.js        게임 상태 · 시뮬레이션 루프 · 경제/전투/웨이브/배치
js/renderer.js    HTML5 Canvas 렌더러 (전장·유닛·건물·적·이펙트)
js/ui.js          커맨드 덱 · HUD · 입력 · 오버레이
docs/DESIGN.md    기획서 (핵심 루프 · 테크트리 · 밸런스 · 검증 결과)
docs/screenshots/ 390×844 실브라우저 검증 스크린샷
tools/preview-390.html  390×844 / 360×780 아이프레임 검증 하네스
```

### 검증용 프리뷰

`tools/preview-390.html`은 390×844(그리고 360×780) 아이프레임에 게임을 띄워
모바일 뷰포트를 흉내 내는 개발용 하네스입니다. `?single=1`을 붙이면 390×844 한 화면만 띄웁니다.

```
http://localhost:8080/tools/preview-390.html?single=1
```
