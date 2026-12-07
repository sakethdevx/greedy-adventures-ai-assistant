"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { ChevronLeft, ChevronRight } from "@/components/ui/icons";

interface RailProps {
  /** Accessible name of the scroller, and the noun used in the arrow buttons. */
  label: string;
  /** Class of the scroll container (`places`, `courses`, `reels`). */
  railClassName: string;
  /** Wrapper around the heading and the arrows. */
  headClassName: string;
  /** Server-rendered heading block (label + h2). */
  heading: ReactNode;
  children: ReactNode;
}

/**
 * Horizontal scroll-snap rail with the site's round prev/next buttons.
 * The buttons stay hidden until the content actually overflows, like the real site.
 * Client island: only scroll measurement and the two buttons live here; the cards are
 * server-rendered children.
 */
export function Rail({ label, railClassName, headClassName, heading, children }: RailProps) {
  const scroller = useRef<HTMLElement>(null);
  const [overflows, setOverflows] = useState(false);
  const [atStart, setAtStart] = useState(true);
  const [atEnd, setAtEnd] = useState(false);

  const measure = useCallback(() => {
    const el = scroller.current;
    if (!el) return;
    setOverflows(el.scrollWidth > el.clientWidth + 1);
    setAtStart(el.scrollLeft <= 1);
    setAtEnd(el.scrollLeft + el.clientWidth >= el.scrollWidth - 1);
  }, []);

  useEffect(() => {
    const el = scroller.current;
    if (!el) return;
    measure();
    el.addEventListener("scroll", measure, { passive: true });
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    Array.from(el.children).forEach((child) => ro.observe(child));
    return () => {
      el.removeEventListener("scroll", measure);
      ro.disconnect();
    };
  }, [measure]);

  const page = (dir: 1 | -1) => {
    const el = scroller.current;
    if (!el) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    el.scrollBy({ left: dir * el.clientWidth * 0.9, behavior: reduce ? "auto" : "smooth" });
  };

  return (
    <>
      <div className={headClassName}>
        {heading}
        <div className="reel-nav" hidden={!overflows}>
          <button
            type="button"
            className="round-btn"
            aria-label={`Previous: ${label}`}
            disabled={atStart}
            onClick={() => page(-1)}
          >
            <ChevronLeft />
          </button>
          <button
            type="button"
            className="round-btn"
            aria-label={`More: ${label}`}
            disabled={atEnd}
            onClick={() => page(1)}
          >
            <ChevronRight />
          </button>
        </div>
      </div>
      <section className={railClassName} aria-label={label} tabIndex={0} ref={scroller}>
        {children}
      </section>
    </>
  );
}
