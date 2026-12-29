"use client";

import { useMemo, useState, type PointerEvent } from "react";
import { buildChart, plot, size, volume } from "@/lib/chart";
import { roughPrice, shortPrice, type AreaDetail } from "@/lib/complexDetail";

const blue = "#2e6bee";
const gray = "#696969";

/** 실거래(점·월 중앙값 선), AI 적정가(점선), 적정 범위(띠), 거래량(막대)을 함께 보여 주는 그래프 */
export default function PriceChart({ detail, modeIndex }: { detail: AreaDetail; modeIndex: number }) {
  const chart = useMemo(() => buildChart(detail, modeIndex), [detail, modeIndex]);
  // 마우스나 키보드로 고른 달. 아무것도 고르지 않았으면 null
  const [picked, setPicked] = useState<number | null>(null);
  if (!chart) return <p className="chart-empty">그래프로 보여 줄 거래가 아직 없어요.</p>;

  const { months } = chart;
  const hasFair = detail.fairMonths.length > 0;
  const month = picked === null ? null : months[picked];
  const lines = month && [
    month.median === null ? "실거래 없음" : `실거래 ${shortPrice(month.median)} (${month.deals}건)`,
    ...(month.fair !== null ? [`AI 적정가 ${shortPrice(month.fair)}`] : []),
    ...(month.low !== null && month.high !== null ? [`적정 범위 ${roughPrice(month.low)}~${roughPrice(month.high)}`] : []),
  ];

  // 마우스 위치에서 가장 가까운 달을 고릅니다.
  function pick(event: PointerEvent<HTMLDivElement>) {
    const box = event.currentTarget.getBoundingClientRect();
    const x = ((event.clientX - box.left) / box.width) * size.width;
    const gap = months.length > 1 ? months[1].x - months[0].x : 1;
    setPicked(Math.max(0, Math.min(months.length - 1, Math.round((x - months[0].x) / gap))));
  }

  return (
    <div className="price-chart">
      <div
        className="price-plot" role="group" aria-label="실거래가와 AI 적정가 추이" style={{ width: size.width, height: size.height }}
        onPointerDown={pick} onPointerMove={pick} onPointerLeave={(event) => { if (event.pointerType === "mouse") setPicked(null); }}
      >
        <svg viewBox={`0 0 ${size.width} ${size.height}`} aria-hidden="true">
          {chart.axis.map(({ label, y }) => (
            <g key={label}><line x1={plot.left} x2={plot.right} y1={y} y2={y} stroke="#e5e5e5" /><text x={plot.left - 8} y={y + 4} textAnchor="end">{label}</text></g>
          ))}
          <polygon points={chart.band} fill={gray} fillOpacity=".14" stroke="none" />
          {chart.dots.map(({ id, x, y }) => <circle key={id} cx={x} cy={y} r="2.5" fill={blue} fillOpacity=".35" stroke="none" />)}
          <polyline points={chart.fairLine} stroke={gray} strokeWidth="1.5" strokeDasharray="5 4" strokeLinecap="butt" />
          <polyline points={chart.medianLine} stroke={blue} strokeWidth="2" />

          <text x={plot.left - 8} y={volume.bottom - 10} textAnchor="end">거래량</text>
          {chart.bars.map((bar) => <rect key={bar.ym} x={bar.x} y={bar.y} width={bar.width} height={bar.height} fill="#b9c3d4" stroke="none" />)}
          <line x1={plot.left} x2={plot.right} y1={volume.bottom} y2={volume.bottom} stroke="#dbdbdb" />
          {chart.years.map(({ year, x }) => <text key={year} x={x} y={volume.bottom + 20} textAnchor="middle">{year}</text>)}

          {month && <>
            <line x1={month.x} x2={month.x} y1={plot.top} y2={volume.bottom} stroke="#808080" />
            {month.fair !== null && <circle cx={month.x} cy={chart.yOf(month.fair)} r="4" fill={gray} stroke="#fff" strokeWidth="2" />}
            {month.median !== null && <circle cx={month.x} cy={chart.yOf(month.median)} r="4.5" fill={blue} stroke="#fff" strokeWidth="2" />}
          </>}
        </svg>
        {month && lines && (
          // 세로선이 왼쪽 절반에 있으면 오른쪽에, 오른쪽 절반에 있으면 왼쪽에 놓아 선을 가리지 않게 합니다.
          <div className="price-tip" style={month.x < size.width / 2 ? { left: month.x + 12 } : { right: size.width - month.x + 12 }}>
            <b>{month.ym}</b>{lines.map((text) => <span key={text}>{text}</span>)}
          </div>
        )}
        {/* 키보드(Tab, 화살표)로도 달을 고를 수 있게 하는 보이지 않는 막대 */}
        <input
          type="range" min="0" max={months.length - 1} value={picked ?? months.length - 1} aria-label="시세 기준 월"
          aria-valuetext={month && lines ? `${month.ym} ${lines.join(", ")}` : months[months.length - 1].ym}
          onFocus={() => setPicked((now) => now ?? months.length - 1)} onBlur={() => setPicked(null)}
          onChange={(event) => setPicked(Number(event.target.value))}
        />
      </div>
      <ul className="price-legend">
        <li><i className="key-dot" />개별 실거래</li>
        <li><i className="key-line" />실거래 월 중앙값</li>
        {hasFair && <><li><i className="key-dash" />AI 적정가</li><li><i className="key-band" />적정 범위 (하한~상한)</li></>}
      </ul>
    </div>
  );
}
