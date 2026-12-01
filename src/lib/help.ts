// The in-app help chat. The answers come from an AI agent on Light Cloud: its instructions,
// guidelines and help pages live in the Light Cloud console, so this code only forwards the chat.
import OpenAI from "openai";
import { z } from "zod";
import { config } from "./config";

const MODEL = "gemini-3-flash";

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

// The agent speaks the OpenAI Chat Completions format, so the OpenAI SDK works with Light Cloud's address and key.
let client: OpenAI | undefined;
function agent(): OpenAI {
  const ai = config.ai;
  if (!ai) throw new Error("LC_AI_URL and LC_AI_KEY are not set.");
  // No retries: the routes answer with their own error at once, as they did before the SDK.
  client ??= new OpenAI({ baseURL: ai.url, apiKey: ai.key, timeout: 60_000, maxRetries: 0 });
  return client;
}

// Names the kind of request, so the agent's Usage tab shows its cost on its own line.
const named = (task: string) => ({ headers: { "x-lc-task": task } });

/** Sends the conversation to the agent and returns its answer. `task` names the kind of request in the agent's Usage tab. */
export async function askAgent(messages: ChatMessage[], task = "help-chat"): Promise<string> {
  // Low reasoning effort: support answers don't need long thinking, and the first word comes much sooner.
  const res = await agent().chat.completions.create({ model: MODEL, messages, reasoning_effort: "low" }, named(task));
  return res.choices[0].message.content ?? "";
}

/**
 * Like askAgent, but streams the answer as a plain text stream of the words as they arrive.
 * Errors before the first word throw, like askAgent.
 */
export async function streamAgent(
  messages: OpenAI.ChatCompletionMessageParam[],
  task = "help-chat",
  extra: { tools?: OpenAI.ChatCompletionTool[] } = {}
): Promise<ReadableStream<Uint8Array>> {
  const stream = await agent().chat.completions.create(
    { model: MODEL, messages, reasoning_effort: "low", stream: true, ...extra },
    { ...named(task), timeout: 120_000 }
  );
  const encoder = new TextEncoder();
  return new ReadableStream({
    async start(controller) {
      try {
        for await (const chunk of stream) {
          const text = chunk.choices[0]?.delta?.content;
          if (text) controller.enqueue(encoder.encode(text));
        }
        controller.close();
      } catch (err) {
        controller.error(err);
      }
    },
    cancel() {
      stream.controller.abort();
    },
  });
}

/**
 * First turn with tools. If the model answers straight away, returns its reply. If it asks for tools,
 * runs them and returns the conversation to send again (stream it with the same tools) for the final answer.
 */
export async function askWithTools(
  messages: ChatMessage[],
  tools: OpenAI.ChatCompletionTool[],
  runTool: (name: string) => Promise<string>,
  task = "help-chat"
): Promise<{ reply: string } | { messages: OpenAI.ChatCompletionMessageParam[] }> {
  const res = await agent().chat.completions.create({ model: MODEL, messages, tools, reasoning_effort: "low" }, named(task));
  const message = res.choices[0].message;
  if (!message.tool_calls?.length) return { reply: message.content ?? "" };

  // Send the model's message back exactly as it came: Gemini needs the thought_signature inside it.
  const next: OpenAI.ChatCompletionMessageParam[] = [...messages, message];
  for (const call of message.tool_calls) {
    if (call.type === "function") next.push({ role: "tool", tool_call_id: call.id, content: await runTool(call.function.name) });
  }
  return { messages: next };
}
