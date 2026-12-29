"use client";

import { useState } from "react";
import { kindOf } from "@/lib/aiPrice";
import { placeOf, shortPrice, type Deal } from "@/lib/complexDetail";

const FIRST_ROWS = 5;

/** 그래프 아래 실거래 목록(최신순). 3년·5년·전체 버튼과 상관없이 같은 목록을 보여 줍니다. */
export default function DealTable({ deals }: { deals: Deal[] }) {
  const [all, setAll] = useState(false);
  if (!deals.length) return null;
  const judged = deals.some((deal) => deal.judgement); // AI 판정이 하나도 없으면 판정 칸을 보여 주지 않습니다.
  return (
    <>
      <table className="deals judged" aria-label="실거래 목록">
        <thead><tr><th scope="col">날짜</th><th scope="col">실거래가</th><th scope="col">전용면적</th><th scope="col">위치</th>{judged && <th scope="col">판정</th>}</tr></thead>
        <tbody>
          {(all ? deals : deals.slice(0, FIRST_ROWS)).map((deal) => (
            <tr key={deal.id}>
              <td>{deal.date}</td><td className="deal-price">{shortPrice(deal.amount)}</td><td>{deal.m2}㎡</td><td>{placeOf(deal)}</td>
              {judged && <td>{deal.judgement ? <span className={`judge ${kindOf(deal.judgement)}`}>{deal.judgement}</span> : "-"}</td>}
            </tr>
          ))}
        </tbody>
      </table>
      {deals.length > FIRST_ROWS && (
        <button type="button" className="deals-more" onClick={() => setAll(!all)}>{all ? "접기" : `전체 ${deals.length.toLocaleString("ko-KR")}건 보기`}</button>
      )}
      <p className="deals-note">{judged && "판정은 거래마다 따로 계산한 값이라 그래프의 적정 범위와 다를 수 있습니다. -는 아직 판정이 없는 거래입니다. "}호수는 표시하지 않습니다.</p>
    </>
  );
}
