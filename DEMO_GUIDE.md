# ThinkingEngine EngageModule 데모 성공 가이드 (실전 재현용)

이 문서는 "TE 콘솔에서 발송 -> 데모 게임 팝업 노출"을 매번 재현하기 위한 단계별 매뉴얼입니다.

## 0. 아키텍처 요약
1. TE 콘솔 운영 작업(Webhook 채널)이 메시지를 발송합니다.
2. 로컬 ACK 서버(`webhook-ack/server.js`)가 Webhook 요청을 수신하고 표준 응답을 반환합니다.
3. 데모 게임(`demo-game`)은 ACK 서버의 `/latest`를 폴링하여 수신된 메시지를 팝업으로 표시합니다.

## 1. 사전 준비
1. 작업 경로:
`/Users/jeongminsu/Downloads/무제 폴더 8`
2. 앱 정보:
- `app_id`: `d7b28cf45e4c4a75a7d811a5a61c85bc`
- `receiver url`: `https://te-receiver-naver.thinkingdata.kr`
3. 참고 문서:
- [운영(engage)](https://docs-v2.thinkingdata.kr/?version=latest&lan=ko-KR&code=engage&anchorId=)
- [Webhook 채널](https://docs-v2.thinkingdata.kr/?version=latest&lan=ko-KR&code=webhook_connection&anchorId=)
- [클라이언트 채널](https://docs-v2.thinkingdata.kr/?version=latest&lan=ko-KR&code=client_connection&anchorId=)

## 2. 로컬 서비스 실행
아래 3개를 모두 실행해야 합니다.

1. ACK 서버 실행 (8788):
```bash
cd '/Users/jeongminsu/Downloads/무제 폴더 8/webhook-ack'
screen -dmS te_ack_server zsh -lc "node server.js > /tmp/te-ack-server.log 2>&1"
```

2. 데모 게임 서버 실행 (8787):
```bash
cd '/Users/jeongminsu/Downloads/무제 폴더 8/demo-game'
screen -dmS te_demo_http zsh -lc "python3 -m http.server 8787 > /tmp/te-demo-http.log 2>&1"
```

3. 공개 터널 실행 (localhost.run):
```bash
screen -dmS te_ack_tunnel zsh -lc "ssh -o StrictHostKeyChecking=no -o ServerAliveInterval=30 -R 80:localhost:8788 nokey@localhost.run > /tmp/te-ack-tunnel.log 2>&1"
```

4. 현재 살아있는 터널 URL 확인:
```bash
tail -n 200 /tmp/te-ack-tunnel.log | rg -o 'https://[a-z0-9.-]+\.lhr\.life' | tail -n 1
```

주의:
- `localhost.run` URL은 재연결할 때 바뀝니다.
- TE 콘솔 채널 URL은 반드시 "현재 살아있는 URL"로 갱신해야 합니다.

## 3. TE 콘솔 Webhook 채널 생성/수정
1. 채널 타입: `Webhook`
2. 채널 URL: 2-4 단계에서 확인한 URL (예: `https://xxxx.lhr.life`)
3. 채널 검증: `끔`
4. 콘텐츠 템플릿 필드 4개 생성:
- `title` (문자열)
- `body` (문자열)
- `cta` (문자열)
- `discount_rate` (숫자 또는 문자열)

핵심:
- 응답은 문서 스펙(`return_code`, `return_message`, `data.fail_list`) 기준으로 ACK 서버가 이미 처리함.

## 4. TE 운영 작업(트리거) 설정
권장 재현 시나리오:
1. 푸시 시점: `트리거 - A 완료`
2. 트리거 조건:
- 이벤트: `monster_kill`
- 횟수: `2회 이상`
- 기간: 작업 기간 내 누적
3. 타겟 유저: `모든 유저`
4. 푸시 구성: 3장에서 만든 `Webhook 채널` 선택
5. 푸시 콘텐츠 값 입력:
- `title`: 예) `지금 결제하면 즉시 강화`
- `body`: 예) `전설 패키지 50% 할인`
- `cta`: 예) `지금 결제하기`
- `discount_rate`: 예) `50`

## 5. 데모 게임 실행/시연
1. 게임 열기:
`http://127.0.0.1:8787`
2. 게임 우측 `🚀 세일즈 데모 모드 시작` 클릭
3. 조건 충족 빠른 테스트:
- `⚡ monster_kill 2회 전송` 클릭
4. 또는 TE 콘솔에서 테스트 전송
5. 게임에서 결제유도 팝업 노출 확인

## 6. 성공/장애 확인 명령어
1. ACK 서버 수신 로그:
```bash
tail -n 80 /tmp/te-ack-server.log
```

2. 게임이 읽는 최신 메시지:
```bash
curl -sS 'http://127.0.0.1:8788/latest?since=0'
```

3. 현재 터널 URL 재확인:
```bash
tail -n 200 /tmp/te-ack-tunnel.log | rg -o 'https://[a-z0-9.-]+\.lhr\.life' | tail -n 1
```

## 7. 자주 발생하는 문제와 해결
1. TE 테스트 전송 결과가 `no tunnel here`
- 원인: 채널 URL이 죽은 터널 주소
- 해결: 6-3으로 새 URL 확인 후 채널 URL 재저장

2. TE 콘솔은 "발송됨"인데 게임에 팝업이 없음
- 원인A: 게임이 다른 Webhook URL을 보고 있음
- 원인B: 페이지 캐시
- 해결: 게임 `Cmd+Shift+R` 후 `🚀 세일즈 데모 모드 시작`, `🧲 브릿지 즉시 확인`

3. "하위 시스템 채널 응답 오류"
- 원인: Webhook 응답 스펙 불일치
- 해결: ACK 서버 응답(`return_code:0`, `data.fail_list:[]`) 유지

## 8. 데모 종료/재시작
1. 백그라운드 세션 확인:
```bash
screen -ls
```
2. 세션 종료(필요 시):
```bash
screen -S te_ack_server -X quit
screen -S te_demo_http -X quit
screen -S te_ack_tunnel -X quit
```
