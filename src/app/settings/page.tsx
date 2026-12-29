"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import {
  api,
  errorMessage,
  type ApprovalRuleOut,
  type AuditLogOut,
  type UserOut,
  type UserRole,
} from "@/lib/api";
import { cx } from "@/lib/format";
import { useApi } from "@/lib/useApi";
import { useAuth } from "@/components/AuthProvider";
import { Icon } from "@/components/Icon";
import { useToast } from "@/components/Toast";
import {
  Alert,
  Badge,
  buttonClass,
  Card,
  EmptyState,
  ErrorBox,
  inputClass,
  labelClass,
  PageHeader,
  RelativeTime,
  selectClass,
  SkeletonRows,
  Tabs,
} from "@/components/ui";

const ROLE_INFO: Record<UserRole, { label: string; desc: string }> = {
  admin: { label: "Admin", desc: "Full access, team management, approval rules & high-value sign-offs." },
  accountant: { label: "Accountant", desc: "Upload, create, edit, match & approve within threshold rules." },
  viewer: { label: "Viewer", desc: "Read-only access to dashboards, search, invoices & PDF downloads." },
};

export default function SettingsPage() {
  const { notify } = useToast();
  const { user, workspace, hasUsers, isAdmin, canEdit } = useAuth();
  const [tab, setTab] = useState<"security" | "team" | "rules" | "audit">("security");

  const members = useApi<UserOut[]>(hasUsers ? "team-members" : null, api.listTeamMembers);
  const rules = useApi<ApprovalRuleOut[]>(hasUsers ? "approval-rules" : null, api.listApprovalRules);
  const audit = useApi<AuditLogOut[]>(hasUsers && canEdit ? "audit-logs" : null, () => api.listAuditLogs(60));

  // Add member form
  const [mName, setMName] = useState("");
  const [mEmail, setMEmail] = useState("");
  const [mPass, setMPass] = useState("");
  const [mRole, setMRole] = useState<UserRole>("accountant");
  const [mBusy, setMBusy] = useState(false);

  // Add rule form
  const [rCur, setRCur] = useState("*");
  const [rAuto, setRAuto] = useState("");
  const [rAdminAbove, setRAdminAbove] = useState("");
  const [rZero, setRZero] = useState(true);
  const [rBusy, setRBusy] = useState(false);

  async function addMember(e: FormEvent) {
    e.preventDefault();
    setMBusy(true);
    try {
      await api.createTeamMember({
        full_name: mName.trim(),
        email: mEmail.trim(),
        password: mPass,
        role: mRole,
      });
      setMName("");
      setMEmail("");
      setMPass("");
      members.reload();
      audit.reload();
      notify("Team member added.", "success");
    } catch (err) {
      notify(errorMessage(err), "error");
    } finally {
      setMBusy(false);
    }
  }

  async function updateMember(id: string, patch: { role?: UserRole; is_active?: boolean }) {
    try {
      await api.updateTeamMember(id, patch);
      members.reload();
      audit.reload();
      notify("Member updated.", "success");
    } catch (err) {
      notify(errorMessage(err), "error");
    }
  }

  async function removeMember(id: string, name: string) {
    if (!window.confirm(`Remove "${name}" from this workspace?`)) return;
    try {
      await api.deleteTeamMember(id);
      members.reload();
      audit.reload();
      notify(`Removed ${name}.`, "info");
    } catch (err) {
      notify(errorMessage(err), "error");
    }
  }

  async function saveRule(e: FormEvent) {
    e.preventDefault();
    setRBusy(true);
    try {
      await api.saveApprovalRule({
        currency: rCur.trim().toUpperCase() || "*",
        auto_approve_max_amount: rAuto.trim() || null,
        require_admin_above: rAdminAbove.trim() || null,
        require_zero_issues: rZero,
        enabled: true,
      });
      rules.reload();
      audit.reload();
      notify("Approval rule saved.", "success");
    } catch (err) {
      notify(errorMessage(err), "error");
    } finally {
      setRBusy(false);
    }
  }

  async function deleteRule(id: string) {
    try {
      await api.deleteApprovalRule(id);
      rules.reload();
      audit.reload();
      notify("Approval rule deleted.", "info");
    } catch (err) {
      notify(errorMessage(err), "error");
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Administration"
        title="Settings & Security"
        description="Protect your workspace and Gemini API quota with login authentication, team roles, approval rules, and audit logs."
        actions={
          !hasUsers ? (
            <Link href="/login" className={buttonClass("accent", "sm")}>
              <Icon name="shield" size={14} /> Set up Admin Login
            </Link>
          ) : undefined
        }
      />

      {!hasUsers && (
        <Alert
          tone="warning"
          title="Workspace is currently in open local mode"
          action={
            <Link href="/login" className={buttonClass("primary", "sm")}>
              Lock now
            </Link>
          }
        >
          Anyone who can reach this URL can upload invoices or use your Gemini API features. Create your Admin account to enforce login &amp; roles immediately.
        </Alert>
      )}

      <Tabs<"security" | "team" | "rules" | "audit">
        label="Settings sections"
        value={tab}
        onChange={setTab}
        tabs={[
          { id: "security", label: "Security" },
          { id: "team", label: `Team & Roles${members.data ? ` (${members.data.length})` : ""}` },
          { id: "rules", label: "Approval Rules" },
          { id: "audit", label: "Audit Log" },
        ]}
      />

      {tab === "security" && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <Card title="Security Posture" description={workspace ? `Workspace: ${workspace.name}` : "Local workspace"}>
            <ul className="divide-y divide-line text-sm">
              <li className="flex items-start justify-between gap-3 py-3 first:pt-0">
                <div>
                  <p className="font-semibold text-ink-900">Gemini API Key Isolation</p>
                  <p className="text-xs text-ink-500">Stored strictly in backend .env — never bundled into browser JS.</p>
                </div>
                <Badge value="ok" label="Protected" />
              </li>
              <li className="flex items-start justify-between gap-3 py-3">
                <div>
                  <p className="font-semibold text-ink-900">User Login &amp; Sessions</p>
                  <p className="text-xs text-ink-500">
                    {hasUsers
                      ? `Enforced via scrypt password hashing & HS256 JWT (signed in as ${user?.email ?? "—"}).`
                      : "Not configured yet — open local development mode."}
                  </p>
                </div>
                <Badge value={hasUsers ? "ok" : "needs_review"} label={hasUsers ? "Enabled" : "Setup needed"} />
              </li>
              <li className="flex items-start justify-between gap-3 py-3">
                <div>
                  <p className="font-semibold text-ink-900">CSP, Security Headers &amp; Rate Limiting</p>
                  <p className="text-xs text-ink-500">Strict CSP, X-Frame-Options: DENY, HSTS, and 120 req/min sliding limiter.</p>
                </div>
                <Badge value="ok" label="Active" />
              </li>
              <li className="flex items-start justify-between gap-3 py-3 last:pb-0">
                <div>
                  <p className="font-semibold text-ink-900">API Proxy Mode (Production)</p>
                  <p className="text-xs text-ink-500">Set NEXT_PUBLIC_USE_API_PROXY=true + server-only API_KEY on deploy.</p>
                </div>
                <Badge value="info" label="Ready" />
              </li>
            </ul>
          </Card>

          <Card title="Role Permissions (RBAC)" description="Enforced on every backend API endpoint.">
            <ul className="space-y-3">
              {(["admin", "accountant", "viewer"] as UserRole[]).map((role) => (
                <li
                  key={role}
                  className={cx(
                    "rounded-lg border p-3.5",
                    user?.role === role ? "border-ember-300 bg-ember-50/40" : "border-line bg-paper/40",
                  )}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-display text-sm font-bold text-ink-900">{ROLE_INFO[role].label}</span>
                    {user?.role === role && (
                      <span className="rounded-full bg-ember-600 px-2 py-0.5 text-[10px] font-bold uppercase text-white">
                        Your role
                      </span>
                    )}
                  </div>
                  <p className="mt-1 text-xs leading-relaxed text-ink-600">{ROLE_INFO[role].desc}</p>
                </li>
              ))}
            </ul>
          </Card>
        </div>
      )}

      {tab === "team" && (
        <div className="space-y-5">
          {!hasUsers ? (
            <Card>
              <EmptyState
                icon="shield"
                title="Create your Admin account first"
                action={<Link href="/login" className={buttonClass("accent", "sm")}>Set up Admin Login</Link>}
              >
                Once your workspace has an Admin, you can add Accountants and Viewers here.
              </EmptyState>
            </Card>
          ) : (
            <>
              {isAdmin && (
                <Card title="Add Team Member" description="Invite an Accountant or Viewer with a temporary password.">
                  <form onSubmit={(e) => void addMember(e)} className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-[1fr_1fr_1fr_150px_auto] lg:items-end">
                    <div>
                      <label htmlFor="tm-name" className={labelClass}>Full name</label>
                      <input id="tm-name" required value={mName} onChange={(e) => setMName(e.target.value)} placeholder="Rafi Hasan" className={inputClass} />
                    </div>
                    <div>
                      <label htmlFor="tm-email" className={labelClass}>Email</label>
                      <input id="tm-email" type="email" required value={mEmail} onChange={(e) => setMEmail(e.target.value)} placeholder="rafi@company.com" className={inputClass} />
                    </div>
                    <div>
                      <label htmlFor="tm-pass" className={labelClass}>Password (min 8)</label>
                      <input id="tm-pass" type="password" required minLength={8} value={mPass} onChange={(e) => setMPass(e.target.value)} placeholder="••••••••" className={inputClass} />
                    </div>
                    <div>
                      <label htmlFor="tm-role" className={labelClass}>Role</label>
                      <select id="tm-role" value={mRole} onChange={(e) => setMRole(e.target.value as UserRole)} className={selectClass}>
                        <option value="accountant">Accountant</option>
                        <option value="viewer">Viewer</option>
                        <option value="admin">Admin</option>
                      </select>
                    </div>
                    <button type="submit" disabled={mBusy} className={buttonClass("primary")}>
                      {mBusy ? "Adding…" : "Add member"}
                    </button>
                  </form>
                </Card>
              )}

              <Card flush title="Workspace Members">
                {members.error && <div className="p-4"><ErrorBox message={members.error} onRetry={members.reload} /></div>}
                {members.loading && <SkeletonRows rows={3} />}
                {members.data && (
                  <ul className="divide-y divide-line">
                    {members.data.map((m) => (
                      <li key={m.id} className="flex flex-col gap-3 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between sm:px-5">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="truncate text-sm font-semibold text-ink-900">{m.full_name}</p>
                            {!m.is_active && <Badge value="failed" label="Disabled" />}
                            {user?.id === m.id && (
                              <span className="rounded bg-ink-100 px-1.5 py-0.5 text-[10px] font-bold uppercase text-ink-600">You</span>
                            )}
                          </div>
                          <p className="truncate text-xs text-ink-500">
                            {m.email}
                            {m.last_login_at && <> · Last login <RelativeTime iso={m.last_login_at} /></>}
                          </p>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          {isAdmin ? (
                            <>
                              <select
                                aria-label={`Role for ${m.full_name}`}
                                value={m.role}
                                onChange={(e) => void updateMember(m.id, { role: e.target.value as UserRole })}
                                className={cx(selectClass, "h-8 w-32 text-xs")}
                              >
                                <option value="admin">Admin</option>
                                <option value="accountant">Accountant</option>
                                <option value="viewer">Viewer</option>
                              </select>
                              {user?.id !== m.id && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => void updateMember(m.id, { is_active: !m.is_active })}
                                    className={buttonClass("secondary", "sm")}
                                  >
                                    {m.is_active ? "Disable" : "Enable"}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => void removeMember(m.id, m.full_name)}
                                    aria-label={`Remove ${m.full_name}`}
                                    className="grid h-8 w-8 place-items-center rounded-lg text-ink-400 hover:bg-red-50 hover:text-red-600"
                                  >
                                    <Icon name="trash" size={14} />
                                  </button>
                                </>
                              )}
                            </>
                          ) : (
                            <Badge value="info" label={ROLE_INFO[m.role].label} />
                          )}
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </Card>
            </>
          )}
        </div>
      )}

      {tab === "rules" && (
        <div className="space-y-5">
          {!hasUsers ? (
            <Card>
              <EmptyState
                icon="shield"
                title="Create your Admin account first"
                action={<Link href="/login" className={buttonClass("accent", "sm")}>Set up Admin Login</Link>}
              >
                Approval threshold rules require Admin login to prevent unauthorized changes.
              </EmptyState>
            </Card>
          ) : (
            <>
              {isAdmin && (
                <Card title="Configure Approval Rule" description="Set automatic approval caps and Admin sign-off thresholds per currency (use * for all currencies).">
                  <form onSubmit={(e) => void saveRule(e)} className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-[120px_1fr_1fr_auto] lg:items-end">
                    <div>
                      <label htmlFor="ar-cur" className={labelClass}>Currency</label>
                      <input id="ar-cur" maxLength={3} value={rCur} onChange={(e) => setRCur(e.target.value.toUpperCase())} placeholder="* or BDT" className={inputClass} />
                    </div>
                    <div>
                      <label htmlFor="ar-auto" className={labelClass}>Auto-approve clean invoices up to</label>
                      <input id="ar-auto" inputMode="decimal" value={rAuto} onChange={(e) => setRAuto(e.target.value)} placeholder="e.g. 5000.00 (blank = off)" className={cx(inputClass, "num")} />
                    </div>
                    <div>
                      <label htmlFor="ar-admin" className={labelClass}>Require Admin approval above</label>
                      <input id="ar-admin" inputMode="decimal" value={rAdminAbove} onChange={(e) => setRAdminAbove(e.target.value)} placeholder="e.g. 50000.00 (blank = off)" className={cx(inputClass, "num")} />
                    </div>
                    <button type="submit" disabled={rBusy} className={buttonClass("primary")}>
                      {rBusy ? "Saving…" : "Save rule"}
                    </button>
                    <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-ink-600 sm:col-span-2 lg:col-span-4">
                      <input type="checkbox" checked={rZero} onChange={(e) => setRZero(e.target.checked)} className="h-4 w-4 rounded accent-ember-600" />
                      Only auto-approve when an invoice has 0 validation issues
                    </label>
                  </form>
                </Card>
              )}

              <Card flush title="Active Rules">
                {rules.error && <div className="p-4"><ErrorBox message={rules.error} onRetry={rules.reload} /></div>}
                {rules.loading && <SkeletonRows rows={2} />}
                {rules.data && rules.data.length === 0 && (
                  <EmptyState icon="shield" compact title="No approval rules yet">
                    Add a rule above to auto-approve small clean invoices or require Admin sign-off on large amounts.
                  </EmptyState>
                )}
                {rules.data && rules.data.length > 0 && (
                  <ul className="divide-y divide-line">
                    {rules.data.map((r) => (
                      <li key={r.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3.5 sm:px-5">
                        <div className="space-y-0.5 text-sm">
                          <p className="font-semibold text-ink-900">
                            {r.currency === "*" ? "All currencies (*)" : r.currency}
                          </p>
                          <p className="text-xs text-ink-500">
                            Auto-approve: <strong className="num text-ink-800">{r.auto_approve_max_amount ?? "Off"}</strong>
                            {" · "}Admin required above: <strong className="num text-ink-800">{r.require_admin_above ?? "Off"}</strong>
                            {r.require_zero_issues ? " · 0 issues required" : ""}
                          </p>
                        </div>
                        {isAdmin && (
                          <button
                            type="button"
                            onClick={() => void deleteRule(r.id)}
                            className={buttonClass("danger", "sm")}
                          >
                            Delete
                          </button>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
              </Card>
            </>
          )}
        </div>
      )}

      {tab === "audit" && (
        <Card flush title="Security & Approval Audit Log" description="Immutable record of sign-ins, team edits, rule changes, and approvals.">
          {!hasUsers ? (
            <EmptyState icon="clock" compact title="Audit logging activates with Admin setup">
              Create your Admin account to record sign-ins, role edits, and approvals.
            </EmptyState>
          ) : !canEdit ? (
            <EmptyState icon="shield" compact title="Restricted">
              Audit logs are visible to Admins and Accountants.
            </EmptyState>
          ) : audit.error ? (
            <div className="p-4"><ErrorBox message={audit.error} onRetry={audit.reload} /></div>
          ) : audit.loading ? (
            <SkeletonRows rows={4} />
          ) : audit.data && audit.data.length === 0 ? (
            <EmptyState icon="clock" compact title="No audit events yet" />
          ) : (
            <ul className="divide-y divide-line">
              {(audit.data ?? []).map((entry) => (
                <li key={entry.id} className="flex flex-col gap-1 px-4 py-3 text-sm sm:flex-row sm:items-center sm:justify-between sm:px-5">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded bg-ink-100 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-ink-800">
                        {entry.action}
                      </span>
                      <span className="truncate text-xs font-medium text-ink-700">{entry.user_email ?? "system"}</span>
                    </div>
                    {entry.detail && <p className="mt-0.5 truncate text-xs text-ink-500">{entry.detail}</p>}
                  </div>
                  <RelativeTime iso={entry.created_at} className="shrink-0 font-mono text-[11px] text-ink-400" />
                </li>
              ))}
            </ul>
          )}
        </Card>
      )}
    </div>
  );
}
