"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { errorMessage } from "@/lib/api";
import { BRAND } from "@/lib/brand";
import { useAuth } from "@/components/AuthProvider";
import { LoginMascots, type MascotMood } from "@/components/auth/LoginMascots";
import { Icon, LogoMark } from "@/components/Icon";
import { useToast } from "@/components/Toast";
import { ErrorBox, Spinner } from "@/components/ui";

const underlineInputClass =
  "login-underline-input block w-full border-0 border-b-[1.5px] border-ink-200 bg-transparent px-0 py-2.5 text-[15px] text-ink-950 placeholder:text-ink-300 transition-colors focus:border-ink-950 focus:outline-none";

const microLabelClass = "block text-[11px] font-semibold tracking-wide text-ink-500";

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

  // Derive mascot mood cleanly without setState-in-effect
  let mood: MascotMood = "idle";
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
    ? Math.max(email.length, workspaceName.length, fullName.length)
    : email.length;
  const typingProgress = Math.min(1, activeLen / 28);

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
      }, 480);
    } catch (err) {
      setError(errorMessage(err));
      setMoodOverride("error");
      setShakeKey((k) => k + 1);
      window.setTimeout(() => {
        setMoodOverride((curr) => (curr === "error" ? null : curr));
      }, 1300);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#e9e9ec] px-3 py-6 sm:px-6 sm:py-10 dark:bg-ink-950">
      <div
        key={shakeKey}
        className={[
          "w-full max-w-[940px] overflow-hidden rounded-[26px] bg-[#f1f1f3] p-3 shadow-[0_32px_70px_-24px_rgb(18_18_24/0.24),0_2px_8px_rgb(18_18_24/0.06)] ring-1 ring-black/[0.06] md:grid md:grid-cols-12 md:gap-3 dark:bg-ink-900 dark:ring-white/[0.08]",
          shakeKey > 0 ? "animate-login-shake" : "animate-login-card",
        ].join(" ")}
      >
        {/* Left playful 4-character stage */}
        <div className="relative h-[220px] overflow-hidden rounded-[18px] bg-[#f1f1f3] md:col-span-6 md:h-auto md:min-h-[560px] dark:bg-ink-800/40">
          <LoginMascots mood={mood} typingProgress={typingProgress} />
        </div>

        {/* Right crisp white sign-in panel */}
        <div className="mt-3 flex flex-col justify-between rounded-[18px] bg-white px-7 py-9 shadow-[0_2px_16px_rgb(18_18_24/0.05)] sm:px-11 sm:py-11 md:col-span-6 md:mt-0 dark:bg-[#141416]">
          <div>
            {/* Centered logo mark */}
            <div className="flex flex-col items-center text-center">
              <LogoMark size={40} />
              <p className="mt-2.5 text-[10px] font-bold uppercase tracking-[0.22em] text-ink-400">
                {BRAND.name}
              </p>
              <h1 className="mt-5 font-display text-[26px] font-bold tracking-tight text-ink-950 sm:text-[30px]">
                {isSetup ? "Create Admin" : "Welcome back!"}
              </h1>
              <p className="mt-1 text-xs text-ink-400 sm:text-sm">
                {isSetup
                  ? "Set up your workspace to lock DocDesk"
                  : "Please enter your details"}
              </p>
            </div>

            {loading ? (
              <div className="flex items-center justify-center gap-2 py-16 text-sm text-ink-500">
                <Spinner /> Checking workspace status…
              </div>
            ) : (
              <form onSubmit={(e) => void onSubmit(e)} className="mt-9 space-y-6">
                {error && <ErrorBox message={error} />}

                {isSetup && (
                  <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
                    <div>
                      <label htmlFor="auth-ws" className={microLabelClass}>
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
                        className={underlineInputClass}
                      />
                    </div>
                    <div>
                      <label htmlFor="auth-name" className={microLabelClass}>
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
                        className={underlineInputClass}
                      />
                    </div>
                  </div>
                )}

                <div>
                  <label htmlFor="auth-email" className={microLabelClass}>
                    Email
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
                    className={underlineInputClass}
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between gap-2">
                    <label htmlFor="auth-password" className={microLabelClass}>
                      Password
                    </label>
                    {showPassword && (
                      <span className="text-[11px] font-medium text-ink-400">
                        Characters aren&apos;t peeking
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
                      className={`${underlineInputClass} pr-10`}
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      aria-label={showPassword ? "Hide password" : "Show password"}
                      title={showPassword ? "Hide password" : "Show password"}
                      className="absolute right-0 top-1/2 grid h-8 w-8 -translate-y-1/2 place-items-center rounded-full text-ink-400 transition-colors hover:bg-ink-50 hover:text-ink-900"
                    >
                      <Icon name={showPassword ? "eyeOff" : "eye"} size={17} />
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
                        className="h-3.5 w-3.5 rounded border-ink-300 accent-[#111111]"
                      />
                      <span>Remember me</span>
                    </label>
                  </div>
                )}

                <div className="pt-2">
                  <button
                    type="submit"
                    disabled={busy}
                    onMouseEnter={() => setHoverSubmit(true)}
                    onMouseLeave={() => setHoverSubmit(false)}
                    className="flex h-12 w-full items-center justify-center gap-2 rounded-full bg-[#111111] px-5 text-[14px] font-semibold tracking-tight text-white shadow-[0_6px_18px_-6px_rgb(17_17_17/0.5)] transition-all hover:-translate-y-[1px] hover:bg-[#222222] active:translate-y-0 disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {busy ? (
                      <>
                        <Spinner /> {isSetup ? "Securing workspace…" : "Log in…"}
                      </>
                    ) : isSetup ? (
                      "Create Admin & Lock Workspace"
                    ) : (
                      "Log in"
                    )}
                  </button>
                </div>
              </form>
            )}
          </div>

          <div className="mt-9 border-t border-line pt-4 text-center text-xs text-ink-400">
            {isSetup ? (
              <div className="flex items-center justify-between">
                <span>Open local mode active</span>
                <Link href="/dashboard" className="font-semibold text-ink-700 hover:text-ink-950">
                  Skip for now →
                </Link>
              </div>
            ) : (
              <span>New team members are added by an Admin in Settings.</span>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
