"use client";

import Image from "next/image";
import { Flag } from "@/components/ui/flag";
import type { PackageCardData } from "@/lib/card-types";
import { useChatActions } from "../chat-context";
import type { ToolCardProps } from "../tool-card-registry";
import type { ChatTools } from "@/lib/ai/tools";
import "./cards.css";

type Part = Extract<ToolCardProps["part"], { type: "tool-showPackages" }>;

function PackageCard({ pkg, single }: { pkg: PackageCardData; single: boolean }) {
  const { send, busy } = useChatActions();
  return (
    <article className={`cc-card${single ? "" : " cc-card-row"}`}>
      <div className="cc-img">
        {pkg.imageUrl && (
          <Image
            src={pkg.imageUrl}
            alt={pkg.imageAlt}
            fill
            sizes="(max-width: 600px) 80vw, 320px"
          />
        )}
        {pkg.durationText && <span className="cc-tag">{pkg.durationText}</span>}
        {pkg.badge && <span className="cc-badge">{pkg.badge}</span>}
      </div>
      <div className="cc-body">
        <h3 className="cc-title">
          {pkg.name}
          <span>{pkg.experienceTitle}</span>
        </h3>
        <p className="cc-loc">
          <Flag countryCode={pkg.countryCode} shape="4x3" size={18} className="cc-flag" />
          {pkg.country && pkg.country !== pkg.destination
            ? `${pkg.destination}, ${pkg.country}`
            : pkg.destination}
        </p>
        <ul className="cc-list">
          {pkg.highlights.map((h) => (
            <li key={h}>{h}</li>
          ))}
        </ul>
        <div className="cc-foot">
          <p className="cc-price">
            {pkg.priceText}
            {pkg.priceUnit && <small> {pkg.priceUnit}</small>}
          </p>
          <button
            type="button"
            className="btn btn-dark cc-btn"
            disabled={busy}
            onClick={() => send(`I'd like to book the ${pkg.name} package: ${pkg.experienceTitle}`)}
          >
            Select
          </button>
        </div>
        <a className="cc-link" href={pkg.sourceUrl} target="_blank" rel="noopener noreferrer">
          Full details on greedyadventures.com
        </a>
      </div>
    </article>
  );
}

/** Renders the output of the showPackages tool: package cards built on the server from the dataset. */
export function PackageCards({ part }: { part: Part }) {
  switch (part.state) {
    case "input-streaming":
    case "input-available":
      return (
        <div className="cc-note" role="status">
          Finding packages
        </div>
      );
    case "output-error":
      return <div className="cc-note">Could not load the packages. Please try again.</div>;
    case "output-available": {
      const out = part.output as ChatTools["showPackages"]["output"];
      if (out.status === "coming_soon") {
        return (
          <div className="cc-note">{out.destination} is coming soon and cannot be booked yet.</div>
        );
      }
      if (out.status === "none") {
        return <div className="cc-note">No packages match that.</div>;
      }
      const single = out.packages.length === 1;
      return (
        <div className={single ? "cc-stack" : "cc-row-wrap"}>
          <div className={single ? undefined : "cc-row"}>
            {out.packages.map((p) => (
              <PackageCard key={p.id} pkg={p} single={single} />
            ))}
          </div>
        </div>
      );
    }
    default:
      return null;
  }
}
