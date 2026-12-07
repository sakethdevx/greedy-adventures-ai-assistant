import type { ReactNode } from "react";
import { site } from "@/lib/data";
import type { WhyCard } from "@/lib/types";
import "./why.css";

/**
 * The site's four reassurance cards. The artwork is the site's own 40x40 SVG set. The dataset
 * carries the copy and the tone (one tone per card), and the drawing is keyed by tone so a
 * reordered homepage cannot pair a title with the wrong picture.
 */
const ART: Record<WhyCard["tone"], ReactNode> = {
  // Vetted dropzones: shield with a check
  sky: (
    <svg viewBox="0 0 40 40" aria-hidden="true">
      <path
        d="M20 4 7 9v9c0 8.3 5.5 15.6 13 18 7.5-2.4 13-9.7 13-18V9L20 4Z"
        fill="currentColor"
      />
      <path
        d="m14 20 4.5 4.5L27 16"
        stroke="#fff"
        strokeWidth="3"
        fill="none"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  ),
  // Pick your date: calendar with a check
  sun: (
    <svg viewBox="0 0 40 40" aria-hidden="true">
      <rect
        x="5"
        y="8"
        width="30"
        height="27"
        rx="6"
        fill="#fff"
        stroke="currentColor"
        strokeWidth="2.5"
      />
      <path d="M5 14a6 6 0 0 1 6-6h18a6 6 0 0 1 6 6v2H5Z" fill="currentColor" />
      <path
        d="M13 4v7M27 4v7"
        stroke="currentColor"
        strokeWidth="3"
        strokeLinecap="round"
      />
      <circle cx="20" cy="25.5" r="5.5" fill="currentColor" />
      <path
        d="m17.6 25.6 1.7 1.7 3.2-3.4"
        stroke="#fff"
        strokeWidth="2"
        fill="none"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  ),
  // The price you see: price tag
  mint: (
    <svg viewBox="0 0 40 40" aria-hidden="true">
      <path
        d="M5 8.5V18a3 3 0 0 0 .9 2.1l14.5 14.5a3 3 0 0 0 4.2 0l9.5-9.5a3 3 0 0 0 0-4.2L19.6 6.4A3 3 0 0 0 17.5 5.5H8A3 3 0 0 0 5 8.5Z"
        fill="currentColor"
      />
      <circle cx="12.5" cy="13" r="3" fill="#fff" />
    </svg>
  ),
  // Free weather reschedule: sun behind a cloud
  lilac: (
    <svg viewBox="0 0 40 40" aria-hidden="true">
      <circle cx="15" cy="14" r="7" fill="#FFC53D" />
      <path
        d="M12 33a8 8 0 1 1 2-15.7A10 10 0 0 1 33 21a6 6 0 0 1-1 12H12Z"
        fill="currentColor"
      />
    </svg>
  ),
};

export function Why() {
  return (
    <section className="wrap why-block" aria-labelledby="whyTitle">
      <h2 className="h2" id="whyTitle">
        Why Greedy Adventures
      </h2>
      <ul className="why-grid">
        {site.whyCards.map((card: WhyCard) => (
          <li key={card.title} className={`why-card c-${card.tone}`}>
            <div className="why-art" aria-hidden="true">
              {ART[card.tone]}
            </div>
            <h3>{card.title}</h3>
            <p>{card.subtitle}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}
