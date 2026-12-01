// The help chat's memory in PostgreSQL: one row per message, per signed-in customer.
import { desc, eq } from "drizzle-orm";
import { db, schema } from "./db";
import type { ChatMessage } from "./help";

/** The customer's last `limit` messages, oldest first, ready to send to the agent. */
export async function loadHistory(userId: string, limit = 40): Promise<ChatMessage[]> {
  const rows = await db
    .select({ role: schema.helpMessage.role, content: schema.helpMessage.content })
    .from(schema.helpMessage)
    .where(eq(schema.helpMessage.userId, userId))
    .orderBy(desc(schema.helpMessage.createdAt))
    .limit(limit);
  return rows.reverse();
}

export async function saveMessage(userId: string, role: ChatMessage["role"], content: string) {
  if (content.trim()) await db.insert(schema.helpMessage).values({ userId, role, content });
}

export async function clearHistory(userId: string) {
  await db.delete(schema.helpMessage).where(eq(schema.helpMessage.userId, userId));
}

/** Passes a text stream through unchanged and calls `done` with the whole text when it ends. */
export function onStreamEnd(stream: ReadableStream<Uint8Array>, done: (text: string) => Promise<void>) {
  const decoder = new TextDecoder();
  let text = "";
  return stream.pipeThrough(
    new TransformStream<Uint8Array, Uint8Array>({
      transform(chunk, controller) {
        text += decoder.decode(chunk, { stream: true });
        controller.enqueue(chunk);
      },
      async flush() {
        await done(text + decoder.decode()).catch((err) => console.error(`Saving the help answer failed: ${err.message}`));
      },
    })
  );
}

