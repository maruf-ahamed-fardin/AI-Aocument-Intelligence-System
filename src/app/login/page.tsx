"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { errorMessage } from "@/lib/api";
import { BRAND } from "@/lib/brand";
import { useAuth } from "@/components/AuthProvider";
import { Icon, LogoMark } from "@/components/Icon";
import { useToast } from "@/components/Toast";
import { buttonClass, ErrorBox, inputClass, labelClass, Spinner } from "@/components/ui";

export default function LoginPage() {
  const router = useRouter();
  const { notify } = useToast();
  const { user, hasUsers, loading, login, register } = useAuth();
  const [workspaceName, setWorkspaceName] = useState("");
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isSetup = !hasUsers;

  useEffect(() => {
    if (!loading && user) {
      router.replace("/dashboard");
    }
  }, [loading, user, router]);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      if (isSetup) {
        await register({
          workspace_name: workspaceName.trim(),
          full_name: fullName.trim(),
          email: email.trim(),
          password,
        });
        notify("Workspace secured — Admin account created!", "success");
      } else {
        await login(email.trim(), password);
        notify("Welcome back to DocDesk.", "success");
      }
      router.replace("/dashboard");
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex min-h-[calc(100vh-6rem)] flex-col items-center justify-center px-2 py-8">
      <div className="w-full max-w-[420px] rounded-[var(--radius-card)] border border-line bg-white p-6 shadow-[var(--shadow-raised)] sm:p-8">
        <div className="flex items-center gap-3">
          <LogoMark size={38} />
          <div>
            <p className="font-display text-lg font-bold tracking-tight text-ink-900">{BRAND.name}</p>
            <p className="text-xs text-ink-400">{BRAND.tagline}</p>
          </div>
        </div>

        <div className="mt-6">
          <h1 className="font-display text-xl font-bold text-ink-900">
            {isSetup ? "Set up your DocDesk Admin" : "Sign in to DocDesk"}
          </h1>
          <p className="mt-1 text-sm leading-relaxed text-ink-500">
            {isSetup
              ? "Create the first Admin account to lock your workspace, protect your Gemini API quota, and invite team members."
              : "Enter your workspace email and password to continue."}
          </p>
        </div>

        {loading ? (
          <div className="flex items-center gap-2 py-10 text-sm text-ink-500">
            <Spinner /> Checking workspace status…
          </div>
        ) : (
          <form onSubmit={(e) => void onSubmit(e)} className="mt-6 space-y-4">
            {error && <ErrorBox message={error} />}

            {isSetup && (
              <>
                <div>
                  <label htmlFor="auth-ws" className={labelClass}>Workspace / Company name</label>
                  <input
                    id="auth-ws"
                    required
                    minLength={2}
                    maxLength={160}
                    value={workspaceName}
                    onChange={(e) => setWorkspaceName(e.target.value)}
                    placeholder="Acme Finance Ltd."
                    className={inputClass}
                  />
                </div>
                <div>
                  <label htmlFor="auth-name" className={labelClass}>Your full name</label>
                  <input
                    id="auth-name"
                    required
                    minLength={2}
                    maxLength={160}
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Fardin Rahman"
                    className={inputClass}
                  />
                </div>
              </>
            )}

            <div>
              <label htmlFor="auth-email" className={labelClass}>Email address</label>
              <input
                id="auth-email"
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@company.com"
                className={inputClass}
              />
            </div>

            <div>
              <label htmlFor="auth-password" className={labelClass}>Password</label>
              <input
                id="auth-password"
                type="password"
                required
                minLength={isSetup ? 8 : 1}
                autoComplete={isSetup ? "new-password" : "current-password"}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={isSetup ? "At least 8 characters" : "Enter your password"}
                className={inputClass}
              />
            </div>

            <button
              type="submit"
              disabled={busy}
              className={`${buttonClass("accent", "lg")} w-full`}
            >
              {busy ? (
                <>
                  <Spinner /> {isSetup ? "Securing workspace…" : "Signing in…"}
                </>
              ) : (
                <>
                  <Icon name="shield" size={16} />
                  {isSetup ? "Create Admin & Lock Workspace" : "Sign in"}
                </>
              )}
            </button>
          </form>
        )}

        <div className="mt-6 flex items-center justify-between border-t border-line pt-4 text-xs text-ink-400">
          {isSetup ? (
            <>
              <span>Currently in open local mode</span>
              <Link href="/dashboard" className="font-semibold text-ink-600 hover:text-ink-900">
                Skip for now →
              </Link>
            </>
          ) : (
            <span>New team members are added by an Admin in Settings.</span>
          )}
        </div>
      </div>
    </div>
  );
}
