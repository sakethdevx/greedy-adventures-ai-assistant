"use client";

import Image from "next/image";
import type { ChatTools } from "@/lib/ai/tools";
import type { ToolCardProps } from "../tool-card-registry";
import "./cards.css";

type Part = Extract<ToolCardProps["part"], { type: "tool-showMedia" }>;

/** Renders the output of the showMedia tool: photos and inline videos from the dataset only. */
export function MediaCard({ part }: { part: Part }) {
  switch (part.state) {
    case "input-streaming":
    case "input-available":
      return (
        <div className="cc-note" role="status">
          Loading photos and video
        </div>
      );
    case "output-error":
      return <div className="cc-note">Could not load the media. Please try again.</div>;
    case "output-available": {
      const out = part.output as ChatTools["showMedia"]["output"];
      if (out.status === "none") {
        return <div className="cc-note">No media is published for {out.experienceTitle}.</div>;
      }
      const images = out.items.filter((m) => m.type === "image");
      const videos = out.items.filter((m) => m.type === "video");
      return (
        <figure className="cc-card cc-media">
          <figcaption className="cc-media-cap">{out.experienceTitle}</figcaption>
          {videos.map((v) => (
            <video
              key={v.url}
              className="cc-video"
              src={v.url}
              controls
              playsInline
              preload="metadata"
              aria-label={v.alt || `Video: ${out.experienceTitle}`}
            />
          ))}
          {images.length > 0 && (
            <div className="cc-grid">
              {images.map((m) => (
                <div key={m.url} className="cc-thumb">
                  <Image src={m.url} alt={m.alt} fill sizes="(max-width: 600px) 45vw, 180px" />
                </div>
              ))}
            </div>
          )}
          <a
            className="cc-link cc-media-link"
            href={out.sourceUrl}
            target="_blank"
            rel="noopener noreferrer"
          >
            More on greedyadventures.com
          </a>
        </figure>
      );
    }
    default:
      return null;
  }
}
