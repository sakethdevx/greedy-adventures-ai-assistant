"use client";

import Image from "next/image";
import { useEffect, useRef } from "react";

/**
 * Hero photo with the site's gentle parallax: the image is 124% tall and drifts down as the
 * page scrolls. Disabled for reduced-motion users. Client island only because of the scroll hook.
 */
export function HeroBg({ src, alt }: { src: string; alt: string }) {
  const ref = useRef<HTMLImageElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let frame = 0;
    const update = () => {
      frame = 0;
      const y = Math.min(window.scrollY, window.innerHeight);
      el.style.transform = `translate3d(0, ${(y * 0.22).toFixed(1)}px, 0)`;
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    update(); // correct position when the page loads already scrolled (reload, back navigation)
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      if (frame) cancelAnimationFrame(frame);
    };
  }, []);

  return (
    <Image
      ref={ref}
      className="hero-bg"
      src={src}
      alt={alt}
      width={2800}
      height={1867}
      sizes="100vw"
      preload
    />
  );
}
