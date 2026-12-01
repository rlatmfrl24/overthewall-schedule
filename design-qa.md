최신 검토는 [2026-12-01 게릴라와 김아테 방송의 색 구분](#guerrilla-color-20261201)에 기록했다.

# 일정 추가 UI 피드백 검증 (2026-11-17)

final result: passed

## 비교 기준과 증거

사용자 피드백과 사용자가 확정한 ‘휴방·게릴라도 방송 시간 단계를 유지하고 해당 없음 표시’를 요구 기준으로 삼았다. 시각 기준은 **실행 중인 기존 일정표 카드와 수정 전 입력 화면**이다. 별도 승인된 Figma/이미지 시안과의 픽셀 복제를 주장하지 않는다. 기존 화면에서 요청한 변경은 의도한 차이로 구분한다.

증거 폴더: `C:/Develop/overthewall-schedule/.git/codex-evidence/schedule-entry-feedback-20261117/`

- source visual truth: `source-weekly-desktop.jpg`, `before-basic-desktop.jpg`, `before-summary-desktop.jpg`, `before-summary-mobile.jpg`
- 구현: `after-basic-desktop.jpg`, `after-summary-desktop.jpg`, `after-summary-mobile.jpg`, `after-summary-390css.jpg`, `after-summary-light.jpg`, `off-time-desktop.jpg`
- 전체 화면 비교(좌 수정 전 / 우 구현): `compare-basic-qa1.jpg`, `compare-desktop-final.jpg`, `compare-mobile-final.jpg`
- 집중 비교: `compare-card-focus-final.jpg` (양쪽 중앙800×540 영역을 함께 배치해 제목·시간·정보 위계·여백을 확인)
- 측정: `measurements.json`, `motion-final.json`, `mobile-390-fit.json`, `contrast.json`, `console-errors.json`

같은 `/weekly`, 게스트, 김아테, 2026-11-17, 방송19:00, `문 스위퍼즈\n오버더월 멤버들과 합방` 상태를 비교했다. 전체 이미지와 집중 비교 이미지를 각각 한 입력에 좌우로 합쳐 확인했다. 기존 일정표 캡처는 카드의 상태칩·색·아이콘·정보 위계에 대한 문맥 기준이며, 좁은 주간 셀과 넓은 확인 카드의 크기·행 수를 동일하게 맞추지는 않았다.

| 구분 | 실제 CSS 뷰포트 | 원본/구현 이미지 픽셀 | 밀도 처리 |
|---|---|---|---|
| 데스크톱 비교 | 1422×1000 | 양쪽1580×1111 | 같은 브라우저·배율, 개별 이미지 확대/축소 없음 |
| 모바일 비교 | 433×937 | 양쪽481×1042 | 같은 브라우저·배율, 개별 이미지 확대/축소 없음 |
| 좁은 모바일 추가 검사 | 390×844 | 433×938 | 별도 반응형 검사로 구분, 위 비교의 픽셀 일치 근거로 사용하지 않음 |

브라우저가 보고한 devicePixelRatio는0.9였고 저장 이미지의 실제 캡처 밀도는 CSS 크기 대비 약1.111이었다. 요청한 캡처 설정1280×900/390×844를 실제 CSS 크기와 혼동하지 않았다. 비교 쌍의 픽셀·CSS 크기가 모두 같아 별도 밀도 정규화는 하지 않았다. 검증 후 원래 다크 테마와 뷰포트를 복원하고 임시 초안은 저장하지 않고 닫았다.

## 비교 이력과 수정

1. **1차: blocked.** 정적 데스크톱·모바일 배치와 정보 분리는 요구를 충족했지만, [P2] 새 화면 포커스가 `overflow: hidden` 영역을 가로로 스크롤해 방향 전환을 상쇄했다. 실제 다음 화면 진입 중 translateX239.318px에 scrollLeft240px이 관찰됐다. 정적 캡처만으로 이 전환 결함을 통과 처리하지 않았다.
2. **일괄 보완:** 공용 Stepper 영역을 `overflow: clip`으로 바꿔 세 소비자(직접 추가·이미지 추가·Play 제안)의 포커스 가로 스크롤을 막았다. 휴방 칩의 밝은 전경색이 대비를 유지하도록 두 테마 모두 rose600을 사용했다. 사전 기계 검사에서 지적한 게릴라 칩의 중성 회색은 같은 색 계열의 amber950으로 보완했다.
3. **2차: passed.** 같은 상태·크기의 구현을 다시 비교했다. 다음 진입 translateX149.621px/이전 진입-155.403px에서 전환 영역과 대화상자의 scrollLeft는 모두0이었다. 기존 정적 기본 정보 캡처는 시각 결과가 바뀌지 않아 재사용했다. 미해결 P0/P1/P2는 없다.

## 필수 표면 점검

- **글꼴·타이포그래피:** 기존 `Poppins, Pretendard Variable, system-ui, sans-serif` 스택을 유지했다. 제목18px/600, 시간24px/600과 tabular 숫자로 위계를 만들고 여러 줄 제목을 보존했다. 본문의 중복 제목은 제거했지만 접근성 그룹 이름은 남겼다. FontFaceSet은 별도 얼굴을 열거하지 않아 웹폰트 다운로드 성공을 독립적으로 증명하지는 못했으며, 기존 브라우저의 같은 폴백 환경에서 비교했다.
- **간격·배치:** 멤버·날짜는 카드 밖 두 열, 상태·시간·제목은 카드 안에 묶었다. 입력 아래24px, 카드의12px 간격과 기존 radius/토큰을 사용했다. 390×844에서 대화상자 clientWidth/scrollWidth356/356, 단계선332/332이고 다음 버튼 하단615.25px로 잘림이 없다.
- **색·토큰:** 앱의 라이트/다크·멤버색·상태 의미를 유지했다. 계산된 토큰의 근사 sRGB 대비는 다크 카드17.16:1, 라이트 카드19.79:1, 방송 칩16.33:1, 휴방4.51:1, 게릴라6.99:1이었다. OKLCH는 sRGB 선형 변환 후 범위를 clamp한 근사치이며 exact raster 색 분석으로 주장하지 않는다.
- **이미지·아이콘:** 새 장식 이미지나 대체 에셋을 만들지 않았다. 기존 Lucide 상태·시간 아이콘과 멤버색을 사용한다. 배경의 로컬 가상 멤버 이미지 폴백은 수정 전부터 같고 이번 범위 밖이다.
- **문구·내용:** 본문 단계 제목과 멤버 선택 안내를 제거하고 필드 라벨·필수 오류·진행 상태·미저장 변경 확인·저장 실패 복구는 유지했다. 휴방/게릴라는3번째 화면에 ‘해당 없음’을 표시하고 확인 카드에 가짜 방송 시간을 표시하지 않는다.

## 실제 상호작용과 한계

- 주간 메뉴 → 직접 입력 → 기본 정보/일정 내용/방송 시간/확인의 네 화면과 이전 단계 왕복을 확인했다.
- 모바일 네이티브 시간 입력의 실제 키 조정12:00이 확인 카드에 반영되는 것을 확인했고, 비교용19:00은 기존 빠른 시간 선택으로 맞췄다. 자동화 도구의 단순 time-input fill은 DOM 값만 바꿔 실제 입력 검증 근거로 쓰지 않았다.
- 휴방·게릴라의 단계 유지와 해당 없음, 라이트/다크, 미저장 변경 확인을 실제로 확인했다. 이 세션의 수집된 console error는0건이다.
- 관련4파일99건(기존 수정·삭제·충돌·실패/재시도와 이미지 복구, Play 소비자 포함), 앱/테스트/Worker/Node 타입, 변경 lint, 구조 검사와 최종 OTW/LuvDia 빌드·manifest가 통과했다. 전체 preflight는 재실행하지 않았다.
- 추가 AI 인식이나 실제 저장/삭제는 실행하지 않았다. 이미지 입력의 편집/확인·복구와 Play 제안의 기능 회귀는 자동 테스트로 확인했으며 이 브라우저에서 인증 후 재인식/저장이나 통신 장애를 강제하지 않았다.

## 구현 체크리스트

- [x] 다음/이전 방향과 포커스 가로 스크롤 수정
- [x] 본문 중복 제목·멤버 안내 제거, 하단 여백 적용
- [x] 네 단계와 휴방/게릴라 해당 없음 유지
- [x] 메타데이터/일정 카드 분리, 제목·시간 강조
- [x] 양 테마·모바일·실제 흐름·영향 소비자 검증

후속 P3: 기존 웹폰트의 독립적인 로딩 계측은 이번 폴백 비교 범위 밖이다. 디자인·기능 변경이 없는 추가 폴리시는 수행하지 않았다.

## 후속 버튼·전환·PR 리뷰 (2026-11-17)

이후 사용자 피드백으로 추가 버튼을 직접 입력과 드롭다운으로 분리했다. 경계는2px 틈·안쪽4px 곡률이며, 큰 `rounded-full` 값이 안쪽 곡률까지 축소하던 문제는 바깥 반지름20px로 보완했다. 오른쪽 너비는640px 이상·정밀 포인터에서32px, 작은 화면/터치 중심 환경에서40px이며 높이는40px이다. 일간·주간의 기본/390px 화면과 메뉴·키보드 조작을 실제로 확인했다. 본문/높이 전환240ms와 단계 표시200ms는 `cubic-bezier(0.23, 1, 0.32, 1)`을 사용한다. Play는 기존 로그인된 브라우저에서 실제 커버 영상 확인→새 곡 정보→가창자→확인→수정 왕복을 검증했고 해당 공용 Stepper 파일의 해시를 최종 리뷰 시 대조해 같은 코드임을 확인했다.

| Before | After | Why |
|---|---|---|
| 직접 추가 마지막 화면의 포커스 대상에 접근성 이름 없음 | `role="group"`, `aria-label="저장 확인"` | 본문 제목을 제거해도 화면 읽기 도구에 단계 맥락을 전달 |

위 P2는 기존 단계 흐름 검사에 포커스/접근성 그룹 검증을 추가해 수정 전 실패를 확인하고 보완했다. 수정 후 관련6파일115건과 실제 앱 내 브라우저의 마지막 그룹 포커스·19:00/제목 보존·scrollLeft0을 확인했다. 최종 preflight와 원격 준비 판정은 PR #222의 현재 HEAD 근거 댓글을 따른다. 이 리뷰에서 추가 AI 호출·새 일정 저장·운영 DB/설정/비용 한도 변경은 수행하지 않았다. 실제 터치 하드웨어·로그아웃/재로그인·네트워크 장애 강제는 이 후속 브라우저 검증 범위 밖이다.

추가 로컬 증거: Git 공통 디렉터리의 `codex-evidence/stepper-motion-20261117/`, `schedule-split-button-20261117/`, `schedule-inner-corners-20261117/`, `schedule-dropdown-width-20261117/`, `pr-222-ready-20261117/`.

---

# SUL-47 implementation design QA — 2026-11-17

**Findings**

- [P2, resolved] Expanded LIVE viewer badge clipped at the left of a mobile card. At390×844, the badge started at x9.45 while the card started at x12. `translateX(max(-50%, -44px))` keeps it inside the card; post-fix x17. Evidence: `output/sul-47/qa/compare-mobile-badge-fix.png`, assembled from the actual before/after captures. Keyboard focus on a real LIVE member expanded the count. The initial result was blocked until this capture confirmed the fix.
- [P2, resolved] The image placeholder frame's inline baseline increased the desktop header from the approved120px to127px. Made the avatar frame block-level. The revised real-app capture measures both headers120px and both name rows y162.75. Final combined full/card comparisons were opened after the fix: `compare-final-full.png` and `compare-final-card.png`.
- No unresolved P0/P1/P2 differences within the checked scope.

**Comparison target and normalization**

- Approved source: `C:/Develop/overthewall-schedule/output/sul-47/.superpowers/brainstorm/1656-1794888830/content/two-member-spacing-v6.html`; original approval capture `C:/Develop/overthewall-schedule/output/sul-47/layout-spacing-v6.jpg`.
- Implementation: ordinary `/` at `http://localhost:5184/`, local Worker and isolated D1. No alternative demo route, network interception or mocked response. Public member metadata and12 representative local schedules were seeded before running the app. These schedules are examples; LIVE comes from the existing real CHZZK query.
- Recaptured source and final app at1440×900,1 CSS px per image pixel. Same2026-11-17 date, light theme, one LIVE/one offline member, same schedule text. Both grids are1120px with548px columns and24px gap. Source capture `source-v6-wide.jpg`; implementation `actual-wide-final.jpg`.
- Full comparison removes only the source's46px preview toolbar. It pads the shorter source frame and never stretches either artifact. Focused comparison aligns the actual first-card regions at native resolution. `compare-implementation.py` records exact crops and asserts equal source sizes. Both combined images were visually inspected together; separate original images were also opened.
- Prototype has no Clerk session. Actual app is a guest. LIVE count/time and pet animation naturally vary. No pixel-perfect assertion is made for these differences.

**Required fidelity surfaces**

| Surface | Result and evidence |
| --- | --- |
| Fonts and typography | Existing Poppins / Pretendard Variable / system stack retained. Header28px at full width,24px in narrow/mobile cards; schedule title20px/18px mobile, line-height1.45. Both names share a reserved row. Focused comparison shows the intended hierarchy and full wrapping. Existing contrast helper uses black text where the mock used dark gray; accepted for consistency/contrast. |
| Spacing and layout rhythm | Final full and focused comparisons retain equal columns,24px radii,120px full-width header,20px body inset,12px schedule gap and16px action gap. Fixed inline baseline drift. Existing shell controls and narrower940px content boundary remain authoritative; the prototype's simplified header does not replace the current app header. |
| Colors and tokens | Exact public signature colors `#bee155` / `#98ccf4`; sub colors mix with semantic card tokens. Light and768px dark captures show readable schedules and distinct LIVE/휴방/게릴라 states. Existing semantic backgrounds and schedule shadows retained. No new global theme styles. |
| Image quality and assets | Same actual member WebP portraits and app logo, correct round crop, sharp native rendering. Existing YouTube/X/CHZZK assets and Lucide controls reused. No generated substitute art or handcrafted logo. |
| Copy/content | No added promotional copy or repeated unit badge. Names, links, full schedule titles, truthful live/unknown state, and existing functional labels remain. Long third schedule wraps without truncation; 휴방 differs from an empty day. |

**Intentional differences**

- Existing split schedule-add control, live-help label, current app shell/footer and Bing Hayu pet remain, as explicitly requested. Source simplified or omitted these. Their presence is expected, not layout drift.
- A44px member-specific add button remains beside CHZZK so the old mobile member-add flow is preserved. The mock omitted that existing capability.
- Existing `CardSchedule` status semantics, focus ring and subtle shadow are reused. Snapshot export intentionally retains its existing layout and omits live-only controls/pet.
- Viewer count appears on hover/focus and in the accessible name; the source only showed a static LIVE badge.

**Runtime evidence and review dispositions**

-1440×900: two548px columns, matching name alignment;940×998: two compact cards;390×844 and320×844: one column, document width equals viewport width. Mobile links have44px targets. `actual-desktop-v1.jpg`, `actual-mobile-live-fixed.jpg`, `actual-mobile-long.jpg`, `actual-tablet-dark.jpg`, `actual-wide-final.jpg`.
- Dates11/16 and11/18 show no current LIVE; 휴방 and게릴라 remain distinct.11/15 displays Bing Hayu, Yang Mei and U-Lili with no roster truncation (`actual-historical.jpg`).11/18 shows all three Yang Mei schedules and a long title.
- LIVE schedule click opens the ordinary edit dialog with U-Lili/title/11:00; it does not open a broadcast. Same-content save closes the dialog and refreshes the board's edit time. Authoritative local readback confirms schedule #3 member5/date11-17/time11:00/title/status and one `update_logs` entry at05:55:34 UTC;12 schedules remain. `local-readback.json` / `local-save-readback.json`. Existing manual-edit authorization was preserved, with no bypass or alternate mutation endpoint.
- Member add preselects Yang Mei in the existing wizard; closed without saving a new schedule. Image-add menu shows its existing guest login requirement; cancelled. Timeline shows all three broadcasts in time order; toggled back.
- Profile link reaches `/profile/yang_mei` and returns via the normal link. YouTube/X hrefs match public member data. CHZZK CTA actually opens the mapped U-Lili `/live/29a1ed5c0829fa620fab900dba7e011b` page with the correct live title/member. Playback itself remains behind CHZZK's login/age verification; did not log in or bypass it.
- Existing image menu downloads `LuvDia Schedule-일정표-2026-11-18.png`; image opened and checked for all schedules and correct date. Snapshot design remains unchanged.
- Real app console: no errors observed; only existing Clerk development-key warning. Responsive/theme testing used the app's own controls and temporary viewport capability; reset called afterward.
- Independent reviewer found no concrete code defect. Parent checked their declined real-flow judgments above and confirmed/fixed their possible mobile badge concern. Final avatar-only CSS refinement was checked again in the real desktop app.

**Code identity and checks**

Initial implementation before the follow-up below: branch `codex/sul-47-luvdia-daily-layout`; base `d7a15a089034933f3036cb4a7093b2bc950eebb9`; uncommitted local implementation.

- `luvdia-member-card.tsx` SHA256 `8d13849e8a5de19eb842a1db50b47a3619348435da6edf6365ee669bf13c28ed`.
- `luvdia-member-card.css` SHA256 `27ea5f9b3b74b91bc43bd4af4d399779027532f9bd749827cd6c6ee654419495`.
- `daily-schedule.tsx` SHA256 `54615e68a7653e6b9bd67d685b5b8731bc6ea465ef57876c35d57fc4cc263ac5`.
- Node24.20.0. Functional RED: three new owning-route regressions failed before connection. GREEN: nine affected files/78 tests. These tests enforce the accepted behavior rather than redefine it. Only CSS refinements followed, leaving the functional result reusable.
- App typecheck, `pnpm typecheck:test` (tests/Worker/Node), changed-code ESLint, architecture check and final `pnpm build:luvdia` / `pnpm build` with artifact manifests passed. No full preflight claim. Runtime dependency install used the existing frozen lockfile, no dependency/config changes.
- Canonical fresh local D1 bootstrap applied171 migrations before seeding; no migration/source changes. Production state and the original dirty checkout were untouched.

**Open Questions / remaining verification limits**

None blocking the local implementation. OTW is covered by owning tests and its build, not a new OTW browser session. Loading/error/absent-channel states are covered by focused component/route tests; no live outage was induced. Physical touch devices, authenticated/admin paths, deletion and actual clipboard copy were not exercised. Mobile/dark captures precede only the final block-display fix; the mobile128px min-height and target dimensions did not change. No remote deployment or production schedule verification was performed. No authority drift found.

**Implementation Checklist**

- [x] Apply approved header-name cards only to LuvDia daily grid.
- [x] Retain current shell, complete schedules, historical roster and existing controls.
- [x] Fix visual findings and inspect combined post-fix source/rendered evidence.
- [x] Verify intended local entry point, live destination, existing save and download flows.
- [x] Record focused checks, identity and limits; leave changes local for review.

## Follow-up: hover animation, dialog exit, offline copy

The user's later feedback is the current contract for these three details. The approved layout is retained, with the offline text intentionally removed. No authority drift or new design approval is required.

- [P2, resolved] Viewer text had width/opacity changes without any CSS transition. Restored200ms max-width/opacity/translateX transitions for hover and keyboard focus. Existing user-disabled animations still override them, and OS reduced motion gets no transition. Real browser measured collapsed opacity0/max-width0, expanded hover opacity1/max-width100, and intermediate opacity0.849091 during keyboard focus. The accessible LIVE count and mapped channel remain intact.
- [P2, resolved] Real daily edit close changed the title to `스케쥴 추가` during `data-state=closed`, shrinking the visible height about644→366px. Parents clear `schedule` while Radix retains the exit content. The shared dialog now freezes only its presentation mode while closed, updating synchronously at the next open. Tests retain real Radix exit presence via animation-name CSS and prove both stable closing content and fresh subsequent add/edit modes. This is supporting verification; the actual app's normal controls were checked separately.
- Post-fix real daily Escape and weekly Cancel keep title `스케쥴 수정`, offsetWidth576 and offsetHeight606 in open/closed states, with no add wizard. The ordinary next member-add correctly selects Yang Mei. No save/delete was executed in this follow-up.
- CLOSE has no visible status label; pending/unknown labels and offline CHZZK channel links remain. Both member name rows stay aligned (y162.847 CSS px in the final wide capture).
- New captures: `output/sul-47/qa/feedback-mobile.jpg` and `feedback-final.jpg`; open/closed measurements: `feedback-daily-close.json` / `feedback-weekly-close.json`; steady real hover samples: `feedback-chip-animation.json`. Browser zoom changed to0.9 in this turn: requested390×844 gives433×937 CSS px and a481×1042 image; requested1440×900 gives1600×1000 CSS px and a1778×1111 image. Saved image dimensions were read directly. These are runtime checks, not new1:1 source-image comparisons. Do not attribute zoom differences to design drift. Temporary viewport override was reset and initial collapsed pet state restored.
- Verification:48 card/daily/dialog tests plus21 weekly/save-feedback/snapshot tests passed (8 files/69 tests); app and test/Worker/Node types, changed-file ESLint and both site builds/manifests passed. New closing/copy checks failed first. No full preflight, live save/delete, physical touch or actual OS preference toggle was required or performed. Console errors: none observed.
- Current SHA256: `schedule-dialog.tsx` `d82abce9a157498a7756186542d5e4984a07b7707a74c4001d9b18812dfc6320`; `luvdia-member-card.tsx` `16d940cf65adb390329767cdcdeb5c7e406e88ba719103fff0c239d45f9d717f`; CSS `853e53927c162bc3ef3c7625934bf8e83f99f0fa63259843404b87950b97455c`. Earlier identities above are historical.

final result: passed

<a id="off-color-20261201"></a>

## 2026-12-01 휴방 카드 색상 QA

이 절의 24개 화면 상태와 대비 수치는 같은 휴방 팔레트를 세 보기에 적용했던 시점의 기록이다. 현재 주간표의 다크 색상과 강조는 [후속 검증](#weekly-dark-after-review)에서 확인할 수 있다.

**휴방 색상 QA에서 발견한 두 항목을 수정했다.** 라이트 테마 시간순 보기의 휴방 사유·건수·명시 시간 대비는 5.27:1, 다크는 5.86:1이다. 편집 가능한 일정은 Tab으로 선택하면 카드와 행 안쪽에 2px 선이 나타난다. [적용 전후 화면](docs/reports/off-color-20261201/focus-applied.png) · [디자인 시스템 조사와 권장 팔레트](docs/research/2026-12-01-schedule-off-color.md)

### 최초 측정과 해결한 항목

| 우선순위 | 위치와 확인 결과 | 제안 |
| --- | --- | --- |
| P1 해결 | **라이트 시간순 목록에서 휴방 사유와 건수를 읽기 어렵다.** OTW와 러브다이아 모두 12px 글자 `#737373`과 카드 면 `#F5F5F5`의 대비가 4.35:1이다. 같은 목록의 휴방 배지 글자는 19.80:1이다. 일반 글자의 AA 기준은 4.5:1이다. | 휴방 사유·건수·표시할 시간이 공유하는 보조 글자 역할에 라이트 `#666666`을 쓰면 5.27:1이다. 다크는 `#A1A1A1`을 유지하면 5.86:1이다. 적용 후 시각이 저장된 러브다이아 로컬 휴방에서도 사유·건수와 같은 색을 확인했다. [WCAG 1.4.3](https://www.w3.org/TR/WCAG22/#contrast-minimum) |
| P2 해결 | **라이트에서 Tab으로 선택한 카드의 테두리가 배경에 묻힌다.** OTW 주간 카드의 실제 합성색은 흰 바탕에 `#C6C6C6`으로 1.71:1이었다. 시간순 행 안쪽은 `#CBCBCB`와 `#F5F5F5`로 1.49:1이었다. 일간 그리드에서도 연한 선으로 나타났다. 다크 주간·그리드는 수정 전 흰색 간격선 덕분에 선택 위치를 알아보기 쉽다. | 카드와 행의 `:focus-visible`에 불투명한 2px 안쪽 윤곽선을 적용한다. 라이트 `#666666`, 다크 `#A1A1A1`을 쓰면 카드 면과 각각 5.27:1, 5.86:1이다. 행의 바깥이 부모의 둥근 경계에서 잘리는 경우에도 선이 안에 남는다. 카드를 식별하는 포커스와 정적 배지의 장식 테두리는 별도로 판단했다. [WCAG 1.4.11](https://www.w3.org/TR/WCAG22/#non-text-contrast) · [W3C 포커스 해설](https://www.w3.org/WAI/WCAG22/Understanding/focus-visible.html) |

### 비교 기준과 화면

기준은 기존 주간표 `/weekly`의 해당 휴방 카드다. 적용 대상은 `/`의 일간 그리드와 `시간순 보기 전환`으로 연 편성표다. 통합 브랜치 `codex/local-integration-test-20261201`의 `fec1e00d`와 기존 일간 휴방 작업이 담긴 작업 트리를 사용했다. 주간 색 클래스가 공유 상수로 이동한 전후 값도 대조했다. 사이트별로 같은 2026-12-01 데이터 한 건을 세 보기에서 비교했다. OTW는 테리 눈나의 ‘떼리 쉬는 준~’(#3398), 러브다이아는 격리된 로컬 DB의 Local Mina ‘일간 휴방 색상 QA’(#3)다.

| 비교 | 캡처 조건 | 증거 |
| --- | --- | --- |
| 전체 데스크톱 | 원본 기준·대상 각각 1440×900 CSS px 및 실제 픽셀, DPR 1. 양 사이트 × 라이트·다크 × 세 보기 | [데스크톱 비교판](docs/reports/off-color-20261201/desktop-comparison.jpg) |
| 전체 모바일 | 원본 각각 390×844 CSS px 및 실제 픽셀, DPR 1. 주간표는 선택 날짜가 보이도록 가로 스크롤, 일간은 대상 일정으로 세로 스크롤 | [모바일 비교판](docs/reports/off-color-20261201/mobile-comparison.jpg) |
| 세부 비교 | OTW 같은 일정. 좌측 주간 기준, 가운데 일간 그리드, 우측 시간순. 테마별 위쪽은 현재 Tab 상태, 아래쪽은 제안 토큰을 브라우저에서 적용한 상태. 대상 요소 둘레를 같은 밀도로 잘라 원본 크기로 배치 | [포커스·사유 비교판](docs/reports/off-color-20261201/focus-comparison.png) |

전체 비교판은 각 열을 같은 비율로 축소했다. 가독성 수치는 원본 브라우저의 계산 스타일을 sRGB로 변환해 구했고, 반투명 포커스 선은 원본 PNG의 직선 구간에서 인접색과 합성색을 읽었다. 근사 HEX 반올림 전 OKLCH로 계산하면 라이트 보조 글자 대비는 약 4.34:1로 판정이 같다. 두 화면의 카드 배치와 높이는 보기별 정보 구조에 맞게 다르다.

원본 로컬 증거는 `C:/Develop/overthewall-schedule/.git/codex-evidence/off-color-20261201/`에 있다. 시각 기준은 `{otw,luvdia}-{desktop,mobile}-{light,dark}-weekly-full.png`, 구현 화면은 같은 접두어의 `grid-full.png`와 `timeline-full.png`다. 같은 폴더의 보기별 `-tab.png`, `-preview.png` 및 `results.json`에 키보드 캡처와 색 측정값을 보관했다.

### 시각·상호작용 검토

- **색과 의미.** 세 보기의 휴방 면은 라이트 `#F5F5F5`, 다크 `#262626`로 일치한다. 배지 면·글자는 각각 `#FFFFFF / #0A0A0A`, `#171717 / #FAFAFA`로 대비 19.80:1, 17.18:1이다. 멤버색은 프로필 헤더에서 사람을, 휴방 배지는 그날의 일정을 나타낸다. 러브다이아의 빨간 멤버 헤더 안에서도 같은 회색 휴방 카드가 보였다.
- **글꼴과 문구.** 계산 스타일의 폰트 스택은 Poppins, Pretendard Variable, 시스템 산세리프다. 주간·그리드 배지는 11–12px/800, 시간순은 12px/900이다. 주간 모바일에서는 폭에 따라 제목이 두 줄이 되어도 `휴방`이 한 줄로 남았다. 그리드 15px 제목과 시간순 12px 사유는 각 보기의 정보 위계를 반영한다. 같은 브라우저·DPR에서 아이콘과 글자의 획을 비교했고, 운영체제별 폰트 대체와 안티앨리어싱 차이는 평가 범위 밖이다.
- **간격과 정렬.** 주간 배지는 카드 안 왼쪽, 시간순 배지는 행의 오른쪽에 놓인다. 후자에서 멤버명·사유가 한 덩어리로 읽혔다. 샘플에서 배지가 잘리거나 제목과 겹친 곳은 없었다. 시간순 섹션의 휴방 아이콘은 달, 개별 배지는 사선 원이다. 섹션과 개별 행 모두 `휴방`을 표시했다.
- **이미지와 아이콘.** 세 보기에서 기존 Lucide 사선 원이 같은 모양으로 유지됐고 측정한 폭은 12–14px였다. OTW에서 실제 프로필이 표시됐다. 러브다이아 로컬 테스트 멤버 세 명의 프로필 파일은 404여서 기본 이미지가 표시됐다. 두 상태 모두에서 배지 자체를 비교할 수 있었다.
- **조작.** 24개 화면 상태에서 실제 Tab으로 카드·행을 선택한 뒤 Enter로 기존 일정 수정 창을 열고 Escape로 닫았다. 두 사이트의 라이트 데스크톱에서 마우스를 올리면 주간·그리드 카드는 2px 올라가고 시간순 행은 흰 배경으로 바뀌며 휴방 문구가 유지됐다. 브라우저 강제 색상 모드에서도 시간순 행의 문구와 아이콘이 표시됐다. OTW 캡처 중 콘솔 오류가 없었고 러브다이아에서는 위 프로필 404를 확인했다.

### 비교 이력과 적용 순서

1. **수정 전** 두 사이트의 24개 상태를 캡처하고 같은 사이트·테마·화면 폭의 전체 화면과 카드 크롭을 나란히 비교했다. P1과 P2를 발견했다.
2. **권장안 미리보기**에서는 같은 브라우저 화면 안에서 보조 글자색과 카드 안쪽 포커스 선만 바꾸고 같은 자리에서 다시 캡처했다. 라이트 시간순 사유는 5.27:1을 확인했다. 다크에서 보조 글자는 기존과 동일했다.
3. **제품 적용** 후 주간 카드, 일간 그리드, 시간순 행에 CSS 덮어쓰기 없이 키보드 포커스를 주어 캡처했다. 첫 적용본의 시간순 마지막 행에서 선이 부모의 둥근 모서리와 만났다. 마지막 행에도 아래쪽 곡률을 적용해 최종 화면을 다시 비교했다. [최종 전후 비교](docs/reports/off-color-20261201/focus-applied.png)

### 이전 휴방 팔레트 검증

- **24개 휴방 화면 상태**를 재확인했다. OTW·러브다이아의 주간·일간 그리드·시간순 보기를 1440×900 및 390×844, 라이트·다크, DPR 1에서 열었다. 각 상태에서 실제 Tab을 눌러 표시된 선의 픽셀과 카드 면을 비교하고 Enter로 편집 창을 열어 Escape로 닫았다. 일반 방송 일정도 OTW의 세 보기와 두 테마에서 Tab으로 찾아 편집 창의 제목 필드가 해당 일정과 일치하는지 확인했다.
- **당시 휴방 사유와 건수의 대비**는 라이트 5.27:1, 다크 5.86:1이었다. 러브다이아의 격리된 로컬 D1 복사본에 과거 형식의 휴방 시각 `18:30`을 구성하고 실제 일정표 API 재조회, 시간순 행의 시각·접근성 이름·색을 확인했다. 원래 통합 테스트 데이터는 보존했다. 휴방 배지 대비는 19.80:1 및 17.18:1이었다.
- **포커스 선**은 24개 상태 전부 2px 실선, 오프셋 −2px였다. 휴방 면과의 대비는 각각 5.27:1, 5.86:1이다. 브라우저에서 시스템 강제 색상을 재현한 캡처에서도 선이 보였으며 측정한 위쪽 가장자리 대비의 최솟값은 14.37:1이었다. 사용자 PC의 Windows 고대비 설정은 꺼져 있어 OS 설정 자체를 켜는 시험은 수행하지 않았다.
- 관련 7개 파일의 테스트 49건, 앱·테스트·Worker·Node 타입 검사, 변경 파일 ESLint와 아키텍처 검사를 통과했다. 시각 판정은 로컬 실제 렌더링·색 대비·키보드 조작을 대상으로 한다. 사용자별 탐색 속도와 선호도는 별도 조사 대상이다.

원본 적용 후 캡처와 측정값은 `C:/Develop/overthewall-schedule/.git/codex-evidence/off-color-20261201/applied-20261201004322/`의 `*-full.png`, `*-tab.png`, `*-forced.png`, `verified.json`에 있다. [같은 화면에서 본 수정 전후](docs/reports/off-color-20261201/focus-applied.png)

<a id="weekly-dark-after-review"></a>

## 2026-12-01 주간표 색상과 강조 검증

다크 주간표는 **방송 > 게릴라 > 휴방** 순으로 강조한다. 방송에는 가장 밝은 카드 면과 방송색 배지를, 게릴라에는 중간 밝기의 카드 면과 앰버 배지를, 휴방에는 `#171717` 면과 채움이 투명한 중립 배지를 사용한다. 세 카드의 내부 여백은 8px, 항목 간격은 6px, 모서리 반경은 10px로 같았다. [현재 다크 주간표 캡처](docs/reports/off-color-20261201/weekly-dark-current.png)

OTW와 러브다이아의 주간표를 격리된 로컬 Worker·D1으로 열었다. 사이트별 라이트·다크를 데스크톱 1440×900과 모바일 390×844에서 열어 8개 상태의 계산 스타일을 측정하고, Tab으로 실제 휴방 카드에 포커스를 옮겼다. 두 사이트 모두 아래 결과가 같았다.

| 테마 | 휴방 카드 면 | 제목 / 카드 면 | 포커스 선 / 카드 면 |
| --- | --- | --- | --- |
| 라이트 | `#F5F5F5` | 18.16:1 | 5.27:1 |
| 다크 | `#171717` | 6.94:1 | 6.94:1 |

포커스는 카드 안쪽 2px 실선이며 다크 제목과 선은 공통 `muted-foreground` 색상이다. 측정값과 원본 캡처는 `C:/Develop/overthewall-schedule/.git/codex-evidence/schedule-review-fixes-20261201/`에 있다. [일정표 디자인 규칙](Design.md)

final result: passed

<a id="image-diff-20261201"></a>

## 2026-12-01 이미지 일정 편집의 좌우 비교

선택한 1번 시안에 맞춰 기존 일정과 이미지에서 읽은 일정을 같은 높이에서 비교한다. 상태·방송 시간·제목 중 값이 달라진 행에는 오른쪽 값에 앰버색 테두리와 화살표가 나타난다. 오른쪽에서 원래 값을 입력하면 해당 행의 강조가 사라진다. [시안과 구현 화면 비교](docs/reports/image-schedule-diff-20261201/comparison.jpg)

| 점검 항목 | 확인 결과 |
| --- | --- |
| 데스크톱 다크 1487×1058 | 세 필드의 기존 값과 입력 값이 각각 같은 높이에 놓였다. 비교 영역의 표시 너비와 콘텐츠 너비는 모두 1116px였다. |
| 모바일 다크 390×844, 라이트 320×720 | 필드명을 두 값 위로 옮겨 좌우 비교를 유지했다. 비교 영역은 각각 330px와 260px였고 가로 스크롤이 없었다. |
| 시간·제목 편집 | 기존 20:00과 입력 21:00을 같은 24시간제로 표시했다. 입력 시간을 20:00으로 되돌리자 시간 강조만 사라졌고, 21:00으로 수정하자 다시 나타났다. 제목을 수정하고 적용 내용 확인에서 돌아와도 입력을 유지했다. |
| 기존 일정 선택 | 초기 시안에서는 수정 대상을 직접 골랐다. 최종 화면에서는 같은 멤버·날짜의 기존 일정을 자동으로 연결하고, 비교 단서가 충돌하면 해당 행을 표시한다. |

첫 모바일 점검에서 기기 기본 시간 입력의 분 단위가 잘리는 문제를 발견했다. 편집 전에는 24시간제 값을 표시하고 누르면 시간 선택기를 여는 방식으로 수정했다. 작은 화면에서는 원본 이미지 열기를 아이콘 버튼으로 줄여 날짜와 멤버를 읽을 공간을 확보했다. [390px 모바일의 시간·제목 비교](docs/reports/image-schedule-diff-20261201/fields-390-dark.png)

격리된 헤드리스 브라우저에서 주간표의 이미지 추가 메뉴로 진입해 파일 선택, 일정표 읽기, 비교·편집, 적용 내용 확인과 편집 복귀까지 수행했다. 로그인, 이미지 인식, 기존 일정 조회에는 제어된 응답을 사용했다. 브라우저에서 최종 저장은 실행하지 않았다. 관련 UI·모델·API 테스트 69건과 별도 Worker·D1 테스트 21건이 통과했다.

<a id="guerrilla-color-20261201"></a>

## 2026-12-01 게릴라와 김아테 방송의 색 구분

OTW 주간표의 라이트 배지를 측정했을 때 김아테 방송은 `#FFE346`, 게릴라는 `#FEE685`였다. 게릴라의 불꽃 아이콘과 문구를 유지하고 배지를 채도 낮은 녹색으로 바꿨다. 파랑은 테리 눈나·하네의 시그니처, 보라는 이벤트에 사용한다. 다크 카드 면은 방송 `#303030`, 게릴라 `#242424`, 휴방 `#171717` 순서다. [주간표 실제 카드 비교](docs/reports/guerrilla-color-20261201/comparison.png)

| 테마 | 게릴라 배지 바탕 | 글자·아이콘 | 글자 대비 |
| --- | --- | --- | --- |
| 라이트 | `#D9EDD9` | `#255338` | 7.19:1 |
| 다크 | `#21392B` | `#B8DABD` | 8.19:1 |

로컬 OTW 앱을 1440px와 390px에서 열어 두 테마의 주간 카드, 일간 카드, 시간순 그룹과 행, 김아테 일정 추가의 저장 전 미리보기를 확인했다. 배지 대비는 브라우저가 렌더링한 글자와 바탕색으로 계산했다. 두 테마 모두 작은 일반 텍스트 기준인 4.5:1을 넘는다. [WCAG 텍스트 대비 기준](https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html)
