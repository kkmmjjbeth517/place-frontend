// 챗봇이 찾아 준 단지 카드. 챗봇 창과 기록 화면에서 함께 씁니다.

export type Recommendation = {
  /** 단지 번호(complex_id). 지도 데이터의 단지 번호와 같습니다. */
  id: string;
  /** 국토부 단지 번호(apt_seq). complex_id가 다시 매겨져도 같은 단지를 찾을 수 있게 함께 보관합니다. */
  aptSeq: string | null;
  name: string;
  /** "마포구 노고산동" */
  address: string;
  buildYear: number | null;
  /** 세대수 */
  units: number | null;
  /** 최근 12개월 실거래 요약(만원). areaType은 32㎡대의 32 */
  recent: { areaType: number; trades: number; median: number; min: number; max: number } | null;
  /** 같은 면적대의 가장 최근 거래 한 건 */
  lastDeal: { date: string; amount: number; floor: number | null } | null;
  /** 가까운 역·초등학교·공원과 밤 소음. 자료가 없는 항목은 빠집니다. */
  nearby: { label: string; text: string }[];
  /** 위치가 확인된 단지만 true. 지도에서 열 수 있습니다. */
  onMap: boolean;
};

type Row = Record<string, unknown>;
const asRow = (value: unknown): Row | null => (value && typeof value === "object" && !Array.isArray(value) ? (value as Row) : null);
const asNumber = (value: unknown): number | null => (typeof value === "number" && Number.isFinite(value) ? value : null);

function place(label: string, value: unknown, suffix = "") {
  const row = asRow(value);
  const distance = asNumber(row?.distance_m);
  if (!row?.name || distance === null) return null;
  const name = String(row.name);
  const lines = row.lines ? `(${row.lines})` : "";
  return { label, text: `${name}${suffix && !name.endsWith(suffix) ? suffix : ""}${lines} ${distance.toLocaleString("ko-KR")}m` };
}

/** 챗봇 응답의 listings 한 칸을 화면에서 쓰는 모양으로 바꿉니다. 이름은 챗봇 API(v1)와 같습니다. */
function toRecommendation(value: unknown): Recommendation | null {
  const row = asRow(value);
  if (!row?.complex_id || !row.apt_nm) return null; // 어느 단지인지 모르면 카드를 만들지 않습니다.
  const recent = asRow(row.recent);
  const [areaType, trades, median, min, max] = ["area_type", "trades", "median_amount", "min_amount", "max_amount"].map((key) => asNumber(recent?.[key]));
  const amount = asNumber(row.deal_amount);
  const noise = asRow(row.noise)?.level;
  const nearby = [
    place("지하철역", row.target_station ?? row.nearest_station, "역"),
    place("초등학교", row.nearest_school),
    place("공원", row.nearest_park),
    noise && noise !== "정보 없음" ? { label: "밤 소음", text: String(noise) } : null,
  ].filter((item) => item !== null);
  return {
    id: String(row.complex_id),
    aptSeq: row.apt_seq ? String(row.apt_seq) : null,
    name: String(row.apt_nm),
    address: [row.gu, row.umd].filter(Boolean).join(" "),
    buildYear: asNumber(row.build_year),
    units: asNumber(row.households),
    recent: areaType !== null && trades !== null && median !== null && min !== null && max !== null ? { areaType, trades, median, min, max } : null,
    lastDeal: amount !== null && row.deal_date ? { date: String(row.deal_date).replaceAll("-", "."), amount, floor: asNumber(row.floor) } : null,
    nearby,
    onMap: asNumber(row.lat) !== null && !!row.nearest_station, // 위치가 확인되지 않은 단지는 챗봇이 주변 정보를 비워 보냅니다.
  };
}

/** 순서는 챗봇이 준 그대로입니다. "2번 어때?"처럼 번호로 되물을 수 있어 순서를 바꾸면 안 됩니다. */
export function toRecommendations(data: unknown): Recommendation[] {
  return Array.isArray(data) ? data.map(toRecommendation).filter((item) => item !== null) : [];
}

/** 25450 → "2억 5,450만원" */
export function won(amount: number) {
  const eok = Math.floor(amount / 10000);
  const rest = amount % 10000;
  return `${[eok && `${eok.toLocaleString("ko-KR")}억`, rest && `${rest.toLocaleString("ko-KR")}만`].filter(Boolean).join(" ") || "0"}원`;
}
