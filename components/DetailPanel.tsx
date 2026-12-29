"use client";

import { useState, type CSSProperties } from "react";
import { useApp } from "./AppProvider";
import DealTable from "./DealTable";
import HeroRoadview from "./HeroRoadview";
import Icon from "./Icon";
import PriceChart from "./PriceChart";
import ToggleGroup from "./ToggleGroup";
import { toAiDiff } from "@/lib/aiPrice";
import { chartModes } from "@/lib/chart";
import { areaLabel, defaultArea, getSampleDetail, loadComplexDetail, roughPrice, shortPrice, useLiveDetail } from "@/lib/complexDetail";
import { addressOf, homeHref, imageOf } from "@/lib/homes";
import { hasApi, type MapHome } from "@/lib/mapApi";

type Props = {
  /** 보고 있는 단지. 백엔드를 쓰는데 아직 고른 단지가 없으면 null */
  home: MapHome | null;
  open: boolean;
  chartMode: number;
  onChartMode: (index: number) => void;
};

const guide: CSSProperties = { padding: "40px 26px", lineHeight: 1.6, color: "#787878" };

/** 왼쪽 단지 정보 패널. 단지를 새로 열면 평형·스크롤이 처음으로 돌아갑니다(HomeScreen의 key). */
export default function DetailPanel({ home, open, chartMode, onChartMode }: Props) {
  return (
    <aside id="detail" aria-label="단지 정보" hidden={!open}>
      {home ? <HomeDetail home={home} open={open} chartMode={chartMode} onChartMode={onChartMode} /> : (
        <div id="detail-scroll"><p style={guide}>지도에서 아파트 말풍선을 누르면<br />단지 정보가 여기에 나와요.</p></div>
      )}
    </aside>
  );
}

type HomeDetailProps = { home: MapHome; open: boolean; chartMode: number; onChartMode: (index: number) => void };

/** 고른 단지의 사진·가격·그래프. 백엔드 단지(home.live)는 평형·그래프·실거래 목록을 받는 동안 말풍선의 가격만 먼저 보여 줍니다. */
function HomeDetail({ home, open, chartMode, onChartMode }: HomeDetailProps) {
  const { notice, openPopup, savedIds, toggleSave } = useApp();
  const saved = savedIds.includes(home.id);
  const live = useLiveDetail(home.id);
  const detail = home.live ? live.detail : getSampleDetail(home);
  const [pickedArea, setPickedArea] = useState<string | null>(null); // 직접 고르기 전에는 처음 평형
  const areaId = pickedArea ?? (detail && defaultArea(detail).id);
  const area = detail && areaId ? detail.byArea[areaId] : null;
  const average = area?.average;
  // AI 비교는 판정이 있는 거래 중 가장 최근 1건을, 그 거래를 한 달의 적정가와 비교한 값입니다.
  // 적정가가 아직 나오지 않은 최근 달의 거래는 판정이 없어, 어느 달의 거래를 비교했는지 함께 적습니다.
  const latest = area?.deals[0];
  const judged = area?.deals.find((deal) => deal.gapPct !== null && deal.judgement);
  const compared = judged ?? latest;
  const waiting = !!judged && judged !== latest;
  const fair = compared && area?.fairMonths.find((month) => compared.date.startsWith(month.ym));
  const diff = area ? toAiDiff(judged?.gapPct, judged?.judgement) : toAiDiff(home.gapPct, home.judgement);

  function save() {
    // 북마크 화면은 아직 예시 단지만 보여 줄 수 있습니다.
    if (home.live) notice("이 단지의 북마크는 아직 준비 중입니다.");
    else toggleSave(home.id);
  }

  function share() {
    openPopup("단지 공유", <>
      <p>아래 주소를 복사해 공유하세요. localhost 주소는 같은 PC에서만 열립니다.</p>
      <input readOnly aria-label="단지 주소" value={`${location.origin}${homeHref(home.id)}`} onFocus={(event) => event.target.select()} />
    </>);
  }

  function showMore() {
    openPopup(home.name, <>
      <p>{addressOf(home)}</p>
      <p>1979년 8월 입주 · 4,424세대<br />용적률 204% · 건폐율 20%</p>
      {latest && <p>최근 실거래가(예시): {shortPrice(latest.amount)}</p>}
    </>);
  }

  const heroStyle = {
    "--picture": home.live ? "none" : `url("${imageOf(home.hero)}")`,
    "--shade": home.shaded ? "linear-gradient(transparent, transparent)" : "linear-gradient(rgba(0,0,0,.25), rgba(0,0,0,.25))",
    position: "relative",
    paddingBottom: 44, // 로드뷰 아래쪽의 카카오 로고를 글자가 가리지 않게 띄웁니다.
  } as CSSProperties;

  // 글자는 로드뷰 위에 보이되, 마우스는 통과시켜 글자 위에서도 로드뷰를 돌릴 수 있게 합니다.
  const heroText: CSSProperties = { position: "relative", zIndex: 1, pointerEvents: "none", textShadow: "0 1px 6px rgba(0,0,0,.75)" };

  return (
    <div id="detail-scroll">
      <div className="hero" style={heroStyle}>
        <HeroRoadview lat={home.lat} lng={home.lng} open={open} />
        <h1 style={heroText}>{home.name}</h1>
        {home.district && <p style={heroText}>{addressOf(home)}</p>}
      </div>
      <div className="facts">
        <div className="actions">
          <button type="button" id="save" aria-label={saved ? "북마크 해제" : "북마크 추가"} aria-pressed={saved} onClick={save}><Icon name="bookmark" size={28} /></button>
          <button type="button" id="share" aria-label="단지 공유" onClick={share}><Icon name="upload" size={28} /></button>
        </div>
        <div id="summary">
          {hasApi && !home.live && <p className="price-note">예시 단지예요. 아래 숫자는 실제 실거래가가 아니에요.</p>}
          {home.rebuild && (
            <div className="rebuild-info">
              <div className="specs"><p>1979.8 입주</p><p>4,424세대</p><p>용적률 204% / 건폐율 20%</p></div>
              <button type="button" id="more" onClick={showMore}>자세히 보기</button>
            </div>
          )}
          <p className="price-title">{detail ? "최근 3개월 실거래가 평균" : "최근 실거래가"}</p>
          <div className="price-row">
            {detail && !average ? <p className="price none">거래 없음</p> : <p className="price">{shortPrice(average?.amount ?? home.price)}</p>}
            {detail && areaId && (
              <select id="area" aria-label="평형 선택" value={areaId} onChange={(event) => setPickedArea(event.target.value)}>
                {detail.areas.map((option) => <option key={option.id} value={option.id}>{areaLabel(option)}</option>)}
              </select>
            )}
          </div>
          {average && <p className="price-note">{average.count}건 거래{average.reliability && ` · 신뢰도 ${average.reliability}`} · {average.ym} 기준</p>}
          {!average && latest && <p className="price-note">가장 최근 거래는 {latest.date.slice(0, 7)}이에요.</p>}
        </div>
      </div>
      <div className="analysis">
        {diff ? (
          <h2 id="insight">
            {waiting && judged ? `${judged.date.slice(0, 7)} 거래가는` : "최근 거래가는"} AI 적정가{diff.gapPct === 0 ? "와" : "보다"}<br />
            {diff.gapPct === 0 ? "같게 거래됐어요" : <><strong className={diff.kind}>{Math.abs(diff.gapPct)}%</strong>{diff.gapPct > 0 ? "높게" : "낮게"} 거래됐어요</>}
            <span className={`judge ${diff.kind}`}>{diff.judgement}</span>
          </h2>
        ) : latest && <h2 id="insight">이 평형은 아직 AI 적정가가 없어요.</h2>}
        {compared && (
          <p className="insight-note">
            <span>{compared.date.slice(0, 7)} 실거래 {shortPrice(compared.amount)}{fair && " · "}</span>
            {fair && <><span>AI 적정가 {shortPrice(fair.fair)} · </span><span>적정 범위 {roughPrice(fair.low)}~{roughPrice(fair.high)}</span></>}
          </p>
        )}
        {fair && diff && <p className="insight-note">퍼센트와 판정은 거래마다 따로 계산한 값이라, 위 금액을 바로 비교한 것과 다를 수 있어요.</p>}
        {waiting && latest && <p className="insight-note">가장 최근 거래({latest.date.slice(0, 7)}, {shortPrice(latest.amount)})는 아직 AI 판정 전이에요.</p>}
        {!area ? live.status === "failed" ? (
          <p style={guide}>실거래 목록을 불러오지 못했어요.<br /><button type="button" style={{ color: "#2e6bee", textDecoration: "underline" }} onClick={() => loadComplexDetail(home.id)}>다시 불러오기</button></p>
        ) : <p style={guide}>실거래 목록을 불러오는 중이에요.</p> : <>
          <PriceChart key={`${chartMode}-${areaId}`} detail={area} modeIndex={chartMode} />
          <ToggleGroup id="periods" className="periods" label="시세 그래프 기간" options={chartModes.map((mode) => mode.label)} value={chartMode} onChange={onChartMode} />
          <DealTable key={areaId} deals={area.deals} />
        </>}
      </div>
    </div>
  );
}
