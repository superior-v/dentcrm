// src/components/mail/MailConfigModal.jsx
import { useState } from "react";

export default function MailConfigModal({ initial, onClose, onConnected }) {
  const [form, setForm] = useState(
    initial || {
      from: "",
      smtpHost: "",
      smtpPort: 465,
      smtpSecure: true,
      smtpUser: "",
      smtpPass: "",
      imapHost: "",
      imapPort: 993,
      imapSecure: false,
      imapUser: "",
      imapPass: "",
    }
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const update = (k, v) => setForm((p) => ({ ...p, [k]: v }));

  async function save() {
    setSaving(true);
    setError("");
    try {
      const r = await fetch(
        "https://us-central1-jayadentalclinic-177f9.cloudfunctions.net/connectMail",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(form),
        }
      );
      const data = await r.json();
      if (!r.ok || !data?.ok) throw new Error(data?.error || "Failed");
      onConnected?.(data);
    } catch (e) {
      setError(e.message || "Failed to save");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-[90] flex items-center justify-center p-3"
      onClick={onClose}
    >
      <div className="absolute inset-0 bg-black/40" />
      <div
        className="relative w-[96vw] max-w-2xl rounded-xl bg-white shadow-xl border overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-4 border-b">
          <h3 className="text-base font-semibold">
            Configure Mail (SMTP + IMAP)
          </h3>
          <p className="text-xs text-gray-500 mt-1">
            Enter your email provider settings. We’ll verify SMTP and
            (optionally) IMAP.
          </p>
        </div>

        <div className="p-5 space-y-6 max-h-[70vh] overflow-auto">
          <div className="space-y-1">
            <label className="text-sm font-medium">From (display)</label>
            <input
              value={form.from}
              onChange={(e) => update("from", e.target.value)}
              placeholder="Clinic <no-reply@domain.com>"
              className="w-full h-9 rounded-md border px-3 text-sm"
            />
            <p className="text-[11px] text-gray-500">
              If blank, we’ll use your SMTP user.
            </p>
          </div>

          {/* SMTP */}
          <div>
            <div className="text-sm font-semibold mb-2">SMTP (Outgoing)</div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div>
                <div className="text-[12px] text-gray-600">Host</div>
                <input
                  value={form.smtpHost}
                  onChange={(e) => update("smtpHost", e.target.value)}
                  className="w-full h-9 rounded-md border px-3 text-sm"
                  placeholder="smtp.gmail.com"
                />
              </div>
              <div>
                <div className="text-[12px] text-gray-600">Port</div>
                <input
                  value={form.smtpPort}
                  onChange={(e) => update("smtpPort", Number(e.target.value))}
                  type="number"
                  className="w-full h-9 rounded-md border px-3 text-sm"
                />
              </div>
              <div className="flex items-end">
                <label className="inline-flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={form.smtpSecure}
                    onChange={(e) => update("smtpSecure", e.target.checked)}
                  />
                  Secure (TLS/SSL)
                </label>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 mt-3">
              <div>
                <div className="text-[12px] text-gray-600">Username</div>
                <input
                  value={form.smtpUser}
                  onChange={(e) => update("smtpUser", e.target.value)}
                  className="w-full h-9 rounded-md border px-3 text-sm"
                  placeholder="user@domain.com"
                />
              </div>
              <div>
                <div className="text-[12px] text-gray-600">
                  Password / App Password
                </div>
                <input
                  value={form.smtpPass}
                  onChange={(e) => update("smtpPass", e.target.value)}
                  type="password"
                  className="w-full h-9 rounded-md border px-3 text-sm"
                />
              </div>
            </div>
          </div>

          {/* IMAP */}
          <div>
            <div className="text-sm font-semibold mb-2">IMAP (Incoming)</div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div>
                <div className="text-[12px] text-gray-600">Host</div>
                <input
                  value={form.imapHost}
                  onChange={(e) => update("imapHost", e.target.value)}
                  className="w-full h-9 rounded-md border px-3 text-sm"
                  placeholder="imap.gmail.com"
                />
              </div>
              <div>
                <div className="text-[12px] text-gray-600">Port</div>
                <input
                  value={form.imapPort}
                  onChange={(e) => update("imapPort", Number(e.target.value))}
                  type="number"
                  className="w-full h-9 rounded-md border px-3 text-sm"
                />
              </div>
              <div className="flex items-end">
                <label className="inline-flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={form.imapSecure}
                    onChange={(e) => update("imapSecure", e.target.checked)}
                  />
                  Secure (TLS/SSL)
                </label>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 mt-3">
              <div>
                <div className="text-[12px] text-gray-600">Username</div>
                <input
                  value={form.imapUser}
                  onChange={(e) => update("imapUser", e.target.value)}
                  className="w-full h-9 rounded-md border px-3 text-sm"
                  placeholder="user@domain.com"
                />
              </div>
              <div>
                <div className="text-[12px] text-gray-600">
                  Password / App Password
                </div>
                <input
                  value={form.imapPass}
                  onChange={(e) => update("imapPass", e.target.value)}
                  type="password"
                  className="w-full h-9 rounded-md border px-3 text-sm"
                />
              </div>
            </div>
            <p className="text-[11px] text-gray-500 mt-2">
              IMAP lets us auto-ingest lab replies into the patient’s thread. If
              your provider uses app-passwords, use those here.
            </p>
          </div>

          {!!error && (
            <div className="rounded-md border border-rose-200 bg-rose-50 text-rose-700 px-3 py-2 text-sm">
              {error}
            </div>
          )}
        </div>

        <div className="px-5 py-3 border-t flex flex-col-reverse sm:flex-row sm:justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="h-9 px-4 rounded-md border hover:bg-gray-50"
            disabled={saving}
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={save}
            disabled={saving}
            className="h-9 px-4 rounded-md bg-black text-white hover:opacity-90"
          >
            {saving ? "Verifying…" : "Save & Verify"}
          </button>
        </div>
      </div>
    </div>
  );
}
