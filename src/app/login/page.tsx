"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { errorMessage } from "@/lib/api";
import { BRAND } from "@/lib/brand";
import { cx } from "@/lib/format";
import { useAuth } from "@/components/AuthProvider";
import { LivingSkyline, type SkylineMood } from "@/components/auth/LivingSkyline";
import { Icon, LogoMark } from "@/components/Icon";
import { useToast } from "@/components/Toast";
import { ErrorBox, Spinner } from "@/components/ui";

const fieldInputClass =
  "login-clean-input block h-11 w-full rounded-[8px] border border-line-strong bg-white px-3.5 text-sm text-ink-950 placeholder:text-ink-300 transition focus:border-ember-500 focus:ring-2 focus:ring-ember-500/15 focus:outline-none dark:bg-[#141416] dark:text-ink-50";

const fieldLabelClass = "mb-1.5 block text-xs font-semibold text-ink-700";

export default function LoginPage() {
  const router = useRouter();
  const { notify } = useToast();
  const { user, hasUsers, loading, login, register } = useAuth();

  const [workspaceName, setWorkspaceName] = useState("");
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [rememberMe, setRememberMe] = useState(true);
  const [showPassword, setShowPassword] = useState(false);

  const [focusedField, setFocusedField] = useState<"none" | "text" | "password">("none");
  const [hoverSubmit, setHoverSubmit] = useState(false);
  const [moodOverride, setMoodOverride] = useState<"error" | "success" | null>(null);
  const [shakeKey, setShakeKey] = useState(0);

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isSetup = !hasUsers;

  useEffect(() => {
    if (!loading && user && moodOverride !== "success") {
      router.replace("/dashboard");
    }
  }, [loading, user, router, moodOverride]);

  let mood: SkylineMood = "idle";
  if (moodOverride === "success") {
    mood = "success";
  } else if (moodOverride === "error") {
    mood = "error";
  } else if (showPassword && (focusedField === "password" || password.length > 0)) {
    mood = "password_visible";
  } else if (focusedField === "password") {
    mood = "password_hidden";
  } else if (hoverSubmit) {
    mood = "hover_submit";
  } else if (focusedField === "text") {
    mood = "typing";
  }

  const activeLen = isSetup
    ? Math.max(email.length, workspaceName.length, fullName.length, password.length)
    : Math.max(email.length, password.length);
  const typingProgress = Math.min(1, activeLen / 22);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setMoodOverride(null);
    setBusy(true);
    try {
      if (isSetup) {
        await register({
          workspace_name: workspaceName.trim(),
          full_name: fullName.trim(),
          email: email.trim(),
          password,
        });
        setMoodOverride("success");
        notify("Workspace secured — Admin account created!", "success");
      } else {
        await login(email.trim(), password);
        setMoodOverride("success");
        notify("Welcome back to DocDesk.", "success");
      }
      window.setTimeout(() => {
        router.replace("/dashboard");
      }, 420);
    } catch (err) {
      setError(errorMessage(err));
      setMoodOverride("error");
      setShakeKey((k) => k + 1);
      window.setTimeout(() => {
        setMoodOverride((curr) => (curr === "error" ? null : curr));
      }, 1400);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="fixed inset-0 z-20 flex items-center justify-center overflow-y-auto bg-white px-4 py-8 sm:px-6">
      <div
        key={shakeKey}
        className={cx(
          "relative z-10 my-auto w-full max-w-[940px] overflow-hidden rounded-[16px] border border-line-strong/80 bg-white shadow-[0_24px_64px_-28px_rgb(28_28_28/0.12),0_2px_8px_rgb(28_28_28/0.03)] md:grid md:grid-cols-12",
          shakeKey > 0 ? "animate-login-shake" : "animate-login-card",
        )}
      >
        {/* Left living architectural skyline stage */}
        <aside className="flex flex-col justify-between border-b border-line bg-white px-5 pt-5 md:col-span-6 md:border-b-0 md:border-r md:px-6 md:pt-6">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <LogoMark size={26} />
              <span className="font-display text-[14px] font-bold tracking-tight text-ink-950">
                {BRAND.name}
              </span>
            </div>
            <span
              className={cx(
                "inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10.5px] font-semibold ring-1 ring-inset transition-colors",
                mood === "password_visible"
                  ? "bg-amber-50 text-amber-800 ring-amber-200"
                  : mood === "success"
                    ? "bg-emerald-50 text-emerald-700 ring-emerald-200"
                    : mood === "error"
                      ? "bg-red-50 text-red-700 ring-red-200"
                      : "bg-white text-ink-600 ring-line",
              )}
            >
              <Icon name="shield" size={11} className={mood === "password_visible" ? "text-amber-600" : "text-ember-600"} />
              {mood === "password_visible"
                ? "Shutters down"
                : mood === "success"
                  ? "Access granted"
                  : mood === "error"
                    ? "Check credentials"
                    : isSetup
                      ? "Setup mode"
                      : "Encrypted"}
            </span>
          </div>

          <div className="mt-2 h-[210px] md:mt-4 md:h-[510px]">
            <LivingSkyline mood={mood} typingProgress={typingProgress} />
          </div>
        </aside>

        {/* Right pure-white minimalist form */}
        <section className="flex flex-col justify-between bg-white p-7 sm:p-11 md:col-span-6">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-ember-600">
              {isSetup ? "Workspace setup" : "Workspace access"}
            </p>
            <h1 className="mt-2 font-display text-2xl font-bold tracking-tight text-ink-950 sm:text-[28px]">
              {isSetup ? "Create Admin" : "Welcome back!"}
            </h1>
            <p className="mt-1.5 text-sm text-ink-500">
              {isSetup
                ? "Lock your workspace, protect your Gemini API quota, and invite your team."
                : "Enter your workspace email and password to continue."}
            </p>

            {loading ? (
              <div className="flex items-center gap-2 py-14 text-sm text-ink-500">
                <Spinner /> Checking workspace status…
              </div>
            ) : (
              <form onSubmit={(e) => void onSubmit(e)} className="mt-8 space-y-4">
                {error && <ErrorBox message={error} />}

                {isSetup && (
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div>
                      <label htmlFor="auth-ws" className={fieldLabelClass}>
                        Workspace / Company
                      </label>
                      <input
                        id="auth-ws"
                        required
                        minLength={2}
                        maxLength={160}
                        value={workspaceName}
                        onFocus={() => setFocusedField("text")}
                        onBlur={() => setFocusedField("none")}
                        onChange={(e) => setWorkspaceName(e.target.value)}
                        placeholder="Acme Finance Ltd."
                        className={fieldInputClass}
                      />
                    </div>
                    <div>
                      <label htmlFor="auth-name" className={fieldLabelClass}>
                        Full name
                      </label>
                      <input
                        id="auth-name"
                        required
                        minLength={2}
                        maxLength={160}
                        value={fullName}
                        onFocus={() => setFocusedField("text")}
                        onBlur={() => setFocusedField("none")}
                        onChange={(e) => setFullName(e.target.value)}
                        placeholder="Fardin Rahman"
                        className={fieldInputClass}
                      />
                    </div>
                  </div>
                )}

                <div>
                  <label htmlFor="auth-email" className={fieldLabelClass}>
                    Email address
                  </label>
                  <input
                    id="auth-email"
                    type="email"
                    required
                    autoComplete="email"
                    value={email}
                    onFocus={() => setFocusedField("text")}
                    onBlur={() => setFocusedField("none")}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@company.com"
                    className={fieldInputClass}
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between gap-2">
                    <label htmlFor="auth-password" className={fieldLabelClass}>
                      Password
                    </label>
                    {showPassword && (
                      <span className="mb-1.5 text-[11px] font-medium text-ink-400">
                        Towers aren&apos;t peeking
                      </span>
                    )}
                  </div>
                  <div className="relative">
                    <input
                      id="auth-password"
                      type={showPassword ? "text" : "password"}
                      required
                      minLength={isSetup ? 8 : 1}
                      autoComplete={isSetup ? "new-password" : "current-password"}
                      value={password}
                      onFocus={() => setFocusedField("password")}
                      onBlur={() => setFocusedField("none")}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder={isSetup ? "At least 8 characters" : "Enter your password"}
                      className={cx(fieldInputClass, "pr-11")}
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      aria-label={showPassword ? "Hide password" : "Show password"}
                      title={showPassword ? "Hide password" : "Show password"}
                      className="absolute right-1.5 top-1/2 grid h-8 w-8 -translate-y-1/2 place-items-center rounded-[6px] text-ink-400 transition-colors hover:bg-ink-50 hover:text-ink-900"
                    >
                      <Icon name={showPassword ? "eyeOff" : "eye"} size={16} />
                    </button>
                  </div>
                </div>

                {!isSetup && (
                  <div className="flex items-center pt-0.5 text-xs">
                    <label className="flex cursor-pointer items-center gap-2 text-ink-600 select-none">
                      <input
                        type="checkbox"
                        checked={rememberMe}
                        onChange={(e) => setRememberMe(e.target.checked)}
                        className="h-3.5 w-3.5 rounded border-ink-300 accent-ink-900"
                      />
                      <span>Keep me signed in</span>
                    </label>
                  </div>
                )}

                <div className="pt-2">
                  <button
                    type="submit"
                    disabled={busy}
                    onMouseEnter={() => setHoverSubmit(true)}
                    onMouseLeave={() => setHoverSubmit(false)}
                    className="group flex h-11 w-full items-center justify-center gap-2 rounded-[8px] bg-ink-900 px-4 text-sm font-semibold text-white transition hover:bg-ink-950 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {busy ? (
                      <>
                        <Spinner /> {isSetup ? "Securing workspace…" : "Signing in…"}
                      </>
                    ) : (
                      <>
                        <span>{isSetup ? "Create Admin & Lock Workspace" : "Sign in"}</span>
                        <Icon
                          name="arrowRight"
                          size={15}
                          className="transition-transform group-hover:translate-x-0.5"
                        />
                      </>
                    )}
                  </button>
                </div>
              </form>
            )}
          </div>

          <div className="mt-8 border-t border-line pt-4 text-xs text-ink-400">
            {isSetup ? (
              <div className="flex items-center justify-between gap-2">
                <span>Currently in open local mode</span>
                <Link href="/dashboard" className="font-semibold text-ink-700 hover:text-ink-950">
                  Skip for now →
                </Link>
              </div>
            ) : (
              <span>New team members are added by an Admin in Settings.</span>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
