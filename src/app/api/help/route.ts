import { headers } from "next/headers";
import { jsonError } from "@/lib/api";
import { auth } from "@/lib/auth";
import { askWithTools, readChat, streamAgent } from "@/lib/help";
import { clearHistory, loadHistory, onStreamEnd, saveMessage } from "@/lib/help-history";
import { helpTools, runHelpTool } from "@/lib/help-tools";
import { requireWorkspace } from "@/lib/session";
import { allow } from "@/lib/rate-limit";

const signedIn = async () => (await auth.api.getSession({ headers: await headers() }))?.user;

/** GET /api/help: the signed-in customer's saved conversation, oldest first. */
export async function GET() {
  const user = await signedIn();
  if (!user) return jsonError(401, "Sign in to use help.");
  return Response.json({ messages: await loadHistory(user.id) });
}

/** DELETE /api/help: forgets the conversation. */
export async function DELETE() {
  const user = await signedIn();
  if (!user) return jsonError(401, "Sign in to use help.");
  await clearHistory(user.id);
  return new Response(null, { status: 204 });
}

/** POST /api/help {"messages": [..., {role: "user", content}]}: the help agent's answer, for signed-in users. */
export async function POST(request: Request) {
  const user = await signedIn();
  if (!user) return jsonError(401, "Sign in to use help.");
  // Each message costs money, so one person gets 20 a minute.
  if (!allow(`help:${user.id}`, 20, 60_000)) return jsonError(429, "Too many questions at once. Wait a minute.");

  const sent = readChat(await request.json().catch(() => null));
  if (!sent) return jsonError(400, "Send the conversation, ending with your question.");

  // The conversation comes from the database, so it survives reloads and devices and the browser can't rewrite it.
  // Only the new question is taken from the request.
  const question = sent.at(-1)!;
  const messages = [...(await loadHistory(user.id, 19)), question];
  await saveMessage(user.id, "user", question.content);

  try {
    // The agent may look up the customer's own workspace before it answers (function calling).
    const { workspace, role, plan } = await requireWorkspace();
    const turn = await askWithTools(messages, helpTools, (name) => runHelpTool(name, { ...workspace, role, plan }));
    if ("reply" in turn) {
      await saveMessage(user.id, "assistant", turn.reply);
      return new Response(turn.reply, { headers: { "Content-Type": "text/plain; charset=utf-8" } });
    }
    // Words reach the browser as the model writes them; the whole answer is saved when the stream ends.
    const stream = await streamAgent(turn.messages, "help-chat", { tools: helpTools });
    const saved = onStreamEnd(stream, (text) => saveMessage(user.id, "assistant", text));
    return new Response(saved, { headers: { "Content-Type": "text/plain; charset=utf-8" } });
  } catch (err) {
    console.error(`Help chat failed: ${(err as Error).message}`);
    // 503, not 502: the edge replaces a 502 from the app with its own HTML error page.
    return jsonError(503, "Help is not available right now. Email support instead.");
  }
}
