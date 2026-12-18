"use client";

import { useActionState, useState } from "react";
import { emailAuth, googleSignIn, signOut } from "./actions";
import styles from "./auth.module.css";

function EmailForm({ creating }: { creating: boolean }) {
  const [result, action, pending] = useActionState(emailAuth, null);

  return (
    <form action={action} className={styles.form}>
      <input type="hidden" name="intent" value={creating ? "sign-up" : "sign-in"} />
      <label>Email<input type="email" name="email" autoComplete="email" required /></label>
      <label>Password<input type="password" name="password" required minLength={creating ? 8 : undefined}
        autoComplete={creating ? "new-password" : "current-password"} /></label>
      {creating && <p className={styles.hint}>Use at least 8 characters.</p>}
      {result && "error" in result && <p role="alert" className="inline-error">{result.error}</p>}
      {result && "message" in result && <p role="status">{result.message}</p>}
      <button className="primary" disabled={pending}>
        {creating ? (pending ? "Creating account…" : "Create account") : (pending ? "Signing in…" : "Sign in")}
      </button>
    </form>
  );
}

export function SignIn({ callbackFailed }: { callbackFailed: boolean }) {
  const [creating, setCreating] = useState(false);
  const [result, action, pending] = useActionState(googleSignIn, null);

  return (
    <main className={styles.screen}>
      <section className={styles.card} aria-labelledby="auth-title">
        <strong className={styles.brand}>Playmaker</strong>
        <h1 id="auth-title">{creating ? "Create an account" : "Sign in"}</h1>
        {callbackFailed && <p role="alert" className="inline-error">Sign-in could not be completed. Try again. If your confirmation link expired, start sign-up again.</p>}
        <form action={action} className={styles.form}>
          <button className="secondary" disabled={pending}>{pending ? "Opening Google…" : "Continue with Google"}</button>
          {result && "error" in result && <p role="alert" className="inline-error">{result.error}</p>}
        </form>
        <div className={styles.divider}>or use email</div>
        <EmailForm key={String(creating)} creating={creating} />
        <button type="button" className={styles.switch} onClick={() => setCreating(!creating)}>
          {creating ? "Already have an account? Sign in" : "New to Playmaker? Create an account"}
        </button>
      </section>
    </main>
  );
}

export function SignOut() {
  const [result, action, pending] = useActionState(signOut, null);
  return (
    <form action={action}>
      <button className="secondary" disabled={pending}>{pending ? "Signing out…" : "Sign out"}</button>
      {result && "error" in result && <p role="alert" className="inline-error">{result.error}</p>}
    </form>
  );
}
