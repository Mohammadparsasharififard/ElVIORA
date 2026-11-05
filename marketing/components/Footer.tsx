import Link from "next/link";

import { site } from "@/lib/site";

const columns = [
  {
    title: "Product",
    links: [
      { href: "/product", label: "Overview" },
      { href: "/features", label: "Features" },
      { href: "/how-it-works", label: "How it works" },
      { href: "/pricing", label: "Pricing" },
      { href: "/use-cases", label: "Clinic use cases" },
      { href: "/compare", label: "vs traditional workflow" }
    ]
  },
  {
    title: "Company",
    links: [
      { href: "/about", label: "About" },
      { href: "/security", label: "Security & privacy" },
      { href: "/resources", label: "Resources" },
      { href: "/demo", label: "Request a demo" },
      { href: "/register", label: "Register" },
      { href: "/account", label: "Customer account" }
    ]
  },
  {
    title: "Legal",
    links: [
      { href: "/legal/privacy", label: "Privacy policy" },
      { href: "/legal/terms", label: "Terms of use" },
      { href: "/legal/disclaimer", label: "Clinical disclaimer" }
    ]
  }
] as const;

export function Footer() {
  return (
    <footer className="border-t border-line bg-forest-deep/80">
      <div className="mk-container mk-section !pb-12 !pt-16">
        <div className="grid gap-12 lg:grid-cols-[1.4fr_1fr_1fr_1fr]">
          <div>
            <p className="font-display text-3xl tracking-[0.04em]">
              El<span className="text-gold">VIORA</span>
            </p>
            <p className="mt-3 max-w-sm text-sm leading-relaxed text-muted">
              Professional facial aesthetics planning — 2D consultation clarity
              and 3D treatment visualization for modern clinics.
            </p>
            <p className="mt-6 text-sm text-muted">
              <a className="transition hover:text-gold" href={`mailto:${site.email}`}>
                {site.email}
              </a>
              <span className="mx-2 text-line">·</span>
              <a className="transition hover:text-gold" href={`tel:${site.phone.replace(/\D/g, "")}`}>
                {site.phone}
              </a>
            </p>
            <p className="mt-4 text-xs text-muted">
              Marketing · {site.domains.marketing}
              <br />
              Studio app ·{" "}
              <a href={site.appUrl} className="text-gold/80 hover:text-gold" rel="noreferrer">
                {site.domains.app}
              </a>
            </p>
          </div>

          {columns.map((col) => (
            <div key={col.title}>
              <p className="mk-eyebrow">{col.title}</p>
              <ul className="mt-4 space-y-2.5">
                {col.links.map((link) => (
                  <li key={link.href}>
                    <Link href={link.href} className="text-sm text-ink/75 transition hover:text-gold">
                      {link.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>

        <div className="mk-rule mt-14" />

        <div className="mt-8 flex flex-col gap-3 text-xs text-muted sm:flex-row sm:items-center sm:justify-between">
          <p>© {new Date().getFullYear()} {site.name}. All rights reserved.</p>
          <p className="max-w-xl sm:text-right">
            For professional consultation and visualization only. Simulations are
            not guaranteed clinical outcomes.
          </p>
        </div>
      </div>
    </footer>
  );
}
