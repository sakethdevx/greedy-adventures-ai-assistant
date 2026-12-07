import { site } from "@/lib/data";
import { Rail } from "./rail";
import { ReelCard } from "./reel-card";
import "./reels.css";

/** "Memories / From the plane door": 11 vertical reels from jumpers. Section copy is the real homepage's. */
export function Reels() {
  return (
    <section className="wrap block" id="memories">
      <Rail
        label="Reels from jumpers"
        railClassName="reels"
        headClassName="block-head"
        heading={
          <div>
            <p className="label">Memories</p>
            <h2 className="h2">From the plane door</h2>
          </div>
        }
      >
        {site.reels.map((reel) => (
          <ReelCard key={reel.id} reel={reel} />
        ))}
      </Rail>
    </section>
  );
}
