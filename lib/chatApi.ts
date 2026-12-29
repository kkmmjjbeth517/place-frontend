import type { Turn } from "./consultations";
import { toRecommendations } from "./recommendations";

// 챗봇에 질문을 보내고 답을 받습니다. 요청은 app/api/chat/route.ts를 거쳐 챗봇 서버로 갑니다.

const messages: Record<string, string> = {
  model_unavailable: "대출·정책 답변을 쓰는 AI가 아직 준비되지 않았어요. 단지 찾기와 시세 질문은 지금도 할 수 있어요.",
  timeout: "답변이 너무 오래 걸려서 멈췄어요. 다시 시도해 주세요.",
  invalid_request: "질문을 이해하지 못했어요. 질문을 바꿔서 다시 보내 주세요.",
};
const defaultMessage = "지금은 챗봇에 연결할 수 없어요. 잠시 뒤 다시 시도해 주세요.";

/** 화면에 그대로 보여 줘도 되는 문구를 담은 오류 */
export class ChatError extends Error {}

type Row = Record<string, unknown>;
const rows = (value: unknown): Row[] => (Array.isArray(value) ? value.filter((item) => item && typeof item === "object") : []);
const texts = (value: unknown): string[] => (Array.isArray(value) ? value.filter((item) => typeof item === "string") : []);

/**
 * 답변 글에서 "1. 신촌포스빌 (… · CX003854)"로 시작하는 단지 목록을 뺍니다. 같은 내용을 카드로 보여 주기 때문입니다.
 * 뺀 개수가 카드 수와 다르면 글의 모양이 바뀐 것이므로, 내용이 사라지지 않게 글을 그대로 둡니다.
 */
function withoutList(answer: string, count: number) {
  if (!count) return answer;
  let items = 0;
  let inItem = false;
  const kept = answer.split("\n").filter((line) => {
    if (/^\d+\. .*CX\d+\)\s*$/.test(line)) {
      items += 1;
      inItem = true;
    } else if (!/^\s+\S/.test(line)) {
      inItem = false;
    }
    return !inItem;
  });
  return items === count ? kept.join("\n").replace(/\n{3,}/g, "\n\n").trim() : answer;
}

function toTurn(q: string, data: Row): Turn {
  const recommendations = toRecommendations(data.listings);
  const candidates = rows(data.candidates).map((row) => ({
    id: String(row.complex_id),
    name: String(row.apt_nm ?? ""),
    info: [
      [row.gu, row.umd].filter(Boolean).join(" "),
      row.build_year && `${row.build_year}년`,
      typeof row.households === "number" && `${row.households.toLocaleString("ko-KR")}세대`,
    ].filter(Boolean).join(" · "),
  }));
  const policies = rows(data.policies);
  const cited = policies.filter((row) => row.cited);
  const complex = data.complex as Row | null;
  return {
    q,
    // 단지 번호(CX003854)는 사용자에게 뜻이 없어 글에서 뺍니다.
    a: withoutList(String(data.answer), recommendations.length || candidates.length).replace(/ · CX\d+\)/g, ")"),
    recommendations,
    complex: complex?.complex_id ? { id: String(complex.complex_id), name: String(complex.apt_nm), onMap: complex.coord_status === "정상" } : null,
    candidates,
    sources: (cited.length ? cited : policies).map((row) => ({
      number: Number(row.number),
      title: String(row.title ?? ""),
      info: [row.issuer, row.valid_from && `${String(row.valid_from).replaceAll("-", ".")} 기준`].filter(Boolean).join(" · "),
      url: /^https?:\/\//.test(String(row.source_url)) ? String(row.source_url) : null,
    })),
    warnings: texts(data.warnings),
    followUps: texts(data.follow_up),
  };
}

/** context는 이 대화의 직전 답변에서 받은 값입니다. 새 대화면 null을 넣습니다. */
export async function askChatbot(question: string, context: unknown, sessionId: string, signal: AbortSignal): Promise<{ turn: Turn; context: unknown }> {
  let response: Response;
  try {
    response = await fetch("/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ message: question, context: context ?? null, session_id: sessionId }),
      signal,
    });
  } catch (error) {
    if (signal.aborted) throw error;
    throw new ChatError(defaultMessage);
  }
  const data = await response.json().catch(() => null);
  if (!response.ok || typeof data?.answer !== "string") throw new ChatError(messages[data?.error?.code] ?? defaultMessage);
  return { turn: toTurn(question, data), context: data.context ?? null };
}
