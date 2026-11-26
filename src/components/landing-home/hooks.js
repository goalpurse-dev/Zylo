import { useEffect, useRef, useState } from "react";
import { useReducedMotion } from "../create/motion";

/** [ref, onScreen]: true while the element is on screen (a section's loops run only then) */
export function useOnScreen(threshold = 0.2) {
  const ref = useRef(null);
  const [on, setOn] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === "undefined") { setOn(true); return undefined; }
    const io = new IntersectionObserver(([e]) => setOn(e.isIntersecting), { threshold });
    io.observe(el);
    return () => io.disconnect();
  }, [threshold]);
  return [ref, on];
}

/** counts from 0 up to `target` once `go` turns true (the number itself with reduced motion) */
export function useCountUp(target, go, ms = 1400) {
  const reduced = useReducedMotion();
  const [n, setN] = useState(target);
  const done = useRef(false);
  useEffect(() => {
    if (!go || done.current || reduced || typeof requestAnimationFrame === "undefined") { setN(target); return undefined; }
    done.current = true;
    let raf, t0;
    const step = (t) => { t0 ??= t; const p = Math.min(1, (t - t0) / ms); setN(Math.round(target * (1 - (1 - p) ** 3))); if (p < 1) raf = requestAnimationFrame(step); };
    setN(0);
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [go, target, ms, reduced]);
  return n;
}

/** the index of a list that steps every `ms` while `active` (stays 0 with reduced motion) */
export function useCycle(length, ms, active = true) {
  const reduced = useReducedMotion();
  const [i, setI] = useState(0);
  useEffect(() => {
    if (!active || reduced || length < 2) return undefined;
    const id = setInterval(() => setI((x) => (x + 1) % length), ms);
    return () => clearInterval(id);
  }, [length, ms, active, reduced]);
  return i;
}
