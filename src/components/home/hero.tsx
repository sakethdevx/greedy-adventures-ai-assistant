import Image from "next/image";
import Link from "next/link";
import { ChevronDown, UserIcon } from "@/components/ui/icons";
import { Roll } from "@/components/ui/roll";
import { site, siteUrl } from "@/lib/data";
import { HeroBg } from "./hero-bg";
import { NavMenu } from "./nav-menu";
import "./hero.css";

const EXTERNAL = { target: "_blank", rel: "noopener noreferrer" } as const;

export function Hero() {
  const { brand } = site;
  const blog = siteUrl("/blog");

  return (
    <section className="hero">
      <HeroBg src={brand.heroImageUrl} alt={brand.heroImageAlt} />
      <div className="hero-shade" />

      <header className="nav" data-over="photo">
        <Link className="brand" href="/">
          <Image
            className="logo-invert"
            src={brand.logoUrl}
            alt="Greedy Adventures"
            width={87}
            height={40}
            preload
          />
        </Link>
        <nav className="nav-links" aria-label="Primary">
          <a href="#destinations">Destinations</a>
          <a href="#learn">Learn</a>
          <a href={blog} {...EXTERNAL}>
            Blog
          </a>
        </nav>
        <div className="nav-end">
          <NavMenu
            links={[
              { label: "Destinations", href: "#destinations" },
              { label: "Learn", href: "#learn" },
              { label: "Blog", href: blog, external: true },
            ]}
          />
          <a className="btn btn-white btn-nav" href={siteUrl("/sign-in")} {...EXTERNAL}>
            <UserIcon />
            Sign in
          </a>
        </div>
      </header>

      <div className="hero-content">
        <h1>Find your kind of adventure</h1>
        <p className="hero-sub">Skydive around the world</p>
        <div className="hero-btns">
          <a href="#destinations" className="btn btn-white">
            <Roll label="Destinations" />
          </a>
          <a href="#learn" className="btn btn-dark">
            <Roll label="Learn" />
          </a>
        </div>
      </div>

      <a className="hero-scroll" href="#destinations" aria-label="Scroll to destinations">
        <ChevronDown />
      </a>
    </section>
  );
}
