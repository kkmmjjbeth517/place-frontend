"use client";

import { useRouter } from "next/navigation";
import { Fragment, useRef } from "react";
import Answer, { Nearby } from "./Answer";
import { useApp } from "./AppProvider";
import EmptyState, { LoginNeeded } from "./EmptyState";
import HomeLink from "./HomeLink";
import Icon from "./Icon";
import { hasApi } from "@/lib/mapApi";
import { won, type Recommendation } from "@/lib/recommendations";

function RecommendationCard({ item }: { item: Recommendation }) {
  return (
    <article className="match">
      <div>
        <h4>{item.name}</h4>
        <p className="match-meta">
          {item.address && <span>서울특별시 {item.address}</span>}
          {item.recent && <span>전용 {item.recent.areaType}㎡대</span>}
          {item.units !== null && <span>{item.units.toLocaleString("ko-KR")}세대</span>}
          {item.buildYear !== null && <span>{item.buildYear}년 준공</span>}
        </p>
      </div>
      <div className="match-body">
        <div className="reasons">{item.nearby.length > 0 && <><b>단지 주변</b><Nearby item={item} /></>}</div>
        <div className="match-side">
          {item.recent && (
            <>
              <div className="match-price">최근 12개월 실거래 중앙값<strong>{won(item.recent.median)}</strong></div>
              <p className="match-range">거래 {item.recent.trades}건 · 최저 {won(item.recent.min)} ~ 최고 {won(item.recent.max)}</p>
            </>
          )}
          {hasApi && item.onMap && (
            <div className="match-actions">
              <HomeLink homeId={item.id} className="dark" style={{ flex: 1 }}><Icon name="pin" size={20} />지도에서 보기</HomeLink>
            </div>
          )}
        </div>
      </div>
    </article>
  );
}

export default function HistoryScreen() {
  const router = useRouter();
  const section = useRef<HTMLElement>(null);
  const { user, consultations, selected, setActive, setSelected, setUnread } = useApp();
  const consultation = consultations[selected] ?? consultations.at(0); // 상담이 하나도 없으면 undefined

  /** 챗봇을 엽니다. index가 -1이면 새 대화 */
  function openChat(index: number) {
    setActive(index);
    setUnread(false);
    router.push("/?chat=1");
  }

  return (
    <section id="history" className="page" ref={section}>
      <h1 className="page-title">AI 챗봇 대화 기록</h1>
      {!user ? <LoginNeeded text="로그인하면 지난 상담 기록을 볼 수 있어요." /> : !consultation ? (
        <EmptyState title="아직 상담 기록이 없어요" text="AI 이방저방 중개사와 나눈 대화가 여기에 모여요.">
          <button type="button" className="primary" onClick={() => openChat(-1)}>상담 시작하기</button>
        </EmptyState>
      ) : (
        <div id="report">
          <time className="report-date">{consultation.date} 상담</time>
          <h2 className="report-title">{consultation.title}</h2>
          <button type="button" id="resume" className="primary" onClick={() => openChat(selected)}>상담 이어가기<Icon name="arrow" size={24} /></button>
          {consultation.turns.map((turn, i) => (
            <Fragment key={i}>
              <div className="transcript">
                <div className="q"><h3>Q. 원본 질의</h3><p>{turn.q}</p></div>
                <div className="a">
                  <h3>A. 이방저방 AI 어드바이저 모델 진단 결과</h3>
                  <div className="reply"><Answer turn={turn} cards={false} /></div>
                </div>
              </div>
              {turn.recommendations.length > 0 && (
                <>
                  <h3 className="match-title">AI 매칭 결과: 조건에 맞는 단지 {turn.recommendations.length}곳</h3>
                  {turn.recommendations.map((item) => <RecommendationCard key={item.id} item={item} />)}
                </>
              )}
            </Fragment>
          ))}
          <p className="report-note">대화는 현재 브라우저 탭에만 저장되고, 탭을 닫으면 사라집니다.</p>
        </div>
      )}
    </section>
  );
}
