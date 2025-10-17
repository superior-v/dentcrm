// src/hooks/useUnreadMailCounts.js
import { useEffect, useState } from "react";
import { db } from "../firebase";
import { collection, onSnapshot } from "firebase/firestore";

/**
 * For each patientId, watches patients/{id}/lab_mails and counts threads that
 * have an inbound message not yet seen.
 * A thread is "unread" if: lastInboundAt exists AND (no lastSeenAt OR lastSeenAt < lastInboundAt).
 */
export default function useUnreadMailCounts(patientIds = []) {
  const [map, setMap] = useState({});

  useEffect(() => {
    if (!Array.isArray(patientIds) || patientIds.length === 0) {
      setMap({});
      return;
    }

    // stable key for effect
    const key = [...patientIds].sort().join("|");

    const unsubs = [];

    patientIds.forEach((pid) => {
      if (!pid) return;
      const ref = collection(db, "patients", pid, "lab_mails");
      const unsub = onSnapshot(
        ref,
        (qs) => {
          let unread = 0;
          qs.forEach((d) => {
            const x = d.data() || {};
            const li =
              x?.lastInboundAt?.toDate?.() ??
              (x?.lastInboundAt ? new Date(x.lastInboundAt) : null);
            if (!li) return;
            const ls =
              x?.lastSeenAt?.toDate?.() ??
              (x?.lastSeenAt ? new Date(x.lastSeenAt) : null);
            if (!ls || ls < li) unread += 1;
          });
          setMap((prev) => ({ ...prev, [pid]: unread }));
        },
        (e) => console.error("unreadCounts listener failed:", e)
      );
      unsubs.push(unsub);
    });

    return () => {
      unsubs.forEach((u) => u && u());
    };
  }, [patientIds?.length, patientIds && [...patientIds].sort().join("|")]);

  return map;
}
