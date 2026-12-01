AI 코딩 에이전트(Cursor, Claude Code 등)가 별도의 추가 질문 없이 즉시 설계 및 구현에 착수할 수 있도록, **최신 Soniox Async API(`stt-async-v6`) 스펙, 순수 프론트엔드(GitHub Pages) 제약사항 대응, 그리고 고품질 자막 정돈·싱크 알고리즘**을 모두 반영한 PRD 문서입니다.

아래 내용을 그대로 `PRD.md` 파일로 저장하여 개발에 참고하시면 됩니다.

---

# PRD: Soniox 기반 클라이언트 사이드 영상 자막(SRT) 생성 웹앱

- **문서 버전**: v1.0
- **작성 기준**: Soniox REST API v1 / Async Model (`stt-async-v6` 기준)
- **배포 타겟**: GitHub Pages (100% 정적 프론트엔드, 백엔드 서버 없음)
- **목적**: AI 개발 에이전트 및 개발자가 참조하여 프로덕션 수준의 자막 생성 웹앱을 구현하기 위한 상세 요구사항 정의서

---

## 1. 제품 개요 (Overview)

### 1.1 핵심 목표
사용자가 브라우저에서 영상(또는 오디오) 파일을 업로드하면, **백엔드 없이** Soniox Async Speech-to-Text API를 직접 호출하여 **정확한 타임스탬프 싱크**와 **방송/OTT 수준으로 보기 좋게 정돈된 SRT 자막**을 생성·미리보기·편집·다운로드할 수 있는 웹 애플리케이션을 구축한다.

### 1.2 핵심 가치 및 설계 원칙
1. **Zero-Backend & GitHub Pages 호환**: 모든 로직(오디오 추출, API 통신, 자막 세그멘테이션, 로컬 캐싱)은 브라우저에서 실행된다. 사용자의 Soniox API Key는 브라우저 로컬 스토리지에만 보관(BYOK: Bring Your Own Key)한다.
2. **최신 비동기(Async) 모델 사용**: 실시간(Real-time/WebSocket) 모델이 아닌 고정밀 비동기 배치 모델(`stt-async-v6` 기본값)을 사용한다.
3. **API 재호출 없는 무한 리포맷팅**: Soniox API에서 받은 원본 Token JSON 데이터를 브라우저(IndexedDB)에 캐싱한다. 사용자가 자막 줄 수, 줄당 글자 수, 화자 표시 여부, 원문/번역 출력 모드를 변경할 때마다 **추가 API 과금 없이 즉시(<50ms) SRT를 재생성**한다.
4. **Progressive Disclosure (범용 기본값 + 전문가용 미세 튜닝)**:
   - 기본 설정만으로도 대부분의 영상에서 최상의 결과가 나오도록 Soniox 공식 권장값과 범용 자막 규격을 기본값으로 적용한다.
   - 동시에 Soniox API가 제공하는 모든 비동기 파라미터(화자 분리, 번역, 컨텍스트, 용어집, 언어 힌트 등)와 자막 타이포그래피·타이밍 파라미터를 아코디언/고급 패널에서 미세 튜닝할 수 있게 노출한다.

---

## 2. 기술 스택 및 아키텍처 제약사항 (Tech Stack & Constraints)

### 2.1 권장 기술 스택
- **Framework**: Vite + React 19 + TypeScript (Strict Mode)
- **Styling**: Tailwind CSS + shadcn/ui (또는 Radix UI 기반 컴포넌트)
- **State & Storage**: Zustand (UI/설정 상태) + IndexedDB (`idb` 라이브러리 — Raw Token 결과 및 작업 히스토리 영구 저장)
- **Media Processing (클라이언트 오디오 추출)**: `@ffmpeg/ffmpeg` (**단일 스레드 `@ffmpeg/core` 빌드 필수**) 또는 Web Audio API
- **Deployment**: GitHub Actions → GitHub Pages (`vite.config.ts`에 `base: './'` 또는 저장소 경로 설정, HashRouter 또는 단일 페이지 구조 사용)

### 2.2 GitHub Pages 전용 핵심 제약사항 및 해결책
1. **`SharedArrayBuffer` / COOP·COEP 제약**:
   - GitHub Pages는 커스텀 HTTP 응답 헤더(`Cross-Origin-Opener-Policy`, `Cross-Origin-Embedder-Policy`) 설정을 지원하지 않는다.
   - 따라서 클라이언트 오디오 추출에 FFmpeg.wasm을 사용할 경우, 멀티스레드(`@ffmpeg/core-mt`) 대신 **`SharedArrayBuffer`가 필요 없는 단일 스레드(`@ffmpeg/core`)** 버전을 반드시 사용한다.
2. **대용량 영상 업로드 최적화**:
   - Soniox Files API는 `aac, aiff, amr, asf, flac, mp3, ogg, wav, webm, m4a, mp4` 포맷과 최대 **300분(5시간)** 길이를 지원한다.
   - 하지만 4K `.mp4`나 미지원 컨테이너(`.mov`, `.mkv`, `.avi`)를 그대로 올리면 업로드 시간이 극단적으로 길어지고 Soniox 스토리지 용량 할당량(`files_total_size_gb`)을 초과할 수 있다.
   - **해결책**: 영상 업로드 시 브라우저 내에서 경량 오디오(Mono, 16kHz, 64kbps MP3 또는 M4A/OGG)만 추출하여 Soniox에 업로드하는 **"브라우저 오디오 추출 모드"를 기본 ON**으로 제공한다. (이미 오디오 파일이거나 소용량 `mp4`/`webm`인 경우 "원본 직접 업로드" 토글 허용)
3. **CORS 대응**:
   - 기본 요청 대상은 `https://api.soniox.com/v1`이다.
   - 만약 특정 브라우저 환경이나 추후 정책 변경으로 REST API 직접 호출 시 CORS 에러가 발생할 경우를 대비해, 설정 모달에 **선택적 `Custom API Base URL (CORS Proxy)` 입력 필드**와 연결 테스트 버튼을 제공한다.
4. **Soniox 서버 리소스 자동 정리 (Auto-Cleanup)**:
   - Soniox 계정은 업로드 파일 총량 및 보관 트랜스크립션 수(기본 2,000건) 제한이 있다.
   - 자막 결과(`tokens`)를 브라우저 IndexedDB에 안전하게 저장한 직후, `DELETE /v1/files/{file_id}` 및 `DELETE /v1/transcriptions/{id}`를 자동 호출하는 옵션을 **기본값 ON**으로 제공한다. (단, 트랜스크립션이 `completed` 또는 `error` 상태에 도달하기 전에 파일을 삭제하면 `file_not_found`로 실패하므로 반드시 완료 후 삭제한다.)

---

## 3. Soniox Async API 연동 명세 (API Integration Spec)

### 3.1 인증 및 엔드포인트
- **Base URL**: `https://api.soniox.com/v1`
- **Header**: `Authorization: Bearer <SONIOX_API_KEY>`
- **보안 정책**: API Key는 `localStorage` 또는 `sessionStorage`(사용자 선택: "이 브라우저에 기억하기" 옵션)에만 저장하며, 외부 분석 도구나 서드파티로 절대 전송하지 않는다.

### 3.2 API 호출 파이프라인 (5단계)
1. **모델 목록 조회 (선택/초기화 시)**:
   - `GET /v1/models`
   - 응답 중 Async STT 모델(`stt-async-*`)을 필터링하여 드롭다운에 표시한다. 조회 실패 시 기본값 `stt-async-v6` 및 폴백 리스트(`stt-async-v6`, `stt-async-v5`)를 제공한다.
2. **파일 업로드 (로컬 파일 모드)**:
   - `POST /v1/files` (`Content-Type: multipart/form-data`, 필드명: `file`)
   - `XMLHttpRequest` 또는 `fetch`를 사용하여 업로드 진행률(%) UI 표시.
   - 응답: `{ id: "<file_id>", filename: "...", size: 123456, created_at: "..." }`
   - *(대안 입력)* 사용자가 공개 URL을 입력한 경우 이 단계를 건너뛰고 `audio_url` 파라미터를 사용한다.
3. **트랜스크립션 작업 생성**:
   - `POST /v1/transcriptions` (`Content-Type: application/json`)
   - 요청 본문 스키마 (섹션 3.3 참조)
   - 응답: `{ id: "<transcription_id>", status: "queued" | "processing" | "completed" | "error" }`
4. **상태 폴링 (Polling)**:
   - `GET /v1/transcriptions/{transcription_id}`
   - 지수 백오프 또는 적응형 폴링(초기 1.5초 → 3초 → 최대 5초 간격) 수행.
   - `status === "completed"` 시 다음 단계로 이동. `status === "error"` 시 `error_type` 및 `error_message`를 사용자 친화적으로 표시.
   - 작업 취소(Abort) 버튼 제공.
5. **토큰 결과 조회 및 리소스 정리**:
   - `GET /v1/transcriptions/{transcription_id}/transcript`
   - 응답: `{ id, text, tokens: TranscriptToken[] }`
   - 결과를 IndexedDB에 영구 저장한 후, Auto-Cleanup 옵션이 켜져 있으면:
     - `DELETE /v1/transcriptions/{transcription_id}`
     - `DELETE /v1/files/{file_id}` (파일 업로드 시)

### 3.3 `POST /v1/transcriptions` 전체 파라미터 및 기본값 정의

| 카테고리 | API 파라미터 | 타입 | 기본값 (범용 권장) | UI 노출 위치 | 설명 |
|---|---|---|---|---|---|
| **필수** | `model` | `string` | `"stt-async-v6"` | 고급 API 설정 | 최신 비동기 STT 모델 |
| **입력** | `file_id` / `audio_url` | `string` | 업로드 파일 ID | 메인 화면 | 둘 중 하나만 전송 (상호 배타적) |
| **화자 분리** | `enable_speaker_diarization` | `boolean` | `false` | **메인 패널 (상시 토글)** | 켜면 각 토큰에 `speaker` ID 부여 (추가 과금 없음) |
| **언어 감지** | `enable_language_identification` | `boolean` | `true` | 고급 API 설정 | 각 토큰에 감지된 `language` 코드 포함 (다국어/번역/CJK 폭 계산에 유용) |
| **언어 힌트** | `language_hints` | `string[]` | `[]` (자동 감지) | 메인/고급 설정 | 예상 언어 ISO 코드 목록 (예: `["ko", "en"]`). 비워두면 60+개 언어 자동 감지 |
| **엄격 힌트** | `language_hints_strict` | `boolean` | `false` | 고급 API 설정 | `true` 시 지정된 힌트 언어에만 강하게 제한 (`language_hints`가 있을 때만 활성화) |
| **번역** | `translation` | `object \| undefined` | `undefined` (사용 안 함) | **메인 패널 (토글/셀렉트)** | `one_way` 또는 `two_way` 설정 (아래 상세 참조) |
| **컨텍스트** | `context` | `StructuredContext \| undefined` | `undefined` | 고급 API 설정 (아코디언) | 도메인, 배경글, 고유명사, 번역 용어집 지정 (최대 8,000 토큰) |
| **추적 ID** | `client_reference_id` | `string \| undefined` | `undefined` | 고급 API 설정 | Soniox 콘솔 로그 추적용 사용자 지정 태그 (최대 256자) |

#### `translation` 객체 상세 스펙
- **번역 끄기**: `translation` 필드를 요청 JSON에서 생략.
- **단방향 번역 (`one_way`)** — 모든 발화를 단일 타겟 언어로 번역:
  ```json
  { "type": "one_way", "target_language": "ko" }
  ```
- **양방향 번역 (`two_way`)** — 두 언어 간 대화를 상호 번역 (예: 한-영 인터뷰):
  ```json
  { "type": "two_way", "language_a": "en", "language_b": "ko" }
  ```

#### `context` 객체 상세 스펙 (`StructuredContext`)
- `general`: `{ key: string; value: string }[]` — 메타데이터 (예: `domain: "IT 컨퍼런스"`, `topic: "AI 에이전트"`, `organization: "..."`)
- `text`: `string` — 영상 대본 초안, 시놉시스, 발표 자료 요약 등 자유 텍스트
- `terms`: `string[]` — 인식률을 높일 전문 용어, 인명, 브랜드명 (콤마/줄바꿈 입력 UI 제공)
- `translation_terms`: `{ source: string; target: string }[]` — 특정 단어의 고정 번역 매핑 (예: `{ source: "Soniox", target: "소니옥스" }`)

---

## 4. 핵심 알고리즘 명세: 자막 정돈 및 정밀 싱크 엔진 (CRITICAL)

이 제품의 가장 중요한 품질 기준은 **"정확한 싱크"**와 **"보기 좋게 정돈된 자막"**이다. AI 개발자는 아래 5단계 파이프라인을 별도의 순수 함수 모듈(`src/lib/subtitleEngine.ts`)로 구현하고 단위 테스트를 작성해야 한다.

### 4.1 입력 데이터 구조 (`TranscriptToken`)
Soniox `GET /v1/transcriptions/{id}/transcript`가 반환하는 토큰 구조는 다음과 같다:
```ts
export interface SonioxToken {
  text: string;
  start_ms?: number;       // 발화 시작 시간 (ms). 번역 토큰에는 없음!
  end_ms?: number;         // 발화 종료 시간 (ms). 번역 토큰에는 없음!
  confidence?: number;     // 0.0 ~ 1.0
  speaker?: string;        // 화자 ID (예: "1", "2")
  language?: string;       // 감지된 언어 코드 (예: "ko", "en")
  source_language?: string;// 번역 토큰의 원문 언어 코드
  translation_status?: 'none' | 'original' | 'translation';
}
```

> **[매우 중요] Soniox API의 두 가지 핵심 특성**
> 1. **Sub-word 토큰 분할**: 하나의 단어가 여러 토큰으로 쪼개져 반환될 수 있다 (예: `"Beau"`[300-420ms], `"ti"`[420-540ms], `"ful"`[540-780ms]).
> 2. **번역 토큰의 타임스탬프 부재**: 번역 활성화 시 원문 토큰(`translation_status: "original"` 또는 `"none"`)에는 `start_ms`/`end_ms`가 포함되지만, **번역 토큰(`translation_status: "translation"`)에는 `start_ms`/`end_ms`가 포함되지 않는다.** 대신 번역 토큰들은 해당하는 원문 토큰 블록 바로 뒤에 순차적으로 생성된다.

---

### 4.2 5단계 자막 생성 파이프라인

#### Stage 1: 원문-번역 블록 정렬 (Translation Alignment)
- 전체 `tokens` 배열을 순회하며 연속된 원문 토큰(`translation_status !== 'translation'`)과 그 직후에 나타나는 연속된 번역 토큰(`translation_status === 'translation'`)을 하나의 `AlignedBlock`으로 묶는다.
- 각 `AlignedBlock`은 원문 토큰에서 추출한 정확한 시간 범위 `[blockStartMs, blockEndMs]`, `speaker`, `originalLanguage`를 가진다.
- 번역 토큰들은 자신이 속한 `AlignedBlock`의 `[blockStartMs, blockEndMs]`와 `speaker` 정보를 상속받는다.
- 이로써 **단 1회의 API 호출 결과**만으로 다음 3가지 출력 모드를 즉시 전환할 수 있다:
  - `original`: 원문 자막만 생성
  - `translated`: 번역문 자막만 생성
  - `bilingual`: 이중언어 자막 생성 (예: 윗줄 원문 / 아랫줄 번역문, 순서 변경 가능)

#### Stage 2: Sub-word → 단어(Word Unit) 병합
- 원문 토큰의 경우, 토큰 텍스트의 선행 공백(`" "`), 문장부호, 화자 변경, 또는 CJK(한/중/일) 음절/어절 경계를 기준으로 Sub-word 토큰을 하나의 `WordUnit`으로 병합한다.
  - 병합된 `WordUnit.start_ms` = 첫 번째 sub-word의 `start_ms`
  - 병합된 `WordUnit.end_ms` = 마지막 sub-word의 `end_ms`
  - 구두점(`,`, `.`, `?`, `!` 등)은 직전 단어에 붙여 고립되지 않도록 처리한다.
- 번역 텍스트의 경우(타임스탬프가 블록 단위로만 존재):
  - 블록 내 번역 텍스트가 단일 자막 규격(최대 글자 수 × 최대 줄 수)을 초과하면 문장부호/어절 단위로 분할하고, 분할된 각 청크의 **글자 수 비율(시각적 폭 비율)**에 따라 `[blockStartMs, blockEndMs]`를 비례 배분하여 서브 타임스탬프를 산출한다.

#### Stage 3: 의미·호흡 기반 자막 큐(Cue) 세그멘테이션
`WordUnit[]`를 아래 우선순위 규칙에 따라 개별 자막 블록(`SubtitleCue`)으로 분할한다.

1. **강제 분할 조건 (Hard Break)**:
   - 화자 변경 (`enableSpeakerBreak === true`이고 `prev.speaker !== curr.speaker`)
   - 긴 침묵 간격 (`curr.start_ms - prev.end_ms >= maxPauseGapMs`, 기본값 `700ms`)
   - 최대 표시 시간 초과 (`curr.end_ms - cueStartMs > maxDurationMs`, 기본값 `6000ms`)
   - 최대 허용 시각 폭 초과 (`totalVisualWidth > maxLines * maxWidthPerLine`)
2. **자연스러운 경계 선호 분할 (Soft Break)**:
   - 큐가 목표 길이의 일정 비율(예: 60% 이상)에 도달했을 때, 종결 부호(`. ? ! 。 ？ ！`)가 나오면 즉시 분할한다.
   - 최대 길이 도달 직전에 분할해야 할 때는 무조건 마지막 단어에서 자르지 않고, 역방향으로 탐색하여 **절 경계(`, ; : —`) → 짧은 침묵(`>= 250ms`) → 공백(어절 경계)** 순으로 가장 자연스러운 지점에서 분할한다.
   - **고아 단어(Orphan Word) 방지**: 분할 후 남은 꼬리 부분이 1~2단어(또는 매우 짧은 시간)만 남는다면, 앞 큐와 균형을 맞추어 2개의 비슷한 길이의 큐로 재분배한다.

#### Stage 4: 시각적 균형 줄바꿈 (Balanced Line Wrapping)
자막이 "보기 좋게 정돈"되도록 만드는 핵심 단계다.

1. **언어별 시각적 폭(Visual Width) 계산**:
   - 한글/한자/일본어(CJK 전각 문자)는 영문(반각 문자)보다 가로 폭이 약 1.8~2배 넓다.
   - 설정 모드 2가지 지원:
     - **시각 폭 단위 모드 (기본값 권장)**: CJK/전각 문자 = `2`, 영문/숫자/공백/반각 기호 = `1`로 계산 (기본값: 한 줄 최대 `42` units = 영문 42자 / 한글 21자 상당).
     - **단순 글자 수 모드**: 언어 구분 없이 순수 글자 수(`length`)로 제한 (사용자가 직접 숫자 지정 가능).
2. **균형 줄바꿈 알고리즘 (Balanced / Bottom-Heavy Pyramid)**:
   - 텍스트가 `maxLines`(기본 `2`줄) 내에 들어가야 할 때, 1줄을 꽉 채우고 2줄에 한 단어만 떨어지는(예: `"오늘 발표에서는 소니옥스 API를 활용한 자막\n생성기"` ❌) 현상을 금지한다.
   - 대신 전체 텍스트의 시각적 폭을 `targetLines`로 균등 분할하는 **최적 분할점 탐색(DP 또는 중앙점 기준 최소 분산 탐색)**을 적용한다.
   - 분할점 선정 가중치:
     1. 쉼표/구두점 직후 분할에 보너스 점수
     2. 각 줄 길이의 표준편차 최소화 (미세하게 아랫줄이 같거나 약간 긴 Bottom-Heavy 피라미드 형태 선호)
     3. 한글 조사/어미·영문 단어 중간 분리 절대 금지 (공백 단위 분할 우선; 공백 없는 CJK 문장만 문자 단위 허용)
3. **다중 줄 지원 (`maxLines`: 1 ~ 4줄 설정 가능)**:
   - `1줄`: 뉴스/쇼츠/릴스용 단줄 자막
   - `2줄`: 유튜브/넷플릭스/영화 표준 (기본값)
   - `3~4줄`: 강의/회의록/이중언어 자막용

#### Stage 5: 정밀 싱크 보정 (Timing Polish & Strict Non-Overlap)
1. **원본 타임스탬프 충실도**: 각 큐의 시작과 끝은 첫 단어의 `start_ms`와 마지막 단어의 `end_ms`를 기준으로 삼아 오디오와 정확히 일치시킨다.
2. **가독성 타이밍 미세 보정 (모두 ON/OFF 및 수치 조절 가능)**:
   - `leadInMs` (기본 `0ms`): 발화 직전 미리 띄우기 (예: 0~100ms)
   - `leadOutMs` (기본 `120ms`): 발화 종료 후 잔상 유지 시간 (단, 다음 큐 시작 시간을 침범하지 않는 선까지만 연장)
   - `minDurationMs` (기본 `800ms`): 지나치게 짧은 깜빡임 자막 방지 (다음 큐와 겹치지 않는 범위 내에서 연장)
   - `minGapMs` (기본 `40ms`): 연속된 두 자막 사이의 최소 간격 확보 (플레이어 프레임 겹침 깜빡임 방지)
   - `globalOffsetMs` (기본 `0ms`): 전체 자막을 `±ms` 단위로 일괄 이동
3. **단조 증가 및 비겹침 불변식(Invariant) 강제**:
   - 모든 `i`에 대해 `0 <= cue[i].start_ms < cue[i].end_ms`
   - 모든 `i`에 대해 `cue[i].end_ms <= cue[i+1].start_ms` (겹침 발생 시 `cue[i].end_ms = max(cue[i].start_ms + 100, cue[i+1].start_ms - minGapMs)`로 강제 보정)

---

## 5. 상세 기능 요구사항 (Functional Requirements)

### 5.1 API 키 및 설정 관리
- **API Key 입력/관리 모달**:
  - 마스킹된 입력창 + 표시/숨김 토글
  - 저장 방식 선택: `localStorage`(영구 저장) vs `sessionStorage`(탭 종료 시 삭제)
  - **"연결 테스트"** 버튼 (`GET /v1/models` 호출하여 유효성 확인 및 사용 가능 모델 목록 갱신)
  - API Key 발급 안내 링크 (`https://console.soniox.com`)

### 5.2 미디어 입력 및 전처리
- **로컬 파일 드래그 앤 드롭 / 파일 선택**:
  - 지원 포맷: 영상(`.mp4`, `.mov`, `.webm`, `.mkv`, `.avi`, `.m4v`), 오디오(`.mp3`, `.wav`, `.m4a`, `.aac`, `.flac`, `.ogg`)
  - 파일 선택 즉시 메타데이터 표시: 파일명, 용량, 재생 시간(300분 초과 시 경고 표시)
  - **로컬 비디오 URL 생성(`URL.createObjectURL`)**으로 즉시 재생 준비.
- **공개 URL 입력 탭 (선택 기능)**:
  - Soniox `audio_url` 파라미터를 통해 공개 접근 가능한 오디오/영상 URL 직접 전사 지원.
- **클라이언트 오디오 추출 옵션**:
  - 기본값: 영상 파일(특히 25MB 초과 또는 비-mp4/webm)은 FFmpeg.wasm(단일 스레드)으로 16kHz Mono MP3 추출 후 업로드 (진행률 바 표시).
  - 사용자가 "원본 파일 그대로 업로드"로 전환 가능.

### 5.3 Soniox API 옵션 패널 (기본 + 고급)
- **기본 패널 (항상 노출, 원클릭 설정)**:
  1. **화자 분리 (Speaker Diarization)**: 토글 스위치 (기본 `OFF`)
  2. **자막 번역 (Translation)**: 드롭다운 (`번역 안 함` [기본] / `단방향 번역` / `양방향 번역`)
     - 단방향 선택 시: 타겟 언어 선택 (기본: 한국어 `ko`, 검색 가능한 60+개 언어 드롭다운)
     - 양방향 선택 시: 언어 A / 언어 B 선택 (예: `en` ↔ `ko`)
  3. **음성 언어 힌트 (Language Hints)**: 다중 선택 태그 입력 (기본값: 비어 있음 = 자동 감지)
- **고급 API 설정 (접이식 아코디언, 기본 접힘)**:
  1. **모델 선택**: 기본 `stt-async-v6` (`GET /v1/models`에서 동적 로드된 Async 모델 목록)
  2. **언어 감지 (`enable_language_identification`)**: 토글 (기본 `ON`)
  3. **엄격 언어 힌트 (`language_hints_strict`)**: 토글 (기본 `OFF`)
  4. **컨텍스트 & 용어집 (`context`)**:
     - 일반 정보 (`general`): Key-Value 행 추가/삭제 UI (도메인, 주제 등)
     - 배경 텍스트 (`text`): 멀티라인 텍스트 영역
     - 전문 용어 / 고유명사 (`terms`): 칩(Tag) 입력 또는 쉼표/줄바꿈 입력
     - 번역 용어집 (`translation_terms`): `원어 → 번역어` 행 추가/삭제 UI
     - 실시간 예상 컨텍스트 토큰 카운터 (8,000 토큰 한도 경고)
  5. **기타**:
     - `client_reference_id` 입력 필드
     - 작업 완료 후 Soniox 서버 파일/작업 자동 삭제 (`Auto-Cleanup`, 기본 `ON`)

### 5.4 자막 포맷팅 세부 튜닝 패널 (실시간 반영 — API 재호출 없음)
모든 항목 변경 시 50ms 이내에 자막 목록과 비디오 프리뷰가 즉시 업데이트된다.

| 옵션명 | 타입 / 범위 | 기본값 | 설명 |
|---|---|---|---|
| **표시 줄 수 (`maxLines`)** | 숫자 (1 ~ 4) | `2` | 한 자막 큐당 최대 표시 줄 수 |
| **줄당 길이 제한 방식** | 선택 | `시각 폭 단위 (CJK=2, 영문=1)` | `시각 폭 단위` vs `단순 글자 수` |
| **줄당 최대 길이 (`maxWidthPerLine`)** | 슬라이더/숫자 (10 ~ 80) | `42` (한글 약 21자 / 영문 42자) | 단순 글자 수 모드 선택 시 한글 20자 / 영문 42자 프리셋 제공 |
| **자막 프리셋 (원클릭)** | 버튼 그룹 | `표준 (YouTube/OTT)` | `표준(2줄/42u)`, `쇼츠·릴스(1줄/24u)`, `강의·기록(3줄/56u)` |
| **균형 줄바꿈 (`balancedWrap`)** | 토글 | `ON` | 줄 길이를 균형 있게 자동 배분 (고아 단어 방지) |
| **문장 끝 구두점 유지** | 토글 | `ON` | 끄면 자막 끝 마침표(`.`) 자동 제거 (한국어 유튜브 스타일 지원) |
| **최대 표시 시간 (`maxDurationMs`)** | 슬라이더 (2s ~ 10s) | `6.0s` | 한 자막이 화면에 머무는 최대 시간 |
| **최소 표시 시간 (`minDurationMs`)** | 슬라이더 (0.3s ~ 2.0s) | `0.8s` | 너무 짧은 자막의 최소 노출 보장 |
| **호흡 분할 간격 (`maxPauseGapMs`)** | 슬라이더 (200ms ~ 2000ms) | `700ms` | 이 시간 이상 침묵 시 새 자막으로 분할 |
| **최소 큐 간격 (`minGapMs`)** | 숫자 (0 ~ 200ms) | `40ms` | 연속 자막 사이 최소 여백 |
| **잔상 연장 (`leadOutMs`)** | 숫자 (0 ~ 500ms) | `120ms` | 발화 끝난 뒤 가독성용 연장 시간 |
| **전체 싱크 오프셋 (`globalOffsetMs`)** | 숫자 (-5000 ~ +5000ms) | `0ms` | 전체 타임스탬프 일괄 이동 |
| **화자 표시 옵션** *(화자 분리 결과 존재 시)* | 그룹 | 화자 변경 시 줄/큐 분리 `ON`, 라벨 표시 `ON` | - 라벨 포맷: `[화자 1]`, `화자 1:`, `- ` (대화 대시), 표시 안 함<br>- **화자 이름 일괄 치환 UI**: `1` → `"진행자"`, `2` → `"게스트"` |
| **번역 출력 모드** *(번역 결과 존재 시)* | 선택 | `번역문만` | `번역문만` / `원문만` / `이중언어 (원문 위 + 번역 아래)` / `이중언어 (번역 위 + 원문 아래)` |

### 5.5 실시간 영상 프리뷰 & 인라인 자막 편집기
- **좌측/상단: HTML5 비디오 플레이어**
  - 업로드한 로컬 영상을 즉시 재생.
  - 현재 생성된 자막을 영상 하단에 **실시간 오버레이(또는 동적 WebVTT `<track>`)**로 렌더링하여 싱크와 줄바꿈 모양을 눈으로 바로 검증.
  - 재생 속도 조절(`0.5x`, `1.0x`, `1.5x`, `2.0x`), 5초 앞/뒤 이동, 단축키(`Space`: 재생/일시정지).
- **우측/하단: 인터랙티브 자막 타임라인 리스트**
  - 각 큐 카드 표시 내용: 번호, 시작~종료 시간(`HH:MM:SS,mmm`), 지속 시간, CPS(초당 글자 수 — 20 CPS 초과 시 노란색 가독성 경고 배지), 화자 배지, 자막 텍스트(줄바꿈 시각화).
  - **싱크 연동**: 영상 재생 중 현재 발화 중인 자막 카드를 자동 하이라이트 및 자동 스크롤(토글 가능). 자막 카드 클릭 시 해당 `start_ms`로 영상 즉시 이동.
  - **인라인 수동 편집**:
    - 텍스트 직접 수정, 타임스탬프 미세 수정(`±100ms` 버튼 또는 직접 입력)
    - 인접 큐 병합(Merge) / 현재 커서 위치에서 큐 분할(Split)
    - "자동 생성 결과로 되돌리기(Reset edits)" 버튼

### 5.6 파일 내보내기 (Export) & 작업 히스토리
- **SRT 다운로드 (핵심)**:
  - 표준 SubRip(`.srt`) 포맷, **UTF-8 (BOM 옵션 토글, 기본 UTF-8 without BOM / Windows 호환용 UTF-8 BOM 선택 가능)**, `CRLF` 또는 `LF` 줄바꿈.
  - 파일명 자동 지정: `<원본파일명>.srt`, 번역 시 `<원본파일명>.<언어코드>.srt`, 이중언어 시 `<원본파일명>.bilingual.srt`.
  - 클립보드 복사 버튼 제공.
- **추가 내보내기 (보너스)**:
  - `.vtt` (WebVTT) 다운로드
  - `.txt` (타임스탬프 없는 순수 대본 / 화자별 대화록)
  - `.json` (Soniox Raw Token 백업 — 추후 다시 불러와 API 재호출 없이 자막 재편집 가능)
- **로컬 히스토리 (IndexedDB)**:
  - 최근 작업 내역(파일명, 생성일, 모델, 언어, 원문/번역 토큰 JSON)을 저장하여 새로고침 후에도 작업 복원 가능. (주의: 영상 바이너리 자체는 용량이 크므로 저장하지 않고, 복원 시 필요하면 영상만 다시 연결할 수 있게 안내)

---

## 6. UI/UX 화면 구성 (Wireframe & User Flow)

### 6.1 전체 레이아웃 (Desktop 2-Column Workspace / Mobile Responsive)
1. **상단 헤더 (Top Bar)**:
   - 앱 로고/타이틀 (`Soniox Subtitle Studio`)
   - API 연결 상태 인디케이터 (녹색: 연결됨 / 빨간색: 키 미설정) + **[API 키 설정]** 버튼
   - **[히스토리]** 드로어 버튼 / **[JSON 불러오기]** 버튼 / 다크·라이트 모드 토글
2. **작업 전 화면 (Upload & Config Stage)**:
   - 중앙 대형 드래그 앤 드롭 존 (영상/오디오 파일 선택 + 공개 URL 탭)
   - 하단 2단 카드:
     - 왼쪽: **기본 Soniox 설정** (화자 분리, 번역, 언어 힌트, 오디오 추출 옵션)
     - 오른쪽: **고급 API 설정 아코디언** (모델, Context, 용어집, Auto-Cleanup 등)
   - 하단 CTA 버튼: **[자막 생성 시작]**
3. **처리 중 화면 (Progress Pipeline)**:
   - 명확한 단계별 프로그레스 스테퍼 표시:
     1. `오디오 추출 중 (FFmpeg)` → 2. `Soniox 업로드 중 (%)` → 3. `AI 음성 인식 및 번역 처리 중 (Queued → Processing)` → 4. `자막 정돈 및 싱크 최적화 완료`
   - 경과 시간 표시 및 **[취소]** 버튼.
4. **결과 및 편집 화면 (Studio Workspace)**:
   - **좌측 패널 (45%)**:
     - 영상 플레이어 + 실시간 자막 오버레이
     - 하단 탭: **[자막 스타일/포맷 설정]** | **[화자 이름 관리]** | **[내보내기]**
   - **우측 패널 (55%)**:
     - 검색/필터 바 (화자별 필터, 텍스트 검색, CPS 경고 필터)
     - 스크롤 가능한 자막 큐 에디터 리스트 (가상 스크롤 `react-virtual` 적용하여 3시간짜리 영상의 수천 개 큐도 버벅임 없이 렌더링)

---

## 7. 에러 핸들링 및 엣지 케이스 (Edge Cases)

| 상황 | 감지 방법 | 처리 및 사용자 안내 |
|---|---|---|
| API Key 미입력 / 잘못된 키 | HTTP `401` (`unauthenticated`) | API 키 설정 모달 자동 오픈 및 명확한 오류 메시지 안내 |
| Soniox 할당량/용량 초과 | HTTP `429` (`limit_exceeded`) | 콘솔 할당량 또는 파일 보관 한도 초과 안내 + "Soniox 계정의 미사용 파일 정리" 도우미 버튼 제공 (`GET /v1/files` → 선택 삭제) |
| 영상 길이 300분 초과 | 클라이언트 메타데이터 검사 | 업로드 전 사전 경고 (Soniox Async API 고정 상한 300분 안내) |
| 음성이 없는 무음 영상 | `tokens.length === 0` | "감지된 음성이 없습니다" 안내 (빈 SRT 다운로드 방지) |
| 네트워크 끊김 (폴링 중) | `fetch` 네트워크 예외 | 최대 3회 자동 재시도(Backoff) 후, `transcription_id`를 로컬에 저장하여 "이어받기(Resume)" 버튼 제공 |
| FFmpeg.wasm 로딩/추출 실패 | WASM 예외 | 자동으로 "원본 파일 직접 업로드로 전환할까요?" 폴백 다이얼로그 제시 |
| CORS 차단 발생 시 | `TypeError: Failed to fetch` (Preflight 실패) | 브라우저 CORS 차단 가능성 안내 및 설정의 `Custom API Base URL` 가이드 링크 표시 |

---

## 8. 추천 프로젝트 디렉토리 구조

```text
soniox-subtitle-studio/
├── .github/workflows/deploy.yml   # GitHub Pages 자동 빌드 & 배포
├── public/
├── src/
│   ├── api/
│   │   └── sonioxClient.ts        # REST API v1 래퍼 (upload, create, poll, transcript, delete, models)
│   ├── lib/
│   │   ├── audioExtractor.ts      # FFmpeg.wasm 단일 스레드 오디오 추출기
│   │   ├── subtitleEngine.ts      # 핵심 5단계 자막 세그멘테이션/균형줄바꿈/싱크 엔진 (순수 함수)
│   │   ├── subtitleEngine.test.ts # Vitest 단위 테스트 (한국어/영문/화자분리/번역/엣지케이스)
│   │   ├── srtFormatter.ts        # SRT, VTT, TXT 직렬화 및 파싱
│   │   └── db.ts                  # IndexedDB 히스토리 및 토큰 캐시 관리
│   ├── store/
│   │   └── useAppStore.ts         # Zustand 상태 (API 설정, 포맷 옵션, 편집된 큐)
│   ├── components/
│   │   ├── ApiKeyModal.tsx
│   │   ├── FileDropzone.tsx
│   │   ├── SonioxConfigPanel.tsx  # 기본 + 고급(Context, Translation, Hints) API 옵션
│   │   ├── SubtitleStylePanel.tsx # 줄 수, 글자 폭, 타이밍, 화자 이름, 번역 모드
│   │   ├── VideoPreviewPlayer.tsx # 실시간 자막 오버레이 비디오 플레이어
│   │   ├── SubtitleEditorList.tsx # 가상화(Virtual) 인라인 자막 편집기
│   │   └── ExportPanel.tsx        # SRT/VTT/TXT/JSON 내보내기
│   ├── types/
│   │   └── soniox.ts              # Soniox API & 내부 SubtitleCue 타입 정의
│   └── App.tsx
├── vite.config.ts                 # base: './' 설정
└── package.json
```

---

## 9. 개발 마일스톤 및 수락 기준 (Acceptance Criteria)

### Phase 1: 코어 엔진 및 API 연동 (MVP)
- [ ] API Key 저장 및 `GET /v1/models` 연결 테스트 동작
- [ ] 로컬 오디오/영상 파일 → `POST /v1/files` → `POST /v1/transcriptions` (`stt-async-v6`) → 폴링 → `transcript` 조회 → 자동 삭제(Auto-Cleanup) 전체 플로우 동작
- [ ] `subtitleEngine.ts` 핵심 알고리즘 구현 및 Vitest 단위 테스트 통과:
  - Sub-word 토큰 병합 시 타임스탬프 정확도 검증
  - 번역 토큰(`start_ms` 없음)이 원문 토큰 타임스탬프를 정확히 상속하는지 검증
  - 한국어/영어 혼합 문장에서 시각적 폭 기반 균형 줄바꿈 동작 검증
  - 모든 생성 큐의 비겹침(`cue[i].end_ms <= cue[i+1].start_ms`) 불변식 검증
- [ ] 표준 `.srt` 파일 다운로드 정상 동작 (VLC / PotPlayer / YouTube Studio에서 깨짐 없이 로드)

### Phase 2: 풀 기능 및 스튜디오 UX
- [ ] FFmpeg.wasm 단일 스레드 오디오 추출 동작 (COOP/COEP 헤더 없는 GitHub Pages 환경에서 검증)
- [ ] Soniox 전체 고급 파라미터 UI 구현 (`language_hints`, `language_hints_strict`, `enable_language_identification`, `translation` one_way/two_way, `context` 4종 필드)
- [ ] 자막 스타일 설정 변경 시 API 재호출 없이 실시간(<50ms) 리포맷팅
- [ ] HTML5 비디오 플레이어 실시간 자막 싱크 프리뷰 + 클릭 이동 + 인라인 편집
- [ ] 화자 이름 일괄 치환 및 원문/번역/이중언어 SRT 전환 출력

### Phase 3: 안정화 및 GitHub Pages 배포
- [ ] IndexedDB 히스토리 저장/복원 및 Raw JSON 내보내기/불러오기
- [ ] GitHub Actions 워크플로우로 GitHub Pages 정적 배포 완료 및 실제 URL에서 E2E 테스트 통과

---

### 💡 개발 착수 전 참고 팁
이 PRD를 AI 개발 도구에 넘길 때, **"1단계로 먼저 `api.soniox.com`의 브라우저 직접 호출(CORS) 여부와 `subtitleEngine.ts`의 단위 테스트를 최우선으로 검증한 뒤 UI를 구현해 줘"**라고 지시하시면 시행착오 없이 매우 매끄럽게 완성하실 수 있습니다. 추가로 수정하고 싶은 기능이나 선호하시는 기술 스택(예: React 대신 Svelte/Vue 등)이 있다면 말씀해 주세요!