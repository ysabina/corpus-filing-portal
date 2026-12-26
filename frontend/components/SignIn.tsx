"use client";

import { useState } from "react";
import ThemeToggle from "@/components/ThemeToggle";
import { ApiError, authApi, type User } from "@/lib/http";

export default function SignIn({ onIn, notice }: { onIn: (u: User) => void; notice?: string | null }) {
  const [mode, setMode] = useState<"in" | "up">("in");
  const [email, setEmail] = useState("");
  const [pw, setPw] = useState("");
  const [code, setCode] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true); setErr(null);
    try {
      const r = mode === "in" ? await authApi.login(email, pw) : await authApi.register(email, pw, code);
      onIn(r.user);
    } catch (x) {
      setErr(x instanceof ApiError ? x.message : "Could not reach the server");
      setBusy(false);
    }
  };

  const field = "mt-1 h-9 w-full rounded-md border border-[var(--line)] bg-[var(--bg)] px-2.5 text-[13.5px] outline-none focus:border-[var(--accent)]";
  return (
    <div className="fixed inset-0 grid place-items-center bg-[var(--bg)] p-6">
      <div className="page-enter page-up w-full max-w-[360px]">
        <div className="mb-6 flex items-center gap-2.5">
          <svg viewBox="0 0 24 24" className="h-7 w-7 text-[var(--accent)]" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
            <path d="M3 5.5h18M12 5.5V20" /><path d="M5.5 10h4M5.5 13.5h3M14.5 10h4M14.5 13.5h4M14.5 17h2.5" strokeWidth="1.2" />
          </svg>
          <div><p className="text-[18px] font-bold leading-none">Corpus</p><p className="mt-0.5 text-[12px] text-[var(--muted)]">Finance on real filings</p></div>
        </div>
        <form onSubmit={submit} className="rounded-md border border-[var(--line)] bg-[var(--surface)] p-5">
          <h1 className="text-[15px] font-semibold">{mode === "in" ? "Sign in" : "Create an account"}</h1>
          {notice && <p className="mt-1 text-[12.5px] text-[var(--muted)]">{notice}</p>}
          <label className="mt-4 block text-[12.5px]">Email
            <input type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} className={field} />
          </label>
          <label className="mt-3 block text-[12.5px]">Password
            <input type="password" autoComplete={mode === "in" ? "current-password" : "new-password"} required minLength={mode === "up" ? 10 : 1}
              value={pw} onChange={(e) => setPw(e.target.value)} className={field} />
          </label>
          {mode === "up" && (
            <label className="mt-3 block text-[12.5px]">Invite code
              <input required value={code} onChange={(e) => setCode(e.target.value)} className={field} />
            </label>
          )}
          {err && <p role="alert" className="mt-3 text-[12.5px] text-[var(--bad)]">{err}</p>}
          <button disabled={busy} className="mt-4 h-9 w-full rounded-md bg-[var(--accent)] text-[13.5px] font-semibold text-[var(--bg)] disabled:opacity-60">
            {busy ? "One moment" : mode === "in" ? "Sign in" : "Create account"}
          </button>
          <button type="button" onClick={() => { setMode(mode === "in" ? "up" : "in"); setErr(null); }}
            className="mt-3 w-full text-center text-[12.5px] text-[var(--muted)] hover:text-[var(--ink)]">
            {mode === "in" ? "Have an invite code? Create an account" : "Have an account? Sign in"}
          </button>
        </form>
        <p className="mt-4 text-center text-[11.5px] text-[var(--muted)]">For learning only. Not investment advice.</p>
        <div className="mx-auto mt-4 w-[180px]"><ThemeToggle /></div>
      </div>
    </div>
  );
}
