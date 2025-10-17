import { useEffect, useMemo, useState } from "react";
import { Copy, Check, Phone, Link as LinkIcon, X } from "lucide-react";

export default function SendPaymentLinkModal({
  patient = { name: "Patient", phone: "" },
  invoices = [],
  defaultInvoiceId = "",
  amountInRupees = 1,
  paymentUrl,
  onClose,
  onSendSuccess,
}) {
  const [usePatientNo, setUsePatientNo] = useState(true);
  const [phone, setPhone] = useState("");
  const [channel, setChannel] = useState("whatsapp"); // "sms" | "whatsapp"
  const [invoiceId, setInvoiceId] = useState(defaultInvoiceId || "");
  const [message, setMessage] = useState(
    `Hi ${
      patient?.name?.split(" ")[0] || "Patient"
    }! Your dental treatment invoice is ready. Please use this secure link to pay your bill: {PAYMENT_LINK}\n\nThank you!`
  );
  const [remember, setRemember] = useState(false);
  const [copied, setCopied] = useState(false);
  const [url, setUrl] = useState(
    paymentUrl ||
      `https://pay.clinic.example/${Math.random().toString(36).slice(2, 8)}`
  );
  const [sending, setSending] = useState(false);

  // Lock background scroll
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => (document.body.style.overflow = prev);
  }, []);

  // Reset state when patient changes
  useEffect(() => {
    setUsePatientNo(true);
    setPhone("");
    setMessage(
      `Hi ${
        patient?.name?.split(" ")[0] || "Patient"
      }! Your dental treatment invoice is ready. Please use this secure link to pay your bill: {PAYMENT_LINK}\n\nThank you!`
    );
    setUrl(
      paymentUrl ||
        `https://pay.clinic.example/${Math.random().toString(36).slice(2, 8)}`
    );
  }, [patient?.id]);

  // Keep selected invoice in sync with default
  useEffect(() => {
    setInvoiceId(defaultInvoiceId || "");
  }, [defaultInvoiceId]);

  const toNumber = useMemo(
    () => (usePatientNo ? patient?.phone || "" : phone),
    [usePatientNo, patient?.phone, phone]
  );
  const canSend = (toNumber || "").trim().length >= 8 && amountInRupees > 0;

  const copyUrl = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 1200);
    } catch {}
  };

  const sendLink = async () => {
    if (!canSend || sending) return;
    setSending(true);
    try {
      const r = await fetch(
        "https://us-central1-jayadentalclinic-177f9.cloudfunctions.net/createPaymentLink",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            amountInRupees,
            patient: {
              name: patient?.name,
              email: patient?.email,
              contact: toNumber,
              id: patient?.id || "", // ✅ ADDED
              visitId: patient?.visitId || "", // ✅ ADDED
            },
            invoiceId,
            channel,
            notes: {
              patientId: patient?.id || "",
              visitId: patient?.visitId || "", // ✅ ADDED
            },
          }),
        }
      );

      // Rest of the code stays the same...
      const raw = await r.text();
      let data;
      try {
        data = JSON.parse(raw);
      } catch {
        throw new Error(
          `API ${r.status} ${r.statusText}: ${raw.slice(0, 200)}`
        );
      }
      if (!r.ok || !data?.ok)
        throw new Error(data?.error || `API ${r.status} ${r.statusText}`);

      setUrl(data.short_url);
      const finalMsg = message.replace("{PAYMENT_LINK}", data.short_url);

      if (channel === "whatsapp") {
        const digits = (toNumber || "").replace(/[^\d]/g, "");
        window.open(
          `https://wa.me/${digits}?text=${encodeURIComponent(finalMsg)}`,
          "_blank"
        );
      }

      if (typeof onSendSuccess === "function") {
        onSendSuccess({
          shortUrl: data.short_url,
          id: data.id,
          invoiceId,
          channel,
          to: toNumber,
          amountInRupees,
        });
      }

      if (typeof onClose === "function") {
        onClose();
      }
    } catch (e) {
      alert(e.message || "Could not send link");
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 sm:p-6 overflow-y-auto">
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-black/40"
        aria-hidden="true"
        onClick={onClose}
      />

      {/* Panel */}
      <div className="relative w-full max-w-[560px] max-h-[90vh] flex flex-col rounded-2xl bg-white shadow-xl border border-gray-200 overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 border-b flex items-center justify-between shrink-0">
          <div>
            <div className="text-base font-semibold">Send payment link</div>
            <div className="text-xs text-gray-500">
              Share a secure link to collect payment from your patient.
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

        {/* Body */}
        <div className="px-5 py-4 space-y-4 overflow-y-auto">
          {/* Patient card */}
          <div className="rounded-xl border border-gray-200">
            <div className="px-4 py-3 border-b flex items-center gap-3">
              <div className="h-8 w-8 rounded-full bg-gray-900 text-white grid place-items-center text-xs font-semibold">
                {(patient?.name || "PS")
                  .split(" ")
                  .map((s) => s[0])
                  .slice(0, 2)
                  .join("")}
              </div>
              <div className="text-sm">
                <div className="font-medium">{patient?.name || "Patient"}</div>
                <div className="text-xs text-gray-500">
                  Patient • {patient?.phone || "—"}
                </div>
              </div>
            </div>

            <div className="p-4 space-y-3">
              <label
                className={`flex items-center gap-3 rounded-lg border px-3 py-2 cursor-pointer ${
                  usePatientNo ? "border-gray-900" : "border-gray-200"
                }`}
              >
                <input
                  type="radio"
                  name="recipient"
                  className="accent-black"
                  checked={usePatientNo}
                  onChange={() => setUsePatientNo(true)}
                />
                <div className="text-sm">
                  <div className="font-medium">Use patient’s number</div>
                  <div className="text-xs text-gray-500">
                    Sends to {patient?.phone || "—"}
                  </div>
                </div>
              </label>

              <label
                className={`block rounded-lg border px-3 py-2 ${
                  !usePatientNo ? "border-gray-900" : "border-gray-200"
                }`}
              >
                <div className="flex items-center gap-3">
                  <input
                    type="radio"
                    name="recipient"
                    className="accent-black"
                    checked={!usePatientNo}
                    onChange={() => setUsePatientNo(false)}
                  />
                  <div className="text-sm font-medium">Use another number</div>
                </div>

                <div className="mt-2 grid grid-cols-[64px_1fr] gap-2">
                  <div className="h-11 rounded-lg border grid place-items-center text-sm text-gray-500">
                    +91
                  </div>
                  <div className="relative">
                    <span className="absolute inset-y-0 left-3 flex items-center pointer-events-none text-gray-400">
                      <Phone className="w-4 h-4" />
                    </span>
                    <input
                      disabled={usePatientNo}
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="Paste"
                      className="h-11 w-full rounded-lg border border-gray-200 bg-white pl-11 pr-3 text-sm disabled:bg-gray-50 focus:ring-2 focus:ring-blue-400 focus:border-blue-500"
                    />
                    <div className="text-[11px] text-gray-400 mt-1">
                      India format shown as example. Adjust country code as
                      needed.
                    </div>
                  </div>
                </div>
              </label>
            </div>
          </div>

          {/* Send via */}
          <div>
            <div className="text-[11px] text-gray-500 mb-1">Send via</div>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setChannel("sms")}
                className={`h-10 rounded-lg border text-sm ${
                  channel === "sms"
                    ? "border-gray-900"
                    : "border-gray-200 hover:bg-gray-50"
                }`}
              >
                SMS
              </button>
              <button
                type="button"
                onClick={() => setChannel("whatsapp")}
                className={`h-10 rounded-lg border text-sm ${
                  channel === "whatsapp"
                    ? "border-gray-900"
                    : "border-gray-200 hover:bg-gray-50"
                }`}
              >
                WhatsApp
              </button>
            </div>
          </div>

          {/* Invoice select */}
          <div>
            <div className="flex items-center justify-between mb-1">
              <div className="text-[11px] text-gray-500">Invoice</div>
              <button className="text-[11px] text-gray-600 hover:underline">
                Create new
              </button>
            </div>
            <select
              value={invoiceId}
              onChange={(e) => setInvoiceId(e.target.value)}
              className="h-10 w-full rounded-lg border border-gray-200 bg-white px-3 text-sm focus:ring-2 focus:ring-blue-400 focus:border-blue-500"
            >
              <option value="">No invoice selected</option>
              {invoices.map((inv) => (
                <option key={inv.id} value={inv.id}>
                  {inv.label || inv.id}
                </option>
              ))}
            </select>
            <div className="text-[11px] text-gray-400 mt-1">
              Optional. If selected, the payment link will reference the chosen
              invoice.
            </div>
          </div>

          {/* Payment link (preview; updates after creation) */}
          <div>
            <div className="text-[11px] text-gray-500 mb-1">Payment link</div>
            <div className="flex items-center gap-2">
              <div className="h-10 w-10 grid place-items-center rounded-lg border border-gray-200 text-gray-500">
                <LinkIcon size={16} />
              </div>
              <div className="flex-1 grid grid-cols-[1fr_auto] gap-2">
                <input
                  readOnly
                  value={url}
                  className="h-10 w-full rounded-lg border border-gray-200 bg-gray-50 px-3 text-sm"
                />
                <button
                  onClick={copyUrl}
                  className="inline-flex items-center gap-2 rounded-lg border border-gray-200 px-3 h-10 text-sm hover:bg-gray-50"
                >
                  {copied ? <Check size={16} /> : <Copy size={16} />}{" "}
                  {copied ? "Copied" : "Copy"}
                </button>
              </div>
            </div>
          </div>

          {/* Message */}
          <div>
            <div className="text-[11px] text-gray-500 mb-1">
              Message (optional)
            </div>
            <textarea
              rows={3}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              className="w-full rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm focus:ring-2 focus:ring-blue-400 focus:border-blue-500"
              maxLength={240}
            />
            <div className="text-[11px] text-gray-400 mt-1">
              {message.length}/240
            </div>
          </div>

          {/* Remember */}
          <label className="flex items-center gap-2 text-sm text-gray-700">
            <input
              type="checkbox"
              className="accent-black"
              checked={remember}
              onChange={(e) => setRemember(e.target.checked)}
            />
            Remember my choice
          </label>
        </div>

        {/* Footer */}
        <div className="px-5 py-4 border-t flex items-center justify-between shrink-0">
          <button
            onClick={onClose}
            className="inline-flex items-center rounded-md border px-4 h-10 text-sm hover:bg-gray-50"
          >
            Cancel
          </button>
          <button
            disabled={!canSend || sending}
            onClick={sendLink}
            className="inline-flex items-center rounded-md bg-black text-white px-4 h-10 text-sm disabled:opacity-60"
          >
            {sending ? "Sending..." : "Send link"}
          </button>
        </div>
      </div>
    </div>
  );
}
