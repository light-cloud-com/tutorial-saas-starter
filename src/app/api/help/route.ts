import { headers } from "next/headers";
import { jsonError } from "@/lib/api";
import { auth } from "@/lib/auth";
import { askWithTools, readChat, streamAgent } from "@/lib/help";
import { helpTools, runHelpTool } from "@/lib/help-tools";
import { requireWorkspace } from "@/lib/session";
import { allow } from "@/lib/rate-limit";

/** POST /api/help {"messages": [{role, content}, ...]}: the help agent's answer, for signed-in users. */
export async function POST(request: Request) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return jsonError(401, "Sign in to use help.");
  // Each message costs money, so one person gets 20 a minute.
  if (!allow(`help:${session.user.id}`, 20, 60_000)) return jsonError(429, "Too many questions at once. Wait a minute.");

  const messages = readChat(await request.json().catch(() => null));
  if (!messages) return jsonError(400, "Send the conversation, ending with your question.");

  try {
    // The agent may look up the customer's own workspace before it answers (function calling).
    const { workspace, role, plan } = await requireWorkspace();
    const turn = await askWithTools(messages, helpTools, (name) => runHelpTool(name, { ...workspace, role, plan }));
    // Words reach the browser as the model writes them, so a long answer never waits for the whole reply.
    const body = "reply" in turn ? turn.reply : await streamAgent(turn.messages, "help-chat", { tools: helpTools });
    return new Response(body, { headers: { "Content-Type": "text/plain; charset=utf-8" } });
  } catch (err) {
    console.error(`Help chat failed: ${(err as Error).message}`);
    // 503, not 502: the edge replaces a 502 from the app with its own HTML error page.
    return jsonError(503, "Help is not available right now. Email support instead.");
  }
}
