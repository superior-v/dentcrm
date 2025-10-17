// src/components/RazorpayConfigModal.jsx
import { useState } from "react";
import { X } from "lucide-react";

export default function RazorpayConfigModal({ onClose, onConnected }) {
  const [keyId, setKeyId] = useState("");
  const [keySecret, setKeySecret] = useState("");
  const [webhook, setWebhook] = useState("");
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState("");

  async function save() {
    setErr("");
    if (!keyId || !keySecret) {
      setErr("Key ID and Key Secret are required.");
      return;
    }
    setSaving(true);
    try {
      console.log("Connecting to Razorpay...");
      const r = await fetch(
        `https://us-central1-jayadentalclinic-177f9.cloudfunctions.net/connectRazorpay`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            key_id: keyId.trim(),
            key_secret: keySecret.trim(),
            webhook_secret: webhook.trim(),
          }),
        }
      );

      // 🔒 Defensive parse so HTML/404 never crashes with "Unexpected token <"
      const raw = await r.text();
      console.log("Razorpay API response:", raw);

      let data;
      try {
        data = JSON.parse(raw);
      } catch {
        throw new Error(
          `API ${r.status} ${r.statusText}: ${raw.slice(0, 200)}`
        );
      }

      console.log("Parsed Razorpay data:", data);

      if (!r.ok || !data?.ok) {
        throw new Error(data?.error || `API ${r.status} ${r.statusText}`);
      }

      console.log("Razorpay connection successful!");

      // 🔹 FIXED: Close modal AND call onConnected
      onClose(); // Close the modal first
      onConnected?.(data); // Then refresh the parent component
    } catch (e) {
      console.error("Razorpay connection error:", e);
      setErr(e.message || "Unable to connect");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-[200] flex items-center justify-center p-4 sm:p-6 overflow-y-auto">
      <div className="fixed inset-0 bg-black/40" onClick={onClose} />
      <div className="relative w-full max-w-[560px] max-h-[90vh] flex flex-col rounded-2xl bg-white shadow-xl border border-gray-200 overflow-hidden">
        <div className="px-5 py-4 border-b flex items-center justify-between">
          <div>
            <div className="text-base font-semibold">Configure Razorpay</div>
            <div className="text-xs text-gray-500">
              Enter your Razorpay API credentials to connect or switch accounts.
            </div>
          </div>
          <button
            onClick={onClose}
            className="h-8 w-8 grid place-items-center rounded hover:bg-gray-100 text-gray-600"
            aria-label="Close"
          >
            <X size={16} />
          </button>
        </div>

        <div className="px-5 py-4 space-y-3 overflow-y-auto">
          <div>
            <div className="text-[11px] text-gray-500 mb-1">Key ID</div>
            <input
              value={keyId}
              onChange={(e) => setKeyId(e.target.value)}
              className="h-10 w-full rounded-lg border border-gray-200 bg-white px-3 text-sm focus:ring-2 focus:ring-blue-400 focus:border-blue-500"
              placeholder="rzp_test_********"
            />
          </div>
          <div>
            <div className="text-[11px] text-gray-500 mb-1">Key Secret</div>
            <input
              value={keySecret}
              onChange={(e) => setKeySecret(e.target.value)}
              type="password"
              className="h-10 w-full rounded-lg border border-gray-200 bg-white px-3 text-sm focus:ring-2 focus:ring-blue-400 focus:border-blue-500"
              placeholder="****************"
            />
          </div>
          <div>
            <div className="text-[11px] text-gray-500 mb-1">
              Webhook Secret (optional)
            </div>
            <input
              value={webhook}
              onChange={(e) => setWebhook(e.target.value)}
              className="h-10 w-full rounded-lg border border-gray-200 bg-white px-3 text-sm focus:ring-2 focus:ring-blue-400 focus:border-blue-500"
              placeholder="whsec_********"
            />
            <div className="text-[11px] text-gray-400 mt-1">
              Needed only if you configure Razorpay webhooks later.
            </div>
          </div>

          {err ? (
            <div className="text-[12px] text-rose-600 bg-rose-50 border border-rose-200 rounded-md px-3 py-2">
              {err}
            </div>
          ) : null}
        </div>

        <div className="px-5 py-4 border-t flex items-center justify-between">
          <button
            onClick={onClose}
            className="rounded-md border px-4 h-10 text-sm hover:bg-gray-50"
          >
            Cancel
          </button>
          <button
            onClick={save}
            disabled={saving}
            className="rounded-md bg-black text-white px-4 h-10 text-sm disabled:opacity-60"
          >
            {saving ? "Connecting…" : "Connect"}
          </button>
        </div>
      </div>
    </div>
  );
}
