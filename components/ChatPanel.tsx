"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent } from "react";
import Answer from "./Answer";
import { useApp } from "./AppProvider";
import Icon from "./Icon";

/** 답변을 기다리는 표시. 단지 찾기는 1초 안에 끝나므로, 길어질 때만 안내를 덧붙입니다. */
function Waiting({ onStop }: { onStop: () => void }) {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setSlow(true), 4000);
    return () => clearTimeout(timer);
  }, []);
  return (
    <div className="chat-wait">
      <i aria-hidden="true" />답변을 쓰고 있어요.
      <button type="button" className="chat-action" onClick={onStop}>그만 기다리기</button>
      {slow && <small>대출·정책 질문은 1~2분 정도 걸릴 수 있어요. 챗봇을 닫아도 답변은 계속 써요.</small>}
    </div>
  );
}

export default function ChatPanel({ onClose }: { onClose: () => void }) {
  const { active, ask, consultations, notice, openLogin, user, setActive, setSelected, setUnread, stopWaiting, waiting } = useApp();
  const [menuOpen, setMenuOpen] = useState(false);
  const [question, setQuestion] = useState("");
  const head = useRef<HTMLDivElement>(null);
  const messages = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const consultation = consultations[active];
  const turnCount = consultation?.turns.length ?? 0;

  useEffect(() => input.current?.focus(), []);

  // 답이 길 수 있어 맨 아래가 아니라 마지막 질문이 맨 위에 오게 합니다. 기다리는 중이면 맨 아래로 내립니다.
  const waitingQuestion = waiting?.question;
  useEffect(() => {
    const element = messages.current;
    const last = element?.querySelector(":scope > div:last-child");
    if (element && last) element.scrollTop += last.getBoundingClientRect().top - element.getBoundingClientRect().top - 25;
  }, [active, turnCount, waitingQuestion]);

  useEffect(() => {
    const onClick = (event: MouseEvent) => {
      if (!head.current?.contains(event.target as Node)) setMenuOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || document.querySelector("dialog[open]")) return;
      if (menuOpen) setMenuOpen(false);
      else onClose();
    };
    document.addEventListener("click", onClick);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("click", onClick);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [menuOpen, onClose]);

  function openConsultation(index: number) {
    setActive(index);
    if (index >= 0) setSelected(index);
    setMenuOpen(false);
    setQuestion("");
    input.current?.focus();
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    const text = question.trim();
    if (!text) return notice("질문을 입력해 주세요.");
    if (ask(text)) setQuestion("");
  }

  return (
    <aside id="chat" aria-label="AI 이방저방 중개사">
      <div className="chat-head" ref={head}>
        <button type="button" id="close-chat" aria-label="챗봇 닫기" onClick={onClose}><Icon name="x" size={30} /></button>
        <h2>AI 이방저방 중개사</h2>
        <button type="button" id="chat-menu" aria-label="대화 메뉴" aria-expanded={menuOpen} aria-controls="threads" onClick={() => setMenuOpen(!menuOpen)}><Icon name="menu" size={24} /></button>
        <div id="threads" hidden={!menuOpen}>
          <button type="button" onClick={() => openConsultation(-1)}>+ 새 대화</button>
          <Link href="/history" onClick={() => { if (user === null) openLogin("로그인이 필요해요. 로그인하면 내 상담 기록을 볼 수 있어요."); }}>대화 기록 전체 보기</Link>
          {consultations.map((item, i) => (
            <button type="button" key={i} aria-current={i === active || undefined} onClick={() => openConsultation(i)}>{item.title}</button>
          )).reverse()}
        </div>
      </div>
      <div id="messages" role="log" aria-label="대화 내용" ref={messages}>
        {consultation?.turns.map((turn, i) => (
          <div key={i}>
            <p className="question">{turn.q}</p>
            {/* 답변의 단지 링크로 챗봇을 벗어나면 챗봇 버튼에 노란 알림이 깜빡입니다. */}
            <div className="reply"><Answer turn={turn} onOpenHome={() => setUnread(true)} onPick={i === turnCount - 1 && !waiting ? ask : undefined} /></div>
          </div>
        ))}
        {waiting && (
          <div>
            <p className="question">{waiting.question}</p>
            <div className="reply">
              {waiting.error ? (
                <><p>{waiting.error}</p><button type="button" className="chat-action" onClick={() => ask(waiting.question)}>다시 시도</button></>
              ) : <Waiting onStop={stopWaiting} />}
            </div>
          </div>
        )}
        {!consultation && !waiting && (
          <div className="reply"><p>{"어떤 단지를 알아보고 계신가요?\n단지 이름이나 지역을 입력해 주세요."}</p></div>
        )}
      </div>
      <div className="chat-foot">
        <p id="when">{consultation ? `${consultation.date} 대화` : "새 대화"}</p>
        <form id="compose" onSubmit={submit}>
          <input
            id="question" ref={input} required maxLength={400} aria-label="질문 입력" placeholder="관심 있는 단지 이름을 입력해 주세요" autoComplete="off"
            value={question} onChange={(event) => setQuestion(event.target.value)}
          />
          <button type="submit" aria-label="질문 보내기"><Icon name="send" size={30} /></button>
        </form>
        <p className="note">AI 학습 데이터 기반의 답변으로, 실제와 차이가 있을 수 있습니다.</p>
      </div>
    </aside>
  );
}
