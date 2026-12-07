import { Hero } from "@/components/home/hero";

export default function Home() {
  return (
    <>
      <a className="skip" href="#main">
        Skip to content
      </a>
      <Hero />
      <main id="main" />
    </>
  );
}
