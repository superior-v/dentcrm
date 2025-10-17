import { useEffect, useState } from "react";
import { db } from "../firebase";
import { doc, getDoc, setDoc, serverTimestamp } from "firebase/firestore";

export default function SettingsClinic() {
  const [form, setForm] = useState({
    clinicName: "",
    phone: "",
    email: "",
    address: "",
    registrationNumber: "",
    gstNumber: "",
    // we will save the actual image as a base64 data-URL here
    logoData: "", // <-- base64 (data:image/png;base64,....)
  });

  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState("");
  const [ok, setOk] = useState("");

  useEffect(() => {
    (async () => {
      try {
        const snap = await getDoc(doc(db, "settings", "clinic"));
        if (snap.exists()) {
          const data = snap.data() || {};
          setForm((f) => ({
            ...f,
            clinicName: data.clinicName || "",
            phone: data.phone || "",
            email: data.email || "",
            address: data.address || "",
            registrationNumber: data.registrationNumber || "",
            gstNumber: data.gstNumber || "",
            logoData: data.logoData || data.logoUrl || "", // support old field
          }));
        }
      } catch (e) {
        setErr(e?.message || String(e));
      }
    })();
  }, []);

  const onChange = (k) => (e) =>
    setForm((f) => ({ ...f, [k]: e.target.value }));

  // Read selected image as base64 data URL
  const onLogoPick = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    // Limit ~1.5MB to keep Firestore doc sensible
    if (file.size > 1.5 * 1024 * 1024) {
      setErr("Logo too large. Please pick an image ≤ 1.5 MB.");
      return;
    }
    setErr("");
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = reader.result; // e.g. "data:image/png;base64,...."
      setForm((f) => ({ ...f, logoData: dataUrl }));
    };
    reader.onerror = () => setErr("Failed to read image.");
    reader.readAsDataURL(file);
  };

  const removeLogo = () => setForm((f) => ({ ...f, logoData: "" }));

  const save = async () => {
    setSaving(true);
    setErr("");
    setOk("");
    try {
      const payload = {
        clinicName: form.clinicName?.trim() || "",
        phone: form.phone?.trim() || "",
        email: form.email?.trim() || "",
        address: form.address?.trim() || "",
        registrationNumber: form.registrationNumber?.trim() || "",
        gstNumber: form.gstNumber?.trim() || "",
        // Store the base64 so the PDF generator can embed it directly
        logoData: form.logoData || "",
        updatedAt: serverTimestamp(),
      };
      await setDoc(doc(db, "settings", "clinic"), payload, { merge: true });
      setOk("Saved!");
    } catch (e) {
      setErr(e?.message || String(e));
    } finally {
      setSaving(false);
      setTimeout(() => setOk(""), 2000);
    }
  };

  return (
    <div className="p-4 sm:p-6 space-y-4">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold">Clinic Settings</h3>
        <button
          onClick={save}
          className="rounded-md border px-4 py-2 text-sm hover:bg-gray-50 disabled:opacity-60"
          disabled={saving}
        >
          {saving ? "Saving…" : "Save Changes"}
        </button>
      </div>

      {err ? <div className="text-sm text-rose-600">{err}</div> : null}
      {ok ? <div className="text-sm text-green-600">{ok}</div> : null}

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <L label="Clinic Name">
          <input
            className="w-full h-10 rounded-md border px-3 text-sm"
            value={form.clinicName}
            onChange={onChange("clinicName")}
          />
        </L>

        <L label="Email Address">
          <input
            className="w-full h-10 rounded-md border px-3 text-sm"
            value={form.email}
            onChange={onChange("email")}
          />
        </L>

        <L label="Phone Number">
          <input
            className="w-full h-10 rounded-md border px-3 text-sm"
            value={form.phone}
            onChange={onChange("phone")}
          />
        </L>

        <L label="GST Number">
          <input
            className="w-full h-10 rounded-md border px-3 text-sm"
            value={form.gstNumber}
            onChange={onChange("gstNumber")}
          />
        </L>

        <L label="Registration Number">
          <input
            className="w-full h-10 rounded-md border px-3 text-sm"
            value={form.registrationNumber}
            onChange={onChange("registrationNumber")}
          />
        </L>

        <L label="Address" full>
          <textarea
            className="w-full min-h-[80px] rounded-md border px-3 py-2 text-sm"
            value={form.address}
            onChange={onChange("address")}
          />
        </L>
      </div>

      {/* Logo uploader */}
      <div className="space-y-2">
        <div className="text-sm font-medium">Clinic Logo</div>
        <div className="flex items-center gap-3">
          <div className="h-16 w-16 rounded bg-gray-100 border grid place-items-center overflow-hidden">
            {form.logoData ? (
              <img
                src={form.logoData}
                alt="clinic logo"
                className="h-full w-full object-cover"
              />
            ) : (
              <span className="text-xs text-gray-500">No logo</span>
            )}
          </div>
          <div className="flex gap-2">
            <label className="inline-flex items-center gap-2 rounded-md border px-3 py-2 text-sm hover:bg-gray-50 cursor-pointer">
              <input
                type="file"
                accept="image/png,image/jpeg,image/jpg"
                className="hidden"
                onChange={onLogoPick}
              />
              Upload Logo
            </label>
            {form.logoData ? (
              <button
                type="button"
                onClick={removeLogo}
                className="inline-flex items-center gap-2 rounded-md border px-3 py-2 text-sm hover:bg-gray-50"
              >
                Remove
              </button>
            ) : null}
          </div>
        </div>
        <div className="text-xs text-gray-500">
          Recommended: square image, ≤ 1.5 MB. PNG or JPG.
        </div>
      </div>
    </div>
  );
}

function L({ label, children, full = false }) {
  return (
    <label className={`space-y-1 ${full ? "sm:col-span-2" : ""}`}>
      <div className="text-[12px] text-gray-600">{label}</div>
      {children}
    </label>
  );
}
