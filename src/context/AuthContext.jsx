import React, { createContext, useContext, useEffect, useRef, useState } from "react";
import { claimBrowserFor } from "../lib/accountStorage";
import { supabase } from "../lib/supabaseClient";
import { signInWithEmail, signInWithGoogle, signOut } from "../lib/auth";

const AuthCtx = createContext(null);

export function AuthProvider({ children }) {
  const [session, setSession] = useState(null);
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  // (owner 2026-12-11, PRIVACY) the browser's saved data belongs to one account: on sign out or a different account it is
  // wiped (lib/accountStorage.js) and the page inside the router remounts (AccountScope, App.jsx), so nothing of the last
  // account stays in any component (the router itself stays mounted so "sign out, then go to /" still navigates)
  const [generation, setGeneration] = useState(0);
  const lastUid = useRef(undefined);
  const apply = (s) => {
    const uid = s?.user?.id ?? null;
    const switched = claimBrowserFor(uid);
    const was = lastUid.current;
    if (switched || (was !== undefined && was !== null && was !== uid)) setGeneration((g) => g + 1);
    lastUid.current = uid;
    setSession(s ?? null);
    setUser(s?.user ?? null);
  };

  // Initial load + live subscription
  useEffect(() => {
    let mounted = true;

    supabase.auth.getSession().then(({ data }) => {
      if (!mounted) return;
      apply(data.session);
      setLoading(false);
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, newSession) => {
      apply(newSession);
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, []);

  const value = {
    session,
    user,
    loading,
    // convenient pass-throughs
    signInWithEmail,   // (email, password)
    signInWithGoogle,  // ()
    signOut,           // ()
    isAuthed: !!user,
    generation,
  };

  return <AuthCtx.Provider value={value}>{children}</AuthCtx.Provider>;
}

/** everything inside remounts when the account changes (sign out, another account): no state of the last one stays */
export function AccountScope({ children }) {
  const { generation = 0 } = useContext(AuthCtx) ?? {};
  return <React.Fragment key={generation}>{children}</React.Fragment>;
}

export function useAuth() {
  const ctx = useContext(AuthCtx);
  if (!ctx) throw new Error("useAuth must be used inside <AuthProvider>");
  return ctx;
}
