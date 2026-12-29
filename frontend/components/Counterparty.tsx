"use client";

// A call from the person a trader has to answer: a client PM, a risk manager, a refinery CFO.
// Claude plays them and judges whether the issue is resolved; numbers come only from the case's computed facts.
import ChatText from "@/components/ChatText";
import { useEffect, useRef, useState } from "react";
import { dapi, type ChatMsg, type Desk } from "@/lib/desk";

const KEY = (sid: string) => `corpus.chat.${sid}`;

export default function Counterparty({ sid, persona, signedIn, onSignIn, resolved, onResolved }: {
  sid: string; persona: Desk["persona"]; signedIn: boolean; onSignIn: () => void; resolved: boolean; onResolved: () => void;
}) {
  const [msgs, setMsgs] = useState<ChatMsg[]>([]);
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [scripted, setScripted] = useState(false);
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => { try { setMsgs(JSON.parse(localStorage.getItem(KEY(sid)) || "[]")); } catch { setMsgs([]); } }, [sid]);
  useEffect(() => { end.current?.scrollIntoView({ block: "end" }); }, [msgs, busy]);
  const save = (m: ChatMsg[]) => { setMsgs(m); try { localStorage.setItem(KEY(sid), JSON.stringify(m)); } catch { /* full */ } };

  const send = async () => {
    const text = q.trim();
    if (!text || busy) return;
    const next: ChatMsg[] = [...msgs, { role: "user", content: text }];
    save(next); setQ(""); setBusy(true); setErr("");
    try {
      const r = await dapi.chat(sid, next);
      save([...next, { role: "assistant", content: r.reply }]);
      setScripted(r.scripted);
      if (r.resolved) onResolved();
    } catch (e) { setErr((e as Error).message); save(msgs); setQ(text); } finally { setBusy(false); }
  };
  const initials = (persona.name ?? "?").split(" ").map((w) => w[0]).join("").slice(0, 2);

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center gap-3 border-b border-[var(--line)] px-3 py-2.5">
        <span aria-hidden="true" className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--accent-soft)] text-[12.5px] font-semibold text-[var(--accent-ink)]">{initials}</span>
        <div className="min-w-0"><div className="text-[13.5px] font-semibold">{persona.name}</div><div className="truncate text-[12px] text-[var(--muted)]">{persona.role} · {persona.org}</div></div>
        <span className={`ml-auto shrink-0 rounded-full px-2 py-0.5 text-[11.5px] font-semibold ${resolved ? "bg-[var(--good-soft)] text-[var(--good)]" : "bg-[var(--term-amber-soft)] text-[var(--term-amber)]"}`}>{resolved ? "Resolved" : "Open issue"}</span>
      </div>
      <div className="min-h-0 flex-1 space-y-3 overflow-auto p-3 text-[13px]">
        <div className="mr-6 border-l-2 border-[var(--term-amber)] pl-3"><p className="leading-relaxed">{persona.opening}</p></div>
        {msgs.map((m, i) => (
          <div key={i} className={`pop-in ${m.role === "user" ? "ml-8 rounded-md bg-[var(--hover)] px-3 py-2" : "mr-6 border-l-2 border-[var(--term-amber)] pl-3"}`}>
            <ChatText text={m.content} />
          </div>
        ))}
        {busy && <p className="text-[12.5px] text-[var(--muted)]" role="status">{persona.name?.split(" ")[0]} is typing</p>}
        {scripted && <p className="text-[11.5px] text-[var(--watch)]">Claude is unavailable, so a scripted counterparty is replying. It checks your answer for the key points and numbers.</p>}
        {err && <p className="text-[12.5px] text-[var(--bad)]">{err}</p>}
        <div ref={end} />
      </div>
      <div className="border-t border-[var(--line)] p-3">
        {!signedIn ? (
          <button onClick={onSignIn} className="h-8 w-full rounded-md bg-[var(--accent)] text-[13px] font-semibold text-[var(--surface)]">Sign in to take the call</button>
        ) : (
          <form onSubmit={(e) => { e.preventDefault(); void send(); }} className="flex items-end gap-2">
            <label htmlFor={`cp-${sid}`} className="sr-only">Reply to {persona.name}</label>
            <textarea id={`cp-${sid}`} value={q} onChange={(e) => setQ(e.target.value)} rows={2} maxLength={1200}
              onKeyDown={(e) => { if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) { e.preventDefault(); void send(); } }}
              placeholder="Answer with the numbers from your sheet. Cmd or Ctrl + Enter sends."
              className="min-h-[52px] flex-1 resize-y rounded-md border border-[var(--line-strong)] bg-[var(--bg)] px-2 py-1.5 text-[13px]" />
            <button disabled={busy || !q.trim()} className="h-8 rounded-md bg-[var(--accent)] px-3 text-[12.5px] font-semibold text-[var(--surface)] disabled:opacity-40">Send</button>
          </form>
        )}
      </div>
    </div>
  );
}
