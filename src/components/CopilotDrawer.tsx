"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import { api, errorMessage, type ChatTurn, type CopilotCitation, type CopilotMetric } from "@/lib/api";
import { cx } from "@/lib/format";
import { Icon, LogoMark } from "./Icon";
import { buttonClass, Chip, ErrorBox, Money, Spinner } from "./ui";

interface CopilotMessage {
  id: number;
  role: "user" | "assistant";
  content: string;
  mode?: "gemini" | "fallback";
  citations?: CopilotCitation[];
  metrics?: CopilotMetric[];
  followUps?: string[];
}

interface CopilotContextValue {
  isOpen: boolean;
  open: (initialQuestion?: string) => void;
  close: () => void;
  toggle: () => void;
}

const CopilotContext = createContext<CopilotContextValue>({
  isOpen: false,
  open: () => {},
  close: () => {},
  toggle: () => {},
});

export function useCopilot() {
  return useContext(CopilotContext);
}

const STARTER_PROMPTS = [
  "Summarize invoices needing review",
  "Who are my top suppliers by spend?",
  "Any validation mismatches or duplicates?",
  "What is my total spend by currency?",
];

function renderRichLines(text: string) {
  const blocks = text.split(/\n{2,}/);
  return blocks.map((block, bi) => {
    const lines = block.split("\n").filter((l) => l.trim() !== "");
    const isList = lines.every((l) => /^[-*]\s+/.test(l.trim()));
    if (isList) {
      return (
        <ul key={bi} className="list-disc space-y-1 pl-4">
          {lines.map((l, li) => (
            <li key={li}>{formatInline(l.trim().replace(/^[-*]\s+/, ""))}</li>
          ))}
        </ul>
      );
    }
    return (
      <p key={bi} className="leading-relaxed">
        {lines.map((l, li) => (
          <span key={li}>
            {li > 0 && <br />}
            {formatInline(l)}
          </span>
        ))}
      </p>
    );
  });
}

function formatInline(line: string): ReactNode[] {
  // Minimal safe inline formatting for **bold**, `code`, and _italic_ without dangerouslySetInnerHTML.
  const parts = line.split(/(\*\*[^*]+\*\*|`[^`]+`|_[^_]+_)/g);
  return parts.map((p, idx) => {
    if (p.startsWith("**") && p.endsWith("**")) {
      return <strong key={idx} className="font-semibold text-ink-900">{p.slice(2, -2)}</strong>;
    }
    if (p.startsWith("`") && p.endsWith("`")) {
      return <code key={idx} className="rounded bg-ink-100 px-1 py-0.5 font-mono text-[11.5px] text-ink-800">{p.slice(1, -1)}</code>;
    }
    if (p.startsWith("_") && p.endsWith("_")) {
      return <em key={idx} className="text-ink-500">{p.slice(1, -1)}</em>;
    }
    return p;
  });
}

export function CopilotProvider({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const hideFab = pathname === "/login" || pathname?.startsWith("/share/");
  const [isOpen, setIsOpen] = useState(false);
  const [messages, setMessages] = useState<CopilotMessage[]>([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const seqRef = useRef(0);
  const scrollRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const sendQuestion = useCallback(
    async (raw: string) => {
      const q = raw.trim();
      if (!q || loading) return;
      setError(null);
      setInput("");
      const history: ChatTurn[] = messages.slice(-6).map((m) => ({ role: m.role, content: m.content }));
      seqRef.current += 1;
      const userMsg: CopilotMessage = { id: seqRef.current, role: "user", content: q };
      setMessages((prev) => [...prev, userMsg]);
      setLoading(true);
      try {
        const resp = await api.chat({ question: q, history });
        seqRef.current += 1;
        setMessages((prev) => [
          ...prev,
          {
            id: seqRef.current,
            role: "assistant",
            content: resp.answer,
            mode: resp.mode,
            citations: resp.citations,
            metrics: resp.summary_metrics,
            followUps: resp.follow_ups,
          },
        ]);
      } catch (e) {
        setError(errorMessage(e));
      } finally {
        setLoading(false);
      }
    },
    [loading, messages, setError, setInput, setMessages, setLoading],
  );

  const open = useCallback(
    (initialQuestion?: string) => {
      setIsOpen(true);
      if (initialQuestion) {
        void sendQuestion(initialQuestion);
      }
    },
    [sendQuestion],
  );
  const close = useCallback(() => setIsOpen(false), []);
  const toggle = useCallback(() => setIsOpen((v) => !v), []);

  // Global Ctrl+K / Cmd+K shortcut to toggle Ask DocDesk; Escape to close.
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setIsOpen((v) => !v);
      } else if (e.key === "Escape" && isOpen) {
        setIsOpen(false);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [isOpen]);

  // Focus input when opened and auto-scroll on new messages.
  useEffect(() => {
    if (isOpen) {
      setTimeout(() => inputRef.current?.focus(), 60);
    }
  }, [isOpen]);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, loading]);

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    void sendQuestion(input);
  }

  return (
    <CopilotContext.Provider value={{ isOpen, open, close, toggle }}>
      {children}
      {/* Bottom-right floating AI button (concentric rounded corners & balanced optical padding) */}
      <button
        type="button"
        onClick={toggle}
        title="Ask DocDesk AI (Ctrl+K)"
        aria-label="Open Ask DocDesk AI"
        aria-expanded={isOpen}
        className={cx(
          "print-hidden group fixed bottom-[calc(1rem+env(safe-area-inset-bottom))] right-3.5 z-30 flex items-center gap-2.5 rounded-[14px] border border-line-strong bg-white p-2 text-ink-900 shadow-[0_10px_28px_-6px_rgb(28_28_28/0.2),0_2px_6px_rgb(28_28_28/0.08)] transition-all duration-200 hover:-translate-y-0.5 hover:border-ember-300 hover:shadow-[0_14px_32px_-6px_rgb(74_56_245/0.25)] active:translate-y-0 sm:bottom-6 sm:right-6 sm:pl-2 sm:pr-3.5",
          isOpen && "pointer-events-none translate-y-2 scale-95 opacity-0",
          hideFab && "hidden",
        )}
      >
        <span className="relative inline-flex shrink-0 transition-transform duration-200 group-hover:scale-105">
          <LogoMark size={28} />
          <span
            aria-hidden
            className="absolute -right-0.5 -top-0.5 h-2 w-2 rounded-full bg-ember-500 ring-2 ring-white"
          />
        </span>
        <span className="hidden text-[13px] font-semibold leading-none tracking-tight text-ink-900 sm:inline">
          Ask AI
        </span>
      </button>
      <div inert={!isOpen}>
        <div
          aria-hidden
          onClick={close}
          className={cx(
            "fixed inset-0 z-40 bg-ink-950/35 backdrop-blur-[2px] transition-opacity duration-200",
            isOpen ? "opacity-100" : "pointer-events-none opacity-0",
          )}
        />
        <aside
          role="dialog"
          aria-modal="true"
          aria-label="Ask DocDesk AI Copilot"
          className={cx(
            "fixed inset-y-0 right-0 z-50 flex w-full flex-col border-l border-line bg-white shadow-2xl transition-transform duration-250 ease-out sm:w-[460px] sm:max-w-[94vw]",
            isOpen ? "translate-x-0" : "translate-x-full",
          )}
        >
          {/* Header */}
          <header className="flex items-center gap-3 border-b border-line px-4 py-3.5">
            <span className="shrink-0">
              <LogoMark size={34} />
            </span>
            <div className="min-w-0 flex-1">
              <h2 className="font-display text-[15px] font-bold text-ink-900">Ask DocDesk</h2>
              <p className="truncate text-xs text-ink-400">Hybrid SQL + RAG copilot with grounded citations</p>
            </div>
            {messages.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setMessages([]);
                  setError(null);
                }}
                className={buttonClass("ghost", "sm")}
                title="Clear conversation"
              >
                Clear
              </button>
            )}
            <button
              type="button"
              onClick={close}
              aria-label="Close Ask DocDesk"
              className="grid h-8 w-8 place-items-center rounded-lg text-ink-500 transition-colors hover:bg-ink-50 hover:text-ink-900"
            >
              <Icon name="x" size={18} />
            </button>
          </header>

          {/* Messages */}
          <div ref={scrollRef} className="scrollbar-thin flex-1 space-y-4 overflow-y-auto px-4 py-4">
            {messages.length === 0 ? (
              <div className="space-y-5 pt-4">
                <div className="rounded-lg border border-line bg-paper/70 p-4">
                  <p className="font-display text-sm font-semibold text-ink-900">Ask anything about your invoices</p>
                  <p className="mt-1 text-xs leading-relaxed text-ink-500">
                    Answers combine exact <span className="font-semibold text-ink-700">Decimal SQL totals</span> with{" "}
                    <span className="font-semibold text-ink-700">pgvector / hybrid search</span> so numbers are never guessed,
                    and every source links straight to the document.
                  </p>
                </div>
                <div className="space-y-2">
                  <p className="text-xs font-semibold uppercase tracking-[0.12em] text-ink-400">Try asking</p>
                  <div className="flex flex-col gap-2">
                    {STARTER_PROMPTS.map((prompt) => (
                      <button
                        key={prompt}
                        type="button"
                        onClick={() => void sendQuestion(prompt)}
                        className="flex items-center justify-between gap-2 rounded-lg border border-line bg-white px-3.5 py-2.5 text-left text-[13px] font-medium text-ink-700 transition hover:border-ember-300 hover:bg-ember-50/50 hover:text-ember-800"
                      >
                        <span>{prompt}</span>
                        <Icon name="arrowRight" size={14} className="shrink-0 text-ink-400" />
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            ) : (
              messages.map((m) => (
                <div key={m.id} className={cx("flex flex-col", m.role === "user" ? "items-end" : "items-start")}>
                  {m.role === "user" ? (
                    <div className="max-w-[85%] rounded-lg bg-ink-900 px-3.5 py-2.5 text-[13.5px] text-white">
                      {m.content}
                    </div>
                  ) : (
                    <div className="w-full space-y-3 rounded-lg border border-line bg-paper/60 p-3.5 text-[13.5px] text-ink-700">
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-ink-900">
                          <LogoMark size={16} />
                          DocDesk
                        </span>
                        <Chip>{m.mode === "gemini" ? "Gemini RAG" : "SQL Summary"}</Chip>
                      </div>

                      {m.metrics && m.metrics.length > 0 && (
                        <div className="flex flex-wrap gap-1.5">
                          {m.metrics.map((metric) => (
                            <span
                              key={metric.label}
                              className="inline-flex items-center gap-1.5 rounded-md border border-line bg-white px-2 py-1 text-[11px]"
                            >
                              <span className="text-ink-400">{metric.label}:</span>
                              <span className="num font-semibold text-ink-900">{metric.value}</span>
                            </span>
                          ))}
                        </div>
                      )}

                      <div className="space-y-2">{renderRichLines(m.content)}</div>

                      {m.citations && m.citations.length > 0 && (
                        <div className="space-y-1.5 border-t border-line pt-2.5">
                          <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-ink-400">
                            Sources ({m.citations.length})
                          </p>
                          <div className="grid grid-cols-1 gap-1.5">
                            {m.citations.map((c) => (
                              <Link
                                key={c.document_id}
                                href={`/documents/${c.document_id}`}
                                onClick={close}
                                className="group flex items-center justify-between gap-3 rounded-md border border-line bg-white px-2.5 py-2 text-xs transition hover:border-ember-300 hover:bg-ember-50/40"
                              >
                                <div className="min-w-0">
                                  <p className="truncate font-semibold text-ink-900 group-hover:text-ember-700">
                                    {c.invoice_number ?? c.filename}
                                    {c.page_number !== null && (
                                      <span className="ml-1 font-normal text-ink-400">· p.{c.page_number}</span>
                                    )}
                                  </p>
                                  <p className="truncate text-[11px] text-ink-500">
                                    {c.supplier_name ?? c.filename}
                                  </p>
                                </div>
                                <Money amount={c.total} currency={c.currency} className="shrink-0 font-semibold text-ink-800" />
                              </Link>
                            ))}
                          </div>
                        </div>
                      )}

                      {m.followUps && m.followUps.length > 0 && (
                        <div className="flex flex-wrap gap-1.5 pt-1">
                          {m.followUps.map((fq) => (
                            <button
                              key={fq}
                              type="button"
                              disabled={loading}
                              onClick={() => void sendQuestion(fq)}
                              className="rounded-md border border-line bg-white px-2 py-1 text-[11.5px] font-medium text-ink-600 transition hover:border-ember-300 hover:text-ember-700 disabled:opacity-50"
                            >
                              {fq}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              ))
            )}

            {loading && (
              <div className="flex items-center gap-2 rounded-lg border border-line bg-paper/60 px-3.5 py-3 text-xs text-ink-500">
                <Spinner />
                Querying SQL totals &amp; searching documents…
              </div>
            )}
            {error && <ErrorBox message={error} />}
          </div>

          {/* Input */}
          <form onSubmit={onSubmit} className="border-t border-line bg-white px-3 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))]">
            <div className="flex items-center gap-2">
              <label htmlFor="copilot-input" className="sr-only">Ask a question</label>
              <input
                ref={inputRef}
                id="copilot-input"
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                maxLength={2000}
                placeholder="Ask about spend, suppliers, mismatches…"
                className="h-10 flex-1 rounded-lg border border-line-strong bg-paper/50 px-3 text-sm text-ink-900 placeholder:text-ink-400 focus:border-ember-500 focus:bg-white focus:outline-none focus:ring-4 focus:ring-ember-500/15"
              />
              <button
                type="submit"
                disabled={!input.trim() || loading}
                aria-label="Send question"
                className={cx(buttonClass("accent"), "h-10 w-10 shrink-0 px-0")}
              >
                <Icon name="send" size={16} />
              </button>
            </div>
            <p className="mt-1.5 px-1 text-[11px] text-ink-400">
              Press <kbd className="rounded border border-line px-1 font-sans">Ctrl K</kbd> anywhere to toggle Ask DocDesk.
            </p>
          </form>
        </aside>
      </div>
    </CopilotContext.Provider>
  );
}
