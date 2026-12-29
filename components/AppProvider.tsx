"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { usePathname, useRouter } from "next/navigation";
import Icon from "./Icon";
import LoginDialog from "./LoginDialog";
import { fetchUser, type User } from "@/lib/auth";
import { createBrowserStore } from "@/lib/browserStore";
import { askChatbot, ChatError } from "@/lib/chatApi";
import { isConsultation, newConsultationId, type Consultation } from "@/lib/consultations";
import { findHome, homeHref } from "@/lib/homes";

// 예시 북마크 3개를 처음부터 보여 줍니다. false로 바꾸면 예시가 사라져 빈 화면을 확인할 수 있습니다.
const SHOW_SAMPLES = true;

// 백엔드의 북마크·기록 API가 생기면 아래 두 저장소를 API 호출로 바꾸면 됩니다.
const bookmarkStore = createBrowserStore<string>(
  "ibjb.favorites", () => localStorage, SHOW_SAMPLES ? ["mapo", "helio", "eunma"] : [],
  (value): value is string => typeof value === "string" && !!findHome(value), true,
);
const consultationStore = createBrowserStore<Consultation>(
  "ibjb.chats", () => sessionStorage, [], isConsultation, true,
);
const noBookmarks: string[] = [];
const storageBlocked = "브라우저 저장이 차단되어 새로고침하면 변경 내용이 사라질 수 있습니다.";

/** 홈 화면에 "이 단지를 보여 줘"라고 요청한 기록. 같은 단지를 다시 눌러도 반응하도록 번호를 붙입니다. */
type HomeRequest = { seq: number; id: string | null; keepChat: boolean };

/** 답변을 기다리는 질문. error가 있으면 답을 받지 못한 질문입니다. */
export type Waiting = { consultationId: string; question: string; error?: string };

type AppState = {
  notice: (message: string) => void;
  openPopup: (title: string, body: ReactNode) => void;
  closePopup: () => void;
  /** 로그인한 사용자. 로그인 전이면 null, 처음 열 때 백엔드에 확인하는 동안은 undefined */
  user: User | null | undefined;
  setUser: (user: User | null) => void;
  /** 로그인 팝업을 엽니다. reason은 팝업에 보여 줄 안내 문구입니다. */
  openLogin: (reason?: string) => void;
  /** 내 북마크. 로그인 전에는 비어 있습니다. */
  savedIds: string[];
  toggleSave: (id: string) => void;
  consultations: Consultation[];
  /** 챗봇에 열린 상담 번호. -1이면 새 대화 */
  active: number;
  setActive: (index: number) => void;
  /** 대화기록 화면에서 고른 상담 번호 */
  selected: number;
  setSelected: (index: number) => void;
  /** 챗봇에 질문합니다. 앞 질문의 답을 기다리는 중이면 보내지 않고 false를 돌려줍니다. */
  ask: (question: string) => boolean;
  /** 지금 열린 대화에서 답을 기다리거나 실패한 질문 */
  waiting: Waiting | null;
  /** 답변 기다리기를 그만둡니다. */
  stopWaiting: () => void;
  unread: boolean;
  setUnread: (value: boolean) => void;
  homeRequest: HomeRequest;
  openHome: (id: string | null, options?: { keepChat?: boolean }) => void;
};

const AppContext = createContext<AppState | null>(null);

export function useApp() {
  const value = useContext(AppContext);
  if (!value) throw new Error("useApp은 AppProvider 안에서만 쓸 수 있습니다.");
  return value;
}

export default function AppProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const [message, setMessage] = useState<string | null>(null);
  const [popup, setPopup] = useState<{ title: string; body: ReactNode } | null>(null);
  const [user, setUser] = useState<User | null | undefined>(undefined);
  const [login, setLogin] = useState<{ reason?: string } | null>(null); // null이면 로그인 팝업이 닫힌 상태
  const [activeChoice, setActive] = useState<number | null>(null);
  const [selected, setSelected] = useState(0);
  const [unread, setUnread] = useState(false);
  const [homeRequest, setHomeRequest] = useState<HomeRequest>({ seq: 0, id: null, keepChat: true });
  const [waiting, setWaiting] = useState<Waiting | null>(null);
  const request = useRef<AbortController | null>(null);
  const timer = useRef<number | undefined>(undefined);
  const dialog = useRef<HTMLDialogElement>(null);

  const storedIds = bookmarkStore.useItems();
  const savedIds = user ? storedIds : noBookmarks;
  const consultations = consultationStore.useItems();
  const active = activeChoice ?? consultations.length - 1;
  // 새 대화의 첫 질문은 답을 받은 뒤에 기록에 추가되므로, 아직 기록에 없는 대화면 새 대화 화면에서 보여 줍니다.
  const waitingIndex = waiting ? consultations.findIndex((item) => item.id === waiting.consultationId) : -1;
  const waitingHere = waiting && waitingIndex === (consultations[active] ? active : -1) ? waiting : null;

  const notice = useCallback((text: string) => {
    window.clearTimeout(timer.current);
    setMessage(text);
    timer.current = window.setTimeout(() => setMessage(null), 3000);
  }, []);

  // 처음 열거나 새로고침하면, 로그인되어 있는지 백엔드에 한 번 물어봅니다.
  useEffect(() => {
    const settle = (found: User | null) => setUser((now) => (now === undefined ? found : now)); // 그사이 로그인했다면 그대로 둡니다.
    fetchUser().then(settle, () => settle(null));
  }, []);

  useEffect(() => {
    if (popup) dialog.current?.showModal();
  }, [popup]);

  function toggleSave(id: string) {
    if (user === undefined) return notice("로그인 상태를 확인하고 있습니다. 잠시 후 다시 눌러 주세요.");
    if (!user) return setLogin({ reason: "로그인이 필요해요. 로그인하면 북마크를 저장할 수 있어요." });
    const adding = !savedIds.includes(id);
    const stored = bookmarkStore.save(adding ? [...savedIds, id] : savedIds.filter((item) => item !== id));
    if (!stored) notice(storageBlocked);
    else notice(adding ? "관심 단지에 추가했습니다." : "관심 단지에서 삭제했습니다.");
  }

  function ask(question: string) {
    if (waiting && !waiting.error) {
      notice("앞 질문의 답변을 기다리고 있어요.");
      return false;
    }
    const current = consultations[active];
    const consultationId = current?.id ?? newConsultationId();
    setActive(current ? active : -1);
    setWaiting({ consultationId, question });
    void receive(question, consultationId, current?.context ?? null);
    return true;
  }

  /** 답을 받아 기록에 저장합니다. 그사이 챗봇을 닫거나 다른 화면으로 옮겨도 계속 기다립니다. */
  async function receive(question: string, consultationId: string, context: unknown) {
    const controller = (request.current = new AbortController());
    try {
      const reply = await askChatbot(question, context, consultationId, controller.signal);
      if (controller.signal.aborted) return;
      const date = new Date().toLocaleString("ko-KR", { dateStyle: "long", timeStyle: "short" });
      const items = consultationStore.getItems();
      const found = items.findIndex((item) => item.id === consultationId);
      const index = found < 0 ? items.length : found;
      const stored = consultationStore.save(
        found < 0
          ? [...items, { id: consultationId, title: question.slice(0, 56), date, context: reply.context, turns: [reply.turn] }]
          : items.map((item, i) => (i === found ? { ...item, date, context: reply.context, turns: [...item.turns, reply.turn] } : item)),
      );
      setActive((now) => (found < 0 && now === -1 ? index : now)); // 그사이 다른 대화를 열었다면 그대로 둡니다.
      setSelected(index);
      setWaiting(null);
      if (!document.getElementById("chat")) setUnread(true); // 챗봇이 닫혀 있으면 챗봇 버튼에 알림을 켭니다.
      if (!stored) notice(storageBlocked);
    } catch (error) {
      if (controller.signal.aborted) return;
      if (!(error instanceof ChatError)) console.error(error);
      setWaiting({ consultationId, question, error: error instanceof ChatError ? error.message : "답변을 보여 주지 못했어요. 다시 시도해 주세요." });
    }
  }

  function stopWaiting() {
    request.current?.abort();
    setWaiting(null);
  }

  function openHome(id: string | null, { keepChat = false } = {}) {
    dialog.current?.close();
    setHomeRequest((previous) => ({ seq: previous.seq + 1, id, keepChat }));
    const href = id ? homeHref(id) : "/";
    if (pathname !== "/") router.push(href);
    // 이미 홈이면 주소만 바꿔 지도를 다시 만들지 않고 바로 이동합니다.
    else if (href !== `${location.pathname}${location.search}`) window.history.pushState(null, "", href);
  }

  return (
    <AppContext
      value={{
        notice, savedIds, toggleSave, consultations, active, setActive, selected, setSelected,
        ask, waiting: waitingHere, stopWaiting, unread, setUnread, homeRequest, openHome,
        openPopup: (title, body) => setPopup({ title, body }),
        closePopup: () => dialog.current?.close(),
        user, setUser,
        openLogin: (reason) => setLogin({ reason }),
      }}
    >
      {children}
      <dialog id="popup" ref={dialog} aria-labelledby="popup-title" onClose={() => setPopup(null)}>
        <div className="popup-head">
          <h2 id="popup-title">{popup?.title}</h2>
          <button type="button" id="dismiss" aria-label="닫기" onClick={() => dialog.current?.close()}>
            <Icon name="x" size={30} />
          </button>
        </div>
        <div id="popup-body">{popup?.body}</div>
      </dialog>
      {login && <LoginDialog reason={login.reason} onClose={() => setLogin(null)} />}
      <div id="status" role="status" hidden={!message}>{message}</div>
    </AppContext>
  );
}
