import type { AreaDetail, AreaType, ComplexDetail, Deal, FairMonth, Judgement } from "./complexDetail";
import type { Home } from "./homes";

// 단지 패널의 예시 데이터입니다. 실제 거래가 아니라, 정해진 규칙으로 만든 값입니다(새로고침해도 늘 같습니다).
// 가장 최근 거래의 가격은 homes.ts의 price와 같아서, 지도 말풍선과 패널의 숫자가 서로 맞습니다.
// 단지 상세 API를 연결하면 이 파일은 지워도 됩니다.

const FIRST_YEAR = 2018;
const LAST = { year: 2026, month: 11 };

/** 이번 달 AI 적정가(만원) 예시. 34평 기준 */
const fairNow: Record<string, number> = {
  tower: 37400, mapo: 218600, helio: 223000, eunma: 205000, samsung: 108700, xi: 143500, raemian: 161000, prugio: 100000,
};

/** 단지마다 있는 평형 예시: [평, 전용면적] */
const basicAreas: [number, number][] = [[24, 59.92], [34, 84.97]];
const areasOf: Record<string, [number, number][]> = {
  mapo: [[24, 59.96], [34, 84.89], [46, 114.72]],
  helio: [[17, 39.12], [24, 59.96], [34, 84.98], [42, 110.44]],
  eunma: [[31, 76.79], [34, 84.43]],
};
// 값이 없을 때의 화면을 확인하기 위한 예시
const noRecentDeals = "helio-17"; // 헬리오시티 17평: 최근 3개월 거래 없음
const noFairPrice = "mapo-46"; // 마포래미안푸르지오 46평: AI 적정가 없음

/** 해마다 1월의 시세가 지금의 몇 배였는지 (예시) */
const trend = [0.52, 0.56, 0.62, 0.74, 0.86, 0.76, 0.8, 0.88, 0.95, 1.01];

/** 같은 이름이면 늘 같은 순서로 0~1 사이의 숫자를 주는 함수 */
function randomOf(name: string) {
  let seed = 7;
  for (const letter of name) seed = (Math.imul(seed, 31) + letter.charCodeAt(0)) >>> 0;
  return () => {
    seed = (seed + 0x6d2b79f5) >>> 0;
    let value = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    value = (value + Math.imul(value ^ (value >>> 7), 61 | value)) ^ value;
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

const two = (value: number) => String(value).padStart(2, "0");
const round100 = (value: number) => Math.round(value / 100) * 100;

function judge(amount: number, { low, high }: FairMonth): Judgement {
  if (amount > high) return "비쌈";
  return amount < low ? "저렴" : "적정";
}

function makeArea(home: Home, area: AreaType, exactM2: number): AreaDetail {
  const random = randomOf(area.id);
  const current = fairNow[home.id] * (exactM2 / 84.9);
  const months: FairMonth[] = [];
  const deals: Deal[] = [];

  function addDeal(day: number, amount: number, month: FairMonth) {
    const known = area.id !== noFairPrice;
    deals.push({
      id: `${area.id}-${deals.length}`,
      date: `${month.ym}.${two(day)}`,
      amount,
      m2: exactM2,
      dong: `${101 + Math.floor(random() * 12)}동`,
      floor: 2 + Math.floor(random() * 22),
      gapPct: known ? Math.round(((amount - month.fair) / month.fair) * 1000) / 10 : null,
      judgement: known ? judge(amount, month) : null,
    });
  }

  for (let year = FIRST_YEAR; year <= LAST.year; year++) {
    for (let index = 0; index < 12; index++) {
      if (year === LAST.year && index >= LAST.month) break;
      const last = year === LAST.year && index === LAST.month - 1;
      const from = trend[year - FIRST_YEAR];
      const ratio = last ? 1 : from + ((trend[year - FIRST_YEAR + 1] - from) * index) / 12;
      const fair = round100(area.isDefault && last ? fairNow[home.id] : current * ratio);
      const month = { ym: `${year}.${two(index + 1)}`, fair, low: round100(fair * 0.93), high: round100(fair * 1.07) };
      months.push(month);

      const recent = year === LAST.year && index >= LAST.month - 3;
      if (area.id === noRecentDeals && recent) continue;
      if (last) {
        addDeal(11, round100(fair * (0.98 + random() * 0.06)), month);
        addDeal(20, area.isDefault ? home.price : round100(fair * (0.9 + random() * 0.2)), month);
        continue;
      }
      const days = Array.from({ length: Math.floor(random() * 3.4) }, () => 1 + Math.floor(random() * 28)).sort((a, b) => a - b);
      for (const day of days) addDeal(day, round100(fair * (0.9 + (random() + random()) * 0.1)), month);
    }
  }

  const latest3 = deals.filter((deal) => deal.date >= `${LAST.year}.${two(LAST.month - 2)}`);
  return {
    average: latest3.length ? {
      amount: round100(latest3.reduce((sum, deal) => sum + deal.amount, 0) / latest3.length),
      count: latest3.length,
      reliability: "높음", // 기준을 아직 받지 못해 글자만 넣어 둔 임시 값
      ym: `${LAST.year}.${LAST.month}`,
    } : null,
    deals: deals.reverse(),
    fairMonths: area.id === noFairPrice ? [] : months,
  };
}

const made = new Map<string, ComplexDetail>();

/** 예시 단지의 패널 값. 한 번 만든 값은 보관해 두고 다시 씁니다. */
export function sampleDetail(home: Home): ComplexDetail {
  const saved = made.get(home.id);
  if (saved) return saved;
  const byArea: Record<string, AreaDetail> = {};
  const areas = (areasOf[home.id] ?? basicAreas).map(([pyeong, exactM2]) => {
    const area = { id: `${home.id}-${pyeong}`, pyeong, m2: Math.floor(exactM2), isDefault: pyeong === 34 };
    byArea[area.id] = makeArea(home, area, exactM2);
    return area;
  });
  const detail = { areas, byArea };
  made.set(home.id, detail);
  return detail;
}
