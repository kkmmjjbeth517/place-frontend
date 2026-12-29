import type { CSSProperties } from "react";
import { aiDiffOf } from "@/lib/aiPrice";
import { shortPrice } from "@/lib/complexDetail";
import { formatPrice } from "@/lib/homes";
import type { MapHome } from "@/lib/mapApi";

type Props = { home: MapHome; onSelect: (id: string) => void; transform?: string };

// 단지 이름이 말풍선보다 길면 끝을 "…"로 줄입니다.
const longName: CSSProperties = { right: 14, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" };

const dealMonth: CSSProperties = { position: "absolute", right: 14, top: 16, fontSize: 13, lineHeight: "16px", color: "#787878" };

/** 지도 위 말풍선. 지도 그림과 카카오 지도에서 함께 씁니다. */
export default function Marker({ home, onSelect, transform }: Props) {
  const price = home.price < 10000 ? shortPrice(home.price) : formatPrice(home.price); // 1억이 안 되면 "9,500만"
  const diff = home.oldDeal ? null : aiDiffOf(home); // 1년 넘은 거래는 판정을 보여 주지 않습니다.
  // "12.3% 저렴"처럼 문구가 길면 가격과 겹치지 않게 말풍선을 넓힙니다.
  const month = home.dealMonth ? `${home.dealMonth} 거래` : null;
  const width = Math.max(home.art?.w ?? 219, month ? 240 : diff && diff.label.length > 6 ? 240 : 0);
  return (
    <button
      type="button"
      className="marker"
      style={{ width, transform, "--tip": `${width / 2}px` } as CSSProperties}
      aria-label={`${home.name} ${price}${diff ? ` AI 적정가 대비 ${diff.label}` : ""}${month ? ` ${month}` : ""}`}
      onClick={() => onSelect(home.id)}
    >
      <span className="m-name" style={month ? { ...longName, right: 82 } : longName}>{home.name}</span>
      <span className="m-price">{price}</span>{diff && <span className={`m-rate ${diff.kind}`}>{diff.label}</span>}{month && <span style={dealMonth}>{month}</span>}
    </button>
  );
}
