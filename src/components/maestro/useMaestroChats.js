import { useEffect, useState } from "react";
import { useAuth } from "../../context/AuthContext";
import { MAESTRO_MOCK, listChats } from "../../lib/maestro";
import { onAccountSwitch } from "../../lib/accountStorage";

// the user's recent Maestro chats, shared by the side menu and the Maestro page (one load, refreshed on demand)
let cache = null;
let cacheFor = null; // (owner 2026-12-11, PRIVACY) whose chats these are: another account never sees them
const listeners = new Set();
onAccountSwitch(() => { cache = null; cacheFor = null; listeners.forEach((l) => l([])); });
async function load(uid = cacheFor) {
  try { const chats = (await listChats()).chats ?? []; cache = chats; cacheFor = uid; } catch { cache = cache ?? []; }
  listeners.forEach((l) => l(cache));
}
/** call after a chat is created or deleted */
export function refreshMaestroChats() { load(); }

export function useMaestroChats(limit = 5) {
  const { user } = useAuth() ?? {};
  const [chats, setChats] = useState(cache && cacheFor === (user?.id ?? null) ? cache : []);
  useEffect(() => {
    if (!user && !MAESTRO_MOCK) { setChats([]); return undefined; }
    listeners.add(setChats);
    if (!cache || cacheFor !== (user?.id ?? null)) { cache = null; load(user?.id ?? null); }
    return () => listeners.delete(setChats);
  }, [user]);
  return chats.slice(0, limit);
}
