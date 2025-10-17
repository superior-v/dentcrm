import * as Dialog from "@radix-ui/react-dialog";
import { useEffect, useMemo, useState } from "react";
import { X } from "lucide-react";

// Firestore (to read shortcuts live)
import { db } from "../firebase";
import { doc, onSnapshot } from "firebase/firestore";

export default function AddVisitModal({ open, onClose, onSave }) {
  // Fallback defaults if there are no saved shortcuts yet
  const defaultQuick = [
    { label: "Consultation", amount: 100 },
    { label: "Dental Cleaning", amount: 150 },
    { label: "Filling", amount: 200 },
    { label: "Root Canal", amount: 800 },
    { label: "Crown", amount: 1200 },
    { label: "Extraction", amount: 300 },
    { label: "Whitening", amount: 400 },
    { label: "X-Ray", amount: 50 },
    { label: "Orthodontic Adjustment", amount: 150 },
    { label: "Implant", amount: 2500 },
  ];

  const [quick, setQuick] = useState(defaultQuick);

  // Live shortcuts from Firestore
  useEffect(() => {
    const ref = doc(db, "settings", "shortcuts");
    const unsub = onSnapshot(ref, (snap) => {
      const items = snap.data()?.items;
      if (Array.isArray(items) && items.length) {
        // Map to the shape we need in this modal
        setQuick(
          items.map((i) => ({
            label: i.label,
            amount: Number(i.amount) || 0,
          }))
        );
      } else {
        setQuick(defaultQuick); // fallback
      }
    });
    return () => unsub();
  }, []); // eslint-disable-line

  const [date, setDate] = useState(() => {
    const d = new Date();
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, "0");
    const dd = String(d.getDate()).padStart(2, "0");
    return `${yyyy}-${mm}-${dd}`;
  });
  const [items, setItems] = useState([]);
  const [customLabel, setCustomLabel] = useState("");
  const [customAmount, setCustomAmount] = useState("");
  const [discount, setDiscount] = useState(0);
  const [notes, setNotes] = useState("");

  const subtotal = useMemo(
    () => items.reduce((s, it) => s + (Number(it.amount) || 0), 0),
    [items]
  );
  const total = Math.max(subtotal - (Number(discount) || 0), 0);

  const addQuick = (q) =>
    setItems((p) => [...p, { label: q.label, amount: q.amount }]);
  const addCustom = () => {
    // Remove commas before converting to number
    const amt = Number(customAmount.replace(/,/g, ""));
    if (!customLabel.trim() || !Number.isFinite(amt) || amt <= 0) return;
    setItems((p) => [...p, { label: customLabel.trim(), amount: amt }]);
    setCustomLabel("");
    setCustomAmount("");
  };
  const removeItem = (i) => setItems((p) => p.filter((_, idx) => idx !== i));

  const handleSave = () => {
    if (!date || items.length === 0) return;
    onSave({
      date,
      items,
      discount: Number(discount) || 0,
      notes: notes.trim(),
    });
    onClose();
  };

  return (
    <Dialog.Root open={open} onOpenChange={(v) => (!v ? onClose() : null)}>
      <Dialog.Portal>
        {/* Overlay above sticky headers */}
        <Dialog.Overlay className="fixed inset-0 z-[200] bg-black/40" />
        <Dialog.Content
          className="
            fixed z-[210]
            left-1/2 -translate-x-1/2
            top-[6dvh]
            w-[92vw] max-w-2xl
            max-h-[88dvh]
            rounded-2xl border border-gray-200 bg-white shadow-xl
            flex flex-col outline-none
          "
        >
          <div className="flex items-start justify-between px-6 pt-5 pb-2">
            <div>
              <Dialog.Title className="text-xl font-semibold">
                Add New Visit
              </Dialog.Title>
              <Dialog.Description className="text-sm text-gray-500">
                Record a new visit
              </Dialog.Description>
            </div>
            <Dialog.Close asChild>
              <button className="p-2 rounded hover:bg-gray-100">
                <X className="h-5 w-5" />
              </button>
            </Dialog.Close>
          </div>

          <div className="px-6 pb-6 space-y-5 overflow-y-auto">
            <div className="space-y-1.5">
              <label className="text-sm font-medium">Visit Date</label>
              <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="h-11 w-full rounded-lg border border-gray-300 bg-white px-3 text-sm focus:border-blue-500 focus:ring-2 focus:ring-blue-200"
              />
            </div>

            <div>
              <div className="text-sm font-semibold mb-2">
                Quick Add Treatments
              </div>
              <div className="flex flex-wrap gap-2">
                {quick.map((q) => (
                  <button
                    key={`${q.label}-${q.amount}`}
                    type="button"
                    onClick={() => addQuick(q)}
                    className="rounded-full border border-gray-300 bg-white px-3 py-1.5 text-sm hover:bg-gray-50"
                  >
                    {q.label} (₹{q.amount})
                  </button>
                ))}
              </div>

              {items.length > 0 && (
                <div className="mt-3 space-y-1">
                  {items.map((it, i) => (
                    <div
                      key={`${it.label}-${i}`}
                      className="flex items-center justify-between rounded-md border px-3 py-2 text-sm"
                    >
                      <span>{it.label}</span>
                      <div className="flex items-center gap-3">
                        <span className="text-gray-700">
                          ₹{Number(it.amount).toLocaleString("en-IN")}
                        </span>
                        <button
                          onClick={() => removeItem(i)}
                          className="text-rose-600 hover:bg-rose-50 rounded px-2 py-1"
                        >
                          Remove
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="rounded-xl border border-gray-200">
              <div className="px-4 py-3 border-b text-sm font-semibold">
                Add Custom Treatment
              </div>
              <div className="p-4 space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-[1fr_160px_90px] gap-2">
                  <input
                    value={customLabel}
                    onChange={(e) => setCustomLabel(e.target.value)}
                    placeholder="Treatment"
                    className="h-10 rounded-lg border border-gray-300 bg-white px-3 text-sm focus:border-blue-500 focus:ring-2 focus:ring-blue-200"
                  />
                  <input
                    value={customAmount}
                    onChange={(e) => setCustomAmount(e.target.value)}
                    placeholder="Cost"
                    inputMode="decimal"
                    className="h-10 rounded-lg border border-gray-300 bg-white px-3 text-sm focus:border-blue-500 focus:ring-2 focus:ring-blue-200"
                  />
                  <button
                    onClick={addCustom}
                    className="h-10 rounded-lg bg-black text-white text-sm font-medium hover:opacity-90"
                  >
                    Add
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-[160px_130px_1fr] items-center gap-2">
                  <div className="text-sm text-gray-700">Discount</div>
                  <input
                    value={discount}
                    onChange={(e) => setDiscount(e.target.value)}
                    placeholder="0"
                    inputMode="decimal"
                    className="h-10 rounded-lg border border-gray-300 bg-white px-3 text-sm focus:border-blue-500 focus:ring-2 focus:ring-blue-200"
                  />
                  <div className="text-xs text-gray-500">
                    Optional • reduces total for this visit
                  </div>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap gap-3 items-center justify-between rounded-lg bg-gray-50 border px-4 py-3 text-sm">
              <div className="text-gray-600">
                Subtotal: ₹{subtotal.toLocaleString("en-IN")}
              </div>
              <div className="text-gray-600">
                Discount: ₹{(Number(discount) || 0).toLocaleString("en-IN")}
              </div>
              <div className="font-medium">
                Total: ₹{total.toLocaleString("en-IN")}
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-sm font-medium">Visit Notes</label>
              <textarea
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                rows={4}
                placeholder="Enter any additional notes about this visit…"
                className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm focus:border-blue-500 focus:ring-2 focus:ring-blue-200"
              />
            </div>
          </div>

          <div className="mt-auto flex items-center justify-between gap-2 px-6 py-4 border-t bg-gray-50 rounded-b-2xl">
            <Dialog.Close asChild>
              <button className="h-10 rounded-lg border px-4 text-sm hover:bg-gray-100">
                Cancel
              </button>
            </Dialog.Close>
            <button
              onClick={handleSave}
              disabled={!date || items.length === 0}
              className="h-10 rounded-lg bg-black text-white px-4 text-sm font-medium disabled:opacity-50"
            >
              Add Visit
            </button>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
