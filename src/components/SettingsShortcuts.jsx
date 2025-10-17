// src/components/SettingsShortcuts.jsx
import { useEffect, useMemo, useState } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import * as AlertDialog from "@radix-ui/react-alert-dialog";
import { Pencil, Trash2, X } from "lucide-react";

// Firestore
import { db } from "../firebase";
import { doc, onSnapshot, setDoc, updateDoc } from "firebase/firestore";

export default function SettingsShortcuts() {
  const [items, setItems] = useState([]);
  const [name, setName] = useState("");
  const [price, setPrice] = useState("");
  const [tag, setTag] = useState("");

  // Edit modal
  const [editOpen, setEditOpen] = useState(false);
  const [edit, setEdit] = useState({ id: "", label: "", amount: "", tag: "" });

  // Delete confirmation
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleteItem, setDeleteItem] = useState(null);

  const shortcutsRef = doc(db, "settings", "shortcuts");

  useEffect(() => {
    const unsub = onSnapshot(shortcutsRef, (snap) => {
      const data = snap.data();
      setItems(Array.isArray(data?.items) ? data.items : []);
    });
    return () => unsub();
  }, []); // eslint-disable-line

  const fmtINR = (n) => `₹${Number(n || 0).toLocaleString("en-IN")}`;
  const countLabel = useMemo(
    () => `${items.length} item${items.length === 1 ? "" : "s"}`,
    [items.length]
  );

  async function ensureDoc() {
    await setDoc(shortcutsRef, { items: [] }, { merge: true });
  }

  async function addShortcut() {
    const amt = Number(price);
    if (!name.trim() || !Number.isFinite(amt) || amt <= 0) return;
    const next = [
      ...items,
      {
        id: crypto.randomUUID?.() || String(Date.now()),
        label: name.trim(),
        amount: amt,
        tag: tag.trim(),
      },
    ];
    await ensureDoc();
    await updateDoc(shortcutsRef, { items: next });
    setName("");
    setPrice("");
    setTag("");
  }

  function openEdit(item) {
    setEdit({
      id: item.id,
      label: item.label,
      amount: String(item.amount ?? ""),
      tag: item.tag ?? "",
    });
    setEditOpen(true);
  }

  async function saveEdit() {
    const amt = Number(edit.amount);
    if (!edit.label.trim() || !Number.isFinite(amt) || amt <= 0) return;
    const next = items.map((i) =>
      i.id === edit.id
        ? { ...i, label: edit.label.trim(), amount: amt, tag: edit.tag.trim() }
        : i
    );
    await updateDoc(shortcutsRef, { items: next });
    setEditOpen(false);
  }

  function openDelete(item) {
    setDeleteItem(item);
    setDeleteOpen(true);
  }

  async function confirmDelete() {
    if (!deleteItem) return;
    const next = items.filter((i) => i.id !== deleteItem.id);
    await updateDoc(shortcutsRef, { items: next });
    setDeleteOpen(false);
    setDeleteItem(null);
  }

  return (
    <div className="space-y-6">
      <div>
        <h3 className="text-sm font-semibold">Shortcuts</h3>
        <p className="text-sm text-gray-500">
          Create quick treatments with prices. Edit or remove anytime.
        </p>
      </div>

      {/* Add row */}
      <div className="rounded-lg border border-gray-200 p-4">
        <div className="flex flex-wrap items-center gap-2">
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Treatment Name"
            className="h-10 w-56 rounded-md border border-gray-200 bg-white px-3 text-sm"
          />
          <input
            value={price}
            onChange={(e) => setPrice(e.target.value)}
            placeholder="Price ₹"
            inputMode="decimal"
            className="h-10 w-40 rounded-md border border-gray-200 bg-white px-3 text-sm"
          />
          <input
            value={tag}
            onChange={(e) => setTag(e.target.value)}
            placeholder="(optional) Tag e.g. Surgery"
            className="h-10 w-56 rounded-md border border-gray-200 bg-white px-3 text-sm"
          />
          <button
            onClick={addShortcut}
            className="inline-flex items-center gap-2 rounded-md bg-black text-white px-3 py-2 text-sm hover:opacity-90"
          >
            Add Shortcut
          </button>
        </div>
      </div>

      {/* Table */}
      <div className="rounded-lg border border-gray-200 overflow-hidden">
        <div className="flex items-center justify-between px-4 py-2 border-b bg-gray-50">
          <div className="text-sm font-medium">Treatments</div>
          <span className="text-[11px] text-gray-500">{countLabel}</span>
        </div>

        <div className="grid grid-cols-[60px_1fr_160px_100px] px-4 py-2 text-[12px] text-gray-500 border-b">
          <div>#</div>
          <div>Treatment</div>
          <div className="px-6">Price (₹)</div>
          <div>Actions</div>
        </div>

        <ul className="divide-y text-sm">
          {items.map((t, idx) => (
            <li
              key={t.id}
              className="grid grid-cols-[60px_1fr_160px_100px] items-center px-4 py-3"
            >
              <div className="text-gray-500">{idx + 1}</div>
              <div>
                <div className="text-gray-800">{t.label}</div>
                {t.tag ? (
                  <div className="text-[11px] text-gray-500">{t.tag}</div>
                ) : null}
              </div>
              <div className="px-10">{fmtINR(t.amount)}</div>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => openEdit(t)}
                  className="h-8 w-8 grid place-items-center rounded hover:bg-gray-100 text-gray-700"
                  aria-label="Edit"
                >
                  <Pencil size={16} />
                </button>
                <button
                  onClick={() => openDelete(t)}
                  className="h-8 w-8 grid place-items-center rounded hover:bg-gray-100 text-rose-600 hover:bg-rose-50"
                  aria-label="Delete"
                >
                  <Trash2 size={16} />
                </button>
              </div>
            </li>
          ))}

          {items.length === 0 && (
            <li className="px-4 py-6 text-sm text-gray-500">
              No shortcuts yet. Add some above to speed up visit entry.
            </li>
          )}
        </ul>
      </div>

      {/* Edit Modal */}
      <Dialog.Root open={editOpen} onOpenChange={setEditOpen}>
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 bg-black/40 z-40" />
          <Dialog.Content className="fixed z-50 left-1/2 top-[10vh] -translate-x-1/2 w-[92vw] max-w-md rounded-2xl border border-gray-200 bg-white shadow-xl">
            <div className="flex items-center justify-between px-5 py-4 border-b">
              <Dialog.Title className="text-sm font-semibold">
                Edit Shortcut
              </Dialog.Title>
              <Dialog.Close asChild>
                <button
                  className="h-8 w-8 grid place-items-center rounded hover:bg-gray-100"
                  aria-label="Close"
                >
                  <X size={16} />
                </button>
              </Dialog.Close>
            </div>

            <div className="px-5 py-4 space-y-3">
              <div>
                <div className="text-[11px] text-gray-500 mb-1">Name</div>
                <input
                  value={edit.label}
                  onChange={(e) =>
                    setEdit((s) => ({ ...s, label: e.target.value }))
                  }
                  className="h-10 w-full rounded-lg border border-gray-200 bg-white px-3 text-sm"
                />
              </div>
              <div>
                <div className="text-[11px] text-gray-500 mb-1">Price (₹)</div>
                <input
                  value={edit.amount}
                  onChange={(e) =>
                    setEdit((s) => ({ ...s, amount: e.target.value }))
                  }
                  inputMode="decimal"
                  className="h-10 w-full rounded-lg border border-gray-200 bg-white px-3 text-sm"
                />
              </div>
              <div>
                <div className="text-[11px] text-gray-500 mb-1">Tag</div>
                <input
                  value={edit.tag}
                  onChange={(e) =>
                    setEdit((s) => ({ ...s, tag: e.target.value }))
                  }
                  placeholder="(optional) e.g. Surgery"
                  className="h-10 w-full rounded-lg border border-gray-200 bg-white px-3 text-sm"
                />
              </div>
            </div>

            <div className="px-5 py-4 border-t flex items-center justify-end gap-2">
              <Dialog.Close asChild>
                <button className="inline-flex items-center rounded-md border px-4 h-10 text-sm hover:bg-gray-50">
                  Cancel
                </button>
              </Dialog.Close>
              <button
                onClick={saveEdit}
                className="inline-flex items-center rounded-md bg-black text-white px-4 h-10 text-sm"
              >
                Save
              </button>
            </div>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>

      {/* Delete Confirmation */}
      <AlertDialog.Root open={deleteOpen} onOpenChange={setDeleteOpen}>
        <AlertDialog.Portal>
          <AlertDialog.Overlay className="fixed inset-0 bg-black/40 z-40" />
          <AlertDialog.Content className="fixed z-50 left-1/2 top-[20vh] -translate-x-1/2 w-[92vw] max-w-md rounded-2xl border border-gray-200 bg-white shadow-xl">
            <div className="px-5 py-4 border-b">
              <AlertDialog.Title className="text-sm font-semibold">
                Delete shortcut?
              </AlertDialog.Title>
              <AlertDialog.Description className="mt-1 text-sm text-gray-600">
                {deleteItem ? (
                  <>
                    This will remove <b>{deleteItem.label}</b> from your quick
                    add list. You can add it again later.
                  </>
                ) : null}
              </AlertDialog.Description>
            </div>

            <div className="px-5 py-4 flex items-center justify-end gap-2">
              <AlertDialog.Cancel asChild>
                <button className="inline-flex items-center rounded-md border px-4 h-10 text-sm hover:bg-gray-50">
                  Cancel
                </button>
              </AlertDialog.Cancel>
              <AlertDialog.Action asChild>
                <button
                  onClick={confirmDelete}
                  className="inline-flex items-center rounded-md bg-rose-600 text-white px-4 h-10 text-sm hover:bg-rose-700"
                >
                  Delete
                </button>
              </AlertDialog.Action>
            </div>
          </AlertDialog.Content>
        </AlertDialog.Portal>
      </AlertDialog.Root>
    </div>
  );
}
