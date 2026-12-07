"use client";

import { useRef, useState } from "react";
import { Flag } from "@/components/ui/flag";
import type { Reel } from "@/lib/types";

/** Only one reel plays at a time. */
let playing: HTMLVideoElement | null = null;

/**
 * A vertical reel. Nothing is downloaded until the first tap: the video has preload="none"
 * and only its poster loads. Muted and looping, like the real site; the whole card is the
 * play/pause control (click, Enter or Space).
 */
export function ReelCard({ reel }: { reel: Reel }) {
  const video = useRef<HTMLVideoElement>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const name = `${reel.label} in ${reel.country}`;

  const toggle = async () => {
    const el = video.current;
    if (!el) return;
    if (el.paused) {
      if (!el.getAttribute("src")) el.src = reel.videoUrl;
      if (playing && playing !== el) playing.pause();
      playing = el;
      try {
        await el.play();
      } catch {
        // Autoplay can be refused; the card simply stays paused.
      }
    } else {
      el.pause();
    }
  };

  return (
    <figure
      className={`reel-card${isPlaying ? "" : " paused"}`}
      role="button"
      tabIndex={0}
      aria-label={`${isPlaying ? "Pause" : "Play"} reel: ${name}`}
      onClick={toggle}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          void toggle();
        }
      }}
    >
      <video
        ref={video}
        muted
        loop
        playsInline
        preload="none"
        poster={reel.posterUrl}
        aria-label={reel.caption ? `${name}: ${reel.caption}` : name}
        onPlay={() => setIsPlaying(true)}
        onPause={() => setIsPlaying(false)}
      />
      <span className="reel-loc">
        <Flag countryCode={reel.countryCode} size={16} />
        {reel.country}
      </span>
      <figcaption>
        <strong>{reel.label}</strong>
        {reel.caption && <span>{reel.caption}</span>}
      </figcaption>
    </figure>
  );
}
