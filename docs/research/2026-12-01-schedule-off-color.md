# 일정표 휴방 색상과 상태 표시 기준

2026-12-01 · OTW·러브다이아 공개 일정표 · 일간 그리드, 시간순 목록, 주간표

**휴방 카드의 중립 회색을 유지하고, 시간순 목록의 보조 글자와 키보드로 선택한 카드의 윤곽을 더 선명하게 만드는 것을 추천한다.** 휴방은 시청자가 그날 방송이 없다는 사실을 확인하는 일정이다. 편집자는 같은 카드를 열어 수정할 수 있다. 카드 면은 방송 멤버색보다 조용하게 두고, 배지의 사선 원 아이콘과 `휴방` 문구가 상태를, 키보드 포커스가 조작 대상을 각각 알려 주는 구성이 이 제품에 맞는다. [일정표 디자인 규칙](../../Design.md) · [일간 카드](../../src/features/schedule-board/ui/daily/card-schedule.tsx) · [시간순 목록](../../src/features/schedule-board/ui/daily/chronological-schedule-list.tsx) · [두 사이트 렌더링과 대비 측정](../../design-qa.md#off-color-20261201)

## 색을 정하는 근거

| 근거의 성격 | 확인한 내용 | 일정표에 적용할 판단 |
| --- | --- | --- |
| 접근성 표준 | WCAG 2.2의 1.4.1(A)은 색 이외의 시각적 단서로도 상태를 알 수 있어야 한다고 규정한다. 1.4.3(AA)의 일반 크기 글자 최소 대비는 4.5:1이다. | 한글 `휴방`을 모든 보기에서 유지한다. 배지 글자와 사유·시간·건수를 각각 실제 배경에 대조한다. [WCAG 1.4.1](https://www.w3.org/TR/WCAG22/#use-of-color) · [WCAG 1.4.3](https://www.w3.org/TR/WCAG22/#contrast-minimum) |
| 접근성 표준과 공식 해설 | 1.4.11(AA)은 컨트롤이나 상태 식별에 필요한 시각적 단서에 인접색 대비 3:1을 요구한다. 다른 단서로 이미 식별할 수 있는 장식선은 대상에서 제외할 수 있다. 2.4.7(AA)은 키보드 포커스가 보이는 조작 방식을 요구한다. | 정적 배지의 장식 테두리와 편집 카드의 포커스 표시를 별도로 검사한다. 실제 조작 가능한 휴방 카드에는 비활성 컨트롤 예외를 적용할 수 없다. [WCAG 1.4.11](https://www.w3.org/TR/WCAG22/#non-text-contrast) · [W3C의 테두리 해설](https://www.w3.org/WAI/WCAG22/Understanding/non-text-contrast.html#boundaries) · [WCAG 2.4.7](https://www.w3.org/TR/WCAG22/#focus-visible) |
| 디자인 시스템의 관례 | GOV.UK는 회색 상태 태그와 긴급 상태의 빨간 태그를 예시로 들고, 같은 상태에는 일관된 색을 쓴다. Carbon은 위험·오류에 빨강을 쓰며 제품별 중요도에 맞춰 형태와 문구를 고른다. 시스템마다 회색이 뜻하는 구체적인 업무 상태는 다르다. | 휴방에 색상 자체의 고정된 의미를 기대하기보다 배지에 뜻을 적는다. 장미색 전면 강조는 긴급 공지나 오류와 시각적으로 경쟁한다. [GOV.UK Tag](https://design-system.service.gov.uk/components/tag/#using-colour-with-tags) · [IBM Carbon 상태 표시](https://www.carbondesignsystem.com/building-blocks/core/patterns/status-indicators) |
| 디자인 시스템의 구조 | Atlassian은 색 토큰을 역할, 강조 정도, 상호작용 상태로 구분하고 테마마다 값을 매핑한다. 중립색은 비활성으로도 읽힐 수 있다. | 일정 상태에는 일정 전용 공유 스타일을 쓰고 호버·포커스에는 조작성에 맞는 처리를 쓴다. 글자와 아이콘까지 일괄적으로 흐리게 만들면 이 구분이 무너진다. [Atlassian Color](https://atlassian.design/foundations/color/) |

실험 연구에서도 색상·명도·채도는 각각 선택적 주의를 이끄는 단서가 될 수 있었다. 별도의 도구막대 탐색 실험에서는 같은 계열의 색도 색면의 크기와 그룹 배치에 따라 탐색 결과가 달라졌다. **제품에 대한 추론**은 넓은 카드 면에 반복되는 강한 색을 줄이고, 실제로 찾아야 하는 상태는 읽을 수 있는 배지로 강조한다는 것이다. 정확한 회색값은 이 일정표의 실제 배경과 글자 대비로 정했다. [Vision Research의 색상·명도·채도 실험](https://pubmed.ncbi.nlm.nih.gov/24384403/) · [Michalski의 색면 그룹 탐색 실험](https://doi.org/10.1016/j.displa.2014.05.007)

## 권장 팔레트

아래 표는 조사 시점의 기본 휴방 팔레트다. 이후 다크 주간표는 방송·게릴라·휴방의 강조 차이를 주기 위해 휴방 카드 면을 `#171717`로 낮추고, 투명 배지와 공통 `muted-foreground` 제목을 적용했다. [현재 구현과 대비 측정](../../design-qa.md#weekly-dark-after-review)

공개 일정표의 테마와 휴방 공유 스타일에서 읽은 색을 기준으로 했다. 16진수는 브라우저에서 보는 8비트 sRGB 근삿값이다. 아래 대비는 이 값의 WCAG 상대휘도로 재계산했다. 반투명한 선이나 그림자는 실제 바탕에 합성한 색과 인접한 면을 비교한다. [공개 테마 토큰](../../src/index.css) · [휴방 공유 스타일](../../src/features/schedule-board/ui/components/schedule-status-styles.ts) · [W3C 상대휘도](https://www.w3.org/TR/WCAG22/#dfn-relative-luminance)

| 역할 | 라이트 | 다크 | 권장 사용 |
| --- | --- | --- | --- |
| 휴방 카드 면 `bg-muted` | `#F5F5F5` | `#262626` | 일간과 주간에서 동일하게 유지 |
| 휴방 배지 면 `bg-card` | `#FFFFFF` | `#171717` | 기존 면 유지 |
| 배지 글자·아이콘 `text-card-foreground` | `#0A0A0A` | `#FAFAFA` | 배지 면 대비 **19.80:1 / 17.18:1** |
| 카드·배지 장식선 | `border-border`, `border-muted-foreground/50` | 같은 역할 토큰 | 상태 의미는 글자와 아이콘이 담당 |
| 시간순 휴방 사유·시간·건수 | `#666666` | `#A1A1A1` | 카드 면 대비 **5.27:1 / 5.86:1**. 휴방 그룹의 보조 글자에 적용 |
| 편집 가능한 카드의 포커스 | `#666666` | `#A1A1A1` | 2px 안쪽 윤곽선. OTW 라이트 주간의 수정 전 선은 흰 바탕 대비 1.71:1, 적용 후 선은 휴방 카드 면 대비 5.27:1. [적용 전후 화면](../reports/off-color-20261201/focus-applied.png) |

수정 전에는 시간순 휴방 사유와 건수에 `text-muted-foreground`를 써서 라이트 회색 면 위의 대비가 약 **4.34:1**이었다. 같은 글자를 흰 배지 위에서 측정하면 이 문제를 놓친다. 휴방 그룹의 보조 글자와 편집 가능한 일정의 키보드 포커스에 각각 역할별 공유 스타일을 적용했다. 멤버 이름과 상태 배지는 원래의 강한 전경색을 사용한다. [시간순 목록](../../src/features/schedule-board/ui/daily/chronological-schedule-list.tsx) · [W3C 글자 대비 해설](https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html) · [CSS Color 4 OKLCH](https://www.w3.org/TR/css-color-4/#specifying-oklab-oklch)

## 휴방과 인접 상태를 읽는 법

| 사용자가 알아야 할 사실 | 권장 표시 | 선택 이유 |
| --- | --- | --- |
| 그날 방송을 쉰다 | 중립 카드 + 윤곽 배지 + 사선 원 + `휴방` | 제목은 사유를 담을 수 있다. 배지는 사유와 독립적으로 남는다. |
| 방송 여부 또는 시간이 미정이다 | 현재의 채운 슬레이트 배지 + 해당 보기의 `미정` 또는 `시간 미정` | 휴방과 색 계열이 가까워도 배지의 채움과 문구로 구별된다. |
| 방송이 예정돼 있다 | 멤버색 배지 + 방송 아이콘·문구 + 가능한 경우 시작 시각 | 멤버색은 대상 식별을 돕는다. 일정과 실시간 송출 여부는 별도로 읽힌다. |
| 게릴라 방송이다 / 현재 송출 중이다 | 게릴라는 앰버와 불꽃, 실제 송출 신호에는 `LIVE` 문구 | 앰버·빨강을 휴방에도 배분하면 이미 쓰이는 강조 신호가 겹친다. |
| 저장이 실패했다 / 변경을 취소한다 | 실패는 오류 문구와 복구 행동. 편집 취소는 보통 동작. 방송 취소 공지를 별도로 도입할 때는 `방송 취소`와 변경 정보를 명시 | 휴방 한 건만으로 과거 편성이 취소됐거나 저장에 실패했다고 추정할 수 없다. |
| 일정이 없거나 조작할 수 없다 | 추가 가능한 빈칸은 `+`. 비활성 표현은 해당 동작이 실제로 불가능할 때 사용 | 현재 게시된 휴방과 미등록 일정, 읽기·편집 권한을 각각 구별한다. |

위 표는 현재 공개 카드·목록과 빈칸 규칙을 바탕으로 한 제품 권고다. 특히 시간순 목록의 실시간 표식과 저장 오류는 일정의 저장 상태 열과 별개의 신호다. [주간 일정](../../src/features/schedule-board/ui/weekly/components/weekly-schedule-item.tsx) · [시간순 목록](../../src/features/schedule-board/ui/daily/chronological-schedule-list.tsx) · [일정표 디자인 규칙](../../Design.md) · [Atlassian의 의미별 색 역할](https://atlassian.design/foundations/color/#color-roles)

장미색이나 앰버는 휴방을 빨리 찾아야 하는 경우 더 강한 표시 후보가 될 수 있지만 현재 LIVE·게릴라와 역할이 겹친다. 새 청회색은 넓은 면에 약간의 색감을 주지만 현재의 슬레이트 미정 배지 및 멤버색과 비교해 별도 색을 학습해야 할 이유가 약하다. **중립 면 + 고대비 상태 배지**를 기본으로 하고, 추후 실제 사용자에게 밀집된 주간표에서 ‘오늘 쉬는 멤버’와 ‘시작 시간이 미정인 멤버’를 찾아보게 해 정확도와 혼동을 비교하면 변경 필요성을 판단할 수 있다. [주간 상태별 스타일](../../src/features/schedule-board/ui/weekly/components/weekly-schedule-item.tsx) · [GOV.UK의 상태 수와 사용자 조사 지침](https://design-system.service.gov.uk/components/tag/#showing-multiple-statuses)
