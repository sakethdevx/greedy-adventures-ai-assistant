import { Experiences, Learn } from "@/components/home/courses";
import { Finale } from "@/components/home/finale";
import { Hero } from "@/components/home/hero";
import { Places } from "@/components/home/places";
import { Reels } from "@/components/home/reels";
import { Stories } from "@/components/home/stories";
import { Why } from "@/components/home/why";

export default function Home() {
  return (
    <>
      <a className="skip" href="#main">
        Skip to content
      </a>
      <Hero />
      <main id="main">
        <Places />
        <Why />
        <Experiences />
        <Learn />
        <Reels />
        <Stories />
      </main>
      <Finale />
    </>
  );
}
