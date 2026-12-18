"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { authClient } from "./server";

type AuthResult = { error: string } | { message: string } | null;

async function callbackUrl() {
  const origin = (await headers()).get("origin");
  return origin && origin !== "null" ? new URL("/auth/callback", origin).href : undefined;
}

export async function googleSignIn(): Promise<AuthResult> {
  const supabase = await authClient();
  const redirectTo = await callbackUrl();
  if (!supabase || !redirectTo) return { error: "Google sign-in is unavailable." };

  const { data, error } = await supabase.auth.signInWithOAuth({ provider: "google", options: { redirectTo } });
  if (error || !data.url) return { error: "Could not start Google sign-in. Try again." };
  redirect(data.url);
}

export async function emailAuth(_: AuthResult, form: FormData): Promise<AuthResult> {
  const supabase = await authClient();
  if (!supabase) return { error: "Email sign-in is unavailable." };

  const email = form.get("email");
  const password = form.get("password");
  if (typeof email !== "string" || typeof password !== "string" || !email.trim() || !password) {
    return { error: "Enter your email address and password." };
  }

  if (form.get("intent") === "sign-up") {
    if (password.length < 8) return { error: "Use at least 8 characters for your password." };
    const emailRedirectTo = await callbackUrl();
    if (!emailRedirectTo) return { error: "Could not start sign-up. Reload the page and try again." };
    const { data, error } = await supabase.auth.signUp({ email: email.trim(), password, options: { emailRedirectTo } });
    if (error) {
      if (error.code === "weak_password") return { error: "Choose a stronger password." };
      if (error.status === 429) return { error: "Too many attempts. Wait a few minutes and try again." };
      return { error: "Could not create your account. Try again." };
    }
    if (data.session) redirect("/");
    return { message: "Check your email for a confirmation link to finish signing up." };
  }

  const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
  if (error?.code === "email_not_confirmed") return { error: "Confirm your email address before signing in." };
  if (error?.code === "invalid_credentials") return { error: "The email address or password is incorrect." };
  if (error?.status === 429) return { error: "Too many attempts. Wait a few minutes and try again." };
  if (error) return { error: "Could not sign in. Try again." };
  redirect("/");
}

export async function signOut(): Promise<AuthResult> {
  const supabase = await authClient();
  const result = await supabase?.auth.signOut({ scope: "local" });
  if (result?.error) return { error: "Could not sign out. Try again." };
  redirect("/");
}
