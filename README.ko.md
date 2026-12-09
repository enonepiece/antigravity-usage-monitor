# Antigravity Usage Monitor 🍊

[English](README.md) | [繁體中文](README.zh-TW.md) | [日本語](README.ja.md) | **한국어**

Antigravity IDE와 VS Code 안에서 Antigravity AI 모델 할당량, 5시간 및 주간 잔여 한도, 초기화 카운트다운, 사용 이력을 실시간으로 확인하세요 — 귀여운 카피바라 & 유자 테마와 함께!

| 사이드바 대시보드 | 상태 표시줄 및 호버 툴팁 |
| :---: | :---: |
| ![사이드바 대시보드](media/screenshots/dashboard-ko.png) | ![상태 표시줄 및 호버 툴팁](media/screenshots/tooltip-ko.png) |

## 주요 기능

- **한눈에 보는 상태 표시줄**: 고정한 그룹(또는 잔여량이 가장 적은 그룹)의 **5시간(`5h`)** 및 **주간(`W`)** 비율을 경고 색상 및 상세 호버 툴팁과 함께 표시합니다.
- **사이드바 대시보드**:
  - **5시간** 및 **주간** 진행률 막대를 분리 표시하며, 카운트다운에 마우스를 올리면 정확한 로컬 초기화 시각을 확인할 수 있습니다.
  - 자주 쓰는 모델 그룹을 상태 표시줄에 고정(Pin).
  - **남은 %**와 **사용 %** 표시 모드를 언제든 전환.
  - 상단 `🌐` 버튼으로 **English**, **繁體中文**, **日本語**, **한국어** 즉시 전환.
  - AI Credits 상태 표시 및 잔여량 부족 알림 지원.
- **사용 이력**:
  - **6시간**, **24시간**, **7일** 구간 추세 차트, 그룹 필터 및 최소/최대/변화량 요약 제공.
  - IDE가 열려 있는 동안 사용자 기기에 자동으로 기록됩니다.

## 시작하기

### 1. 확장 프로그램 설치
Antigravity IDE 또는 VS Code의 확장 프로그램 마켓플레이스에서 **Antigravity Usage Monitor**를 설치합니다.

### 2. Antigravity CLI (`agy`) 설치 및 로그인
실시간 할당량 조회를 위해 공식 Antigravity CLI(`agy`)가 필요합니다:

1. **`agy` 설치**:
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
   *(설치 후 `agy`가 바로 인식되지 않으면 터미널 또는 IDE를 다시 시작하세요.)*
2. **확인 및 로그인**:
   ```bash
   agy --version
   agy
   ```
   브라우저에서 Google 계정 로그인을 완료한 뒤 사이드바의 **새로 고침**을 클릭하세요.

> 공식 CLI 가이드: https://antigravity.google/docs/getting-started

## 설정

| 설정 | 기본값 | 설명 |
| --- | --- | --- |
| `antigravityUsage.language` | `"auto"` | UI 언어: `"auto"`(IDE 따름), `"en"`, `"zh-tw"`, `"ja"`, `"ko"`. |
| `antigravityUsage.displayMode` | `"remaining"` | `"remaining"`(남은 %) 또는 `"used"`(사용 %) 표시. |
| `antigravityUsage.pinnedGroup` | `""` | 상태 표시줄에 고정할 모델 그룹 ID(비워 두면 최소 잔여 그룹 표시). |
| `antigravityUsage.refreshIntervalSeconds` | `60` | 자동 새로 고침 간격(초, 최소 `15`). |
| `antigravityUsage.pauseWhenUnfocused` | `true` | 창이 비활성 상태일 때 백그라운드 업데이트 일시 중지. |
| `antigravityUsage.warningThresholdPercent` | `30` | 경고 표시 및 알림을 발생시키는 남은 % 임계값. |
| `antigravityUsage.criticalThresholdPercent` | `10` | 위험 표시 및 알림을 발생시키는 남은 % 임계값. |
| `antigravityUsage.enableNotifications` | `true` | 할당량 부족 알림 활성화. |
| `antigravityUsage.historyRetentionDays` | `7` | 로컬 사용 이력 보관 일수 (`1`–`30`일). |
| `antigravityUsage.agyPath` | `""` | 기본 경로 외에 `agy`가 설치된 경우 사용자 지정 경로 입력. |

## 개인정보 및 보안

- **공식 CLI만 사용**: 공식 `agy` CLI만을 통해 할당량을 조회하며 비공개 로컬 포트를 탐색하지 않습니다.
- **로컬 전용 저장**: 사용 이력은 사용자 기기에만 저장되며 시간과 백분율 데이터만 포함합니다.
- **추적 없음**: 인증 토큰, 프롬프트 또는 원격 분석 데이터를 절대 수집하거나 외부로 전송하지 않습니다.
