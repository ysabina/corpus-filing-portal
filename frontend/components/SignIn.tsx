"use client";

import { useState } from "react";
import Modal from "@/components/Modal";
import { ApiError, authApi, type User } from "@/lib/http";

export default function SignIn({ onIn, onClose, notice }: { onIn: (u: User) => void; onClose: () => void; notice?: string | null }) {
  const [mode, setMode] = useState<"in" | "up">("in");
  const [email, setEmail] = useState("");
  const [pw, setPw] = useState("");
  const [code, setCode] = useState("");
  const [name, setNameV] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true); setErr(null);
    try {
      const r = mode === "in" ? await authApi.login(email, pw) : await authApi.register(email, pw, code, name);
      onIn(r.user);
    } catch (x) {
      setErr(x instanceof ApiError ? x.message : "Could not reach the server");
      setBusy(false);
    }
  };

  const field = "mt-1 h-9 w-full rounded-md border border-[var(--line)] bg-[var(--bg)] px-2.5 text-[13.5px] outline-none focus:border-[var(--accent)]";
  return (
    <Modal onClose={onClose} width={380} label={mode === "in" ? "Sign in" : "Create an account"}>
        <form onSubmit={submit} className="p-5">
          <div className="flex items-start">
            <h2 className="text-[15px] font-semibold">{mode === "in" ? "Sign in to save progress" : "Create an account"}</h2>
            <button type="button" onClick={onClose} aria-label="Close" className="-mr-1 -mt-1 ml-auto h-7 w-7 rounded text-[var(--muted)] hover:bg-[var(--hover)] hover:text-[var(--ink)]">×</button>
          </div>
          <p className="mt-1 text-[12.5px] text-[var(--muted)]">{notice ?? "Optional. Solved problems follow you to any device. Without an account they stay in this browser."}</p>
          {mode === "up" && (
            <label className="mt-4 block text-[12.5px]">Your name
              <input autoComplete="given-name" maxLength={40} value={name} onChange={(e) => setNameV(e.target.value)} placeholder="Shown on your dashboard" className={field} />
            </label>
          )}
          <label className={`${mode === "up" ? "mt-3" : "mt-4"} block text-[12.5px]`}>Email
            <input type="email" autoFocus autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} className={field} />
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
    </Modal>
  );
}
