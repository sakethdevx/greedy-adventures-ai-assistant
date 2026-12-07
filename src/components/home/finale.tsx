import Image from "next/image";
import Link from "next/link";
import { BubbleIcon, HeadsetIcon } from "@/components/ui/icons";
import { Roll } from "@/components/ui/roll";
import { site, siteUrl } from "@/lib/data";
import { ContactDialog } from "./contact-dialog";
import "./finale.css";

const EXTERNAL = { target: "_blank", rel: "noopener noreferrer" } as const;

/** Closing call to action, the dark footer, the contact dialog and the floating "Contact us" button. */
export function Finale() {
  const year = new Date(site.meta.scrapedAt).getUTCFullYear();
  const activities = site.experiences.map((e) => e.title);

  return (
    <>
      <section className="finale">
        <Image
          className="finale-bg"
          src={site.brand.finaleImageUrl}
          alt=""
          width={2400}
          height={1600}
          sizes="(max-width: 600px) 100vw, 60vw"
        />
        <div className="wrap finale-cta">
          <h2>
            Nervous? <br />
            Good. <br />
            Ask away.
          </h2>
          <p>
            The questions first-timers ask most. Anything else, leave <br />
            your number and a real person calls you back.
          </p>
          <button
            type="button"
            className="btn btn-dark btn-wa"
            data-contact="true"
            aria-haspopup="dialog"
          >
            <Roll label="Ask us anything" />
            <BubbleIcon />
          </button>
        </div>

        <footer className="wrap footer">
          <div className="footer-grid">
            <div className="footer-brand">
              <p className="brand-dark">
                <Image
                  className="logo-invert"
                  src={site.brand.logoUrl}
                  alt="Greedy Adventures"
                  width={87}
                  height={40}
                />
              </p>
            </div>
            <div>
              <h4>Destinations</h4>
              {site.destinations.map((d) => (
                <a key={d.slug} href={d.source} {...EXTERNAL}>
                  {d.name}
                </a>
              ))}
            </div>
            <div>
              <h4>Company</h4>
              <Link href="#memories">Memories</Link>
              <a href="#contact" data-contact="true" aria-haspopup="dialog">
                Contact us
              </a>
            </div>
            <div>
              <h4>Help</h4>
              <a href={siteUrl("/cancellations")} {...EXTERNAL}>
                Cancellations
              </a>
              <a href={siteUrl("/bookings")} {...EXTERNAL}>
                My bookings
              </a>
              <a href={siteUrl("/account")} {...EXTERNAL}>
                My account
              </a>
            </div>
          </div>
          <div className="footer-bottom">
            <span>© {year} Greedy Adventures</span>
            <nav aria-label="Legal">
              <a href={siteUrl("/privacy")} {...EXTERNAL}>
                Privacy
              </a>
              <a href={siteUrl("/terms")} {...EXTERNAL}>
                Terms
              </a>
            </nav>
            <span>By Greedy Adventures</span>
          </div>
        </footer>
      </section>

      <ContactDialog activities={activities} />
      <button type="button" className="fab" data-contact="true" aria-haspopup="dialog">
        <HeadsetIcon />
        <span>Contact us</span>
      </button>
    </>
  );
}
