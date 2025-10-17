// src/components/SettingsUserProfile.jsx
import { useEffect, useMemo, useState } from "react";
import { db } from "../firebase";
import { doc, getDoc, setDoc, serverTimestamp } from "firebase/firestore";
import {
  getAuth,
  EmailAuthProvider,
  reauthenticateWithCredential,
  updateEmail as authUpdateEmail,
  updatePassword as authUpdatePassword,
  updateProfile as authUpdateProfile,
} from "firebase/auth";

import PanelLoader from "./PanelLoader";
import Spinner from "./Spinner";

export default function SettingsUserProfile() {
  const auth = getAuth();
  const user = auth.currentUser;

  const [form, setForm] = useState({
    fullName: "",
    phone: "",
    email: "",
    role: "Administrator",
    currentPassword: "",
    newPassword: "",
  });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState(null); // {type:'success'|'error', text:string}

  useEffect(() => {
    (async () => {
      try {
        if (!user) {
          setMsg({ type: "error", text: "Not signed in." });
          setLoading(false);
          return;
        }
        const ref = doc(db, "users", user.uid);
        const snap = await getDoc(ref);
        const fs = snap.exists() ? snap.data() : {};
        setForm((p) => ({
          ...p,
          fullName: fs.fullName || user.displayName || "",
          phone: fs.phone || "",
          role: fs.role || "Administrator",
          email: user.email || "",
          currentPassword: "",
          newPassword: "",
        }));
      } catch (e) {
        console.error(e);
        setMsg({ type: "error", text: "Failed to load profile." });
      } finally {
        setLoading(false);
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const hasSensitiveChange = useMemo(() => {
    if (!user) return false;
    const emailChanged = form.email.trim() !== (user.email || "");
    const pwdChanged = !!form.newPassword;
    return emailChanged || pwdChanged;
  }, [form.email, form.newPassword, user]);

  function onChange(e) {
    const { name, value } = e.target;
    setForm((p) => ({ ...p, [name]: value }));
  }

  async function handleSave() {
    if (!user) return;
    setMsg(null);
    setSaving(true);
    try {
      if (hasSensitiveChange) {
        if (!form.currentPassword) {
          throw new Error(
            "Enter your current password to update email/password."
          );
        }
        const cred = EmailAuthProvider.credential(
          user.email || "",
          form.currentPassword
        );
        await reauthenticateWithCredential(user, cred);
      }

      if (
        form.fullName.trim() &&
        form.fullName.trim() !== (user.displayName || "")
      ) {
        await authUpdateProfile(user, { displayName: form.fullName.trim() });
      }
      if (form.email.trim() !== (user.email || "")) {
        await authUpdateEmail(user, form.email.trim());
      }
      if (form.newPassword) {
        if (form.newPassword.length < 6) {
          throw new Error("New password must be at least 6 characters.");
        }
        await authUpdatePassword(user, form.newPassword);
      }

      await setDoc(
        doc(db, "users", user.uid),
        {
          fullName: form.fullName.trim(),
          phone: form.phone.trim(),
          role: form.role,
          email: form.email.trim(),
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );

      setForm((p) => ({ ...p, currentPassword: "", newPassword: "" }));
      setMsg({ type: "success", text: "Profile updated successfully." });
    } catch (e) {
      console.error(e);
      const code = e?.code || "";
      let text = e.message || "Failed to save changes.";
      if (code.includes("auth/wrong-password"))
        text = "Current password is incorrect.";
      if (code.includes("auth/requires-recent-login"))
        text = "Please sign in again, then retry.";
      if (code.includes("auth/email-already-in-use"))
        text = "That email is already in use by another account.";
      setMsg({ type: "error", text });
    } finally {
      setSaving(false);
    }
  }

  // spinner while loading
  if (loading) return <PanelLoader />;

  return (
    <div className="relative">
      {/* UPDATED: Desktop header with added padding */}
      <div className="hidden md:flex items-center justify-between px-4 py-4 sm:py-6 border-b">
        <h3 className="text-sm font-semibold">User Profile</h3>
        <button
          onClick={handleSave}
          disabled={saving}
          className="rounded-md border px-3 py-1.5 text-sm hover:bg-gray-50 disabled:opacity-60"
        >
          {saving ? (
            <span className="inline-flex items-center gap-2">
              <Spinner size={14} /> Saving…
            </span>
          ) : (
            "Save Changes"
          )}
        </button>
      </div>

      {/* UPDATED: Mobile title with added padding */}
      <div className="md:hidden px-4 pt-4 pb-3">
        <h3 className="text-sm font-semibold">User Profile</h3>
      </div>

      {/* Message banner */}
      {msg && (
        <div
          className={`mx-4 mt-2 rounded-md border px-3 py-2 text-sm ${
            msg.type === "success"
              ? "bg-green-50 text-green-700 border-green-200"
              : "bg-rose-50 text-rose-700 border-rose-200"
          }`}
        >
          {msg.text}
        </div>
      )}

      {/* Form with adjusted top padding */}
      <div className="px-4 sm:px-5 pt-2 md:pt-4 pb-4 grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <div className="text-[11px] text-gray-500 mb-1">Full Name</div>
          <input
            name="fullName"
            value={form.fullName}
            onChange={onChange}
            className="w-full rounded-md border border-gray-200 px-3 py-2 text-sm"
            placeholder="Dr. Ramalakshmi"
          />
        </div>
        <div>
          <div className="text-[11px] text-gray-500 mb-1">Phone Number</div>
          <input
            name="phone"
            value={form.phone}
            onChange={onChange}
            className="w-full rounded-md border border-gray-200 px-3 py-2 text-sm"
            placeholder="+91 9876543210"
          />
        </div>
        <div>
          <div className="text-[11px] text-gray-500 mb-1">Email Address</div>
          <input
            name="email"
            type="email"
            value={form.email}
            onChange={onChange}
            className="w-full rounded-md border border-gray-200 px-3 py-2 text-sm"
            placeholder="dr.rama@clinic.com"
          />
          <p className="mt-1 text-[11px] text-gray-500">
            Changing email/password requires your current password.
          </p>
        </div>
        <div>
          <div className="text-[11px] text-gray-500 mb-1">Role</div>
          <select
            name="role"
            value={form.role}
            onChange={onChange}
            className="w-full rounded-md border border-gray-200 px-3 py-2 text-sm bg-white"
          >
            <option>Administrator</option>
            <option>Doctor</option>
            <option>Staff</option>
          </select>
        </div>
        <div>
          <div className="text-[11px] text-gray-500 mb-1">Current Password</div>
          <input
            name="currentPassword"
            type="password"
            value={form.currentPassword}
            onChange={onChange}
            className="w-full rounded-md border border-gray-200 px-3 py-2 text-sm"
            placeholder="••••••••"
          />
        </div>
        <div>
          <div className="text-[11px] text-gray-500 mb-1">New Password</div>
          <input
            name="newPassword"
            type="password"
            value={form.newPassword}
            onChange={onChange}
            className="w-full rounded-md border border-gray-200 px-3 py-2 text-sm"
            placeholder="••••••••"
          />
        </div>
      </div>

      {/* Mobile sticky Save */}
      <div className="md:hidden sticky bottom-0 z-20 bg-white/95 backdrop-blur border-t px-4 py-3">
        <button
          onClick={handleSave}
          disabled={saving}
          className="w-full h-11 rounded-lg bg-black text-white text-sm font-medium disabled:opacity-60"
        >
          {saving ? (
            <span className="inline-flex items-center gap-2 justify-center">
              <Spinner size={16} /> Saving…
            </span>
          ) : (
            "Save Changes"
          )}
        </button>
      </div>
    </div>
  );
}
