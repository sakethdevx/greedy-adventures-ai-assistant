import type { CSSProperties } from "react";
import Image from "next/image";
import { Flag } from "@/components/ui/flag";
import { destinationBySlug, experiencesByCategory, startingPackage } from "@/lib/data";
import { iconUrl } from "@/lib/urls";
import type { Experience } from "@/lib/types";
import { Rail } from "./rail";
import "./courses.css";

const EXTERNAL = { target: "_blank", rel: "noopener noreferrer" } as const;

/**
 * One experience card. The "From" price is the cheapest published package (never converted),
 * the two meta lines are the first two facts the experience page lists, and the card opens the
 * real experience page on greedyadventures.com.
 */
function CourseCard({ experience }: { experience: Experience }) {
  const destination = destinationBySlug(experience.destinationSlug);
  const from = startingPackage(experience);

  return (
    <a href={experience.source} className="course" {...EXTERNAL}>
      <div className="course-img">
        <Image
          src={experience.cardImageUrl}
          alt={experience.cardImageAlt}
          width={520}
          height={650}
          sizes="(max-width: 760px) 62vw, (max-width: 960px) 33vw, 240px"
        />
        {experience.durationText && <span className="course-tag">{experience.durationText}</span>}
      </div>
      <div className="course-body">
        <h3 title={experience.title}>{experience.title}</h3>
        <div className="course-meta">
          {experience.facts.slice(0, 2).map((fact, i) => {
            const icon = experience.factIcons[i];
            return (
              <span key={fact} title={fact}>
                {icon && (
                  <i
                    className="ph"
                    style={{ "--ph": `url(${iconUrl(icon)})` } as CSSProperties}
                    aria-hidden="true"
                  />
                )}
                <span className="fit">{fact}</span>
              </span>
            );
          })}
        </div>
        <div className="course-foot">
          <p className="course-price">
            From <strong>{from.priceText}</strong>
          </p>
          {destination && (
            <span className="course-loc" title={destination.name}>
              <Flag className="flag" countryCode={destination.countryCode} shape="4x3" size={18} />
              <span className="fit">{destination.name}</span>
            </span>
          )}
        </div>
      </div>
    </a>
  );
}

function CourseBlock({
  id,
  label,
  title,
  railLabel,
  category,
}: {
  id: string;
  label: string;
  title: string;
  railLabel: string;
  category: Experience["category"];
}) {
  return (
    <section className="wrap block" id={id}>
      <Rail
        label={railLabel}
        railClassName="courses"
        headClassName="block-head"
        heading={
          <div>
            <p className="label">{label}</p>
            <h2 className="h2">{title}</h2>
          </div>
        }
      >
        {experiencesByCategory(category).map((e) => (
          <CourseCard key={e.slug} experience={e} />
        ))}
      </Rail>
    </section>
  );
}

/** Tandem jumps. Section copy is the real homepage's. */
export function Experiences() {
  return (
    <CourseBlock
      id="experiences"
      label="Experiences"
      title="Pick your first jump"
      railLabel="Skydiving experiences"
      category="tandem"
    />
  );
}

/** Solo-skydiving courses (AFF, A License). */
export function Learn() {
  return (
    <CourseBlock
      id="learn"
      label="Learn"
      title="Ready to jump on your own?"
      railLabel="Skydiving courses"
      category="course"
    />
  );
}
