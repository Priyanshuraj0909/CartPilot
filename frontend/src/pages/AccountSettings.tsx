import { useState, type FormEvent } from "react";
import { AlertTriangle, ShieldCheck, Trash2 } from "lucide-react";
import { ApiError, request } from "../services/api";

export function AccountSettings() {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function deleteAccount(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setBusy(true);
    setError("");
    try {
      await request<{ deleted: boolean }>("/api/v1/auth/account", undefined, {
        password: form.get("password"),
        confirmation: form.get("confirmation"),
      }, "DELETE");
      window.dispatchEvent(new Event("cartpilot-account-deleted"));
    } catch (cause) {
      setError(cause instanceof ApiError || cause instanceof Error ? cause.message : "Account deletion failed. Try again.");
    } finally {
      setBusy(false);
    }
  }

  return <>
    <p className="eyebrow">YOUR CARTPILOT PROFILE</p>
    <h1>Account settings</h1>
    <p className="muted">Manage access to your merchant account and store workspace.</p>
    <section className="panel account-security-panel">
      <div className="account-settings-heading"><ShieldCheck aria-hidden="true" /><div><h2>Account access</h2><p>Your account controls access to this merchant workspace.</p></div></div>
      <p>Sign out from the top bar when switching accounts. Account deletion permanently removes your store and its CartPilot data.</p>
    </section>
    <section className="panel account-danger-panel" aria-labelledby="account-danger-title">
      <div className="account-settings-heading"><AlertTriangle aria-hidden="true" /><div><h2 id="account-danger-title">Danger zone</h2><p>Delete your account and permanently erase its merchant workspace.</p></div></div>
      {!open ? <button className="btn account-delete-trigger" onClick={() => { setError(""); setOpen(true); }}><Trash2 size={17} /> Delete account</button> : <form className="account-delete-form" onSubmit={deleteAccount}>
        <p>This permanently deletes your store, products, orders, recommendations, account sessions, and related CartPilot records. This cannot be undone.</p>
        <label htmlFor="delete-account-password">Current account password</label>
        <input id="delete-account-password" name="password" type="password" autoComplete="current-password" minLength={12} maxLength={128} required />
        <label htmlFor="delete-account-confirmation">Type <strong>DELETE</strong> to confirm</label>
        <input id="delete-account-confirmation" name="confirmation" autoComplete="off" required pattern="DELETE" title="Enter DELETE in capital letters." />
        {error && <p role="alert" className="auth-error">{error}</p>}
        <div className="button-row"><button className="btn account-delete-trigger" type="submit" disabled={busy}>{busy ? "Deleting account…" : "Permanently delete account"}</button><button className="btn secondary" type="button" disabled={busy} onClick={() => setOpen(false)}>Cancel</button></div>
      </form>}
    </section>
  </>;
}
