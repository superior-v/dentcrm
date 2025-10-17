// src/dev/SeedClinicButton.jsx
import { useState } from "react";
import { doc, setDoc } from "firebase/firestore";
import { db } from "../firebase";

export default function SeedClinicButton() {
  const [status, setStatus] = useState("");

  const seed = async () => {
    setStatus("Seeding…");
    try {
      await setDoc(
        doc(db, "settings", "clinic"),
        {
          clinicName: "Jaya Clinic",
          phone: "+919488530445",
          email: "michaelrohin@gmail.com",
          address: "123 MG Road, Koramangala, Bangalore, Karnataka 560034",
          registrationNumber: "KAR/DEN/2018/001234",
          gstNumber: "29ABCDE1234F1Z5",
          logoUrl: "https://your-public-logo.png",
        },
        { merge: true }
      );
      setStatus("✅ Done. You can remove this button now.");
    } catch (e) {
      setStatus("❌ " + (e?.message || String(e)));
    }
  };

  return (
    <button
      onClick={seed}
      className="inline-flex items-center rounded-md border px-3 py-2 text-sm hover:bg-gray-50"
      title="Writes settings/clinic once"
    >
      Seed Clinic Settings
      {status ? (
        <span className="ml-2 text-xs text-gray-600">{status}</span>
      ) : null}
    </button>
  );
}
