import type { AreaDetail } from "./complexDetail";

// 시세 그래프의 위치 계산. 위쪽은 가격, 아래쪽은 거래량이고 두 칸이 같은 가로축(월)을 씁니다.
export const size = { width: 467, height: 258 };
export const plot = { left: 48, right: 463, top: 10, bottom: 180 };
export const volume = { top: 196, bottom: 230 };

/** 3년·5년·전체 버튼. years는 올해를 포함한 햇수이고, null이면 전체입니다. */
export const chartModes = [
  { label: "3년", years: 3 },
  { label: "5년", years: 5 },
  { label: "전체", years: null },
];

export type ChartMonth = { ym: string; x: number; deals: number; median: number | null; fair: number | null; low: number | null; high: number | null };

const yearOf = (text: string) => Number(text.slice(0, 4));
const monthOf = (text: string) => Number(text.slice(5, 7));

function medianOf(values: number[]) {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}

/** 가로선 사이의 간격(만원). 가로선이 5개를 넘지 않는 가장 작은 간격을 고릅니다. */
function stepOf(range: number) {
  const steps = [1000, 2000, 5000, 10000, 20000, 50000, 100000, 200000];
  return steps.find((step) => range / step <= 4) ?? 500000;
}

const axisLabel = (value: number) => (value === 0 ? "0" : `${Number((value / 10000).toFixed(1))}억`);

/** 실거래와 AI 적정가를 그래프에 그릴 위치로 바꿉니다. 그릴 값이 없으면 null입니다. */
export function buildChart({ deals, fairMonths }: AreaDetail, modeIndex: number) {
  const dates = [...deals.map((deal) => deal.date), ...fairMonths.map((month) => month.ym)].sort();
  if (!dates.length) return null;
  const lastYear = yearOf(dates[dates.length - 1]);
  const { years } = chartModes[modeIndex];
  const fromYear = years ? lastYear - years + 1 : yearOf(dates[0]);

  const shownDeals = deals.filter((deal) => yearOf(deal.date) >= fromYear);
  const shownFair = fairMonths.filter((month) => yearOf(month.ym) >= fromYear);
  const values = [...shownDeals.map((deal) => deal.amount), ...shownFair.flatMap((month) => [month.low, month.high])];
  if (!values.length) return null;

  // 세로: 가격
  const lowest = Math.min(...values);
  const highest = Math.max(...values);
  const step = stepOf(highest - lowest || highest * 0.1);
  const min = Math.floor(lowest / step) * step;
  const max = Math.max(min + step, Math.ceil(highest / step) * step);
  const yOf = (value: number) => plot.bottom - ((value - min) / (max - min)) * (plot.bottom - plot.top);
  const axis = Array.from({ length: Math.round((max - min) / step) + 1 }, (_, index) => {
    const value = min + step * index;
    return { label: axisLabel(value), y: yOf(value) };
  });

  // 가로: 한 달이 한 칸
  const slots = (lastYear - fromYear + 1) * 12;
  const slot = (plot.right - plot.left) / slots;
  const slotOf = (ym: string) => (yearOf(ym) - fromYear) * 12 + monthOf(ym) - 1;
  const centerOf = (index: number) => plot.left + (index + 0.5) * slot;

  const amounts = new Map<string, number[]>();
  for (const deal of shownDeals) {
    const ym = deal.date.slice(0, 7);
    amounts.set(ym, [...(amounts.get(ym) ?? []), deal.amount]);
  }
  const fairOf = new Map(shownFair.map((month) => [month.ym, month]));
  const lastSlot = slotOf(dates[dates.length - 1]);
  const months: ChartMonth[] = Array.from({ length: lastSlot + 1 }, (_, index) => {
    const ym = `${fromYear + Math.floor(index / 12)}.${String((index % 12) + 1).padStart(2, "0")}`;
    const prices = amounts.get(ym) ?? [];
    const fair = fairOf.get(ym);
    return { ym, x: centerOf(index), deals: prices.length, median: medianOf(prices), fair: fair?.fair ?? null, low: fair?.low ?? null, high: fair?.high ?? null };
  });

  const line = (points: { x: number; value: number | null }[]) =>
    points.flatMap(({ x, value }) => (value === null ? [] : [`${x.toFixed(1)},${yOf(value).toFixed(1)}`])).join(" ");
  const most = Math.max(1, ...months.map((month) => month.deals));
  const yearGap = lastYear - fromYear > 5 ? 2 : 1;

  return {
    axis,
    months,
    yOf,
    years: Array.from({ length: Math.floor((lastYear - fromYear) / yearGap) + 1 }, (_, index) => {
      const year = fromYear + index * yearGap;
      return { year, x: centerOf((year - fromYear) * 12) };
    }),
    dots: shownDeals.map((deal) => ({ id: deal.id, x: plot.left + (slotOf(deal.date) + Number(deal.date.slice(8, 10)) / 32) * slot, y: yOf(deal.amount) })),
    medianLine: line(months.map(({ x, median }) => ({ x, value: median }))),
    fairLine: line(months.map(({ x, fair }) => ({ x, value: fair }))),
    band: [line(months.map(({ x, high }) => ({ x, value: high }))), line([...months].reverse().map(({ x, low }) => ({ x, value: low })))].join(" ").trim(),
    bars: months.filter((month) => month.deals).map((month) => {
      const height = (month.deals / most) * (volume.bottom - volume.top);
      return { ym: month.ym, x: month.x - (slot * 0.7) / 2, y: volume.bottom - height, width: slot * 0.7, height };
    }),
  };
}
