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
    // Low reasoning effort: support answers don't need long thinking, and the first word comes much sooner.
    body: JSON.stringify({ model: "gemini-3-flash", messages, reasoning_effort: "low" }),
    signal: AbortSignal.timeout(60_000),
  });

  const data = await res.json().catch(() => null);
  if (!res.ok) throw new Error(`AI agent answered ${res.status}: ${data?.error?.message ?? "no details"}`);
  return data.choices[0].message.content;
}

/**
 * Like askAgent, but streams the answer: the agent sends it as Server-Sent Events and this returns
 * a plain text stream of the words as they arrive. Errors before the first word throw, like askAgent.
 */
export async function streamAgent(messages: unknown[], task = "help-chat", extra: Record<string, unknown> = {}): Promise<ReadableStream<Uint8Array>> {
  const ai = config.ai;
  if (!ai) throw new Error("LC_AI_URL and LC_AI_KEY are not set.");

  const res = await fetch(`${ai.url}/chat/completions`, {
    method: "POST",
    headers: { Authorization: `Bearer ${ai.key}`, "Content-Type": "application/json", "x-lc-task": task },
    body: JSON.stringify({ model: "gemini-3-flash", messages, reasoning_effort: "low", stream: true, ...extra }),
    signal: AbortSignal.timeout(120_000),
  });
  if (!res.ok || !res.body) {
    const data = await res.json().catch(() => null);
    throw new Error(`AI agent answered ${res.status}: ${data?.error?.message ?? "no details"}`);
  }

  const encoder = new TextEncoder();
  let buffer = "";
  return res.body.pipeThrough(new TextDecoderStream()).pipeThrough(
    new TransformStream<string, Uint8Array>({
      // Each event is a line "data: {json}"; a chunk from the network can end mid-line, so keep the rest.
      transform(chunk, controller) {
        buffer += chunk;
        const lines = buffer.split("\n");
        buffer = lines.pop() ?? "";
        for (const text of lines.map(deltaText)) if (text) controller.enqueue(encoder.encode(text));
      },
      flush(controller) {
        const text = deltaText(buffer);
        if (text) controller.enqueue(encoder.encode(text));
      },
    })
  );
}

/** The new text in one Server-Sent Events line, or "" for anything else (blank lines, [DONE]). */
export function deltaText(line: string): string {
  if (!line.startsWith("data: ") || line === "data: [DONE]") return "";
  try {
    return JSON.parse(line.slice(6)).choices?.[0]?.delta?.content ?? "";
  } catch {
    return "";
  }
}

/**
 * First turn with tools. If the model answers straight away, returns its reply. If it asks for tools,
 * runs them and returns the conversation to send again (stream it with the same tools) for the final answer.
 */
export async function askWithTools(
  messages: ChatMessage[],
  tools: unknown[],
  runTool: (name: string) => Promise<string>,
  task = "help-chat"
): Promise<{ reply: string } | { messages: unknown[] }> {
  const ai = config.ai;
  if (!ai) throw new Error("LC_AI_URL and LC_AI_KEY are not set.");

  const res = await fetch(`${ai.url}/chat/completions`, {
    method: "POST",
    headers: { Authorization: `Bearer ${ai.key}`, "Content-Type": "application/json", "x-lc-task": task },
    body: JSON.stringify({ model: "gemini-3-flash", messages, tools, reasoning_effort: "low" }),
    signal: AbortSignal.timeout(60_000),
  });
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new Error(`AI agent answered ${res.status}: ${data?.error?.message ?? "no details"}`);

  const message = data.choices[0].message;
  if (!message.tool_calls?.length) return { reply: message.content ?? "" };

  // Send the model's message back exactly as it came: Gemini needs the thought_signature inside it.
  const next: unknown[] = [...messages, message];
  for (const call of message.tool_calls) {
    next.push({ role: "tool", tool_call_id: call.id, content: await runTool(call.function.name) });
  }
  return { messages: next };
}
