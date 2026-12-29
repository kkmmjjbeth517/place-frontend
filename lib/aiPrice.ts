import { defaultArea, getSampleDetail, type Judgement } from "./complexDetail";
import type { MapHome } from "./mapApi";

export type AiDiff = {
  /** 색을 정하는 이름: 저렴 = 파랑, 비쌈 = 빨강, 적정 = 회색 */
  kind: "cheap" | "expensive" | "fair";
  judgement: Judgement;
  /** AI 적정가와의 차이(%). 비싸면 +, 싸면 - */
  gapPct: number;
  /** 말풍선에 쓰는 짧은 문구 */
  label: string;
};

export const kindOf = (judgement: Judgement): AiDiff["kind"] =>
  judgement === "비쌈" ? "expensive" : judgement === "저렴" ? "cheap" : "fair";

/** 받은 차이(%)와 판정을 화면에서 쓰는 모양으로 바꿉니다. 화면에서 다시 계산하지 않습니다. 둘 중 하나라도 없으면 null입니다. */
export function toAiDiff(gapPct: number | null | undefined, judgement: Judgement | null | undefined): AiDiff | null {
  if (gapPct == null || !judgement) return null;
  const label = judgement === "적정" ? "적정" : `${Math.abs(gapPct)}% ${judgement}`;
  return { kind: kindOf(judgement), judgement, gapPct, label };
}

/** 지도 말풍선과 북마크에 쓰는 비교 값. 패널이 처음 보여 주는 평형의 가장 최근 거래와 같습니다. */
export function aiDiffOf(home: MapHome): AiDiff | null {
  if (home.live) return toAiDiff(home.gapPct, home.judgement);
  const detail = getSampleDetail(home);
  const latest = detail.byArea[defaultArea(detail).id].deals[0];
  return toAiDiff(latest?.gapPct, latest?.judgement);
}
