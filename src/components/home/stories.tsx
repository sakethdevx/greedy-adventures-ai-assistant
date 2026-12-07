import Image from "next/image";
import { site } from "@/lib/data";
import type { Post } from "@/lib/types";
import "./stories.css";

const EXTERNAL = { target: "_blank", rel: "noopener noreferrer" } as const;

/**
 * "From the blog / Read before you jump": the three stories the real homepage features,
 * in its order. Each opens the post on greedyadventures.com; the blog itself is not cloned.
 */
export function Stories() {
  const featured = site.homepage.featuredPostSlugs
    .map((slug) => site.posts.find((p) => p.slug === slug))
    .filter((p): p is Post => p !== undefined);

  return (
    <section className="wrap block stories-block" aria-labelledby="blogTitle">
      <div className="block-head">
        <div>
          <p className="label">From the blog</p>
          <h2 className="h2" id="blogTitle">
            Read before you jump
          </h2>
        </div>
      </div>
      <ul className="stories">
        {featured.map((post) => (
          <li key={post.slug} className="story">
            <a className="story-link" href={post.url} {...EXTERNAL}>
              <div className="story-img">
                <Image
                  src={post.coverUrl}
                  alt={post.coverAlt}
                  width={2400}
                  height={1350}
                  sizes="(max-width: 600px) 72vw, (max-width: 960px) 40vw, 400px"
                />
              </div>
              <h3>{post.title}</h3>
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
}
