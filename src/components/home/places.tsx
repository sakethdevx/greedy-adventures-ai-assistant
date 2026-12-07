import Image from "next/image";
import { Flag } from "@/components/ui/flag";
import { site } from "@/lib/data";
import { Rail } from "./rail";
import "./places.css";

const EXTERNAL = { target: "_blank", rel: "noopener noreferrer" } as const;

/** "Where to next?": one tile per destination. Tile "From" prices are shown as published on the tile. */
export function Places() {
  return (
    <section className="wrap places-block" id="destinations">
      <Rail
        label="Destinations"
        railClassName="places"
        headClassName="places-head"
        heading={<h2>Where to next?</h2>}
      >
        {site.destinations.map((d) => (
          <a key={d.slug} href={d.source} className="place" {...EXTERNAL}>
            <Image
              className="place-img"
              src={d.tileImageUrl}
              alt={d.tileImageAlt}
              width={400}
              height={640}
              sizes="(max-width: 600px) 44vw, (max-width: 960px) 25vw, 200px"
            />
            <div className="place-body">
              <Flag className="place-flag" countryCode={d.countryCode} size={20} />
              <h3 className="place-name">{d.name}</h3>
              {/* Coming-soon destinations publish no spec rows; the real tile renders an empty list. */}
              <dl className="place-spec">
                {d.tileAltitudeText && (
                  <div>
                    <dt>Altitude</dt>
                    <dd>{d.tileAltitudeText}</dd>
                  </div>
                )}
                {d.tileFromPriceText && (
                  <div>
                    <dt>From</dt>
                    <dd>{d.tileFromPriceText}</dd>
                  </div>
                )}
              </dl>
            </div>
          </a>
        ))}
      </Rail>
    </section>
  );
}
