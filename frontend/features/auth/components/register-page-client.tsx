"use client";

import Link from "next/link";
import { FormEvent, useState } from "react";

import { AuthFormShell } from "@/features/auth/components/auth-form-shell";
import { GoogleSignInButton } from "@/features/auth/components/google-sign-in-button";
import { useAuth } from "@/features/auth/context/auth-context";
import { useGoOnAfterSignIn } from "@/features/auth/hooks/use-go-on-after-sign-in";
import { frontendConfig } from "@/lib/frontend-config";

export function RegisterPageClient() {
  const { register, loginWithGoogleToken } = useAuth();
  const goOn = useGoOnAfterSignIn();
  const [displayName, setDisplayName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setIsSubmitting(true);
    try {
      await register({
        display_name: displayName,
        email,
        password,
      });
      setSuccess(true);
    } catch {
      setError("Registration failed. The email may already be registered.");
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
      setError("Google sign-up failed. Please try again.");
    }
  }

  return (
    <AuthFormShell
      eyebrow="Account Setup"
      title="Create your StockWealth BD account"
      description="One account for your watchlist, portfolio and My Money. If you sign up with email, you must verify it before signing in."
      footer={
        <>
          Already registered? <Link href="/login">Sign in</Link>
        </>
      }
    >
      {success ? (
        <div className="auth-success">
          <h2>Check your email</h2>
          <p>We sent a verification link. Open it before signing in.</p>
        </div>
      ) : (
        <>
          {frontendConfig.googleClientId ? (
            <>
              <GoogleSignInButton onToken={handleGoogleToken} onError={setError} text="signup_with" />
              <div className="auth-divider">or use your email</div>
            </>
          ) : null}
          <form className="auth-form auth-form-slim" onSubmit={handleSubmit}>
            <label>
              Display name
              <input value={displayName} onChange={(event) => setDisplayName(event.target.value)} required />
            </label>
            <label>
              Email
              <input value={email} onChange={(event) => setEmail(event.target.value)} type="email" required />
            </label>
            <label>
              Password
              <input
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                type="password"
                minLength={8}
                required
              />
            </label>
            {error ? <p className="auth-error">{error}</p> : null}
            <button className="auth-primary-button" type="submit" disabled={isSubmitting}>
              {isSubmitting ? "Creating account..." : "Create account"}
            </button>
          </form>
        </>
      )}
    </AuthFormShell>
  );
}
