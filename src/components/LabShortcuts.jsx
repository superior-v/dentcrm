// src/components/LabShortcuts.jsx
import { useEffect, useMemo, useRef, useState } from "react";
import { db } from "../firebase";
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  updateDoc,
} from "firebase/firestore";
import { Check, Edit2, Trash2, X } from "lucide-react";

function isEmail(v = "") {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(v).trim());
}

export default function LabShortcuts() {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [labs, setLabs] = useState([]); // [{id, name, email, createdAt}]
  const nameRef = useRef(null);

  // live list
  useEffect(() => {
    const q = query(collection(db, "labs"), orderBy("name"));
    const unsub = onSnapshot(q, (snap) => {
      setLabs(snap.docs.map((d) => ({ id: d.id, ...(d.data() || {}) })));
    });
    return unsub;
  }, []);

  const count = labs.length;
  const canAdd = useMemo(
    () => name.trim().length > 0 && isEmail(email) && !busy,
    [name, email, busy]
  );

  async function addLab() {
    if (!canAdd) return;
    setBusy(true);
    setErr("");
    try {
      await addDoc(collection(db, "labs"), {
        name: name.trim(),
        email: email.trim().toLowerCase(),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setName("");
      setEmail("");
      nameRef.current?.focus();
    } catch (e) {
      setErr(e?.message || "Failed to add lab");
    } finally {
      setBusy(false);
    }
  }

  const [editingId, setEditingId] = useState(null);
  const [editName, setEditName] = useState("");
  const [editEmail, setEditEmail] = useState("");

  function startEdit(l) {
    setEditingId(l.id);
    setEditName(l.name || "");
    setEditEmail(l.email || "");
  }
  function cancelEdit() {
    setEditingId(null);
    setEditName("");
    setEditEmail("");
  }
  async function saveEdit() {
    if (!editingId) return;
    if (!editName.trim() || !isEmail(editEmail)) {
      setErr("Enter a valid name and email.");
      return;
    }
    setBusy(true);
    setErr("");
    try {
      await updateDoc(doc(db, "labs", editingId), {
        name: editName.trim(),
        email: editEmail.trim().toLowerCase(),
        updatedAt: serverTimestamp(),
      });
      cancelEdit();
    } catch (e) {
      setErr(e?.message || "Failed to update");
    } finally {
      setBusy(false);
    }
  }

  async function remove(id) {
    if (!id) return;
    if (!window.confirm("Delete this lab shortcut?")) return;
    setBusy(true);
    setErr("");
    try {
      await deleteDoc(doc(db, "labs", id));
    } catch (e) {
      setErr(e?.message || "Delete failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mt-6">
      {/* Header */}
      <div className="flex items-center gap-2 mb-3">
        <span className="inline-flex items-center gap-2 px-3 py-1 rounded-lg bg-black text-white text-sm">
          Labs
        </span>
        <span className="text-xs text-gray-500">
          {count} item{count === 1 ? "" : "s"}
        </span>
      </div>

      {err ? (
        <div className="mb-3 rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">
          {err}
        </div>
      ) : null}

      {/* Add row (stacks on mobile) */}
      <div className="flex flex-col sm:flex-row gap-2 mb-4">
        <input
          ref={nameRef}
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Lab Name"
          className="h-10 w-full sm:max-w-xs rounded-lg border border-gray-300 bg-white px-3 text-sm focus:border-blue-500 focus:ring-2 focus:ring-blue-200"
        />
        <input
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="lab@example.com"
          className="h-10 w-full sm:max-w-sm rounded-lg border border-gray-300 bg-white px-3 text-sm focus:border-blue-500 focus:ring-2 focus:ring-blue-200"
        />
        <button
          type="button"
          disabled={!canAdd}
          onClick={addLab}
          className="h-10 whitespace-nowrap rounded-lg bg-black text-white px-4 text-sm font-medium disabled:opacity-50"
        >
          Add Lab
        </button>
      </div>

      {/* ======= List ======= */}

      {/* Mobile: cards */}
      <ul className="md:hidden space-y-3">
        {labs.map((l, i) => {
          const isEd = editingId === l.id;
          return (
            <li key={l.id} className="rounded-xl border border-gray-200 p-3">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-[11px] text-gray-500">#{i + 1}</div>

                  {!isEd ? (
                    <>
                      <div className="mt-0.5 font-medium text-gray-900 truncate">
                        {l.name}
                      </div>
                      <div className="text-sm text-gray-700 break-words">
                        {l.email}
                      </div>
                    </>
                  ) : (
                    <div className="space-y-2 mt-1">
                      <input
                        value={editName}
                        onChange={(e) => setEditName(e.target.value)}
                        className="h-9 w-full rounded-md border border-gray-300 px-2 text-sm"
                        placeholder="Lab name"
                      />
                      <input
                        value={editEmail}
                        onChange={(e) => setEditEmail(e.target.value)}
                        className="h-9 w-full rounded-md border border-gray-300 px-2 text-sm"
                        placeholder="Email"
                      />
                    </div>
                  )}
                </div>

                <div className="shrink-0 flex items-center gap-2">
                  {isEd ? (
                    <>
                      <button
                        type="button"
                        className="rounded p-1 hover:bg-green-50 text-green-700"
                        onClick={saveEdit}
                        title="Save"
                        disabled={busy}
                      >
                        <Check size={16} />
                      </button>
                      <button
                        type="button"
                        className="rounded p-1 hover:bg-gray-100"
                        onClick={cancelEdit}
                        title="Cancel"
                        disabled={busy}
                      >
                        <X size={16} />
                      </button>
                    </>
                  ) : (
                    <>
                      <button
                        type="button"
                        className="rounded p-1 hover:bg-gray-100"
                        onClick={() => startEdit(l)}
                        title="Edit"
                        disabled={busy}
                      >
                        <Edit2 size={16} />
                      </button>
                      <button
                        type="button"
                        className="rounded p-1 text-rose-700 hover:bg-rose-50"
                        onClick={() => remove(l.id)}
                        title="Delete"
                        disabled={busy}
                      >
                        <Trash2 size={16} />
                      </button>
                    </>
                  )}
                </div>
              </div>
            </li>
          );
        })}

        {labs.length === 0 && (
          <li className="rounded-xl border border-dashed border-gray-300 p-4 text-center text-gray-500">
            No labs yet. Add your frequently used labs above.
          </li>
        )}
      </ul>

      {/* Desktop: table */}
      <div className="hidden md:block overflow-hidden rounded-xl border border-gray-200">
        <div className="overflow-x-auto">
          <table className="min-w-[640px] w-full text-sm">
            <thead className="bg-gray-50 text-gray-600">
              <tr>
                <th className="text-left px-4 py-2 w-10">#</th>
                <th className="text-left px-4 py-2">Lab Name</th>
                <th className="text-left px-4 py-2">Email ID</th>
                <th className="text-left px-4 py-2 w-24">Actions</th>
              </tr>
            </thead>
            <tbody>
              {labs.map((l, i) => {
                const isEd = editingId === l.id;
                return (
                  <tr key={l.id} className="border-t">
                    <td className="px-4 py-2">{i + 1}</td>
                    <td className="px-4 py-2">
                      {isEd ? (
                        <input
                          value={editName}
                          onChange={(e) => setEditName(e.target.value)}
                          className="h-9 w-full rounded-md border border-gray-300 px-2"
                        />
                      ) : (
                        <span className="font-medium text-gray-800">
                          {l.name}
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-2">
                      {isEd ? (
                        <input
                          value={editEmail}
                          onChange={(e) => setEditEmail(e.target.value)}
                          className="h-9 w-full rounded-md border border-gray-300 px-2"
                        />
                      ) : (
                        <span className="text-gray-700">{l.email}</span>
                      )}
                    </td>
                    <td className="px-4 py-2">
                      {isEd ? (
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            className="rounded p-1 hover:bg-green-50 text-green-700"
                            onClick={saveEdit}
                            title="Save"
                            disabled={busy}
                          >
                            <Check size={16} />
                          </button>
                          <button
                            type="button"
                            className="rounded p-1 hover:bg-gray-100"
                            onClick={cancelEdit}
                            title="Cancel"
                            disabled={busy}
                          >
                            <X size={16} />
                          </button>
                        </div>
                      ) : (
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            className="rounded p-1 hover:bg-gray-100"
                            onClick={() => startEdit(l)}
                            title="Edit"
                            disabled={busy}
                          >
                            <Edit2 size={16} />
                          </button>
                          <button
                            type="button"
                            className="rounded p-1 text-rose-700 hover:bg-rose-50"
                            onClick={() => remove(l.id)}
                            title="Delete"
                            disabled={busy}
                          >
                            <Trash2 size={16} />
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })}
              {labs.length === 0 && (
                <tr>
                  <td
                    colSpan={4}
                    className="px-4 py-6 text-center text-gray-500"
                  >
                    No labs yet. Add your frequently used labs above.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
