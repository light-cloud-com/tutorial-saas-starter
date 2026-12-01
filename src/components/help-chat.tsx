"use client";

import { LifeBuoy, MessageCircle, SendHorizontal } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";

type Message = { role: "user" | "assistant"; content: string };

/**
 * A chat with the app's AI support agent. In the app it is the sidebar's Help item and posts to /api/help;
 * on the public pages (`floating`) it is a round button in the corner and posts to /api/ask.
 */
export function HelpChat({ appName, floating = false }: { appName: string; floating?: boolean }) {
  const endpoint = floating ? "/api/ask" : "/api/help";
  const [messages, setMessages] = useState<Message[]>([]);
  const [question, setQuestion] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const end = useRef<HTMLDivElement>(null);
  const loaded = useRef(false);

  // The in-app chat remembers: load the saved conversation the first time it opens.
  async function onOpenChange(open: boolean) {
    if (!open || floating || loaded.current) return;
    loaded.current = true;
    const res = await fetch("/api/help").catch(() => null);
    if (res?.ok) setMessages((await res.json()).messages);
  }

  async function startOver() {
    await fetch("/api/help", { method: "DELETE" });
    setMessages([]);
    setError(null);
  }

  useEffect(() => {
    end.current?.scrollIntoView({ block: "end" });
  }, [messages, busy]);

  async function send(e: React.FormEvent) {
    e.preventDefault();
    const text = question.trim();
    if (!text || busy) return;
    const next: Message[] = [...messages, { role: "user", content: text }];
    setMessages(next);
    setQuestion("");
    setError(null);
    setBusy(true);
    try {
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages: next }),
      });
      if (!res.ok || !res.body) {
        const data = await res.json().catch(() => ({ error: "Help is not available right now. Email support instead." }));
        throw new Error(data.error);
      }
      // The answer streams in as plain text: show each piece as it arrives.
      let reply = "";
      const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
      for (let chunk = await reader.read(); !chunk.done; chunk = await reader.read()) {
        reply += chunk.value;
        setMessages([...next, { role: "assistant", content: reply }]);
      }
      if (!reply) throw new Error("No answer came back. Try again.");
    } catch (err) {
      setError((err as Error).message || "Something went wrong. Try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Sheet onOpenChange={onOpenChange}>
      {floating ? (
        <SheetTrigger className="fixed right-5 bottom-5 z-40 flex h-12 items-center gap-2 rounded-full bg-primary px-5 text-sm font-medium text-primary-foreground shadow-lg hover:bg-primary/90 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:outline-none [&_svg]:size-5">
          <MessageCircle aria-hidden /> Questions?
        </SheetTrigger>
      ) : (
        <SheetTrigger className="flex h-9 w-full items-center gap-2.5 rounded-lg px-2.5 text-sm font-medium text-muted-foreground hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none [&_svg]:size-4">
          <LifeBuoy aria-hidden /> Help
        </SheetTrigger>
      )}
      <SheetContent side="right" aria-describedby={undefined} className="w-[26rem] max-w-[92vw] gap-0">
        <div className="border-b px-4 py-3 pr-12">
          <SheetTitle className="text-base font-semibold">Ask {appName}</SheetTitle>
          <p className="text-xs text-muted-foreground">Answers come from an AI assistant. It can be wrong.</p>
          {!floating && messages.length > 0 && (
            <button type="button" onClick={startOver} disabled={busy} className="mt-1 text-xs text-link hover:underline disabled:opacity-50">
              Start over
            </button>
          )}
        </div>

        <div className="flex-1 space-y-3 overflow-y-auto px-4 py-4 text-sm" aria-live="polite">
          {messages.length === 0 && (
            <p className="text-muted-foreground">
              {floating ? "Ask about plans, prices and what you can do with it." : "Ask about plans, billing, inviting your team, API keys or your account."}
            </p>
          )}
          {messages.map((m, i) => (
            <p
              key={i}
              className={cn(
                "max-w-[85%] rounded-lg px-3 py-2 whitespace-pre-wrap",
                m.role === "user" ? "ml-auto bg-primary text-primary-foreground" : "border bg-surface"
              )}
            >
              {m.content}
            </p>
          ))}
          {busy && messages.at(-1)?.role === "user" && <p className="w-fit rounded-lg border bg-surface px-3 py-2 text-muted-foreground">Thinking…</p>}
          {error && <p role="alert" className="text-destructive">{error}</p>}
          <div ref={end} />
        </div>

        <form onSubmit={send} className="flex items-end gap-2 border-t p-3">
          <label htmlFor="help-question" className="sr-only">Your question</label>
          <Textarea
            id="help-question"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) send(e);
            }}
            placeholder="Ask a question"
            maxLength={2000}
            rows={1}
            className="max-h-32 min-h-9"
          />
          <Button type="submit" size="icon" disabled={busy || !question.trim()} aria-label="Send">
            <SendHorizontal aria-hidden />
          </Button>
        </form>
      </SheetContent>
    </Sheet>
  );
}
