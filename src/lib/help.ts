// The in-app help chat. The answers come from an AI agent on Light Cloud: its instructions,
// guidelines and help pages live in the Light Cloud console, so this code only forwards the chat.
import { z } from "zod";
import { config } from "./config";

const message = z.object({
  role: z.enum(["user", "assistant"]),
  content: z.string().trim().min(1).max(2000),
});

// The browser sends the conversation so far; only the last 20 turns go to the agent.
const chat = z.object({ messages: z.array(message).min(1).max(100) });

export type ChatMessage = z.infer<typeof message>;

/** The conversation to send, or null when the body is not a chat that ends with the user's question. */
export function readChat(body: unknown): ChatMessage[] | null {
  const parsed = chat.safeParse(body);
  if (!parsed.success) return null;
  const messages = parsed.data.messages.slice(-20);
  return messages.at(-1)?.role === "user" ? messages : null;
}

/** Sends the conversation to the agent and returns its answer. `task` names the kind of request in the agent's Usage tab. */
export async function askAgent(messages: ChatMessage[], task = "help-chat"): Promise<string> {
  const ai = config.ai;
  if (!ai) throw new Error("LC_AI_URL and LC_AI_KEY are not set.");

  const res = await fetch(`${ai.url}/chat/completions`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${ai.key}`,
      "Content-Type": "application/json",
      // Names this kind of request, so the agent's Usage tab shows its cost on its own line.
      "x-lc-task": task,
    },
    body: JSON.stringify({ model: "gemini-3-flash", messages }),
    signal: AbortSignal.timeout(60_000),
  });

  const data = await res.json().catch(() => null);
  if (!res.ok) throw new Error(`AI agent answered ${res.status}: ${data?.error?.message ?? "no details"}`);
  return data.choices[0].message.content;
}
