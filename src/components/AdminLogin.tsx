import { useEffect, useRef, useState } from "react";
import { supabase } from "../lib/supabase";

// Optional bot protection: set VITE_TURNSTILE_SITE_KEY (and turn on CAPTCHA in Supabase > Authentication > Attack Protection).
const SITE_KEY = import.meta.env.VITE_TURNSTILE_SITE_KEY;
declare global { interface Window { turnstile?: { render: (el: HTMLElement, o: Record<string, unknown>) => string; reset: (id?: string) => void } } }

// The sign-in box opens at #/admin (also linked quietly from the footer) and at VITE_ADMIN_ROUTE if set. That address is not a secret:
// protection comes from Supabase rate limits and, when VITE_TURNSTILE_SITE_KEY is set, the CAPTCHA below.
// Anyone with a session can sign out (in Settings); people who aren't approved members are told so.
// hasSession is null until the saved session has been read: neither the sign-in box nor the "not approved" note shows then.
export function AdminLogin({ hasSession, isMember, show, onClose }: { hasSession: boolean | null; isMember: boolean; show: boolean; onClose: () => void }) {
  const dlg = useRef<HTMLDialogElement>(null);
  const captcha = useRef<HTMLDivElement>(null);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [token, setToken] = useState("");
  const [error, setError] = useState("");
  const open = show && hasSession === false;

  useEffect(() => { if (open && !dlg.current?.open) dlg.current?.showModal(); }, [open]);

  // Signed in (just now or already): leave the sign-in address, or signing out later would open this box again.
  useEffect(() => { if (show && hasSession) onClose(); }, [show, hasSession]); // eslint-disable-line react-hooks/exhaustive-deps

  // Load the Turnstile widget only when the sign-in box is open.
  useEffect(() => {
    if (!open || !SITE_KEY) return;
    const mount = () => captcha.current && window.turnstile?.render(captcha.current, { sitekey: SITE_KEY, callback: setToken, "expired-callback": () => setToken("") });
    if (window.turnstile) return void mount();
    const s = document.createElement("script");
    s.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
    s.async = true;
    s.onload = mount;
    document.head.appendChild(s);
  }, [open]);

  if (!supabase) return null;

  // Signing out lives in Settings (Account), so the header stays on one row.
  if (hasSession) return isMember ? null : <p className="account-note" role="status">This account isn't approved yet. You can sign out in Settings.</p>;
  if (!open) return null;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const { error } = await supabase!.auth.signInWithPassword({ email, password, options: SITE_KEY ? { captchaToken: token } : undefined });
    if (error) { setError("Sign in failed."); setToken(""); window.turnstile?.reset(); return; }
    setPassword(""); setError(""); // the box goes away once the session arrives (see above)
  };

  return (
    <dialog ref={dlg} onClose={onClose}>
      <form onSubmit={submit}>
        <h2>Sign in</h2>
        <label>Email<input type="email" value={email} onChange={e => setEmail(e.target.value)} required autoComplete="username" /></label>
        <label>Password<input type="password" value={password} onChange={e => setPassword(e.target.value)} required autoComplete="current-password" /></label>
        {SITE_KEY && <div ref={captcha} />}
        {error && <p className="hint bad">{error}</p>}
        <div className="actions">
          <button type="button" className="btn" onClick={() => dlg.current?.close()}>Cancel</button>
          <button type="submit" className="btn primary" disabled={!!SITE_KEY && !token}>Sign in</button>
        </div>
      </form>
    </dialog>
  );
}
