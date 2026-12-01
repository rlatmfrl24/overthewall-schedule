# OTW Schedule 아키텍처

현재 작업과 운영 중단 조건은 [단일 작업 목록](current-work.md)에서 확인한다. 이 문서는 변경할 기능의 구조를 대조할 때만 참조한다.

## 2026-10-20 후보01~03 반영 구조

PR #176 merge `b0818c0da5858b888aede8e3cbbf52ca488378f5` 기준이다. 확인된 결함을 기존 소유 모듈에서 수정했으며 별도 이관 repository나 범용 phase 엔진은 추가하지 않았다. [최종 검토·배포·실제 운영 결과](architecture-review.md)가 검증 수준과 한계를 소유한다.

[Graphify 구조도와 관계 탐색](diagrams/pr176/README.md)은 같은 코드 기준의 정적 스냅샷이다. 당시 운영 증거와 분석 경고를 함께 제공한다.

```mermaid
flowchart LR
  admin["관리자 카탈로그"] --> query["useOtwPlayAdminCatalogPages<br/>페이지·선택·최신 행·오류 재시도"]
  query --> http["인증된 관리자 HTTP"]
  http --> read["D1AdminCatalogRepository<br/>LIMIT 묶음·정확 제목/별칭"]
  admin --> save["동일 의도의 요청 키<br/>진짜 충돌은 입력 보존·재검토"]
  save --> http
  http --> service["AdminCatalogService"]
  service --> batch["원자 D1 batch<br/>업무·revision·이벤트·성공 snapshot"]
  batch --> receipt[("music_admin_command_results<br/>site/admin/request key + intent hash")]
  receipt --> replay["같은 의도의 재전송<br/>저장 당시 HTTP 결과"]
```

```mermaid
flowchart LR
  entry["정상 관리자 지금 수집"] --> client["ScheduledRunClient<br/>manual run 생성"]
  client --> control["control Queue"]
  cron["Cron → Workflow"] --> control
  control --> coordinator["Coordinator<br/>새 item/outbox 계획 · 기존 run은 outbox 재개"]
  coordinator --> work["background Queue<br/>claimItem 단계·lease 검사"]
  work --> scan["scan<br/>현재 설정·소유권 + 관측 batch"]
  scan --> plan["addItems<br/>새 계획·시도 marker·과거 대상/outbox 종료<br/>같은 D1 batch"]
  plan --> match["match<br/>현재 설정·소유권 + 후보 batch"]
  match --> finish["finalize<br/>현재 시도의 집계·이력"]
  finish --> visible["D1 succeeded + 운영 이력 화면"]
```

`D1ScheduledJobRepository`는 run/item/outbox와 `summary_json.autoUpdatePhases`의 소유자다. 중지·lease·단계 검사와 업무 쓰기는 같은 D1 batch에서 보장한다. 완료 재전달은 계획을 다시 만들지 않으며 실제 retry만 현재 결과와 하위 계획을 재계산한다. 공개 일정 승인은 별도 관리자 흐름이다. Play 자동화 중지와 AI 설정은 이 일정 검증으로 바뀌지 않는다.

## 2026-10-16 공개·저장 책임 분리

PR161 반영 후 공개 시점·멤버 숨김·수집 차단·아카이브 선택·캐시 revision은 Worker의 content-access가 소유한다. 일반 파일 참조·원본 보호·보존 기간·업로드 복구는 assets, 과거 자료 DTO는 contracts/content-history.ts가 소유한다. 일정·공지·D-day·Play·AI·X의 일반 저장과 감사·lease·재시도·원자성은 각 기능에 남는다. 이관 repository·relay/RPC·이관 메시지/Cron 복구·전용 writer는 제거됐으며 일반 기능의 의존성으로 복원하지 않는다. [현행 공개 정책](operations/site-publication.md)과 [배포 근거](reports/sul-36/2026-10-16-content-transition-retirement.md)를 따른다.

## 문서 상태

- 상태: 현재 구현의 기준 문서
- 기준일: 2026-10-20 (후보01~03 반영; 아래 기본 계층 설명은 기존 계약 유지)
- 대상: React 웹 앱, Cloudflare Worker, D1, R2, Queue, 외부 콘텐츠 API

이 문서는 OTW Schedule의 현재 코드 소유권과 의존성 규칙을 정의한다.
리팩터링의 실행 배경과 당시 체크포인트는
`archive/architecture-refactoring-plan.md`에 보존하며, 구현 결과와 검증
근거는 `architecture-refactoring-verification.md`에서 확인한다.

## 채널 업로드 수집 (2026-09-09)

OTW Play 승인 clip 채널은 시간당 uploads playlist polling을 사용한다. WebSub 구독·callback 수집·갱신·해제 재시도와 중복 일일 recent 대조는 종료한다. 기존 Workflow → Queue → ChannelMonitorService → D1 경로에서 승인·중지·lease·generation·watermark와 후보 검수를 유지한다. 과거 WebSub 테이블과 실행 이력은 보존하며 새 작업은 생성하지 않는다. 상세 계약과 검증은 [채널 업로드 조회 운영 문서](operations/channel-upload-polling.md)에 있다.

## 1. 설계 목표

현재 구조는 다음 세 가지 목표를 우선한다.

1. 기능 변경 시 확인할 코드와 테스트를 한 capability에서 찾을 수 있어야 한다.
2. UI, HTTP, 도메인 규칙, D1·외부 API 구현의 의존성 방향이 역전되지 않아야 한다.
3. API 계약, 데이터 원자성, 외부 입력 제한을 자동화된 검증으로 보호해야 한다.

## 2. 전체 시스템 한눈에 보기

아래 화살표는 사용자의 요청이나 데이터가 이동하는 방향이다. 코드 import
방향은 다음 절의 계층 다이어그램에서 별도로 설명한다.

```mermaid
flowchart LR
  user["사용자 / 관리자"]
  auth["Clerk<br/>로그인·JWT"]
  cron["Cloudflare Cron"]
  mulLive["Mul.Live<br/>새 탭 · Plus 확장 필요"]
  external["CHZZK · YouTube · X · Naver Cafe"]
  d1[("Cloudflare D1<br/>업무 데이터·캐시")]
  r2[("Cloudflare R2<br/>공지·프로필 파일")]
  queue[("Cloudflare Queue + DLQ<br/>OTW Play bounded ingestion")]
  staticAssets[("Cloudflare Static Assets routing<br/>SPA·정적 파일")]

  subgraph web["React 웹 앱"]
    router["TanStack Router<br/>src/routes"]
    app["App shell · Admin gate<br/>src/app"]
    feature["Capability UI · Query · Use case<br/>src/features"]
    featureApi["Capability API adapter<br/>src/features/*/api"]
    query["TanStack Query cache"]
    client["공통 API client<br/>src/shared/api"]
  end

  contracts["공유 API 계약<br/>contracts"]

  subgraph worker["Cloudflare Worker"]
    fetchEntry["fetch entry<br/>worker/index.ts"]
    scheduledEntry["scheduled entry · orchestration<br/>worker/index.ts → scheduled-workflow-cron.ts → Workflow"]
    registry["Route registry · Composition root<br/>worker/app"]
    platform["Auth · HTTP · D1 helper<br/>worker/platform"]
    workerFeature["Capability 계층<br/>worker/features"]
  end

  user -->|"화면 상호작용"| router
  user -->|"SPA·정적 파일 요청"| staticAssets
  staticAssets -->|"bundle 전달"| router
  router --> app
  app --> feature
  feature <--> query
  feature --> featureApi
  featureApi --> client
  feature -->|"R2 asset URL 요청"| fetchEntry
  user -. "로그인" .-> auth
  auth -. "Bearer token" .-> client
  client --> fetchEntry
  contracts -. "route · DTO" .-> featureApi
  contracts -. "route pattern" .-> registry
  contracts -. "DTO" .-> workerFeature
  cron --> scheduledEntry
  fetchEntry --> registry
  scheduledEntry -->|"직접 orchestration"| workerFeature
  scheduledEntry --> platform
  registry --> platform
  registry --> workerFeature
  platform -. "JWKS 검증" .-> auth
  workerFeature --> d1
  workerFeature --> r2
  workerFeature --> queue
  queue --> workerFeature
  workerFeature --> external
  feature --> mulLive
```

쉽게 비유하면 다음과 같다.

| 구성 | 쉬운 비유 | 실제 역할 |
| --- | --- | --- |
| `src/routes`, `src/app` | 안내 데스크와 건물 입구 | URL을 화면에 연결하고 공통 layout·관리자 gate를 적용한다. |
| `src/features` | 업무별 담당 부서 | 일정, 미디어, 게시물처럼 사용자 기능을 화면과 query 단위로 소유한다. |
| `contracts` | 프런트와 서버가 함께 쓰는 신청서 | 요청 URL과 payload·response 형식을 양쪽에서 동일하게 사용한다. |
| `worker/app` | 교환대와 배전반 | 요청을 정확한 feature로 보내고 실제 adapter를 조립한다. |
| `application` / `domain` | 업무 절차와 업무 규칙 | 무엇을 해야 하는지 결정하며 HTTP나 D1 세부 구현을 모른다. |
| `ports` / `infrastructure` | 콘센트 규격과 실제 플러그 | application이 요구하는 규격을 D1·외부 API adapter가 구현한다. |
| D1 | 업무 장부 | 일정·설정·수집 결과와 일부 외부 API cache처럼 구조화된 데이터를 보관한다. |
| R2 (`ASSET_BUCKET`) | 서비스용 파일 창고 | 공지·프로필 등 애플리케이션이 관리하는 이미지와 파일을 보관한다. |
| Cloudflare Queue + DLQ | 재시도 가능한 작업함 | OTW Play playlist ingestion을 최대 50개 영상 단위로 처리하고 실패 message를 격리한다. |
| Cloudflare Static Assets routing | 배포된 전시물 보관함 | 빌드된 SPA와 정적 파일을 Worker보다 먼저 전달하며 Worker에는 `ASSETS` binding이 있다. |

즉, 화면이 D1을 직접 만지는 구조가 아니다. 화면은 정해진 API 계약으로
요청하고, Worker의 해당 capability가 규칙을 적용한 뒤 저장소나 외부 API를
사용한다.

현재 `wrangler.jsonc`는 `/api/*`, `/r2-assets/*`만 Worker를 먼저 실행하고,
나머지 SPA·정적 파일 요청은 Cloudflare Static Assets routing이 먼저
처리한다. `worker/app/fetch.ts`는 `ASSETS` binding으로 직접 경로의 SPA fallback과
route별 SEO 응답을 제공한다.

일반적인 요청은 다음 순서로 처리된다.

1. 사용자가 route에 연결된 화면을 연다.
2. 화면의 feature query 또는 use case가 공유 API 계약으로 요청한다.
3. Worker route registry가 method와 path를 확인해 담당 feature로 보낸다.
4. HTTP adapter가 입력과 인증을 확인한다.
5. application/domain이 실제 업무 규칙을 결정한다.
6. infrastructure adapter가 D1·R2 또는 외부 API를 사용한다.
7. 응답이 TanStack Query cache에 반영되고 화면이 다시 그려진다.

## 3. 최상위 구조

```text
contracts/                    # frontend와 Worker가 공유하는 wire DTO
db/schema/index.ts            # Drizzle schema의 단일 기준

src/
  app/                        # provider, shell, admin composition
  routes/                     # 얇은 TanStack Router adapter
  features/<capability>/
    api/                      # HTTP client adapter
    model/                    # framework 비의존 모델과 변환
    queries/                  # TanStack Query server-state adapter
    use-cases/                # 필요한 경우의 frontend orchestration
    ui/                       # 화면과 capability UI
    index.ts                  # 외부 공개 표면
  shared/
    api/                      # apiFetch와 공통 header
    query/                    # QueryClient와 공통 query key
    ui/                       # shadcn/ui 및 공통 shell primitive
    lib/                      # 범용 유틸리티

worker/
  index.ts                    # Cloudflare runtime 진입점
  app/                        # exact route registry, cron, error boundary
  platform/                   # auth, D1, HTTP helper, cache, Env
  features/<capability>/
    domain/                   # 순수 규칙과 값
    application/              # use case
    application/ports/        # 필요한 port
    infrastructure/           # D1, Drizzle, 외부 API adapter
    http/                     # Request/Response adapter
    index.ts                  # composition용 공개 표면
```

책임이 없는 하위 계층은 만들지 않는다. 빈 폴더 구조보다 실제 소유권과
의존성 방향을 우선한다.

## 4. 의존성 방향

### 프런트엔드

```mermaid
flowchart LR
  route["src/routes · src/app"]
  public["feature 공개 표면<br/>index.ts"]
  ui["ui"]
  queries["queries"]
  usecase["use-cases"]
  model["model"]
  api["feature api"]
  queryCache["TanStack Query cache"]
  shared["src/shared/api"]
  contracts["contracts"]

  route --> public
  public --> ui
  public --> queries
  public --> usecase
  public --> api
  public --> model
  ui --> queries
  ui --> usecase
  ui --> api
  ui --> model
  queries --> model
  usecase --> model
  api --> model
  queries <--> queryCache
  queries --> api
  usecase --> api
  api --> shared
  api --> contracts
```

- route는 URL parsing과 capability 화면 조합만 담당한다.
- 다른 capability를 참조할 때는 해당 capability의 `index.ts`만 사용한다.
- `model`은 React, TanStack Query, HTTP, Drizzle에 의존하지 않는다.
- frontend는 `db`와 `worker`를 import하지 않는다.
- 서버 상태의 기본 진입점은 TanStack Query cache다. dialog open, form
  draft 같은 UI 상태와 명시적인 편집용 working copy만 local state로 둔다.
  현재 `AutoUpdateSettingsManager`는 복합 pending 검토를 위해 settings와
  pending 목록을 local state로 복제하는 예외를 가진다.

### Worker

```mermaid
flowchart LR
  app["worker/app<br/>composition root"]
  http["http<br/>Request·Response adapter"]
  application["application<br/>use case"]
  domain["domain<br/>순수 규칙"]
  ports["application/ports<br/>필요한 기능의 규격"]
  infrastructure["infrastructure<br/>D1·외부 API adapter"]
  platform["worker/platform<br/>auth·HTTP·Env"]
  d1[("D1 / R2")]
  external["외부 API"]

  app -->|"handler factory"| http
  app -->|"concrete adapter 주입"| infrastructure
  http --> application
  http --> platform
  application --> domain
  application --> ports
  infrastructure -. "port 구현" .-> ports
  infrastructure --> d1
  infrastructure --> external
```

- `domain`, `application`, port는 `Request`, `Response`, `Env`, D1,
  Drizzle을 참조하지 않는다.
- raw D1 SQL과 업무·콘텐츠 외부 API client는 `infrastructure`에만 둔다.
  인증용 Clerk JWKS fetch는 `worker/platform/auth.ts`가 소유한다.
- `worker/platform`은 인증, 공통 HTTP·JSON helper, actor 추출과 audit
  insert helper를 제공한다. 각 HTTP adapter는 자신의 입력 parsing과 검증을
  소유하며, schedules처럼 local parser를 사용하는 adapter도 있다.
- API 최상위 예외 경계와 production 오류 응답은 `worker/app/fetch.ts`가
  담당한다.
- HTTP adapter는 infrastructure나 DB adapter를 직접 만들지 않는다.
  `worker/app`이 feature public `index.ts`에서 handler factory와 concrete
  adapter를 가져와 조합한다.
- Worker capability 간 참조는 상대 capability의 public `index.ts`로
  제한한다. application 간 협업은 port로 표현하고 concrete public service는
  `worker/app`에서 주입한다.
- `worker/index.ts`는 app composition을 Cloudflare `fetch`와 `scheduled`
  handler에 연결하는 역할만 담당한다.

이 규칙은 `pnpm architecture:check`가 AST import 검사, legacy 경로 검사,
raw SQL 위치 검사, production import cycle 검사로 강제한다. 정적
import/export뿐 아니라 문자열 또는 값 치환이 없는 템플릿 리터럴 dynamic
`import()`도 같은 검사를 받으며, 계산형 dynamic import는 정적 분석이
불가능하므로 거부한다.

## 5. Capability 소유권

| Capability | 주요 소유 범위 |
| --- | --- |
| `members` | 멤버 목록, profile, 배경 이미지 모델 |
| `schedules` | 일정 쓰기, conflict, 자동 수집, pending 검토 |
| `schedule-board` | daily, weekly, snapshot read model |
| `ddays` | D-Day 조회와 관리 |
| `notices` | 공지, banner, 노출, thumbnail |
| `chzzk` | live status, VOD, clip, CHZZK cache |
| `youtube` | 멤버 영상, kirinuki, demand-SWR cache, 수동 전체 새로고침 |
| `media-library` | CHZZK·YouTube를 조합한 프런트 표시 |
| `x-posts` | X gateway, cache, collection, link preview |
| `naver-cafe` | source 설정, post 수집과 표시 |
| `member-posts` | X·Naver Cafe feed 조합과 monitor |
| `multiview` | member source 선택, 반복 `c=` URL, 확장 필요 공지·Mul.Live 새 탭 링크 |
| `configuration` | settings 계약, 정규화, 저장 |
| `audit` | admin audit 조회 |
| `operations` | health, retention, 운영 command 조합 |
| `assets` | Worker R2 key 정책과 asset delivery |

공통 admin 인증과 layout은 `src/app/admin`이 담당하고, 실제 관리 화면은
각 capability의 `ui/admin`이 소유한다.

모든 capability가 프런트와 Worker 양쪽에 같은 모양으로 존재하는 것은
아니다. `media-library`와 `multiview`는 기존 API를 조합하는 프런트
capability이고, `assets`는 R2 전달을 담당하는 Worker capability다. 필요한
책임만 만들고 빈 계층은 만들지 않는 원칙 때문이다.

주요 capability의 조합 관계는 다음과 같다. 실선 화살표는 앞 capability가
공개 표면이나 자신이 소유한 데이터를 제공하고 뒤 capability가 소비한다는
뜻이다. 양방향 협업은 목적이 다른 화살표 두 개로 표시한다. 어느 경우에도
상대 capability의 내부 파일을 직접 참조해도 된다는 뜻은 아니다.

```mermaid
flowchart TB
  subgraph core["일정·홈"]
    members["members"]
    schedules["schedules"]
    ddays["ddays"]
    notices["notices"]
    scheduleBoard["schedule-board<br/>일정 read model · 공통 멤버 query"]
  end

  subgraph media["미디어"]
    chzzk["chzzk"]
    youtube["youtube"]
    mediaLibrary["media-library<br/>프런트 조합"]
    multiview["multiview<br/>프런트 조합"]
  end

  subgraph community["커뮤니티 피드"]
    xposts["x-posts"]
    naverCafe["naver-cafe"]
    memberPosts["member-posts<br/>통합 feed"]
  end

  subgraph adminOps["설정·운영"]
    configuration["configuration"]
    audit["audit"]
    operations["operations"]
    assets["assets"]
  end

  members --> scheduleBoard
  schedules --> scheduleBoard
  ddays --> scheduleBoard
  notices --> scheduleBoard
  chzzk --> mediaLibrary
  youtube --> mediaLibrary
  scheduleBoard --> mediaLibrary
  scheduleBoard --> multiview
  scheduleBoard --> memberPosts
  chzzk --> multiview
  xposts --> memberPosts
  naverCafe --> memberPosts
  configuration -->|"auto-update settings"| schedules
  schedules -->|"pending review API"| configuration
  configuration -->|"visibility settings"| memberPosts
  schedules -->|"운영 상태"| operations
  naverCafe -->|"collector · 상태"| operations
  assets -->|"R2 delivery"| notices
  schedules -->|"update logs"| audit
  operations -->|"admin audit"| audit
```

현재 `media-library`, `member-posts`, `multiview`는 `schedule-board`의 공개
`useScheduleData` query로 활성 멤버와 D-Day를 읽는다. 이 query는
`GET /api/schedule-board`를 호출하는 것이 아니라 `GET /api/members`와
`GET /api/ddays`를 각각 요청한다.

## 6. 주요 기능별 흐름

### 6.1 일정 조회·수정·자동 수집

`POST /api/schedules/save`는 확인한 삭제 대상의 ID·상태·시각·제목을 현재 행과 같은 D1 배치에서 대조한다. 대상이 달라졌거나 공개 화면에서 확인할 수 없는 일정이 있으면 `409`를 반환하고 배치를 롤백한다. `confirmedConflicts`가 없는 요청은 빈 확인 목록으로 처리한다. 동일한 사용자 범위에서 같은 `Idempotency-Key`와 내용이 다시 오면 배치에 기록한 최초 결과를 반환한다. 익명 편집도 요청 키를 사용한다.

```mermaid
flowchart TB
  subgraph read["일정 조회"]
    pages["Daily · Weekly · Snapshot"]
    boardQuery["useScheduleBoard<br/>TanStack Query"]
    boardApi["GET /api/schedule-board"]
    boardUseCase["schedule-board<br/>HTTP → application → D1 reader"]
    aggregate["members + schedules + D-Days + notices<br/>+ updatedAt"]

    pages --> boardQuery
    boardQuery --> boardApi
    boardApi --> boardUseCase
  end

  subgraph write["직접 일정 수정"]
    dialog["ScheduleDialog"]
    mutationCaller["Daily · Weekly mutation handler"]
    saveUseCase["saveScheduleWithConflicts"]
    saveApi["POST /api/schedules/save"]
    scheduleService["ScheduleService<br/>validation · write policy"]
    atomicBatch["D1 atomic batch<br/>확인 목록 대조 + 일정 변경 + 이력 + 요청 결과"]

    dialog --> mutationCaller
    mutationCaller --> saveUseCase
    saveUseCase --> saveApi
    saveApi --> scheduleService
    scheduleService --> atomicBatch
  end

  subgraph auto["VOD 기반 자동 수집"]
    trigger["Cloudflare Cron<br/>또는 관리자 Run now"]
    vodScan["CHZZK VOD scan"]
    pending["pending_schedules<br/>승인 대기"]
    review["관리자 검토<br/>approve · reject"]
    pendingBatch["ID별 D1 transaction<br/>claim + schedule + log + pending 정리"]

    trigger --> vodScan
    vodScan --> pending
    pending --> review
    review --> pendingBatch
  end

  subgraph live["라이브 기반 관리자 자동 편성"]
    liveAction["관리자 UI mutation hook"]
    liveCommand["POST /api/operations/live-schedule/auto-fill"]
    liveStatus["CHZZK live status 조회"]
    liveMutation["빈 일정 생성·수정"]
    liveLog["schedule update log<br/>별도 write"]
    liveAudit["admin audit<br/>별도 best-effort"]

    liveAction --> liveCommand
    liveCommand --> liveStatus
    liveStatus --> liveMutation
    liveMutation --> liveLog
    liveLog --> liveAudit
  end

  d1[("Cloudflare D1")]
  boardUseCase --> d1
  d1 --> aggregate
  aggregate --> boardQuery
  atomicBatch --> d1
  pending --> d1
  pendingBatch --> d1
  mutationCaller -. "성공 후 query 무효화" .-> boardQuery
  review -. "승인 성공 후 query 무효화" .-> boardQuery
  liveMutation --> d1
  liveLog --> d1
  liveAudit --> d1
  liveAction -. "updated > 0이면 query 무효화" .-> boardQuery
```

읽기는 `schedule-board`가 화면에 필요한 데이터를 한 번에 묶어 전달한다.
그래서 Daily, Weekly, Snapshot 화면이 각각 멤버·공지·D-Day·일정을 따로
조립하지 않는다. 다만 Worker 내부에서는 멤버, D-Day, 공지, 일정,
최신 변경 시각을 병렬 조회해 묶으므로, 이 응답 전체가 하나의 DB transaction
snapshot이라는 뜻은 아니다.

쓰기는 `schedules`가 소유한다. 충돌 일정 삭제, 일정 생성·수정, 변경 로그
기록은 같은 D1 batch에 들어가므로 중간 단계만 반영되는 상태를 막는다.
현재 제품 정책상 직접 일정 쓰기는 익명 요청도 허용하며, 이를
`ScheduleWriteAuthorizationPolicy`로 명시한다.

VOD 자동 수집은 곧바로 일정을 바꾸지 않고 `pending_schedules`에 올린 뒤
관리자 승인 단계에서 반영한다. 수집 중 pending insert, update log, 실행
이력, 마지막 실행 시각은 하나의 전역 transaction이 아니라 단계별로
기록한다. 대신 VOD ID와 일정 후보 key의 중복 방지로 재실행을 안전하게
만든다. 여러 pending을 한 번에 승인해도 ID별 transaction을 동시성 4로
처리하므로 일부 성공 결과를 그대로 반환한다.

별도의 관리자 live auto-fill command는 CHZZK live 상태로 빈 일정을 채운다.
일정 row, schedule update log, admin audit은 각각 별도 단계다. 따라서 뒤쪽
기록이 실패해도 앞에서 성공한 일정 변경을 되돌리지는 않으며, 전체 채널을
하나의 transaction으로 묶는 command도 아니다.

### 6.2 CHZZK·YouTube 미디어

CHZZK retains its existing memory/D1 cache and public allowlist. YouTube public
videos, kirinuki, VODs and Shorts read the stored feed; no legacy cache fallback
exists. Normal reads never fetch upstream. Incomplete Shorts pages retain the
bounded, quota-admitted backfill path and their own continuation contract.
The public cache metadata uses the retained metadata age (24h), not the presence
of videos, to distinguish fresh from stale.

Admin `GET /api/youtube/feed/status?windowHours=24|168` is authenticated,
no-store and SELECT-only. Registered main, dedicated VOD and kirinuki roles are
deduplicated by channel; registry mismatches are separate from collection errors.
API usage includes scheduled, manual and demand origins. The rolling window and
Pacific quota ledger are different authorities and must not be added together.
Manual “대기 작업 실행” uses `POST /api/operations/runs` with
`youtube_feed_collection`, then watches the actual terminal run and reloads
the stored snapshot. Nested YouTube results are separate from wrapper progress.

Legacy cache routes return 404. Runtime retirement is Stage A; destructive schema
cleanup is Stage B only after production readback and a recoverable export.
See [YouTube feed retirement](operations/youtube-feed-retirement.md).

### 6.3 X·Naver Cafe 통합 게시물

```mermaid
flowchart TB
  page["/feed"]
  monitor["관리자 feed monitor"]
  config["X·Naver Cafe config queries<br/>공유 Query cache"]
  navigation["app-navigation<br/>메뉴 노출 판단"]
  gate["MemberPostsPage<br/>접근 가능 여부 판단"]
  query["useMemberPosts<br/>aggregate TanStack Query"]
  route["GET /api/member-posts"]
  xMonitorQuery["X collection status · budget · execution history"]
  cafeMonitorQuery["useNaverCafePosts"]
  xRoute["GET /api/x/posts"]
  cafeRoute["GET /api/naver-cafe/posts"]
  policy["GetMemberPosts<br/>공개·멤버·비공개 정책"]
  settings[("D1 settings<br/>members · cafe sources")]
  xReader["X stored-post reader<br/>handle 매핑·link preview"]
  cafeReader["Naver Cafe reader<br/>수집된 post 조회"]
  xApi["X API"]
  cafeSite["Naver Cafe"]
  store[("D1 cache · stored posts")]
  merge["시간순 통합<br/>source policy 포함"]
  collector["Cloudflare Cron<br/>또는 보호된 관리자 수집 command"]

  config --> navigation
  config --> gate
  navigation -. "메뉴 link" .-> page
  page --> gate
  gate --> query
  monitor --> xMonitorQuery
  monitor --> cafeMonitorQuery
  query --> route
  xMonitorQuery --> settings
  cafeMonitorQuery --> cafeRoute
  route --> policy
  xRoute -->|"source read"| xReader
  cafeRoute -->|"source read"| cafeReader
  settings --> policy
  policy -->|"aggregate read"| xReader
  policy -->|"aggregate read"| cafeReader
  store --> xReader
  store --> cafeReader
  collector --> xApi
  collector --> cafeSite
  xApi --> store
  cafeSite --> store
  xReader -->|"aggregate result"| merge
  cafeReader -->|"aggregate result"| merge
  cafeReader -->|"source result"| cafeMonitorQuery
  merge --> query
```

`member-posts`는 두 source의 내부 구현을 복사하지 않고 각각의 공개
service를 조합한다. 공개 설정이면 cache 가능한 통합 응답을 만들고,
멤버 전용·비공개 또는 관리자 화면이면 `no-store`를 사용한다. 한 source가
실패해도 다른 source와 이전 cache를 가능한 범위에서 계속 표시한다.
`app-navigation`은 같은 config query cache로 메뉴 노출을 판단하고,
`MemberPostsPage`는 실제 페이지 접근 가능 여부를 별도로 판단한다.
관리자 monitor는 통합 `/api/member-posts`가 아니라 X와 Naver Cafe의
source별 query와 endpoint를 각각 호출해 상태를 나란히 확인한다.
일반 피드 조회는 저장된 X·Naver 게시물을 읽으며 외부 source를 즉시
수집하지 않는다. 화면의 강제 새로고침도 HTTP 응답 cache만 우회할 뿐이며,
실제 수집은 Cron 또는 보호된 관리자 command가 담당한다.

### 6.4 공개 멀티뷰

```mermaid
flowchart LR
  route["/multiview<br/>공개 route"]
  board["useScheduleData<br/>GET /api/members + /api/ddays"]
  sourceQuery["useMultiviewSources<br/>90초 live 재조회"]
  liveRoute["GET /api/live-status"]
  chzzk["CHZZK live status"]
  select["live 우선 정렬<br/>최대 8채널 선택"]
  localState["MultiviewPage local urlState<br/>선택 상태의 기준"]
  browserUrl["반복 c= query<br/>브라우저 URL"]
  embedUrl["Mul.Live URL 계산"]
  externalView["Mul.Live 새 탭<br/>Plus 확장 필요"]

  route --> board
  board --> sourceQuery
  sourceQuery --> liveRoute
  liveRoute --> chzzk
  chzzk --> sourceQuery
  sourceQuery --> select
  select --> localState
  localState <--> browserUrl
  localState --> embedUrl
  embedUrl --> externalView
```

현재 멀티뷰는 별도의 Worker capability나 자체 브라우저 확장 기능을 두지 않는다.
기존 멤버 정보와 CHZZK live status를 프런트에서 조합하고, 선택한 채널을
local `urlState`에 둔다. 이 상태를 반복 `c=` parameter와 양방향
동기화하고 Mul.Live 새 탭 링크로 변환한다. 멤버 선택은 로그인 없이 사용할 수 있다.
2026-10-02 결정에 따라 치지직 시청에 최신 Mul.Live Plus 확장이 필요함을 공지하며
자체 화면 시청은 비활성화하고 iframe을 생성하지 않는다. 전용 OTW 확장 개발과 자체 화면
재개는 [개발 상태](development-status.md#2026-10-02-멀티뷰-결정)의 후속 작업이다.

### 6.5 운영 자동화

```mermaid
flowchart TB
  runtime["overthewall-schedule Worker<br/>fetch · scheduled · queue"]
  workflows["ScheduledOperationsWorkflow<br/>job type payload"]
  state[("D1 scheduled_job_runs<br/>items · outbox · usage")]
  queues["6 physical Queues<br/>control · critical · background<br/>ingestion · AI review · dead-letter"]
  executor["protocol-aware queue router<br/>scheduled · ingestion · AI review"]
  admin["관리자 Operations UI"]
  command["POST /api/operations/runs<br/>202 + run polling"]
  youtube["YouTube stored feed<br/>due channels and 24h metadata"]

  runtime --> workflows
  workflows --> state
  state --> queues
  queues --> executor
  executor --> state
  admin --> command
  command --> state
  executor --> youtube
```

범용 운영 작업은 통합 Worker의 Free-plan Cron Trigger 하나가 job type을 담은 범용
Workflow instance를 시작하고, Workflow가 D1 run/item/outbox를 계획한다. 논리 lane은
D1 admission·lease·관측 기준으로 유지하지만 물리 Queue는 control, critical,
background로 통합한다. ingestion은 독립 Queue를 유지하고 dead-letter는 공용 라우터를 사용한다.
AI 검수는 별도 Queue를 사용한다. WebSub Queue와 drain consumer는 제거되었으며
과거 DB 이력만 보존한다. [종료 구현 유지 계약](operations/retired-implementation-cleanup.md)을 따른다.
모든 Queue invocation은 같은 Worker의 queue entry point를 사용한다.
X·Naver Cafe·auto-update·retention 등 일반 관리자 command는 `202` run과 상태
조회 계약을 공유한다. `youtube-critical` lane은 OTW Play ingestion·
source-health·reconcile을 위해 유지한다.

공개 YouTube 캐시는 이 범용 scheduler의 작업 타입이 아니다. YouTube 정기
Workflow와 warmup Queue는 없으며, 수요 기반 D1 SWR과 동기 수동 새로고침만
권위 실행 경로다. 따라서 scheduler를 배포해도 2시간 YouTube 예열이 다시
활성화되지 않는다.

## 7. API 경계

`worker/app/routes.ts`는 모든 endpoint의 machine-readable manifest다.
각 route는 정확한 method, path pattern, owner, auth, cache, 성공 status를
가진다. 현재 manifest는 47개 route entry와 65개 method/path 계약을
등록한다.

- 등록되지 않은 `/api/*`: `404`
- 등록 path의 잘못된 method: `405`와 `Allow`
- numeric path parameter: 양의 safe integer만 허용
- malformed JSON 또는 strict validator가 거부한 입력: `400`. 일부 조회
  query parameter는 fallback·clamp 후 `200`으로 정규화한다.
- `cache=no-store`: handler가 `Cache-Control`을 생략했을 때 registry가
  `no-store`를 추가한다. 기존 값을 덮어쓰거나 최상위 예외 응답을 보정하지는
  않는다.

route의 `auth`는 계약을 설명하는 metadata이고 실제 JWT·관리자·visibility
검사는 각 HTTP adapter가 수행한다. Clerk JWT는 Worker가 JWKS로 signature,
issuer, 만료·`nbf`를 검증하고, `CLERK_JWT_AUDIENCE`가 설정된 경우에만
audience를 추가 검증한다. `CLERK_AUTHORIZED_PARTIES`가 설정되면 token의 `azp`를
정규화된 exact origin allowlist와 비교하고 누락·불일치를 거부한다. production은
`https://otw-schedule.info`를 명시하며, HTTP origin은 localhost loopback만 허용한다.

frontend와 Worker가 공유하는 payload의 기본 소유자는 `contracts`다.
`contracts/api-routes.ts`는 양쪽에서 사용하는 route pattern과 URL builder를
소유한다. auth, cache, 성공 status 같은 Worker 실행 metadata와 Cloudflare
adapter는 `worker/app/routes.ts`가 소유한다.

현재 D-Day와 notice Worker handler 일부는 `worker/platform/types.ts`의
중복 payload type을 사용한다. 이는 `contracts` 단일 기준에서 벗어난 현재
예외이며, optional field drift를 피하려면 장기적으로 공유 contract로
수렴해야 한다.

## 8. 데이터 무결성

일정 쓰기와 pending 처리는 capability application port와 D1 repository를
통해 실행한다.

- 직접 일정 저장의 conflict 처리, schedule mutation, update log는
  `D1Database.batch()`의 한 transaction에 둔다.
- pending 승인은 ID별로 claim, schedule mutation, update log, pending
  정리를 한 transaction에 둔다. 거절은 claim, reject log, pending 정리를
  한 transaction에 둔다.
- create 결과 ID는 insert의 `meta.last_row_id`를 사용한다.
- `last_insert_rowid()`는 schedule insert 직후 해당 create·approve log에
  ID를 전달할 때만 사용한다.
- 일정 create, update, delete, conflict cleanup 로그는 같은 transaction에서
  `member_uid`와 당시 `member_name` snapshot을 함께 보존한다.
- 승인·거절처럼 pending을 소비하는 action은 첫 conditional DML을
  claim/CAS로 사용해 같은 pending의 동시 처리에서 한 요청만 성공시킨다.
  pending을 남기는 `resetProcessed`에는 이 보장이 적용되지 않는다.
- bulk 처리는 입력 순서를 유지하고 최대 동시성 4로 ID별 transaction을
  실행해 partial-success 계약을 보존한다.
- VOD 수집의 pending insert, 수집 log, 실행 이력, 마지막 실행 시각은
  전역 transaction으로 묶지 않으며, 중복 방지 key를 통해 재시도 가능성을
  보존한다.
- live auto-fill의 schedule mutation, schedule update log, admin audit은
  별도 단계다. 뒤쪽 기록 실패는 앞에서 성공한 mutation을 rollback하지
  않는다.

DB table 정의는 `db/schema/index.ts`가 단일 기준이다. frontend contract와
view model은 이 persistence schema를 import하지 않는다.

## 9. 조회와 command

GET endpoint는 조회 중 domain command를 실행하지 않는다.

- settings GET은 정규화한 값을 반환하지만 저장하지 않는다.
- notice 만료 여부는 조회 결과에서 계산한다.
- live status GET의 호환 필드 `scheduleAutoFill`은 `{ updated: 0 }`이며,
  실제 자동 반영은 admin POST command가 담당한다.

CHZZK, YouTube, X target은 각 domain policy가 형식, 중복, 활성 allowlist,
최대 개수를 검증한다. allowlist를 확인할 수 없으면 외부 요청을 보내지 않고
`503`을 반환한다.

## 10. 변경 탐색 순서

기능을 수정할 때는 다음 순서로 범위를 확인한다.

1. `contracts/<capability>.ts`
2. `worker/app/routes.ts`의 route manifest
3. `worker/features/<capability>`
4. `src/features/<capability>`
5. 얇은 `src/routes` 소비자
6. colocated test와 isolated D1 integration test

새 수평 계층인 `src/hooks`, `src/lib/api`, `worker/routes`,
`worker/services`를 만들지 않는다.

## 11. 필수 검증

```text
pnpm architecture:check
pnpm typecheck:test
pnpm lint
pnpm test
pnpm test:coverage
pnpm build
pnpm sync:agent-cursor:check
```

원자성·동시성 변경은 `pnpm test:worker-integration`으로 isolated D1에서도
검증한다. schema를 건드린 경우에는 별도로 `pnpm drizzle:generate` 결과에
예상하지 않은 migration이 없는지 확인한다.

## 12. 의도적 예외

- 익명 schedule 쓰기는 현재 제품 정책이다. 우발적 인증 누락이 아니라
  `ScheduleWriteAuthorizationPolicy` port와 `PublicScheduleWritePolicy`
  adapter로 명시한다.
- 기존 pending URL alias는 호환을 위해 유지하지만 같은 application use
  case를 호출한다.
- `/multiview`는 로그인 없는 멤버 선택과 반복 `c=` query parameter를 유지한다.
  Mul.Live 직접 시청은 최신 Plus 확장을 필요로 하며 자체 화면 시청은 일시 비활성화한다.

## 13. OTW Play 계층과 연계성

OTW Play도 Worker 공통 의존 방향을 그대로 따른다. HTTP parser/handler는 transport와
인증·오류 envelope만 소유하고, application service가 공개 경계, CAS, 채널 승인·generation 권위와
원자 command를 조합한다. domain/port는 D1, Queue, telemetry, YouTube 구현을 알지 못하며
infrastructure adapter가 port를 구현한다.

```mermaid
flowchart LR
  public["public / member / admin UI"] --> http["HTTP handlers + strict input"]
  http --> app["application services"]
  app --> ports["domain policies + ports"]
  d1["D1 repositories"] --> ports
  yt["YouTube uploads polling"] --> ports
  queue["Cloudflare Queue + telemetry"] --> ports
  app --> read["catalog/read-model revision"]
```

주요 연계 규칙은 다음과 같다.

- Play shell은 회원 인증·관리자 여부와 회원 열람 flag를 확인한다. config는 익명 조회가
  가능하지만 catalog는 인증과 no-store를 적용한다. member submission은 flag와 분리하고
  admin preview는 서버 관리자 권한을 요구한다. 노래 클립 읽기는 관리자 preview에 한정한다.
- performance write는 `sources[]`를 권위로 삼고 source relation, revision, event와 projection을
  하나의 D1 batch에서 갱신한다. legacy 단일 `source` 호환은 Worker ingress에만 둔다.
- player의 presentation과 playback을 분리한다. visible host가 없으면 iframe load/play를
  허용하지 않고, 닫기·route 이탈·host 제거 시 pause를 선행한다.
- 채널 polling은 승인·monitor 활성 상태·전역 중지·generation·lease를 검사한다. 종료된
  WebSub callback은 HTTP 410만 반환한다. current/previous generation candidate query는
  별도 port method와 query key를 사용한다.
- `0065`·`0066` 등 기존 migration은 적용 이력이다. 종료 WebSub을 재구성하는 지침으로
  사용하거나 과거 SQL을 수정하지 않는다. 새 schema 변경은 additive migration으로 검증하며
  Worker 배포·회원 열람 flag 변경과 데이터 migration의 영향을 구분한다.

### Live schedule fill guarantees

- An authenticated administrator viewing today can fill missing titles and start times independently; existing nonblank values are preserved.
- A live broadcast creates a schedule only when that member has no schedule on the broadcast date. The absence check and insertion are atomic.
- Multiple incomplete schedules on the same date are left for manual matching. Updates compare the original date, member, status, title and time to avoid overwriting concurrent edits.
- Schedule changes re-enable filling even for an unchanged live snapshot; unsuccessful attempts can retry after the next completed live-status refresh.
