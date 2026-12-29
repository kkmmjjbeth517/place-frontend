import { useSyncExternalStore } from "react";
import type { Judgement } from "./complexDetail";
import { findHome, homes, searchHomes, type Home } from "./homes";

// ───────────── 백엔드와 맞추는 곳 ─────────────
// 지금은 실거래 데이터 서버(ibang-data-server)의 주소와 이름에 맞춰져 있습니다.
// 백엔드의 이름이 다르면 여기(COMPLEXES_PATH, toHome)와 complexDetail.ts의 toDetail만 고치면 됩니다.

const judgements: Judgement[] = ["비쌈", "적정", "저렴"];

/** 단지 API 주소. NEXT_PUBLIC_API_URL 뒤에 붙습니다. 지도 영역은 /complexes?swLat=…, 검색은 /complexes/search?q=…, 단지 하나는 /complexes/단지id */
const COMPLEXES_PATH = "/complexes";

/** 백엔드가 준 단지 하나(row)를 화면에서 쓰는 모양으로 바꿉니다. 오른쪽의 row.이름을 백엔드가 쓰는 이름으로 맞춰 주세요. */
function toHome(row: Record<string, unknown>): MapHome | null {
  const id = row.id;
  const name = row.name;
  const lat = toNumber(row.lat); // 위도
  const lng = toNumber(row.lng); // 경도
  const price = toNumber(row.price); // 실거래가(만원)
  const address = typeof row.address === "string" ? row.address : ""; // "서울특별시 강동구 천호동 528"
  const gapPct = toNumber(row.gapPct); // AI 적정가와의 차이(%). 비싸면 +, 싸면 -. 없으면 null
  const judgement = judgements.find((word) => word === row.judgement) ?? null; // "비쌈", "적정", "저렴". 없으면 null

  // 이름, 위치, 실거래가 중 하나라도 없으면 말풍선을 띄우지 않습니다.
  if (id == null || !name || lat === null || lng === null || !price) return null;
  return {
    id: String(id), name: String(name), lat, lng, price, gapPct, judgement, live: true,
    district: address.replace(/^서울특별시\s*/, ""),
    dealMonth: typeof row.dealDate === "string" ? row.dealDate.slice(2, 7) : null, // price를 거래한 달. "2026.09.08" → "26.09"
    oldDeal: typeof row.oldDeal === "string" ? row.oldDeal : null, // 최근 12개월 동안 거래가 없는 평형이면 마지막 거래 달
    station: "", units: "", rate: "",
  };
}
// ──────────────────────────────────────────

export type MapHome = Home & {
  /** 백엔드에서 받은 단지면 true. homes.ts의 예시 단지에는 없습니다. */
  live?: boolean;
  /** AI 적정가와의 차이(%)와 판정. 백엔드가 준 값을 그대로 씁니다. */
  gapPct?: number | null;
  judgement?: Judgement | null;
  /** price를 거래한 달("26.09"). 판정이 있는 가장 최근 거래라 요즘 달이 아닐 수 있어 말풍선에 함께 적습니다. */
  dealMonth?: string | null;
  /** 말풍선 평형이 최근 12개월 동안 거래가 없으면 마지막으로 거래한 달("2019.04"). 오래된 판정을 지금 시세처럼 보이지 않게 말풍선에서 판정을 뺍니다. */
  oldDeal?: string | null;
};

export type MapBounds = {
  swLat: number; // 남서쪽(왼쪽 아래) 위도
  swLng: number; // 남서쪽 경도
  neLat: number; // 북동쪽(오른쪽 위) 위도
  neLng: number; // 북동쪽 경도
  level: number; // 확대 단계 (작을수록 확대)
};

const API_URL = (process.env.NEXT_PUBLIC_API_URL ?? "").trim().replace(/\/+$/, "");

/** 백엔드 주소가 있으면 true. 없으면 homes.ts의 예시 단지로 동작합니다. */
export const hasApi = API_URL !== "";

/** 숫자나 "37.53" 같은 숫자 글자를 숫자로 바꿉니다. 값이 없으면 null입니다. */
function toNumber(value: unknown): number | null {
  if (value === null || value === undefined || value === "") return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

// 지금 지도에 띄울 단지와, 지금까지 받은 모든 단지(누른 단지를 지도 밖에서도 찾기 위해 보관)
const nothing: MapHome[] = [];
let shown: MapHome[] = hasApi ? nothing : homes;
const received = new Map<string, MapHome>();
const listeners = new Set<() => void>();
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};

/** 백엔드가 준 단지 하나를 보관해, 지도 밖에 있어도 id로 찾을 수 있게 합니다. */
function remember(row: Record<string, unknown>): MapHome | null {
  const home = toHome(row);
  if (home) received.set(home.id, home);
  return home;
}

/** 단지 하나를 보관하고, 그 단지를 기다리던 화면을 다시 그립니다. */
export function rememberAndShow(row: Record<string, unknown>) {
  remember(row);
  listeners.forEach((listener) => listener());
}

/** 백엔드에 물어보고 JSON을 받습니다. path는 "/CX008597"처럼 COMPLEXES_PATH 뒤에 붙는 부분입니다. */
export async function getComplexes(path: string, signal?: AbortSignal): Promise<unknown> {
  const response = await fetch(`${API_URL}${COMPLEXES_PATH}${path}`, { signal });
  if (!response.ok) throw new Error(`단지 API 오류: ${response.status}`);
  return response.json();
}

function show(data: unknown) {
  if (!Array.isArray(data)) throw new Error("단지 API 응답이 목록([ ... ])이 아닙니다.");
  shown = data.map(remember).filter((home) => home !== null);
  if (shown.length < data.length) console.warn(`단지 ${data.length}개 중 ${data.length - shown.length}개는 이름, 위치, 실거래가가 없어 띄우지 않았습니다.`);
  listeners.forEach((listener) => listener());
}

/** 지도에 말풍선으로 띄울 단지 목록. 새 목록을 받으면 화면이 저절로 바뀝니다. */
export const useMapHomes = () => useSyncExternalStore(subscribe, () => shown, () => (hasApi ? nothing : homes));

/** id로 단지를 찾습니다. 백엔드에서 받은 단지를 먼저 보고, 없으면 예시 단지에서 찾습니다. */
export const useMapHome = (id: string | null): MapHome | null =>
  useSyncExternalStore(subscribe, () => (id ? received.get(id) : undefined) ?? findHome(id) ?? null, () => findHome(id) ?? null);

/** 단지 검색. 백엔드가 있으면 지도에 없는 단지까지 서울 전체에서 찾습니다. */
export async function searchMapHomes(value: string, signal?: AbortSignal): Promise<MapHome[]> {
  if (!hasApi) return searchHomes(value);
  if (!value.trim()) return [];
  const data = await getComplexes(`/search?${new URLSearchParams({ q: value })}`, signal);
  return Array.isArray(data) ? data.map(remember).filter((home) => home !== null) : [];
}

let timer: ReturnType<typeof setTimeout> | undefined;
let controller: AbortController | undefined;
let failed = false;

/** 지도가 멈추고 0.3초 뒤에 그 영역의 단지를 한 번만 요청합니다. 실패하면 떠 있던 말풍선을 그대로 둡니다. */
export function requestHomesInBounds(bounds: MapBounds, onError: () => void) {
  if (!hasApi) return;
  clearTimeout(timer);
  controller?.abort(); // 이전 요청은 취소
  timer = setTimeout(async () => {
    const { signal } = (controller = new AbortController());
    const query = new URLSearchParams(Object.entries(bounds).map(([key, value]) => [key, String(value)]));
    try {
      show(await getComplexes(`?${query}`, signal));
      failed = false;
    } catch (error) {
      if (signal.aborted) return;
      console.error(error);
      if (!failed) onError(); // 지도를 움직일 때마다 알림이 반복되지 않게 처음 한 번만 알립니다.
      failed = true;
    }
  }, 300);
}
