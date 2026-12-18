import { useEffect, useRef, useState } from "react";
import { supabase } from "./../lib/supabaseClient";
import { onCreditSpend, onCreditRefund } from "../lib/creditPopEvents";

// withKnown: { credits, known } instead of the number. known = the balance was really read (or nobody is signed in),
// so a page can tell "0 credits" from "not loaded yet" (2026-12-18: the Maestro plan card's Get credits button)
export function useProfileCredits({ withKnown = false } = {}) {
  const [credits, setCredits] = useState(0);
  const [known, setKnown] = useState(false);

  // Displayed value = last known server balance + pending (unconfirmed
  // optimistic spend/refund deltas). We never just overwrite the display
  // with whatever the server says — the realtime subscription fires on
  // ANY update to the profiles row, not only credit_balance changes, and
  // polling can land in the gap before a job's real charge has actually
  // committed server-side. Either one reporting the still-unchanged old
  // balance used to stomp the optimistic "-N" back to its pre-spend value
  // for a moment. Instead, only an ACTUAL change in the server balance
  // reconciles (shrinks) the pending amount, so an unrelated/stale update
  // that reports the same balance we already knew about is a no-op.
  const serverBalanceRef = useRef(0);
  const pendingRef = useRef(0);

  const applyServerBalance = (serverVal) => {
    if (typeof serverVal !== "number") return;
    const delta = serverVal - serverBalanceRef.current;
    if (delta === 0) return;

    // The 10s poll and the realtime channel can resolve out of order — a
    // poll request issued BEFORE a charge landed can still resolve AFTER a
    // realtime event that already reflected the drop, arriving late with
    // the stale pre-charge balance. While a spend is still outstanding
    // (pendingRef < 0), treat an apparent INCREASE as exactly that kind of
    // stale/out-of-order read rather than a real refund, and ignore it —
    // otherwise it cancels the pending spend and the display bounces back
    // to the pre-spend balance before dripping down job-by-job as the real
    // charges land on top of the now-reset state. Mirror guard for an
    // outstanding optimistic refund.
    if (pendingRef.current < 0 && delta > 0) return;
    if (pendingRef.current > 0 && delta < 0) return;

    if (delta < 0) {
      // A real charge landed — absorb up to |delta| of outstanding pending spend.
      pendingRef.current = Math.min(0, pendingRef.current - delta);
    } else {
      // A real grant/refund landed — absorb up to delta of outstanding pending refund.
      pendingRef.current = Math.max(0, pendingRef.current - delta);
    }
    serverBalanceRef.current = serverVal;
    setCredits(Math.max(0, serverVal + pendingRef.current));
  };

  useEffect(() => {
    const unsubSpend = onCreditSpend(({ amount }) => {
      pendingRef.current -= amount;
      setCredits(Math.max(0, serverBalanceRef.current + pendingRef.current));
    });
    const unsubRefund = onCreditRefund(({ amount }) => {
      pendingRef.current += amount;
      setCredits(Math.max(0, serverBalanceRef.current + pendingRef.current));
    });
    return () => { unsubSpend(); unsubRefund(); };
  }, []);

  useEffect(() => {
    let mounted = true;
    let channel = null;
    let pollTimer = null;
    let uid = null;

    let retryTimer = null, tries = 0, known = false;
    const fetchCredits = async () => {
      if (!uid || !mounted) return;
      const { data } = await supabase
        .from("profiles")
        .select("credit_balance")
        .eq("id", uid)
        .maybeSingle();
      if (mounted && data?.credit_balance != null) {
        known = true;
        setKnown(true);
        applyServerBalance(data.credit_balance);
      } else if (mounted && !known && tries < 6) {
        // (2026-12-09) the first read right after a page load can come back empty (the session token is not on the
        // client yet): the bar showed 0 for ~10 s. Try again soon instead of waiting for the poll.
        tries++;
        clearTimeout(retryTimer);
        retryTimer = setTimeout(fetchCredits, 400 * tries);
      }
    };

    const onVisibility = () => {
      if (document.visibilityState === "visible") fetchCredits();
    };

    (async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user?.id) { if (mounted) { setCredits(0); setKnown(true); } return; }
      uid = user.id;

      // Initial fetch
      await fetchCredits();

      // Realtime — filter in callback so it works without REPLICA IDENTITY FULL
      channel = supabase
        .channel(`credits_${uid}`)
        .on(
          "postgres_changes",
          { event: "UPDATE", schema: "public", table: "profiles" },
          (payload) => {
            if (!mounted || payload.new?.id !== uid) return;
            applyServerBalance(payload.new?.credit_balance);
          }
        )
        .subscribe();

      // Poll — catches deductions from Edge Functions that run under the service role key and may not fire Realtime
      // events. (owner 2026-12-16, API calls: GET /profiles was the site's most made request, ~119k/day, mostly this
      // poll in tabs nobody was looking at) every 20 s and only while the tab is visible; coming back reads at once.
      pollTimer = setInterval(() => { if (document.visibilityState === "visible") fetchCredits(); }, 20_000);

      document.addEventListener("visibilitychange", onVisibility);
    })();
    // the session arriving (or refreshing) after the first read: read again at once
    const { data: authSub } = supabase.auth.onAuthStateChange((event, session) => {
      if (!mounted || !session?.user?.id) return;
      if (event === "SIGNED_IN" || event === "INITIAL_SESSION" || event === "TOKEN_REFRESHED") {
        if (!uid) uid = session.user.id;
        if (uid === session.user.id) fetchCredits();
      }
    });

    return () => {
      mounted = false;
      clearTimeout(retryTimer);
      authSub?.subscription?.unsubscribe?.();
      if (channel) supabase.removeChannel(channel);
      if (pollTimer) clearInterval(pollTimer);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, []);

  return withKnown ? { credits, known } : credits;
}
