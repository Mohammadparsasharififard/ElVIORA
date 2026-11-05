import type { Metadata } from "next";
import Link from "next/link";

import { CtaBand, PageHero } from "@/components/PageChrome";

export const metadata: Metadata = {
  title: "Resources",
  description: "Guides and resources for ElVIORA Studios — blog stub for launch."
};

const posts = [
  {
    title: "Chairside clarity: designing consultations patients understand",
    tag: "Practice",
    href: "#"
  },
  {
    title: "Why region-aware simulation beats photo warping",
    tag: "Product",
    href: "#"
  },
  {
    title: "Introducing hybrid 2D + 3D planning for aesthetics clinics",
    tag: "Announcement",
    href: "#"
  }
] as const;

export default function ResourcesPage() {
  return (
    <>
      <PageHero
        eyebrow="Blog / Resources"
        title="Ideas for refined aesthetic consultations"
        lead="A lightweight resources hub — stub articles for launch. Replace with your CMS or MDX blog when content is ready."
      />

      <section className="mk-section !pt-8">
        <div className="mk-container space-y-0">
          {posts.map((post) => (
            <article key={post.title} className="border-t border-line py-8">
              <p className="text-[0.65rem] uppercase tracking-[0.22em] text-gold">{post.tag}</p>
              <h2 className="mt-3 font-display text-2xl text-ink sm:text-3xl">
                <Link href={post.href} className="transition hover:text-gold">
                  {post.title}
                </Link>
              </h2>
              <p className="mt-2 text-sm text-muted">Coming soon — placeholder entry.</p>
            </article>
          ))}
        </div>
      </section>

      <CtaBand />
    </>
  );
}
