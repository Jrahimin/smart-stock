"use client";

import { Eye, EyeOff } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { FormEvent, useState } from "react";

import { AuthFormShell } from "@/features/auth/components/auth-form-shell";
import { FacebookSignInButton } from "@/features/auth/components/facebook-sign-in-button";
import { GoogleSignInButton } from "@/features/auth/components/google-sign-in-button";
import { useAuth } from "@/features/auth/context/auth-context";
import { readGuestFacts } from "@/features/wealth/money/money-facts";

function getSafeRedirect(value: string | null) {
  if (!value || !value.startsWith("/") || value.startsWith("//")) {
    return "/";
  }
  if (value === "/dashboard") {
    return "/";
  }
  return value;
}

export function LoginPageClient() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { login, loginWithGoogleToken, loginWithFacebookToken } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // A new account comes here from its email, without a return address: papers waiting in this browser say where to go.
  function goOn() {
    router.push(getSafeRedirect(searchParams.get("redirect") ?? (readGuestFacts().holdings.length ? "/wealth/snapshot" : null)));
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setIsSubmitting(true);
    try {
      await login(email, password);
      goOn();
    } catch {
      setError("Login failed. Check your email, password, and email verification status.");
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleGoogleToken(idToken: string) {
    setError(null);
    try {
      await loginWithGoogleToken(idToken);
      goOn();
    } catch {
      setError("Google sign-in failed. Please try again.");
    }
  }

  return (
    <AuthFormShell
      eyebrow="Account Access"
      title="Sign in to StockWealth BD"
      description="Your watchlist, portfolio and My Money, in one account."
      footer={
        <>
          New here? <Link href="/register">Create an account</Link>
        </>
      }
    >
      <form className="auth-form" onSubmit={handleSubmit}>
        <label>
          Email
          <input value={email} onChange={(event) => setEmail(event.target.value)} type="email" required />
        </label>
        <div className="auth-password-field">
          <label htmlFor="login-password">
            Password
            <input id="login-password" autoComplete="current-password" value={password}
              onChange={(event) => setPassword(event.target.value)} type={showPassword ? "text" : "password"} required />
          </label>
          <button className="auth-password-toggle" type="button"
            aria-label={showPassword ? "Hide password" : "Show password"}
            aria-controls="login-password" onClick={() => setShowPassword((visible) => !visible)}>
            {showPassword ? <EyeOff size={18} aria-hidden="true" /> : <Eye size={18} aria-hidden="true" />}
          </button>
        </div>
        {error ? <p className="auth-error">{error}</p> : null}
        <button className="auth-primary-button" type="submit" disabled={isSubmitting}>
          {isSubmitting ? "Signing in..." : "Sign in"}
        </button>
      </form>
      <div className="auth-divider">or continue with</div>
      <GoogleSignInButton onToken={handleGoogleToken} onError={setError} />
      <FacebookSignInButton onToken={loginWithFacebookToken} />
    </AuthFormShell>
  );
}
