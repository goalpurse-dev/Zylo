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

/** true once the page has loaded and the browser is idle: the hero's animations start then, not during start-up */
export function useSettled(extraMs = 0) {
  const [settled, setSettled] = useState(false);
  useEffect(() => {
    let t, idle;
    const go = () => { t = setTimeout(() => { idle = (window.requestIdleCallback ?? ((f) => setTimeout(f, 200)))(() => setSettled(true)); }, extraMs); };
    if (document.readyState === "complete") go(); else window.addEventListener("load", go, { once: true });
    return () => { clearTimeout(t); window.removeEventListener("load", go); if (idle) (window.cancelIdleCallback ?? clearTimeout)(idle); };
  }, [extraMs]);
  return settled;
}

/**
 * [ref, text]: a number that counts up from 0 to `target` once `go` turns true. React renders the final text; the
 * counting writes into the element directly, so it costs no React render per frame. Reduced motion: just the number.
 */
export function useCountUp(target, go, ms = 1400, format = (n) => n.toLocaleString("en-US")) {
  const reduced = useReducedMotion();
  const ref = useRef(null);
  const done = useRef(false);
  useEffect(() => {
    const el = ref.current;
    if (!el || !go || done.current || reduced || typeof requestAnimationFrame === "undefined") return undefined;
    done.current = true;
    let raf, t0;
    const step = (t) => { t0 ??= t; const p = Math.min(1, (t - t0) / ms); el.textContent = format(Math.round(target * (1 - (1 - p) ** 3))); if (p < 1) raf = requestAnimationFrame(step); };
    raf = requestAnimationFrame(step);
    return () => { cancelAnimationFrame(raf); el.textContent = format(target); };
  }, [go, target, ms, reduced]); // eslint-disable-line react-hooks/exhaustive-deps
  return [ref, format(target)];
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
