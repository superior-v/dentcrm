import { useEffect, useMemo, useState } from "react";

export default function RecordPaymentModal({
  invoice,
  outstanding = 0,
  onClose,
  onSave, // ({date, amount, method, notes}) => void
}) {
  const [date, setDate] = useState(() => {
    const d = new Date();
    const pad = (n) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; // yyyy-mm-dd
  });
  const [amount, setAmount] = useState(outstanding || 0);
  const [method, setMethod] = useState("");
  const [notes, setNotes] = useState("");

  const newBalance = useMemo(() => {
    const a = Number(amount) || 0;
    return Math.max(0, (Number(outstanding) || 0) - a);
  }, [amount, outstanding]);

  const canSubmit =
    (Number(amount) || 0) > 0 &&
    (Number(amount) || 0) <= (Number(outstanding) || 0) &&
    !!method;

  // Prevent background scroll while open
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, []);

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center"
      aria-modal="true"
      role="dialog"
    >
      {/* Overlay */}
      <div
        className="absolute inset-0 bg-black/40"
        onClick={onClose}
        aria-hidden="true"
      />
      {/* Dialog */}
      <div className="relative w-[720px] max-w-[94vw] rounded-2xl bg-white shadow-xl border border-gray-200">
        {/* Header */}
        <div className="px-5 py-4 border-b">
          <div className="text-base font-semibold text-gray-900">
            Record Payment
          </div>
          <div className="text-xs text-gray-500">
            Record a payment for{" "}
            <span className="font-medium">{invoice?.patient}</span>
          </div>
        </div>

        {/* Body */}
        <div className="px-5 py-4 space-y-4">
          {/* Linked invoice pills */}
          <div>
            <div className="text-[11px] text-gray-500 mb-1">Linked Invoice</div>
            <div className="h-10 w-full rounded-lg border border-gray-200 bg-white px-3 text-sm grid items-center text-gray-700">
              {invoice?.invoiceNo} — Balance ₹
              {Number(outstanding).toLocaleString()}
            </div>
          </div>

          <div className="rounded-lg bg-gray-50 border border-gray-200 p-3">
            <div className="text-sm font-medium">{invoice?.invoiceNo}</div>
            <div className="text-xs text-gray-600">
              Issued {invoice?.date} · Total ₹
              {(
                invoice?.items?.reduce((s, it) => s + it.amount, 0) || 0
              ).toLocaleString()}{" "}
              · Paid ₹
              {(
                invoice?.payments?.reduce((s, p) => s + p.amount, 0) || 0
              ).toLocaleString()}{" "}
              · Balance ₹{Number(outstanding).toLocaleString()}
            </div>
          </div>

          {/* Date + Amount */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <div className="text-[11px] text-gray-500 mb-1">Payment Date</div>
              <div className="relative">
                <input
                  type="date"
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  className="h-10 w-full rounded-lg border border-gray-200 bg-white px-3 text-sm focus:ring-2 focus:ring-blue-400 focus:border-blue-500"
                />
              </div>
            </div>
            <div>
              <div className="text-[11px] text-gray-500 mb-1">Amount</div>
              <div className="relative">
                <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-gray-400 text-xs">
                  ₹
                </span>
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  className="h-10 w-full rounded-lg border border-gray-200 bg-white pl-6 pr-3 text-sm focus:ring-2 focus:ring-blue-400 focus:border-blue-500"
                  placeholder={`${outstanding}`}
                />
              </div>
              <div className="text-[11px] text-gray-400 mt-1">
                Prefilled with invoice balance (₹
                {Number(outstanding).toLocaleString()})
              </div>
            </div>
          </div>

          {/* Payment Mode */}
          <div>
            <div className="text-[11px] text-gray-500 mb-1">Payment Mode</div>
            <select
              value={method}
              onChange={(e) => setMethod(e.target.value)}
              className="h-10 w-full rounded-lg border border-gray-200 bg-white px-3 text-sm focus:ring-2 focus:ring-blue-400 focus:border-blue-500"
            >
              <option value="">Select payment method</option>
              <option value="UPI">UPI</option>
              <option value="Cash">Cash</option>
              <option value="Card">Card</option>
              <option value="Bank Transfer">Bank Transfer</option>
            </select>
          </div>

          {/* Notes */}
          <div>
            <div className="text-[11px] text-gray-500 mb-1">Notes</div>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Optional"
              className="w-full rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm focus:ring-2 focus:ring-blue-400 focus:border-blue-500"
            />
          </div>

          {/* Summary bar */}
          <div className="rounded-lg border border-gray-200 bg-gray-50 px-3 py-2 text-sm text-gray-700 flex items-center gap-2">
            <span className="rounded-full bg-gray-200 text-gray-700 h-6 w-6 grid place-items-center text-xs font-medium">
              ₹
            </span>
            Applying ₹{Number(amount || 0).toLocaleString()} to{" "}
            {invoice?.invoiceNo} —{" "}
            <span className="font-medium">
              New balance ₹{Number(newBalance).toLocaleString()}
            </span>
          </div>
        </div>

        {/* Footer */}
        <div className="px-5 py-4 border-t flex items-center justify-between">
          <button
            onClick={onClose}
            className="inline-flex items-center rounded-md border px-4 py-2 text-sm hover:bg-gray-50"
          >
            Cancel
          </button>
          <button
            disabled={!canSubmit}
            onClick={() =>
              onSave?.({
                date,
                amount: Number(amount),
                method,
                notes: notes.trim(),
              })
            }
            className="inline-flex items-center rounded-md bg-black text-white px-4 py-2 text-sm disabled:opacity-60"
          >
            Record Payment
          </button>
        </div>
      </div>
    </div>
  );
}
