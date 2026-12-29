import type { Recommendation } from "./recommendations";

/** 질문 하나와 챗봇의 답 하나 */
export type Turn = {
  q: string;
  /** 챗봇이 쓴 답변 글 */
  a: string;
  /** 조건으로 찾은 단지 카드 */
  recommendations: Recommendation[];
  /** 단지 한 곳을 물었을 때의 그 단지. onMap이 true면 지도에서 열 수 있습니다. */
  complex: { id: string; name: string; onMap: boolean } | null;
  /** 이름이 같은 단지가 여럿일 때의 후보. "1번"처럼 번호로 고릅니다. */
  candidates: { id: string; name: string; info: string }[];
  /** 정책 답변의 출처. number는 답변 글 속의 [1], [2]와 짝입니다. */
  sources: { number: number; title: string; info: string; url: string | null }[];
  /** 답을 그대로 믿기 전에 볼 것 */
  warnings: string[];
  /** 챗봇이 되묻는 질문 */
  followUps: string[];
};

export type Consultation = {
  id: string;
  title: string;
  date: string;
  /** 챗봇이 대화를 이어 가는 데 쓰는 값. 열어 보거나 고치지 않고, 가장 최근 것을 다음 질문에 그대로 돌려줍니다. */
  context: unknown;
  turns: Turn[];
};

/** 대화마다 붙이는 번호 */
export const newConsultationId = () => `s_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

const lists = ["recommendations", "candidates", "sources", "warnings", "followUps"] as const;

/** 저장소에서 읽은 값이 상담 기록 형식인지 확인합니다. */
export function isConsultation(value: unknown): value is Consultation {
  const item = value as Consultation | null;
  return (
    !!item && typeof item.id === "string" && typeof item.title === "string" && typeof item.date === "string" &&
    Array.isArray(item.turns) && item.turns.length > 0 &&
    item.turns.every((turn) => turn && typeof turn.q === "string" && typeof turn.a === "string" && lists.every((key) => Array.isArray(turn[key])))
  );
}
