// 챗봇(RAG) 서버 주소. 정하지 않으면 내 컴퓨터의 5000번을 씁니다.
// 다른 곳에 켜진 챗봇을 쓰려면 .env.local에 CHAT_API_URL=http://주소 를 적고 npm run dev를 다시 켜 주세요.
const CHAT_API_URL = (process.env.CHAT_API_URL || "http://localhost:5000").trim().replace(/\/+$/, "");

// 그래픽카드가 없는 컴퓨터에서는 정책 답변에 2분 넘게 걸리기도 해서 5분까지 기다립니다.
const TIMEOUT_MS = 300_000;

const fail = (status: number, code: string) => Response.json({ error: { code } }, { status });

/**
 * 화면의 질문을 챗봇 서버로 전달합니다. 챗봇 주소와 키(CHAT_API_KEY)는 서버인 이곳에만 있어 브라우저에 드러나지 않습니다.
 * 백엔드에 POST /chat 이 생기면 이 파일만 지우면 됩니다. 그러면 요청이 백엔드로 전달됩니다.
 */
export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  const message = typeof body?.message === "string" ? body.message.trim() : "";
  if (!message || message.length > 1000) return fail(422, "invalid_request");

  const timeout = AbortSignal.timeout(TIMEOUT_MS);
  try {
    const response = await fetch(`${CHAT_API_URL}/v1/chat`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(process.env.CHAT_API_KEY && { "X-API-Key": process.env.CHAT_API_KEY }),
      },
      body: JSON.stringify({ message, context: body.context ?? null, session_id: body.session_id }),
      signal: AbortSignal.any([request.signal, timeout]), // 화면에서 그만 기다리면 챗봇에 보낸 요청도 끊습니다.
    });
    const data = await response.json().catch(() => null);
    if (response.ok && data) return Response.json(data);
    console.error(`챗봇 서버 오류 ${response.status}:`, data?.error?.code, data?.meta?.trace_id);
    return fail(response.ok ? 502 : response.status, data?.error?.code ?? "bad_response");
  } catch (error) {
    if (request.signal.aborted) return fail(499, "canceled");
    if (timeout.aborted) return fail(504, "timeout");
    console.error(`챗봇 서버(${CHAT_API_URL})에 연결하지 못했습니다. 챗봇이 켜져 있는지 확인해 주세요.`, error);
    return fail(502, "unreachable");
  }
}
