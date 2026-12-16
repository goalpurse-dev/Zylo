// Is the signed-in account one of the owner accounts? The server decides: blocky-worlds-api's `access` answer
// carries `owner` (its owner list; src/lib/freeVideo.js reads the same flag). Fails closed: signed out, loading,
// an error or anything but `owner: true` = not the owner. One call per account per browser session.
import { useEffect, useState } from "react";
import { useAuth } from "../context/AuthContext";

const KEY = "zyvo_owner_access";
const asking = new Map(); // userId -> Promise<boolean>

function remembered(userId) {
  try {
    const r = JSON.parse(sessionStorage.getItem(KEY) || "null");
    return r && r.userId === userId && typeof r.owner === "boolean" ? r.owner : null;
  } catch {
    return null;
  }
}

export function askOwner(userId) {
  if (!userId) return Promise.resolve(false);
  const known = remembered(userId);
  if (known != null) return Promise.resolve(known);
  if (!asking.has(userId)) {
    asking.set(userId, (async () => {
      try {
        const { supabase } = await import("./supabaseClient");
        const { data, error } = await supabase.functions.invoke("blocky-worlds-api", { body: { action: "access" } });
        const owner = !error && data?.owner === true;
        try { sessionStorage.setItem(KEY, JSON.stringify({ userId, owner })); } catch { /* no storage: asks again */ }
        return owner;
      } catch {
        return false;
      } finally {
        setTimeout(() => asking.delete(userId), 0);
      }
    })());
  }
  return asking.get(userId);
}

/** { owner, ready } for the signed-in account */
export function useOwnerAccess() {
  const { user, loading } = useAuth() ?? {};
  const userId = user?.id ?? null;
  const [state, setState] = useState(() => {
    const known = userId ? remembered(userId) : null;
    return { owner: known === true, ready: userId ? known != null : !loading };
  });
  useEffect(() => {
    if (!userId) { setState({ owner: false, ready: !loading }); return undefined; }
    let live = true;
    askOwner(userId).then((owner) => { if (live) setState({ owner, ready: true }); });
    return () => { live = false; };
  }, [userId, loading]);
  return state;
}
