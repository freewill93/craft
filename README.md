# craft

개인 실험용 웹 게임 프로토타입 저장소입니다.

## STAR DEFENSE

스타크래프트풍 **자원 채굴 → 테크트리 건설 → 웨이브 방어** 모바일 세로형 웹 게임 프로토타입.
(브랜치: `feat/star-defense`)

- 순수 HTML / CSS / JavaScript (빌드 도구 없음)
- 390×844 세로 화면 기준, 한 손 조작
- SCV가 실제로 왕복 채굴하고, 테크트리 선행 조건에 따라 병력·건물이 해금됩니다.

### 실행

```bash
cd projects/craft          # 또는 저장소 루트
python3 -m http.server 8080
```

브라우저에서 <http://localhost:8080> 을 엽니다.
(휴대폰에서 보려면 같은 Wi-Fi에서 `http://<PC IP>:8080`)

### 구조

```
index.html        화면 골격 (HUD / 전장 canvas / 커맨드 덱)
style.css         모바일 세로형 레이아웃 · 다크 테마
js/config.js      게임 데이터 (유닛·건물·업그레이드·웨이브 밸런스)
js/game.js        게임 상태 · 시뮬레이션 루프 · 경제/전투/웨이브
js/renderer.js    HTML5 Canvas 렌더러 (전장·유닛·이펙트)
js/ui.js          커맨드 덱 · HUD · 입력 처리
docs/DESIGN.md    기획서 (핵심 루프 · 테크트리 · 밸런스 · 검증 결과)
docs/screenshots/ 모바일 검증 스크린샷
```

### 조작

1. 하단 `유닛 / 건설 / 업글` 탭에서 카드를 고릅니다.
2. 전장 격자의 빈 칸을 탭해 배치합니다. (배치 취소는 전장 우측 상단)
3. SCV는 자동으로 미네랄을 캡니다. 리파이너리를 지으면 가스도 캡니다.
4. 10 웨이브를 막아내면 클리어, 이후 무한 모드로 이어집니다.
