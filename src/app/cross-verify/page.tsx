"use client";

import Link from "next/link";
import { useState, useSyncExternalStore } from "react";
import {
  api,
  errorMessage,
  isProcessedStatus,
  type CrossVerifyOut,
  type CrossVerifyPair,
  type DocRole,
  type DocumentOut,
  type FieldCompareStatus,
  type ThreeWayMatchOut,
} from "@/lib/api";
import { cx, fieldLabel, formatDateTime, plural } from "@/lib/format";
import { useApi } from "@/lib/useApi";
import { Icon } from "@/components/Icon";
import {
  Alert,
  Badge,
  buttonClass,
  Card,
  EmptyState,
  ErrorBox,
  FileTypeIcon,
  labelClass,
  Money,
  PageHeader,
  RelativeTime,
  Segmented,
  selectClass,
  SkeletonRows,
} from "@/components/ui";

const ROW: Record<FieldCompareStatus, string> = {
  match: "",
  mismatch: "bg-red-50/70",
  missing_left: "bg-amber-50/60",
  missing_right: "bg-amber-50/60",
};

function Value({ v, strong }: { v: string | null; strong?: boolean }) {
  return v === null
    ? <span className="italic text-ink-300">not present</span>
    : <span className={cx("font-mono text-[12.5px]", strong ? "font-semibold text-ink-900" : "text-ink-700")}>{v}</span>;
}

function FieldStatus({ status }: { status: FieldCompareStatus }) {
  if (status === "match") return <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700"><Icon name="check" size={14} />Same</span>;
  if (status === "mismatch") return <span className="inline-flex items-center gap-1 text-xs font-semibold text-red-700"><Icon name="x" size={14} />Different</span>;
  return <span className="text-xs font-medium text-amber-700">Only on one side</span>;
}

function PairView({ pair, leftName, rightName }: { pair: CrossVerifyPair; leftName: string; rightName: string }) {
  const diffs = pair.fields.filter((f) => f.status !== "match").length;
  return (
    <section className="overflow-hidden rounded-lg border border-line bg-white">
      <header className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-line px-4 py-3">
        <span className="font-display font-semibold text-ink-900">Invoice {pair.invoice_number ?? "without a number"}</span>
        <Badge value={pair.status} />
        <span className="text-xs text-ink-400">
          {pair.status === "missing_right" && `Only in ${leftName}`}
          {pair.status === "missing_left" && `Only in ${rightName}`}
          {(pair.status === "match" || pair.status === "mismatch") && (
            <>
              {diffs ? plural(diffs, "difference") : "all fields agree"}
              {pair.matched_by && ` · paired by ${pair.matched_by === "invoice_number" ? "invoice number" : "supplier and total"}`}
            </>
          )}
        </span>
      </header>
      {pair.fields.length > 0 && (
        <>
          {/* Mobile stacked field comparison list */}
          <ul className="divide-y divide-line md:hidden">
            {pair.fields.map((f) => (
              <li key={f.field} className={cx("space-y-2 px-4 py-3", ROW[f.status])}>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-ink-700">{fieldLabel(f.field)}</span>
                  <FieldStatus status={f.status} />
                </div>
                <div className="grid grid-cols-2 gap-3 text-xs">
                  <div className="min-w-0">
                    <p className="mb-0.5 truncate text-[10.5px] font-medium uppercase tracking-wide text-ink-400">{leftName}</p>
                    <Value v={f.left} strong={f.status === "mismatch"} />
                  </div>
                  <div className="min-w-0">
                    <p className="mb-0.5 truncate text-[10.5px] font-medium uppercase tracking-wide text-ink-400">{rightName}</p>
                    <Value v={f.right} strong={f.status === "mismatch"} />
                  </div>
                </div>
              </li>
            ))}
          </ul>

          {/* Desktop comparison table */}
          <div className="hidden overflow-x-auto md:block">
            <table className="w-full min-w-[520px] text-sm">
              <thead className="bg-ink-50/60 text-left text-xs font-semibold uppercase tracking-wider text-ink-400">
                <tr>
                  <th scope="col" className="w-28 px-4 py-2 font-semibold sm:w-36">Field</th>
                  <th scope="col" className="px-4 py-2 font-semibold"><span className="block max-w-56 truncate normal-case tracking-normal">{leftName}</span></th>
                  <th scope="col" className="px-4 py-2 font-semibold"><span className="block max-w-56 truncate normal-case tracking-normal">{rightName}</span></th>
                  <th scope="col" className="w-36 px-4 py-2 text-right font-semibold">Result</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {pair.fields.map((f) => (
                  <tr key={f.field} className={ROW[f.status]}>
                    <th scope="row" className="px-4 py-2 text-left text-xs font-semibold text-ink-600">{fieldLabel(f.field)}</th>
                    <td className="px-4 py-2"><Value v={f.left} strong={f.status === "mismatch"} /></td>
                    <td className="px-4 py-2"><Value v={f.right} strong={f.status === "mismatch"} /></td>
                    <td className="px-4 py-2 text-right"><FieldStatus status={f.status} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
      {pair.line_items.some((li) => li.status !== "match") && (
        <div className="border-t border-line px-4 py-3">
          <p className="mb-2 text-xs font-bold uppercase tracking-[0.12em] text-ink-400">Line items that differ</p>
          <ul className="space-y-1.5 text-sm">
            {pair.line_items.filter((li) => li.status !== "match").map((li, i) => (
              <li key={i} className={cx("rounded-md px-3 py-2", li.status === "mismatch" ? "bg-red-50/70" : "bg-amber-50/60")}>
                <span className="font-medium text-ink-800">{li.description ?? "(no description)"}</span>
                <span className="ml-2 text-xs text-ink-500">
                  {li.status === "missing_right" ? `only in ${leftName}` : li.status === "missing_left" ? `only in ${rightName}` : "different values"}
                </span>
                {Object.entries(li.differences).map(([k, lr]) => (
                  <span key={k} className="ml-3 text-xs text-ink-600">
                    {fieldLabel(k)}: <span className="font-mono">{lr?.[0] ?? "—"}</span> → <span className="font-mono">{lr?.[1] ?? "—"}</span>
                  </span>
                ))}
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}

function ResultView({ cv, names }: { cv: CrossVerifyOut; names: Map<string, string> }) {
  const s = cv.summary;
  const leftName = names.get(cv.left_document_id) ?? "First document";
  const rightName = names.get(cv.right_document_id) ?? "Second document";
  const unpaired = s.missing_in_left + s.missing_in_right;
  const totalPairs = s.matches + s.mismatches + unpaired;
  const bar = [
    { n: s.matches, cls: "bg-emerald-500", label: "agree" },
    { n: s.mismatches, cls: "bg-red-500", label: "disagree" },
    { n: unpaired, cls: "bg-amber-400", label: "on one side only" },
  ];
  const verdict =
    cv.status === "match"
      ? "Both documents agree"
      : s.mismatches
        ? `${plural(s.mismatches, "invoice")} ${s.mismatches === 1 ? "disagrees" : "disagree"}`
        : `${plural(unpaired, "invoice")} ${unpaired === 1 ? "appears" : "appear"} in only one document`;

  // Problems first, then the invoices that agree.
  const order: Record<string, number> = { mismatch: 0, missing_left: 1, missing_right: 1, match: 2 };
  const pairs = [...cv.result.pairs].sort((a, b) => order[a.status] - order[b.status]);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="flex items-center gap-2 font-display text-xl font-bold text-ink-900">
            <span className={cx("grid h-8 w-8 place-items-center rounded-lg text-white", cv.status === "match" ? "bg-emerald-600" : "bg-red-600")}>
              <Icon name={cv.status === "match" ? "check" : "alert"} size={18} />
            </span>
            {verdict}
          </p>
          <p className="mt-1.5 flex flex-wrap items-center gap-1.5 text-sm text-ink-500">
            <Link href={`/documents/${cv.left_document_id}`} className="font-medium text-ink-800 hover:text-ember-600 hover:underline">{leftName}</Link>
            <span>compared with</span>
            <Link href={`/documents/${cv.right_document_id}`} className="font-medium text-ink-800 hover:text-ember-600 hover:underline">{rightName}</Link>
            <span className="text-ink-300">· {formatDateTime(cv.created_at)}</span>
          </p>
        </div>
        <dl className="flex w-full justify-start gap-6 text-left sm:w-auto sm:text-right">
          <div><dt className="text-xs font-semibold uppercase tracking-wider text-ink-400">First</dt><dd className="num font-display text-lg font-bold">{plural(s.left_invoices, "invoice")}</dd></div>
          <div><dt className="text-xs font-semibold uppercase tracking-wider text-ink-400">Second</dt><dd className="num font-display text-lg font-bold">{plural(s.right_invoices, "invoice")}</dd></div>
        </dl>
      </div>

      {totalPairs > 0 && (
        <div>
          <div className="flex h-2.5 overflow-hidden rounded-full bg-ink-100" role="img"
            aria-label={bar.map((b) => `${b.n} ${b.label}`).join(", ")}>
            {bar.filter((b) => b.n).map((b) => (
              <div key={b.label} className={b.cls} style={{ width: `${(b.n / totalPairs) * 100}%` }} />
            ))}
          </div>
          <ul className="mt-2.5 flex flex-wrap gap-x-5 gap-y-1 text-xs text-ink-500">
            {bar.map((b) => (
              <li key={b.label} className="flex items-center gap-1.5">
                <span aria-hidden className={cx("h-2 w-2 rounded-full", b.cls)} />
                <span className="num font-semibold text-ink-800">{b.n}</span> {b.label}
              </li>
            ))}
          </ul>
        </div>
      )}

      {pairs.length === 0 ? (
        <EmptyState icon="file" compact title="Neither document contains invoices" />
      ) : (
        <div className="space-y-4">
          {pairs.map((p, i) => (
            <PairView key={`${p.left_invoice_id}-${p.right_invoice_id}-${i}`} pair={p} leftName={leftName} rightName={rightName} />
          ))}
        </div>
      )}
    </div>
  );
}

function DocPicker({ id, label, hint, value, onChange, docs, exclude }: {
  id: string;
  label: string;
  hint: string;
  value: string;
  onChange: (v: string) => void;
  docs: DocumentOut[];
  exclude: string;
}) {
  const chosen = docs.find((d) => d.id === value);
  return (
    <div className={cx("flex-1 rounded-lg border p-4 transition-colors", chosen ? "border-ember-200 bg-ember-50/40" : "border-line bg-paper/60")}>
      <label htmlFor={id} className={labelClass}>{label}</label>
      <select id={id} className={selectClass} value={value} onChange={(e) => onChange(e.target.value)}>
        <option value="">Choose a document…</option>
        {docs.map((d) => (
          <option key={d.id} value={d.id} disabled={d.id === exclude}>
            {d.filename} — {plural(d.invoice_count, "invoice")}
          </option>
        ))}
      </select>
      <div className="mt-3 flex min-h-10 items-center gap-3">
        {chosen ? (
          <>
            <FileTypeIcon type={chosen.file_type} size="sm" />
            <div className="min-w-0 text-xs">
              <p className="truncate font-semibold text-ink-800">{chosen.filename}</p>
              <p className="text-ink-500">{plural(chosen.invoice_count, "invoice")} · uploaded <RelativeTime iso={chosen.created_at} /></p>
            </div>
          </>
        ) : (
          <p className="text-xs text-ink-400">{hint}</p>
        )}
      </div>
    </div>
  );
}

function useInitialQueryParams() {
  const search = useSyncExternalStore(
    () => () => {},
    () => window.location.search,
    () => "",
  );
  const params = new URLSearchParams(search);
  return { left: params.get("left") ?? "", right: params.get("right") ?? "" };
}

function roleLabel(role?: DocRole) {
  if (role === "purchase_order") return "PO";
  if (role === "receipt") return "Receipt";
  return "Invoice";
}

function ThreeWayResultView({ match, names }: { match: ThreeWayMatchOut; names: Map<string, string> }) {
  const res = match.result;
  const s = match.summary;
  const cur = s.currency;
  const poName = names.get(match.po_document_id) ?? "Purchase Order";
  const recName = names.get(match.receipt_document_id) ?? "Delivery Receipt";
  const invName = names.get(match.invoice_document_id) ?? "Vendor Invoice";

  const bannerTone = match.status === "approved" ? "success" : match.status === "variance" ? "warning" : "danger";
  const bannerTitle =
    match.status === "approved"
      ? "Approved to pay"
      : match.status === "variance"
        ? "Review variance before paying"
        : "Payment blocked — Discrepancy found";

  return (
    <div className="space-y-5">
      <Alert tone={bannerTone} title={bannerTitle}>
        <p>{res.verdict_message}</p>
        <p className="mt-1 text-xs opacity-80">
          PO: <Link href={`/documents/${match.po_document_id}`} className="underline">{poName}</Link>
          {" · "}Receipt: <Link href={`/documents/${match.receipt_document_id}`} className="underline">{recName}</Link>
          {" · "}Invoice: <Link href={`/documents/${match.invoice_document_id}`} className="underline">{invName}</Link>
        </p>
      </Alert>

      <div className="grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-line bg-line lg:grid-cols-4">
        <div className="bg-white p-4">
          <p className="text-xs font-semibold uppercase tracking-wider text-ink-400">PO Total</p>
          <p className="mt-1 font-display text-lg font-bold text-ink-900"><Money amount={s.po_total} currency={cur} /></p>
        </div>
        <div className="bg-white p-4">
          <p className="text-xs font-semibold uppercase tracking-wider text-ink-400">Receipt Total</p>
          <p className="mt-1 font-display text-lg font-bold text-ink-900"><Money amount={s.receipt_total} currency={cur} /></p>
        </div>
        <div className="bg-white p-4">
          <p className="text-xs font-semibold uppercase tracking-wider text-ink-400">Billed Total</p>
          <p className="mt-1 font-display text-lg font-bold text-ink-900"><Money amount={s.invoice_total} currency={cur} /></p>
        </div>
        <div className="bg-white p-4">
          <p className="text-xs font-semibold uppercase tracking-wider text-ink-400">Variance / Overbill</p>
          <p className={cx("mt-1 font-display text-lg font-bold", s.overbill_amount && Number(s.overbill_amount) > 0 ? "text-red-700" : "text-emerald-700")}>
            <Money amount={s.overbill_amount} currency={cur} />
          </p>
        </div>
      </div>

      {res.findings && res.findings.length > 0 && (
        <div className="space-y-2">
          <p className="text-xs font-bold uppercase tracking-[0.12em] text-ink-400">Findings ({res.findings.length})</p>
          <ul className="space-y-1.5">
            {res.findings.map((f, i) => (
              <li
                key={`${f.code}-${i}`}
                className={cx(
                  "flex flex-wrap items-center gap-2 rounded-lg border px-3.5 py-2 text-sm",
                  f.severity === "blocked" ? "border-red-200 bg-red-50/70 text-red-900" : "border-amber-200 bg-amber-50/70 text-amber-900",
                )}
              >
                <span className="rounded bg-white/80 px-1.5 py-0.5 font-mono text-[11px] font-semibold">{f.code}</span>
                <span>{f.message}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {res.line_items && res.line_items.length > 0 && (
        <div className="overflow-hidden rounded-lg border border-line bg-white">
          {/* Mobile 3-way line item cards */}
          <ul className="divide-y divide-line md:hidden">
            {res.line_items.map((li, i) => (
              <li
                key={`${li.description}-${i}`}
                className={cx("space-y-2.5 px-4 py-3.5", li.status === "blocked" ? "bg-red-50/60" : li.status === "variance" ? "bg-amber-50/60" : "")}
              >
                <div className="flex items-start justify-between gap-2">
                  <p className="min-w-0 text-[13.5px] font-semibold text-ink-900">{li.description}</p>
                  <Badge value={li.status} />
                </div>
                <dl className="grid grid-cols-3 gap-2 rounded-md bg-paper/70 px-2.5 py-2 text-xs">
                  <div>
                    <dt className="text-[10.5px] text-ink-400">Ordered</dt>
                    <dd className="num font-semibold text-ink-800">{li.ordered_qty ?? "—"}</dd>
                  </div>
                  <div>
                    <dt className="text-[10.5px] text-ink-400">Delivered</dt>
                    <dd className="num font-semibold text-ink-800">{li.delivered_qty ?? "—"}</dd>
                  </div>
                  <div>
                    <dt className="text-[10.5px] text-ink-400">Billed</dt>
                    <dd className="num font-bold text-ink-900">{li.billed_qty ?? "—"}</dd>
                  </div>
                </dl>
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="num text-ink-600">
                    Price: {li.po_unit_price ?? "—"} → <strong className="text-ink-900">{li.billed_unit_price ?? "—"}</strong>
                  </span>
                  {li.flags.length > 0 && (
                    <div className="flex flex-wrap gap-1">
                      {li.flags.map((flag) => (
                        <span key={flag} className="rounded bg-ink-100 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-ink-700">
                          {flag}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              </li>
            ))}
          </ul>

          {/* Desktop 3-way table */}
          <div className="hidden overflow-x-auto md:block">
            <table className="min-w-[700px] w-full text-sm">
              <thead className="bg-ink-50/60 text-left text-xs font-semibold uppercase tracking-wider text-ink-400">
                <tr className="border-b border-line">
                  <th scope="col" className="px-4 py-2.5 font-semibold">Item</th>
                  <th scope="col" className="px-3 py-2.5 text-right font-semibold">Ordered (PO)</th>
                  <th scope="col" className="px-3 py-2.5 text-right font-semibold">Delivered (GRN)</th>
                  <th scope="col" className="px-3 py-2.5 text-right font-semibold">Billed (Inv)</th>
                  <th scope="col" className="px-3 py-2.5 text-right font-semibold">PO vs Billed Price</th>
                  <th scope="col" className="px-4 py-2.5 text-right font-semibold">Status &amp; Flags</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {res.line_items.map((li, i) => (
                  <tr
                    key={`${li.description}-${i}`}
                    className={li.status === "blocked" ? "bg-red-50/60" : li.status === "variance" ? "bg-amber-50/60" : ""}
                  >
                    <td className="px-4 py-2.5 font-medium text-ink-900">{li.description}</td>
                    <td className="num px-3 py-2.5 text-right text-ink-700">{li.ordered_qty ?? "—"}</td>
                    <td className="num px-3 py-2.5 text-right text-ink-700">{li.delivered_qty ?? "—"}</td>
                    <td className="num px-3 py-2.5 text-right font-semibold text-ink-900">{li.billed_qty ?? "—"}</td>
                    <td className="num px-3 py-2.5 text-right text-xs text-ink-600">
                      {li.po_unit_price ?? "—"} → <span className="font-semibold text-ink-900">{li.billed_unit_price ?? "—"}</span>
                    </td>
                    <td className="px-4 py-2.5 text-right">
                      <div className="flex flex-wrap items-center justify-end gap-1.5">
                        <Badge value={li.status} />
                        {li.flags.map((flag) => (
                          <span key={flag} className="rounded bg-ink-100 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-ink-700">
                            {flag}
                          </span>
                        ))}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

export default function CrossVerifyPage() {
  const docs = useApi("cv-docs", () => api.listDocuments({ limit: 500 }));
  const history = useApi("cv-history", () => api.listCrossVerifications(20));
  const threeWayHistory = useApi("tw-history", () => api.listThreeWayMatches(20));
  const initial = useInitialQueryParams();
  const [mode, setMode] = useState<"two_way" | "three_way">("two_way");
  const [leftPick, setLeft] = useState<string | null>(null);
  const [rightPick, setRight] = useState<string | null>(null);
  const left = leftPick ?? initial.left;
  const right = rightPick ?? initial.right;
  const [poDoc, setPoDoc] = useState("");
  const [recDoc, setRecDoc] = useState("");
  const [invDoc, setInvDoc] = useState("");
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [shown, setShown] = useState<CrossVerifyOut | null>(null);
  const [shownThreeWay, setShownThreeWay] = useState<ThreeWayMatchOut | null>(null);

  const processed = (docs.data?.items ?? []).filter((d) => isProcessedStatus(d.status));
  const names = new Map((docs.data?.items ?? []).map((d) => [d.id, d.filename]));

  const sortedForRole = (targetRole: DocRole) =>
    [...processed].sort((a, b) => {
      const am = (a.doc_role ?? "invoice") === targetRole ? 0 : 1;
      const bm = (b.doc_role ?? "invoice") === targetRole ? 0 : 1;
      return am - bm;
    });

  async function run() {
    setRunning(true);
    setError(null);
    try {
      const cv = await api.crossVerify(left, right);
      setShown(cv);
      history.reload();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setRunning(false);
    }
  }

  async function runThreeWay() {
    setRunning(true);
    setError(null);
    try {
      const tw = await api.threeWayMatch(poDoc, recDoc, invDoc);
      setShownThreeWay(tw);
      threeWayHistory.reload();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setRunning(false);
    }
  }

  return (
    <div className="space-y-7">
      <PageHeader
        eyebrow="Verification"
        title={mode === "two_way" ? "Compare two documents" : "3-Way AP Matching"}
        description={
          mode === "two_way"
            ? "Check that two sources tell the same story — for example the PDF invoices from a supplier against your Excel ledger."
            : "Match Purchase Order (ordered), Delivery Receipt (delivered), and Vendor Invoice (billed) to catch overbilling, short deliveries, and price spikes."
        }
        actions={
          <Segmented<"two_way" | "three_way">
            label="Verification mode"
            fullWidth
            value={mode}
            onChange={(m) => {
              setMode(m);
              setError(null);
            }}
            options={[
              { id: "two_way", label: "2-Way Compare" },
              { id: "three_way", label: "3-Way Match" },
            ]}
          />
        }
      />

      {mode === "three_way" ? (
        <>
          <Card>
            {docs.error && <ErrorBox message={docs.error} onRetry={docs.reload} />}
            {docs.loading && <SkeletonRows rows={2} />}
            {docs.data && processed.length < 3 && (
              <EmptyState
                icon="tripleCheck"
                compact
                title="Three processed documents are needed"
                action={<Link href="/" className={buttonClass("primary", "sm")}>Upload documents</Link>}
              >
                Upload a Purchase Order, a Delivery Receipt (GRN), and a Vendor Invoice, then tag their roles inside each document view.
              </EmptyState>
            )}
            {docs.data && processed.length >= 3 && (
              <div className="space-y-4">
                <div className="grid grid-cols-1 gap-3 lg:grid-cols-3">
                  {(
                    [
                      { id: "tw-po", label: "1. Purchase Order (PO)", role: "purchase_order" as DocRole, value: poDoc, set: setPoDoc, hint: "What you ordered & agreed price." },
                      { id: "tw-rec", label: "2. Delivery Receipt (GRN)", role: "receipt" as DocRole, value: recDoc, set: setRecDoc, hint: "Quantities actually received." },
                      { id: "tw-inv", label: "3. Vendor Invoice", role: "invoice" as DocRole, value: invDoc, set: setInvDoc, hint: "What the supplier billed you." },
                    ]
                  ).map((picker) => (
                    <div
                      key={picker.id}
                      className={cx(
                        "rounded-lg border p-4 transition-colors",
                        picker.value ? "border-ember-200 bg-ember-50/40" : "border-line bg-paper/60",
                      )}
                    >
                      <label htmlFor={picker.id} className={labelClass}>{picker.label}</label>
                      <select
                        id={picker.id}
                        className={selectClass}
                        value={picker.value}
                        onChange={(e) => picker.set(e.target.value)}
                      >
                        <option value="">Choose document…</option>
                        {sortedForRole(picker.role).map((d) => (
                          <option key={d.id} value={d.id}>
                            [{roleLabel(d.doc_role)}] {d.filename}
                          </option>
                        ))}
                      </select>
                      <p className="mt-2 text-xs text-ink-400">{picker.hint}</p>
                    </div>
                  ))}
                </div>
                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
                  <p className="text-xs text-ink-500">
                    Automatically blocks payment on overbilled quantities, price increases above PO, or unordered items.
                  </p>
                  <button
                    type="button"
                    className={cx(buttonClass("accent", "lg"), "w-full sm:w-auto")}
                    disabled={!poDoc || !recDoc || !invDoc || running}
                    onClick={() => void runThreeWay()}
                  >
                    <Icon name="tripleCheck" size={18} />
                    {running ? "Matching…" : "Run 3-Way Match"}
                  </button>
                </div>
                {error && <ErrorBox message={error} />}
              </div>
            )}
          </Card>

          {shownThreeWay && (
            <Card
              title="3-Way Match Result"
              actions={
                <button type="button" className={buttonClass("ghost", "sm")} onClick={() => setShownThreeWay(null)}>
                  <Icon name="x" size={14} /> Close
                </button>
              }
            >
              <ThreeWayResultView match={shownThreeWay} names={names} />
            </Card>
          )}

          <Card flush title="Earlier 3-Way Matches" description="Audit trail of every PO / Receipt / Invoice verification.">
            {threeWayHistory.error && <div className="p-5"><ErrorBox message={threeWayHistory.error} onRetry={threeWayHistory.reload} /></div>}
            {threeWayHistory.loading && <SkeletonRows rows={2} />}
            {threeWayHistory.data && threeWayHistory.data.length === 0 && (
              <EmptyState icon="clock" compact title="No 3-way matches yet">
                Run a match above to inspect ordered vs delivered vs billed quantities.
              </EmptyState>
            )}
            {threeWayHistory.data && threeWayHistory.data.length > 0 && (
              <div className="overflow-x-auto">
                <table className="min-w-full text-sm">
                  <thead className="bg-ink-50/50 text-left text-xs font-semibold uppercase tracking-wider text-ink-400">
                    <tr className="border-b border-line">
                      <th scope="col" className="py-2.5 pl-5 pr-3 font-semibold">Documents</th>
                      <th scope="col" className="px-3 py-2.5 font-semibold">Verdict</th>
                      <th scope="col" className="hidden px-3 py-2.5 font-semibold md:table-cell">Totals (PO / Inv)</th>
                      <th scope="col" className="hidden px-3 py-2.5 font-semibold sm:table-cell">When</th>
                      <th scope="col" className="py-2.5 pr-5"><span className="sr-only">Actions</span></th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {threeWayHistory.data.map((m) => (
                      <tr key={m.id} className={cx("transition-colors", shownThreeWay?.id === m.id ? "bg-ember-50/50" : "hover:bg-ink-50/70")}>
                        <td className="max-w-md py-3 pl-5 pr-3 text-xs">
                          <span className="block truncate font-medium text-ink-800">PO: {names.get(m.po_document_id) ?? "Deleted"}</span>
                          <span className="block truncate text-ink-500">GRN: {names.get(m.receipt_document_id) ?? "Deleted"} · Inv: {names.get(m.invoice_document_id) ?? "Deleted"}</span>
                        </td>
                        <td className="px-3 py-3"><Badge value={m.status} /></td>
                        <td className="num hidden px-3 py-3 text-xs text-ink-600 md:table-cell">
                          {m.summary.currency ?? ""} {m.summary.po_total ?? "—"} / {m.summary.invoice_total ?? "—"}
                        </td>
                        <td className="hidden whitespace-nowrap px-3 py-3 text-ink-500 sm:table-cell">
                          <RelativeTime iso={m.created_at} />
                        </td>
                        <td className="py-3 pr-5 text-right">
                          <button type="button" className={buttonClass("secondary", "sm")} onClick={() => setShownThreeWay(m)}>
                            Open
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </>
      ) : (
        <>

      <Card>
        {docs.error && <ErrorBox message={docs.error} onRetry={docs.reload} />}
        {docs.loading && <SkeletonRows rows={2} />}
        {docs.data && processed.length < 2 && (
          <EmptyState icon="compare" compact title="Two processed documents are needed"
            action={<Link href="/" className={buttonClass("primary", "sm")}>Upload documents</Link>}>
            Upload at least two files and wait until they are processed. Then pick them here.
          </EmptyState>
        )}
        {docs.data && processed.length >= 2 && (
          <div className="space-y-4">
            <div className="flex flex-col items-stretch gap-3 md:flex-row md:items-center">
              <DocPicker id="cv-left" label="First document" hint="For example the PDF from the supplier." value={left} onChange={setLeft} docs={processed} exclude={right} />
              <button
                type="button"
                onClick={() => { setLeft(right); setRight(left); }}
                disabled={!left && !right}
                className="mx-auto grid h-10 w-10 shrink-0 place-items-center rounded-full border border-line bg-white text-ink-500 shadow-sm transition hover:border-ink-300 hover:text-ink-900 disabled:opacity-40 max-md:rotate-90"
                aria-label="Swap documents"
                title="Swap"
              >
                <Icon name="swap" size={18} />
              </button>
              <DocPicker id="cv-right" label="Second document" hint="For example your Excel ledger." value={right} onChange={setRight} docs={processed} exclude={left} />
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
              <p className="text-xs text-ink-500">Invoices are paired by invoice number, or by supplier and total when a number is missing.</p>
              <button type="button" className={`${buttonClass("accent", "lg")} w-full sm:w-auto`} disabled={!left || !right || left === right || running} onClick={run}>
                <Icon name="compare" size={18} />
                {running ? "Comparing…" : "Compare"}
              </button>
            </div>
            {error && <ErrorBox message={error} />}
          </div>
        )}
      </Card>

      {shown && (
        <Card
          title="Result"
          actions={
            <button type="button" className={buttonClass("ghost", "sm")} onClick={() => setShown(null)}>
              <Icon name="x" size={14} /> Close
            </button>
          }
        >
          <ResultView cv={shown} names={names} />
        </Card>
      )}

      <Card flush title="Earlier comparisons" description="Every comparison is saved, so results can be checked later.">
        {history.error && <div className="p-5"><ErrorBox message={history.error} onRetry={history.reload} /></div>}
        {history.loading && <SkeletonRows rows={2} />}
        {history.data && history.data.length === 0 && (
          <EmptyState icon="clock" compact title="No comparisons yet">They will be listed here after you run one.</EmptyState>
        )}
        {history.data && history.data.length > 0 && (
          <div className="overflow-x-auto">
            <table className="min-w-full text-sm">
              <thead className="bg-ink-50/50 text-left text-xs font-semibold uppercase tracking-wider text-ink-400">
                <tr className="border-b border-line">
                  <th scope="col" className="py-2.5 pl-5 pr-3 font-semibold">Documents</th>
                  <th scope="col" className="px-3 py-2.5 font-semibold">Result</th>
                  <th scope="col" className="hidden px-3 py-2.5 font-semibold md:table-cell">Summary</th>
                  <th scope="col" className="hidden px-3 py-2.5 font-semibold sm:table-cell">When</th>
                  <th scope="col" className="py-2.5 pr-5"><span className="sr-only">Actions</span></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {history.data.map((cv) => (
                  <tr key={cv.id} className={cx("transition-colors", shown?.id === cv.id ? "bg-ember-50/50" : "hover:bg-ink-50/70")}>
                    <td className="max-w-[14rem] py-3 pl-4 pr-3 sm:max-w-md sm:pl-5">
                      <span className="block truncate font-medium text-ink-800">{names.get(cv.left_document_id) ?? "Deleted document"}</span>
                      <span className="block truncate text-xs text-ink-500">vs {names.get(cv.right_document_id) ?? "Deleted document"}</span>
                    </td>
                    <td className="px-3 py-3"><Badge value={cv.status} /></td>
                    <td className="num hidden px-3 py-3 text-xs text-ink-600 md:table-cell">
                      {cv.summary.matches} agree · {cv.summary.mismatches} differ · {cv.summary.missing_in_left + cv.summary.missing_in_right} unpaired
                    </td>
                    <td className="hidden whitespace-nowrap px-3 py-3 text-ink-500 sm:table-cell"><RelativeTime iso={cv.created_at} /></td>
                    <td className="py-3 pr-5 text-right">
                      <button type="button" className={buttonClass("secondary", "sm")} onClick={() => setShown(cv)}>
                        Open
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
        </>
      )}
    </div>
  );
}
