// ScheduleAppointmentModal.jsx
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";

/* ---------- Phone helpers ---------- */
function isE164(s) {
  return /^\+\d{9,15}$/.test(String(s || ""));
}
function toE164(raw, defaultCountry = "+91") {
  let s = String(raw || "")
    .trim()
    .replace(/[^\d+]/g, "");
  if (!s) return "";
  if (s.startsWith("00")) s = "+" + s.slice(2);
  if (s.startsWith("+")) return isE164(s) ? s : "";
  if (/^0\d{10}$/.test(s)) s = s.slice(1);
  if (/^\d{10}$/.test(s) && defaultCountry) return defaultCountry + s;
  if (/^\d{9,15}$/.test(s)) return "+" + s;
  return "";
}

/* ---------- Component ---------- */
export default function ScheduleAppointmentModal({
  onClose,
  patientId,
  defaultPhone,
}) {
  const [date, setDate] = useState("");
  const [time, setTime] = useState("");
  const [duration, setDuration] = useState("30");
  const [type, setType] = useState("Regular Checkup");

  const [phone, setPhone] = useState(defaultPhone || "");
  const [phoneError, setPhoneError] = useState("");
  const [sendVia, setSendVia] = useState("SMS");
  const [reminderTimes, setReminderTimes] = useState(["24h", "2h"]);
  const [alsoNotify, setAlsoNotify] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  // Lock body scroll while modal is open
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, []);

  // Prefill sensible defaults
  useEffect(() => {
    const now = new Date(Date.now() + 60 * 60 * 1000);
    const yyyy = now.getFullYear();
    const mm = String(now.getMonth() + 1).padStart(2, "0");
    const dd = String(now.getDate()).padStart(2, "0");
    const hh = String(now.getHours()).padStart(2, "0");
    const mi = String(now.getMinutes()).padStart(2, "0");
    setDate(`${yyyy}-${mm}-${dd}`);
    setTime(`${hh}:${mi}`);
  }, []);

  useEffect(() => {
    if (defaultPhone) {
      const normalized = toE164(defaultPhone, "+91");
      setPhone(normalized || defaultPhone);
    }
  }, [defaultPhone]);

  const toggleReminder = (value) =>
    setReminderTimes((prev) =>
      prev.includes(value) ? prev.filter((t) => t !== value) : [...prev, value]
    );

  function combineLocal(dateStr, timeStr) {
    const [y, m, d] = dateStr.split("-").map(Number);
    const [hh, mm] = timeStr.split(":").map(Number);
    return new Date(y, (m || 1) - 1, d || 1, hh || 0, mm || 0, 0, 0);
  }

  function previewText() {
    if (!date || !time) return "--/--/---- at --:--";
    const dt = combineLocal(date, time);
    const d = dt.toLocaleDateString("en-IN", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
    });
    const t = dt.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
    return `${d} at ${t}`;
  }

  async function handleSave() {
    setError("");
    setPhoneError("");

    if (!patientId) {
      setError("Missing patientId; cannot save.");
      return;
    }
    if (!date || !time) {
      setError("Please select both date and time.");
      return;
    }
    const e164 = toE164(phone, "+91");
    if (!e164) {
      setPhoneError(
        "Enter a valid phone (include country code). Example: +919876543210"
      );
      return;
    }

    const start = combineLocal(date, time);
    const mins = Number(duration) || 30;
    const end = new Date(start.getTime() + mins * 60 * 1000);

    const payload = {
      patientId,
      patientName: "Jane", // <-- Replace with actual patient name if available
      type,
      phone: e164,
      date, // <-- Add this line
      time, // <-- Add this line
      sendVia,
      reminderTimes,
      alsoNotify,
      duration: mins,
      startAt: start.toISOString(),
      endAt: end.toISOString(),
      status: "scheduled",
      createdAt: new Date().toISOString(),
      tz: "Asia/Kolkata",
    };

    try {
      setSaving(true);
      const base =
        (import.meta.env.VITE_API_BASE_URL &&
          import.meta.env.VITE_API_BASE_URL.replace(/\/$/, "")) ||
        "https://us-central1-jayadentalclinic-177f9.cloudfunctions.net";
      const res = await fetch(
        `https://us-central1-jayadentalclinic-177f9.cloudfunctions.net/createAppointment`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        }
      );
      if (!res.ok) throw new Error(await res.text());
      onClose?.();
    } catch (e) {
      setError(e?.message || "Failed to save appointment.");
    } finally {
      setSaving(false);
    }
  }

  function normalizeOnBlur() {
    const e164 = toE164(phone, "+91");
    if (e164) {
      setPhone(e164);
      setPhoneError("");
    } else if (phone.trim()) {
      setPhoneError(
        "Phone must be a valid international number. Example: +919876543210"
      );
    } else {
      setPhoneError("");
    }
  }

  // ---- Render via portal so it sits above any sticky headers ----
  return createPortal(
    <div className="fixed inset-0 z-[100] bg-black/40 flex items-center justify-center p-2 sm:p-4">
      <div
        className="
          w-[92vw] sm:w-full sm:max-w-4xl
          max-h-[92dvh]
          bg-white rounded-xl shadow-lg overflow-hidden
        "
        style={{ paddingBottom: "max(env(safe-area-inset-bottom), 0px)" }}
      >
        {/* Header */}
        <div className="sticky top-0 z-[101] bg-white border-b px-4 sm:px-6 py-3 flex items-center justify-between">
          <h2 className="text-base sm:text-lg font-semibold">
            Schedule Appointment
          </h2>
          <button
            onClick={onClose}
            aria-label="Close"
            className="h-8 w-8 inline-flex items-center justify-center rounded-md hover:bg-gray-100"
          >
            <X size={18} />
          </button>
        </div>

        {/* Content (scrolls inside, header/footer fixed) */}
        <div
          className="px-4 sm:px-6 py-4 space-y-6 overflow-y-auto"
          style={{ maxHeight: "calc(92dvh - 6.5rem)" }}
        >
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {/* WHEN */}
            <div className="border rounded-2xl p-4 space-y-4">
              <h3 className="text-sm font-semibold">When</h3>
              <div>
                <label className="text-xs text-gray-500 mb-1 block">Date</label>
                <input
                  type="date"
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm"
                />
              </div>
              <div className="flex gap-2">
                <div className="flex-1">
                  <label className="text-xs text-gray-500 mb-1 block">
                    Time
                  </label>
                  <input
                    type="time"
                    value={time}
                    onChange={(e) => setTime(e.target.value)}
                    className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm"
                  />
                </div>
                <div className="flex-1">
                  <label className="text-xs text-gray-500 mb-1 block">
                    Duration (min)
                  </label>
                  <input
                    type="number"
                    min={5}
                    step={5}
                    value={duration}
                    onChange={(e) => setDuration(e.target.value)}
                    className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm"
                  />
                </div>
              </div>
              <div>
                <label className="text-xs text-gray-500 mb-1 block">Type</label>
                <input
                  type="text"
                  value={type}
                  onChange={(e) => setType(e.target.value)}
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm"
                />
              </div>
            </div>

            {/* PATIENT REMINDER */}
            <div className="border rounded-2xl p-4 space-y-4">
              <h3 className="text-sm font-semibold">Patient Reminder</h3>

              <div>
                <label className="text-xs text-gray-500 mb-1 block">
                  Patient Phone
                </label>
                <input
                  type="tel"
                  inputMode="tel"
                  placeholder="+919876543210"
                  value={phone}
                  onChange={(e) => {
                    setPhone(e.target.value);
                    setPhoneError("");
                  }}
                  onBlur={normalizeOnBlur}
                  className={`w-full border rounded-lg px-3 py-2 text-sm ${
                    phoneError ? "border-red-400" : "border-gray-300"
                  }`}
                />
                <div className="mt-1 text-[11px] text-gray-500">
                  We’ll normalize to E.164 (e.g., +919876543210). For India, a
                  10-digit number is auto-prefixed with +91.
                </div>
                {phoneError && (
                  <div className="mt-1 text-[11px] text-red-600">
                    {phoneError}
                  </div>
                )}
              </div>

              <div>
                <label className="text-xs text-gray-500 mb-1 block">
                  Send via
                </label>
                <div className="flex gap-3">
                  {["SMS", "WhatsApp"].map((option) => (
                    <button
                      type="button"
                      key={option}
                      onClick={() => setSendVia(option)}
                      className={`px-4 py-1.5 text-sm border rounded-full ${
                        sendVia === option
                          ? "bg-black text-white"
                          : "bg-white text-gray-800 border-gray-300"
                      }`}
                    >
                      {option}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="text-xs text-gray-500 mb-1 block">
                  Reminder times
                </label>
                <div className="flex flex-wrap gap-2">
                  {[
                    { value: "24h", label: "24h before" },
                    { value: "2h", label: "2h before" },
                    { value: "30m", label: "30m before" },
                    { value: "custom", label: "Custom" },
                  ].map(({ value, label }) => (
                    <button
                      type="button"
                      key={value}
                      onClick={() => toggleReminder(value)}
                      className={`px-3 py-1.5 text-sm rounded-full border ${
                        reminderTimes.includes(value)
                          ? "bg-black text-white"
                          : "bg-white text-gray-800 border-gray-300"
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* ALSO NOTIFY ME */}
            <div className="border rounded-2xl p-4 space-y-4">
              <h3 className="text-sm font-semibold">Also notify me</h3>
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={alsoNotify}
                  onChange={() => setAlsoNotify(!alsoNotify)}
                  className="rounded border-gray-300 text-black"
                />
                <span className="border border-gray-300 rounded-full px-3 py-1">
                  Send me the same message
                </span>
              </label>
            </div>
          </div>

          {/* Message Preview */}
          <div className="border rounded-2xl p-4 bg-gray-50">
            <h3 className="text-sm font-semibold mb-2">Message Preview</h3>
            <p className="text-sm text-gray-700">
              Hi Jane, this is a reminder for your{" "}
              <span className="font-semibold">{type}</span> on {previewText()}.
            </p>
            <p className="text-xs text-gray-500 mt-1">
              Will be sent via {sendVia}.
            </p>
            {error && <p className="text-xs text-red-600 mt-2">{error}</p>}
          </div>
        </div>

        {/* Footer */}
        <div className="sticky bottom-0 z-[101] bg-white border-t px-4 sm:px-6 py-3 flex justify-end gap-3">
          <button
            onClick={onClose}
            className="px-4 py-2 text-sm border rounded-md hover:bg-gray-100"
          >
            Cancel
          </button>
          <button
            onClick={handleSave}
            disabled={saving}
            className="px-5 py-2 text-sm bg-black text-white rounded-md hover:opacity-90 disabled:opacity-60"
          >
            {saving ? "Saving..." : "Save"}
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}
