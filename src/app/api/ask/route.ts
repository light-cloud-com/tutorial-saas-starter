import { headers } from "next/headers";
import { jsonError } from "@/lib/api";
import { askAgent, readChat } from "@/lib/help";
import { allow, clientIp } from "@/lib/rate-limit";

/** POST /api/ask {"messages": [...]}: the agent's answer for visitors of the public pages, no sign-in. */
export async function POST(request: Request) {
  // Anyone can call this route, and every answer costs money: 10 questions a minute per IP address.
  if (!allow(`ask:${clientIp(await headers())}`, 10, 60_000)) return jsonError(429, "Too many questions at once. Wait a minute.");

  const messages = readChat(await request.json().catch(() => null));
  if (!messages) return jsonError(400, "Send the conversation, ending with your question.");

  try {
    return Response.json({ reply: await askAgent(messages, "website-chat") });
  } catch (err) {
    console.error(`Website chat failed: ${(err as Error).message}`);
    // 503, not 502: the edge replaces a 502 from the app with its own HTML error page.
    return jsonError(503, "The chat is not available right now. Email support instead.");
  }
}
