// src/lib/usePatientsPagination.js
import { useEffect, useMemo, useState } from "react";
import {
  collection,
  getDocs,
  getCountFromServer,
  limit,
  orderBy,
  query,
  startAfter,
} from "firebase/firestore";

/**
 * Cursor-based pagination for "patients" collection.
 * Default order: by "name" ascending. Change to "createdAt" if you prefer.
 * Requires the field you order by to exist on all docs.
 */
export default function usePatientsPagination(db, pageSize = 10, orderField = "name") {
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);

  const [page, setPage] = useState(1);
  // starts[n] holds the *cursor doc* for page n+1 (so starts[0] is for page 1 -> null)
  const [starts, setStarts] = useState([null]);

  const [hasNext, setHasNext] = useState(false);
  const [total, setTotal] = useState(0);

  const baseQ = useMemo(
    () => query(collection(db, "patients"), orderBy(orderField, "asc")),
    [db, orderField]
  );

  // initial total + page 1
  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        setLoading(true);
        const c = await getCountFromServer(baseQ);
        if (!alive) return;
        setTotal(c.data().count || 0);
        await load(1, true);
      } finally {
        if (alive) setLoading(false);
      }
    })();
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [baseQ]);

  async function load(targetPage, reset = false) {
    setLoading(true);
    try {
      let q = baseQ;

      // If we reset (e.g. first load) ensure starts array is fresh.
      let s = starts;
      if (reset) s = [null];

      const cursor = s[targetPage - 1]; // for page 1, this will be null
      if (cursor) q = query(q, startAfter(cursor));

      // Fetch one extra to detect "hasNext"
      q = query(q, limit(pageSize + 1));
      const snap = await getDocs(q);
      const docs = snap.docs;

      setHasNext(docs.length > pageSize);

      const pageDocs = docs.slice(0, pageSize);
      setRows(pageDocs.map((d) => ({ id: d.id, ...d.data() })));

      // store the "last doc" of this page to be cursor for the next page
      const last = pageDocs[pageDocs.length - 1] || null;
      const copy = [...s];
      copy[targetPage] = last; // next page's cursor
      setStarts(copy);

      setPage(targetPage);
    } finally {
      setLoading(false);
    }
  }

  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const hasPrev = page > 1;

  const next = () => {
    if (hasNext) return load(page + 1);
  };
  const prev = () => {
    if (hasPrev) return load(page - 1);
  };

  const refresh = async () => {
    // Optional: re-count total, then reload current page
    setLoading(true);
    try {
      const c = await getCountFromServer(baseQ);
      setTotal(c.data().count || 0);
      await load(page);
    } finally {
      setLoading(false);
    }
  };

  return {
    rows,
    loading,
    page,
    pageSize,
    total,
    totalPages,
    hasNext,
    hasPrev,
    next,
    prev,
    refresh,
    goTo: (p) => load(p),
  };
}
