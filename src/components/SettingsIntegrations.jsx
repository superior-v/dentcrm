// src/components/SettingsIntegrations.jsx
import { useEffect, useState } from "react";
import RazorpayConfigModal from "./RazorpayConfigModal";
import MailConfigModal from "./mail/MailConfigModal";

function Meta({ label, value }) {
  return (
    <div className="space-y-1">
      <div className="text-[11px] text-gray-500">{label}</div>
      <div className="rounded-md border border-gray-200 bg-gray-50 px-3 py-2 text-sm text-gray-800">
        {value ?? "—"}
      </div>
    </div>
  );
}

export default function SettingsIntegrations() {
  const [rzp, setRzp] = useState({
    connected: false,
    accountId: null,
    lastSync: null,
  });
  const [mail, setMail] = useState({
    connected: false,
    from: null,
    smtpHost: "",
    smtpPort: 465,
    smtpSecure: true,
    smtpUserMasked: null,
    imapHost: "",
    imapPort: 993,
    imapSecure: true,
    imapUserMasked: null,
    imapConnected: false,
    lastError: null,
    verifiedAt: null,
  });

  const [openRzp, setOpenRzp] = useState(false);
  const [openMail, setOpenMail] = useState(false);
  const [loading, setLoading] = useState(false);

  async function refreshRzp() {
    try {
      const r = await fetch(
        "https://us-central1-jayadentalclinic-177f9.cloudfunctions.net/getRazorpayStatus"
      );
      const data = await r.json();
      if (data?.ok) setRzp(data);
    } catch (e) {
      console.error("Fetch RZP status failed:", e);
    }
  }

  async function refreshMail() {
    try {
      const r = await fetch(
        "https://us-central1-jayadentalclinic-177f9.cloudfunctions.net/getMailStatus"
      );
      const data = await r.json();
      if (data?.ok) setMail(data);
    } catch (e) {
      console.error("Fetch Mail status failed:", e);
    }
  }

  useEffect(() => {
    refreshRzp();
    refreshMail();
  }, []);

  async function disconnectRzp() {
    if (!confirm("Disconnect Razorpay from this clinic?")) return;
    setLoading(true);
    try {
      const r = await fetch(
        "https://us-central1-jayadentalclinic-177f9.cloudfunctions.net/disconnectRazorpay",
        { method: "DELETE" }
      );
      const data = await r.json();
      if (data?.ok)
        setRzp({ connected: false, accountId: null, lastSync: null });
      else alert(data?.error || "Failed to disconnect");
    } catch (e) {
      alert(e.message || "Failed to disconnect");
    } finally {
      setLoading(false);
    }
  }

  async function disconnectMail() {
    if (!confirm("Disconnect Mail (SMTP/IMAP)?")) return;
    setLoading(true);
    try {
      const r = await fetch(
        "https://us-central1-jayadentalclinic-177f9.cloudfunctions.net/disconnectMail",
        {
          method: "DELETE",
        }
      );
      const data = await r.json();
      if (data?.ok) {
        await refreshMail();
      } else {
        alert(data?.error || "Failed to disconnect");
      }
    } catch (e) {
      alert(e.message || "Failed to disconnect");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-4">
      <h3 className="text-sm font-semibold">Integrations</h3>

      {/* Razorpay card */}
      <div className="rounded-lg border border-gray-200">
        <div className="flex items-center justify-between p-4">
          <div>
            <div className="font-medium">
              Razorpay{" "}
              <span
                className={`text-xs ${
                  rzp.connected ? "text-green-600" : "text-gray-500"
                }`}
              >
                ● {rzp.connected ? "Connected" : "Not Connected"}
              </span>
            </div>
            <div className="text-xs text-gray-500">
              Accept online payments from patients
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => setOpenRzp(true)}
              className="rounded-md border px-3 py-1.5 text-sm hover:bg-gray-50"
            >
              Configure
            </button>

            <button
              onClick={disconnectRzp}
              disabled={!rzp.connected || loading}
              className="rounded-md border px-3 py-1.5 text-sm hover:bg-gray-50 text-rose-600 disabled:opacity-60"
            >
              Disconnect
            </button>
          </div>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 px-4 pb-4">
          <Meta label="Account ID" value={rzp.accountId || "—"} />
          <Meta label="Last Sync" value={rzp.lastSync || "—"} />
        </div>
      </div>

      {/* Mail (SMTP + IMAP) card */}
      <div className="rounded-lg border border-gray-200">
        <div className="flex items-center justify-between p-4">
          <div>
            <div className="font-medium">
              Mail (SMTP + IMAP){" "}
              <span
                className={`text-xs ${
                  mail.connected ? "text-green-600" : "text-gray-500"
                }`}
              >
                ● {mail.connected ? "Configured" : "Not Configured"}
              </span>
            </div>
            <div className="text-xs text-gray-500">
              Send lab emails and receive replies into threads
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => setOpenMail(true)}
              className="rounded-md border px-3 py-1.5 text-sm hover:bg-gray-50"
            >
              Configure
            </button>

            <button
              onClick={disconnectMail}
              disabled={!mail.connected || loading}
              className="rounded-md border px-3 py-1.5 text-sm hover:bg-gray-50 text-rose-600 disabled:opacity-60"
            >
              Disconnect
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 px-4 pb-4">
          <Meta label="From" value={mail.from || "—"} />
          <Meta
            label="SMTP"
            value={`${mail.smtpHost}:${mail.smtpPort} • secure=${
              mail.smtpSecure ? "yes" : "no"
            } • user=${mail.smtpUserMasked || "—"}`}
          />
          <Meta
            label="IMAP"
            value={`${mail.imapHost || "imap.gmail.com"}:${
              mail.imapPort || 993
            } • secure=${mail.imapSecure ? "yes" : "no"} • user=${
              mail.imapUserMasked || mail.smtpUserMasked || "—"
            }`}
          />
          <Meta
            label="IMAP Status"
            value={mail.imapConnected ? "Connected" : mail.lastError || "—"}
          />
        </div>
      </div>

      {/* Help strip */}
      <div className="rounded-lg border border-gray-200 p-4">
        <div className="text-xs text-gray-600 mb-2">
          Need help with integrations?
        </div>
        <div className="text-[11px] text-gray-500 mb-3">
          Contact our support team for assistance with setting up integrations.
        </div>
        <button className="rounded-md border px-3 py-1.5 text-sm hover:bg-gray-50">
          Contact Support
        </button>
      </div>

      {openRzp && (
        <RazorpayConfigModal
          onClose={() => setOpenRzp(false)}
          onConnected={() => {
            setOpenRzp(false);
            refreshRzp();
          }}
        />
      )}

      {openMail && (
        <MailConfigModal
          initial={{
            from: mail.from || "",
            smtpHost: mail.smtpHost || "smtp.gmail.com",
            smtpPort: mail.smtpPort || 465,
            smtpSecure: Boolean(mail.smtpSecure),
            smtpUser: "",
            smtpPass: "",
            imapHost: mail.imapHost || "imap.gmail.com",
            imapPort: mail.imapPort || 993,
            imapSecure: Boolean(mail.imapSecure ?? true),
            imapUser: "",
            imapPass: "",
          }}
          onClose={() => setOpenMail(false)}
          onConnected={() => {
            setOpenMail(false);
            refreshMail();
          }}
        />
      )}
    </div>
  );
}
