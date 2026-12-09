# Antigravity Usage Monitor

[English](README.md) | [繁體中文](README.zh-TW.md) | [日本語](README.ja.md) | **한국어**

VS Code 및 Antigravity IDE 내부에서 Antigravity AI 모델 할당량 사용률, 초기화 카운트다운, AI Credits 및 사용 이력 추이를 실시간으로 모니터링하는 확장 프로그램입니다.

## 주요 기능

- **상태 표시줄 인디케이터**: 고정한 그룹 또는 남은 할당량이 가장 적은 모델 그룹의 비율을 경고/위험 색상 상태 및 상세 호버 툴팁과 함께 실시간 표시합니다.
- **사이드바 대시보드 (개요 탭)**:
  - 접근성 진행률 막대, 초기화 카운트다운, 5시간 롤링 윈도우 / 주간 한도 세부 정보를 제공하는 모델 그룹 카드.
  - 원하는 모델 그룹을 상태 표시줄에 고정(Pin).
  - **남은 비율 %** 및 **사용 비율 %** 표시 모드 전환.
  - **AI Credits** 상태 카드.
  - `agy` CLI 미설치 또는 미로그인 시 온보딩 및 문제 해결 안내 카드.
- **사용 이력 대시보드 (이력 탭)**:
  - **6시간 (`6h`)**, **24시간 (`24h`)**, **7일 (`7d`)** 구간을 지원하는 순수 SVG 다중 선형 추세 차트.
  - 그룹 필터 버튼, 호버 툴팁, 그룹별 요약 통계(**최소 잔여**, **최대 잔여**, **순 변화**).
  - IDE 세션이 열려 있는 동안 로컬에 자동 수집되며 보존 기간 설정에 따라 자동 정리됩니다.
- **데모 모드**: `agy` CLI 설치 없이도 Gemini, Claude/Partner, Fast/Image 샘플 데이터와 7일간의 모의 이력으로 전체 UI를 즉시 체험할 수 있습니다.
- **4개 언어 지원 (i18n)**: 영어(`en`), 번체 중국어(`zh-tw`), 일본어(`ja`), 한국어(`ko`) 자동 지원.

## 요구 사항

- VS Code `^1.85.0` (또는 Antigravity IDE 등 Open VSX 호환 에디터)
- 실시간 데이터 조회를 위한 Antigravity CLI(`agy`) 설치 및 로그인 — 또는 언제든지 **데모 모드** 사용 가능.

## Antigravity CLI (`agy`) 설치 방법

1. **공식 설치 스크립트 실행**:
   - **Windows (PowerShell)**:
     ```powershell
     irm https://antigravity.google/cli/install.ps1 | iex
     ```
   - **Windows (CMD)**:
     ```cmd
     curl -fsSL https://antigravity.google/cli/install.cmd -o install.cmd && install.cmd && del install.cmd
     ```
   - **macOS / Linux**:
     ```bash
     curl -fsSL https://antigravity.google/cli/install.sh | bash
     ```
   *(설치 후 `agy` 명령이 바로 인식되지 않으면 터미널 또는 IDE를 다시 시작하여 `PATH`를 갱신하세요.)*
2. **설치 확인**:
   ```bash
   agy --version
   ```
3. **Google 계정으로 로그인** (할당량 모니터링은 API 키 모드가 아닌 계정 OAuth 로그인이 필요합니다):
   ```bash
   agy
   ```
   브라우저에서 OAuth 인증을 완료한 뒤 대시보드의 **새로 고침**을 클릭하세요.
4. **사용자 지정 경로 (선택 사항)**: 기본 경로가 아닌 위치에 설치한 경우 사용자 설정의 `antigravityUsage.agyPath`에 실행 파일 경로를 입력하세요(예: Windows는 `%LOCALAPPDATA%\agy\bin\agy.exe`, macOS/Linux는 `/usr/local/bin/agy`).

> 공식 문서: https://antigravity.google/docs/getting-started

## 확장 프로그램 설정

| 설정 | 기본값 | 설명 |
| --- | --- | --- |
| `antigravityUsage.dataSource` | `"auto"` | 데이터 소스: `"auto"` (`agy` CLI 우선), `"agy-cli"`, 또는 `"demo"`. |
| `antigravityUsage.agyPath` | `""` | `agy` CLI 실행 파일 사용자 지정 경로 (애플리케이션 범위, 비워 두면 자동 감지). |
| `antigravityUsage.displayMode` | `"remaining"` | `"remaining"`(남은 %) 또는 `"used"`(사용 %) 표시. |
| `antigravityUsage.pinnedGroup` | `""` | 상태 표시줄에 고정할 모델 그룹 ID (비워 두면 최소 잔여 그룹 표시). |
| `antigravityUsage.refreshIntervalSeconds` | `60` | 폴링 간격(초, 최소 `15`). |
| `antigravityUsage.pauseWhenUnfocused` | `true` | 에디터 창이 비활성 상태일 때 백그라운드 폴링 일시 중지. |
| `antigravityUsage.warningThresholdPercent` | `30` | 경고 상태 및 알림을 발생시키는 남은 % 임계값. |
| `antigravityUsage.criticalThresholdPercent` | `10` | 위험 상태 및 알림을 발생시키는 남은 % 임계값. |
| `antigravityUsage.enableNotifications` | `true` | 임계값 알림 활성화. |
| `antigravityUsage.historyRetentionDays` | `7` | 로컬 사용 이력 보관 일수 (`1`–`30`일). |

## 보안 및 개인정보 보호

- **공식 CLI만 사용**: 셸을 거치지 않고 `child_process.execFile`을 통해 `agy usage --json`을 직접 실행하여 명령어 주입을 방지하며, 비공개 로컬 포트나 비공식 서비스에 접근하지 않습니다.
- **작업 영역 신뢰 보호**: `antigravityUsage.agyPath`는 `application` 범위로 지정되어 신뢰할 수 없는 작업 영역의 `.vscode/settings.json`에서 실행 경로를 덮어쓸 수 없습니다.
- **로컬 전용 이력 저장**: 사용 이력은 VS Code의 `globalStorageUri`(`history.json`)에 타임스탬프와 그룹 비율만 저장되며 API 키, 토큰, 프롬프트는 절대 저장되거나 전송되지 않습니다.
- **엄격한 Webview CSP 및 텔레메트리 없음**: `default-src 'none'`과 세션별 암호화 `nonce`를 적용하고 외부 네트워크 요청이나 원격 분석(Telemetry)을 일절 수행하지 않습니다.

## Open VSX 배포

1. `package.json`의 `publisher`와 `repository.url`이 Open VSX Namespace(`enonepiece`)와 일치하는지 확인합니다.
2. GitHub 저장소 Secrets에 `OVSX_PAT`(Open VSX Personal Access Token)를 추가합니다.
3. 버전 태그를 푸시(예: `git tag v0.1.0 && git push origin v0.1.0`)하여 `.github/workflows/publish-open-vsx.yml`을 실행하거나 로컬에서 직접 배포합니다:

```bash
npm run package:vsix
npx ovsx publish -p <YOUR_OVSX_PAT>
```
