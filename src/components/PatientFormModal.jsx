// src/components/PatientFormModal.jsx
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";

export default function PatientFormModal({
  onClose,
  onSave,
  initial,
  mode = "create",
}) {
  const isEdit = mode === "edit";

  const [form, setForm] = useState({
    name: "",
    age: "",
    gender: "",
    phone: "",
    email: "",
    address: "",
    emergencyName: "",
    emergencyPhone: "",
    relationship: "",
    lastVisit: "",
    balance: 0,
  });

  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, []);

  useEffect(() => {
    if (initial) {
      setForm({
        name: initial.name || "",
        age: initial.age || "",
        gender: initial.gender || "",
        phone: initial.phone || "",
        email: initial.email || "",
        address: initial.address || "",
        emergencyName: initial.emergencyName || "",
        emergencyPhone: initial.emergencyPhone || "",
        relationship: initial.relationship || "",
        lastVisit: initial.lastVisit || "",
        balance: Number(initial.balance) || 0,
      });
    }
  }, [initial]);

  const handleChange = (e) => {
    const { name, value } = e.target;
    setForm((p) => ({ ...p, [name]: value }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const initials = (form.name || "")
      .trim()
      .split(/\s+/)
      .map((w) => w[0])
      .join("")
      .toUpperCase();

    const payload = {
      name: form.name,
      age: form.age,
      gender: form.gender,
      phone: form.phone,
      email: form.email,
      address: form.address,
      emergencyName: form.emergencyName,
      emergencyPhone: form.emergencyPhone,
      relationship: form.relationship,
      initials,
    };

    if (isEdit) {
      if (form.lastVisit) payload.lastVisit = form.lastVisit;
      if (typeof form.balance === "number") payload.balance = form.balance;
    } else {
      payload.lastVisit = new Date().toISOString().slice(0, 10);
      payload.balance = 0;
    }

    await onSave?.(payload);
    onClose();
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[120] bg-black/50 flex items-center justify-center p-2 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="patient-form-title"
    >
      <div
        className="
    w-[92vw] sm:w-full sm:max-w-3xl
     max-h-[92dvh]
     bg-white rounded-xl shadow-lg overflow-hidden
     z-[121]
   "
        style={{ paddingBottom: "max(env(safe-area-inset-bottom), 0px)" }}
      >
        <div className="sticky top-0 z-10 bg-white border-b px-3 sm:px-5 py-2.5 flex items-center justify-between">
          <h2
            id="patient-form-title"
            className="text-sm sm:text-base font-semibold"
          >
            {isEdit ? "Edit Patient" : "Patient Form"}
          </h2>
          <button
            onClick={onClose}
            aria-label="Close"
            className="h-8 w-8 inline-flex items-center justify-center rounded-md text-gray-500 hover:text-black hover:bg-gray-100"
          >
            <span aria-hidden>&times;</span>
          </button>
        </div>

        <form
          onSubmit={handleSubmit}
          className="px-3 sm:px-5 py-3 overflow-y-auto"
          style={{ maxHeight: "calc(92dvh - 6.5rem)" }}
        >
          {/* Patient Info */}
          <section className="space-y-2.5 mb-4">
            <h3 className="font-semibold text-sm">Patient Information</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
              <Field label="Name" required>
                <input
                  name="name"
                  value={form.name}
                  onChange={handleChange}
                  required
                  autoComplete="name"
                  className="w-full border rounded px-3 py-2 text-base outline-none focus:ring-2 focus:ring-black/20"
                  placeholder="Jane Doe"
                />
              </Field>
              <Field label="Age" required>
                <input
                  name="age"
                  type="number"
                  inputMode="numeric"
                  min={0}
                  max={120}
                  value={form.age}
                  onChange={handleChange}
                  required
                  className="w-full border rounded px-3 py-2 text-base outline-none focus:ring-2 focus:ring-black/20"
                />
              </Field>
              <Field label="Gender" required>
                <select
                  name="gender"
                  value={form.gender}
                  onChange={handleChange}
                  required
                  className="w-full border rounded px-3 py-2 text-base outline-none focus:ring-2 focus:ring-black/20 bg-white"
                >
                  <option value="">Select gender</option>
                  <option>Male</option>
                  <option>Female</option>
                  <option>Other</option>
                  <option>Prefer not to say</option>
                </select>
              </Field>
            </div>
          </section>

          {/* Contact */}
          <section className="space-y-2.5 mb-4">
            <h3 className="font-semibold text-sm">Contact</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Field label="Phone" required hint="Include country/area code.">
                <input
                  name="phone"
                  type="tel"
                  inputMode="tel"
                  autoComplete="tel"
                  value={form.phone}
                  onChange={handleChange}
                  required
                  className="w-full border rounded px-3 py-2 text-base outline-none focus:ring-2 focus:ring-black/20"
                  placeholder="+91 98765 43210"
                />
              </Field>
              <Field label="Email">
                <input
                  name="email"
                  type="email"
                  inputMode="email"
                  autoComplete="email"
                  value={form.email}
                  onChange={handleChange}
                  className="w-full border rounded px-3 py-2 text-base outline-none focus:ring-2 focus:ring-black/20"
                  placeholder="jane@example.com"
                />
              </Field>
            </div>

            <div className="mt-2.5">
              <label className="block mb-1 font-medium text-sm">Address</label>
              <textarea
                name="address"
                autoComplete="street-address"
                rows={2}
                value={form.address}
                onChange={handleChange}
                className="w-full border rounded px-3 py-2 text-base outline-none focus:ring-2 focus:ring-black/20"
                placeholder="Street, City, State, ZIP"
              />
            </div>
          </section>

          {/* Emergency Contact */}
          <section className="space-y-2.5 mb-4">
            <h3 className="font-semibold text-sm">Emergency Contact</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Field label="Contact Name">
                <input
                  name="emergencyName"
                  autoComplete="name"
                  value={form.emergencyName}
                  onChange={handleChange}
                  className="w-full border rounded px-3 py-2 text-base outline-none focus:ring-2 focus:ring-black/20"
                  placeholder="John Doe"
                />
              </Field>
              <Field label="Contact Number">
                <input
                  name="emergencyPhone"
                  type="tel"
                  inputMode="tel"
                  autoComplete="tel"
                  value={form.emergencyPhone}
                  onChange={handleChange}
                  className="w-full border rounded px-3 py-2 text-base outline-none focus:ring-2 focus:ring-black/20"
                  placeholder="+91 91234 56789"
                />
              </Field>
            </div>
            <div className="mt-2.5">
              <Field label="Relationship with Patient">
                <input
                  name="relationship"
                  value={form.relationship}
                  onChange={handleChange}
                  className="w-full border rounded px-3 py-2 text-base outline-none focus:ring-2 focus:ring-black/20"
                  placeholder="Spouse, Parent, Friend, etc."
                />
              </Field>
            </div>
          </section>

          {/* Footer */}
          <div className="sticky bottom-0 left-0 right-0 bg-white border-t -mx-3 sm:-mx-5 px-3 sm:px-5 py-2.5">
            <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 border rounded text-sm hover:bg-gray-50 w-full sm:w-auto"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-5 py-2 rounded bg-black text-white text-sm hover:opacity-90 w-full sm:w-auto"
              >
                {isEdit ? "Save Changes" : "Save"}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>,
    document.body
  );
}

function Field({ label, required, hint, children }) {
  return (
    <div>
      <label className="block mb-1 font-medium text-sm">
        {label} {required && <span className="text-red-500">*</span>}
      </label>
      {children}
      {hint && <p className="text-xs text-gray-500 mt-1">{hint}</p>}
    </div>
  );
}
