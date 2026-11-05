import Link from "next/link";

type Props = {
  title: string;
  eyebrow?: string;
  lead?: string;
  children?: React.ReactNode;
  align?: "left" | "center";
};

export function PageHero({ title, eyebrow, lead, children, align = "left" }: Props) {
  return (
    <section className="relative overflow-hidden border-b border-line pt-28 sm:pt-36">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_60%_50%_at_70%_0%,rgba(197,165,114,0.12),transparent_60%)]"
      />
      <div className={`mk-container relative pb-14 sm:pb-20 ${align === "center" ? "text-center" : ""}`}>
        {eyebrow && <p className="mk-eyebrow animate-mk-fade">{eyebrow}</p>}
        <h1 className="mt-4 max-w-3xl font-display text-4xl leading-[1.08] text-ink animate-mk-rise sm:text-5xl md:text-6xl">
          {title}
        </h1>
        {lead && (
          <p
            className={`mt-5 max-w-2xl text-base leading-relaxed text-muted animate-mk-rise sm:text-lg ${
              align === "center" ? "mx-auto" : ""
            }`}
            style={{ animationDelay: "120ms" }}
          >
            {lead}
          </p>
        )}
        {children && <div className="mt-8 animate-mk-rise" style={{ animationDelay: "220ms" }}>{children}</div>}
      </div>
    </section>
  );
}

export function SectionHeading({
  eyebrow,
  title,
  lead,
  center
}: {
  eyebrow?: string;
  title: string;
  lead?: string;
  center?: boolean;
}) {
  return (
    <div className={center ? "mx-auto max-w-2xl text-center" : "max-w-2xl"}>
      {eyebrow && <p className="mk-eyebrow">{eyebrow}</p>}
      <h2 className="mt-3 font-display text-3xl text-ink sm:text-4xl">{title}</h2>
      {lead && <p className="mt-4 text-base leading-relaxed text-muted sm:text-lg">{lead}</p>}
    </div>
  );
}

export function CtaBand({
  title = "See ElVIORA in your clinic workflow",
  lead = "Request a guided demo, or begin a monthly Studio subscription when you are ready."
}: {
  title?: string;
  lead?: string;
}) {
  return (
    <section className="mk-section">
      <div className="mk-container">
        <div className="relative overflow-hidden rounded-sm border border-line bg-gradient-to-br from-forest-mist/80 via-forest/60 to-forest-deep px-8 py-14 sm:px-14">
          <div
            aria-hidden
            className="pointer-events-none absolute -right-10 -top-16 h-56 w-56 rounded-full bg-gold/10 blur-3xl"
          />
          <p className="mk-eyebrow">Next step</p>
          <h2 className="mt-3 max-w-xl font-display text-3xl text-ink sm:text-4xl">{title}</h2>
          <p className="mt-4 max-w-lg text-muted">{lead}</p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link href="/demo" className="mk-btn-primary">
              Request a demo
            </Link>
            <Link href="/register" className="mk-btn-ghost">
              Register
            </Link>
            <Link href="/pricing" className="mk-btn-ghost">
              View pricing
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
