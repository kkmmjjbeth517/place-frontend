import "./chat.css";
import HomeLink from "./HomeLink";
import type { Turn } from "@/lib/consultations";
import { hasApi } from "@/lib/mapApi";
import { won, type Recommendation } from "@/lib/recommendations";

/** 가까운 역·학교·공원, 밤 소음. 챗봇 창과 기록 화면의 카드에서 함께 씁니다. */
export function Nearby({ item }: { item: Recommendation }) {
  if (!item.nearby.length) return null;
  return <dl className="pick-near">{item.nearby.map(({ label, text }) => [<dt key={label}>{label}</dt>, <dd key={`${label}-text`}>{text}</dd>])}</dl>;
}

function Card({ item, number, onOpenHome }: { item: Recommendation; number: number; onOpenHome?: () => void }) {
  const meta = [item.address, item.buildYear && `${item.buildYear}년`, item.units && `${item.units.toLocaleString("ko-KR")}세대`].filter(Boolean).join(" · ");
  return (
    <li>
      <b className="pick-name">{number}. {item.name}</b>
      <p className="pick-meta">{meta}</p>
      {item.recent && (
        <p className="pick-price">
          전용 {item.recent.areaType}㎡대 최근 12개월 실거래 {item.recent.trades}건의 중앙값
          <strong>{won(item.recent.median)}</strong>
          {item.recent.min !== item.recent.max && <>최저 {won(item.recent.min)} ~ 최고 {won(item.recent.max)}</>}
        </p>
      )}
      {item.lastDeal && <p className="pick-meta">마지막 거래 {item.lastDeal.date} · {won(item.lastDeal.amount)}{item.lastDeal.floor !== null && ` · ${item.lastDeal.floor}층`}</p>}
      <Nearby item={item} />
      {/* 예시 단지로 켰을 때는(NEXT_PUBLIC_API_URL 없음) 지도에 이 단지가 없어 링크를 숨깁니다. */}
      {hasApi && item.onMap && <HomeLink homeId={item.id} className="home-link" onOpen={onOpenHome}>지도에서 보기</HomeLink>}
    </li>
  );
}

type Props = {
  turn: Turn;
  /** 기록 화면은 단지 카드를 답변 아래에 크게 따로 보여 줘서 false로 둡니다. */
  cards?: boolean;
  onOpenHome?: () => void;
  /** 후보 단지를 골랐을 때 보낼 말("1번")을 받습니다. 지금 고를 수 없으면 넣지 않습니다. */
  onPick?: (message: string) => void;
};

/** 챗봇 답변. 챗봇 패널과 대화기록 화면에서 함께 씁니다. */
export default function Answer({ turn, cards = true, onOpenHome, onPick }: Props) {
  return (
    <>
      <p className="answer">
        {/* 들여 쓴 줄이 길어 다음 줄로 넘어가도 들여쓰기가 유지되게 한 줄씩 나눕니다. */}
        {turn.a.split("\n").map((line, i) => <span key={i} style={{ paddingLeft: `${line.search(/\S|$/) * 0.27}em` }}>{line.trim()}</span>)}
      </p>
      {turn.candidates.length > 0 && (
        <div className="answer-candidates">
          {turn.candidates.map((item, i) => (
            <button type="button" key={item.id} disabled={!onPick} onClick={() => onPick?.(`${i + 1}번`)}>{i + 1}. {item.name}<small>{item.info}</small></button>
          ))}
        </div>
      )}
      {cards && turn.recommendations.length > 0 && (
        <ol className="answer-cards">{turn.recommendations.map((item, i) => <Card key={item.id} item={item} number={i + 1} onOpenHome={onOpenHome} />)}</ol>
      )}
      {hasApi && turn.complex?.onMap && (
        <div className="answer-map"><HomeLink homeId={turn.complex.id} className="home-link" onOpen={onOpenHome}>{turn.complex.name} 지도에서 보기</HomeLink></div>
      )}
      {turn.sources.length > 0 && (
        <div className="answer-sources">
          <b>출처</b>
          {turn.sources.map((source) => (
            <span key={source.number}>
              [{source.number}] {source.url ? <a href={source.url} target="_blank" rel="noreferrer">{source.title}</a> : source.title}
              {source.info && ` (${source.info})`}
            </span>
          ))}
        </div>
      )}
      {turn.warnings.map((text) => <p className="answer-warning" key={text}>※ {text}</p>)}
      {turn.followUps.length > 0 && <p className="answer-ask">{turn.followUps.join("\n")}</p>}
    </>
  );
}
