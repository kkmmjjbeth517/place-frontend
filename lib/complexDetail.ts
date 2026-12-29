import { useSyncExternalStore } from "react";
import { sampleDetail } from "./deals";
import { getComplexes, rememberAndShow, type MapHome } from "./mapApi";

// 단지 패널(평형, 평균가, AI 비교, 그래프, 실거래 표)이 쓰는 값의 모양입니다. 금액은 모두 만원, 달은 "2026.11"처럼 씁니다.
// 오른쪽 설명의 이름은 데이터 담당자가 알려 준 DB 컬럼입니다.

export type Judgement = "비쌈" | "적정" | "저렴";

export type AreaType = {
  /** apt_trade.area_type */
  id: string;
  /** 34평 → 34 (supply_pyeong_est). 자료에 없으면 null이고, 전용면적만 보여 줍니다. */
  pyeong: number | null;
  /** 84㎡ → 84 (exclusive_m2) */
  m2: number;
  /** 처음에 골라 둘 평형 (is_default) */
  isDefault: boolean;
};

export type Deal = {
  id: string;
  /** "2026.11.20" (deal_date) */
  date: string;
  /** 실거래가 (deal_amount) */
  amount: number;
  /** 전용면적 (area) */
  m2: number;
  /** "102동". 자료에 동이 없는 거래가 많아 빈 글자일 수 있습니다. */
  dong: string;
  floor: number;
  /** AI 적정가와의 차이(%). 비싸면 +, 싸면 -. 아직 없으면 null (gap_pct) */
  gapPct: number | null;
  /** 거래한 달의 적정 범위로 정한 판정. 아직 없으면 null (judgement) */
  judgement: Judgement | null;
};

/** 한 달의 AI 적정가와 적정 범위 (apt_fair_monthly) */
export type FairMonth = { ym: string; fair: number; low: number; high: number };

export type AreaDetail = {
  /** 최근 3개월 실거래가 평균. 3개월 동안 거래가 없으면 null */
  average: { amount: number; count: number; reliability: string | null; ym: string } | null;
  /** 최신 거래가 맨 앞에 오는 실거래 전체 */
  deals: Deal[];
  /** 오래된 달이 맨 앞에 오는 AI 적정가. 없으면 빈 목록 */
  fairMonths: FairMonth[];
};

export type ComplexDetail = { areas: AreaType[]; byArea: Record<string, AreaDetail> };

// ───────────── 백엔드와 맞추는 곳 ─────────────
/** 백엔드가 준 단지 상세(GET /complexes/단지id)를 위의 ComplexDetail 모양으로 바꿉니다. 이름이 다르면 여기서 맞춰 주세요. */
function toDetail(data: unknown): ComplexDetail {
  const { areas, byArea } = data as ComplexDetail;
  if (!Array.isArray(areas) || !areas.length || !areas.every((area) => byArea?.[area.id])) throw new Error("단지 상세 API 응답에 평형이나 거래가 없습니다.");
  return { areas, byArea };
}
// ──────────────────────────────────────────

export type DetailState = { status: "loading" | "failed"; detail: null } | { status: "ready"; detail: ComplexDetail };

const loading: DetailState = { status: "loading", detail: null };
const failed: DetailState = { status: "failed", detail: null };
const states = new Map<string, DetailState>();
const listeners = new Set<() => void>();
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};

function setState(id: string, state: DetailState) {
  states.set(id, state);
  listeners.forEach((listener) => listener());
}

/** 백엔드에서 단지 하나를 받아 둡니다. 이미 받았거나 받는 중이면 다시 묻지 않고, 실패했으면 다시 묻습니다. */
export async function loadComplexDetail(id: string) {
  if (states.has(id) && states.get(id) !== failed) return;
  setState(id, loading);
  try {
    const data = await getComplexes(`/${encodeURIComponent(id)}`);
    const detail = toDetail(data);
    rememberAndShow(data as Record<string, unknown>); // 공유받은 주소로 바로 열어도 지도와 패널이 이 단지를 찾게 합니다.
    setState(id, { status: "ready", detail });
  } catch (error) {
    console.error(error);
    setState(id, failed);
  }
}

/** 백엔드 단지의 상세. 다 받으면 화면이 저절로 바뀝니다. */
export const useLiveDetail = (id: string): DetailState =>
  useSyncExternalStore(subscribe, () => states.get(id) ?? loading, () => loading);

/** 예시 단지의 상세(lib/deals.ts) */
export const getSampleDetail = (home: MapHome): ComplexDetail => sampleDetail(home);

export const defaultArea = (detail: ComplexDetail) => detail.areas.find((area) => area.isDefault) ?? detail.areas[0];

/** 34평 (84㎡). 평수를 모르면 전용 84㎡ */
export const areaLabel = (area: AreaType) => (area.pyeong === null ? `전용 ${area.m2}㎡` : `${area.pyeong}평 (${area.m2}㎡)`);

/** 102동 17층. 동을 모르면 17층 */
export const placeOf = (deal: Deal) => `${deal.dong} ${deal.floor < 0 ? `지하 ${-deal.floor}` : deal.floor}층`.trim();

/** 15억 8,900 / 1억이 안 되면 9,500만 */
export function shortPrice(amount: number) {
  if (amount < 10000) return `${amount.toLocaleString("ko-KR")}만`;
  const rest = amount % 10000;
  return `${Math.floor(amount / 10000)}억${rest ? ` ${rest.toLocaleString("ko-KR")}` : ""}`;
}

/** 14.0억 */
export const roughPrice = (amount: number) => `${(amount / 10000).toFixed(1)}억`;
