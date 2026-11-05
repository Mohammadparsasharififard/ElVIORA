/** Studio product frames — visual stand-ins for 2D / 3D workspace screenshots. */

function Chrome({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <figure className="overflow-hidden rounded-sm border border-line/90 bg-[#0a1814] shadow-[0_24px_60px_rgba(0,0,0,0.35)]">
      <div className="flex items-center gap-2 border-b border-line/70 bg-[#07120f] px-3 py-2.5">
        <span className="h-2 w-2 rounded-full bg-gold/50" />
        <span className="h-2 w-2 rounded-full bg-gold/30" />
        <span className="h-2 w-2 rounded-full bg-gold/20" />
        <figcaption className="ml-2 truncate text-[0.65rem] uppercase tracking-[0.2em] text-muted">
          {title}
        </figcaption>
        <span className="ml-auto text-[0.6rem] tracking-wide text-gold/60">app.elviora.cosmetic</span>
      </div>
      <div className="relative aspect-[16/10]">{children}</div>
    </figure>
  );
}

function FaceSilhouette({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 280 340" className={className} fill="none" aria-hidden>
      <defs>
        <linearGradient id="skin" x1="40" y1="20" x2="240" y2="320" gradientUnits="userSpaceOnUse">
          <stop stopColor="#d4b896" />
          <stop offset="1" stopColor="#a88462" />
        </linearGradient>
      </defs>
      <ellipse cx="140" cy="170" rx="88" ry="118" fill="url(#skin)" opacity="0.92" />
      <ellipse cx="112" cy="155" rx="10" ry="6" fill="#3a2a22" opacity="0.55" />
      <ellipse cx="168" cy="155" rx="10" ry="6" fill="#3a2a22" opacity="0.55" />
      <path d="M140 168c6 10 8 22 0 28" stroke="#7a5642" strokeWidth="2" />
      <path d="M118 220c14 12 30 12 44 0" stroke="#8a4a52" strokeWidth="2.5" strokeLinecap="round" />
      <path d="M95 120c18-18 72-18 90 0" stroke="#5a4030" strokeWidth="3" opacity="0.45" />
    </svg>
  );
}

export function Studio2DFrame() {
  return (
    <Chrome title="2D Consultation · Harmony guide">
      <div className="absolute inset-0 bg-gradient-to-br from-[#12261f] via-[#0d1f1a] to-[#081512]" />
      <div className="absolute left-3 top-3 bottom-3 w-[22%] rounded-sm border border-line/50 bg-forest-deep/80 p-2">
        <p className="text-[0.55rem] uppercase tracking-[0.16em] text-gold/70">Regions</p>
        {["Lips", "Chin", "Jawline", "Cheeks", "Nose"].map((r, i) => (
          <div
            key={r}
            className={`mt-1.5 rounded-sm px-1.5 py-1 text-[0.6rem] ${
              i === 0 ? "bg-gold/20 text-gold" : "text-muted"
            }`}
          >
            {r}
          </div>
        ))}
      </div>
      <div className="absolute inset-y-3 left-[26%] right-[18%] overflow-hidden rounded-sm border border-line/40 bg-[#1a2e28]">
        <FaceSilhouette className="absolute left-1/2 top-1/2 h-[88%] w-auto -translate-x-1/2 -translate-y-1/2" />
        {/* Landmark labels */}
        {[
          { x: "42%", y: "28%", l: "Tr" },
          { x: "38%", y: "42%", l: "Ex" },
          { x: "58%", y: "42%", l: "Ex" },
          { x: "48%", y: "52%", l: "Prn" },
          { x: "36%", y: "68%", l: "Go" },
          { x: "62%", y: "68%", l: "Go" },
          { x: "48%", y: "78%", l: "Me" }
        ].map((p) => (
          <span
            key={`${p.l}-${p.x}`}
            className="absolute text-[0.55rem] text-gold"
            style={{ left: p.x, top: p.y }}
          >
            <span className="inline-block h-1.5 w-1.5 rounded-full bg-gold" /> {p.l}
          </span>
        ))}
        <svg className="absolute inset-0 h-full w-full" aria-hidden>
          <line x1="42%" y1="28%" x2="48%" y2="78%" stroke="#c5a572" strokeOpacity="0.35" strokeWidth="1" />
          <line x1="36%" y1="68%" x2="62%" y2="68%" stroke="#c5a572" strokeOpacity="0.4" strokeWidth="1" />
        </svg>
      </div>
      <div className="absolute right-3 top-3 bottom-3 w-[14%] rounded-sm border border-line/50 bg-forest-deep/80 p-2">
        <p className="text-[0.55rem] uppercase tracking-[0.14em] text-gold/70">Metrics</p>
        {[
          ["FW", "128"],
          ["FH", "186"],
          ["IPD", "62"],
          ["Go–Go", "118"]
        ].map(([k, v]) => (
          <div key={k} className="mt-2">
            <p className="text-[0.5rem] text-muted">{k}</p>
            <p className="font-display text-sm text-ink">{v}</p>
          </div>
        ))}
      </div>
    </Chrome>
  );
}

export function Studio3DFrame() {
  return (
    <Chrome title="3D Planning · Textured mesh">
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_60%_40%,#1a3830,transparent_55%),linear-gradient(160deg,#0a1612,#12261f)]" />
      <div className="absolute left-3 top-3 flex gap-1.5">
        {["Front", "Left", "Right", "Orbit"].map((t, i) => (
          <span
            key={t}
            className={`rounded-sm px-2 py-1 text-[0.55rem] uppercase tracking-[0.12em] ${
              i === 3 ? "bg-gold/25 text-gold" : "border border-line/60 text-muted"
            }`}
          >
            {t}
          </span>
        ))}
      </div>
      <svg
        className="absolute left-1/2 top-[54%] h-[72%] w-[58%] -translate-x-1/2 -translate-y-1/2 opacity-95"
        viewBox="0 0 320 360"
        fill="none"
        aria-hidden
      >
        <defs>
          <linearGradient id="meshFace" x1="60" y1="40" x2="260" y2="320">
            <stop stopColor="#c9a882" />
            <stop offset="0.55" stopColor="#a67c58" />
            <stop offset="1" stopColor="#6e4a36" />
          </linearGradient>
        </defs>
        <ellipse cx="160" cy="175" rx="95" ry="125" fill="url(#meshFace)" />
        {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => (
          <path
            key={`h${i}`}
            d={`M80 ${90 + i * 28} C120 ${78 + i * 30}, 200 ${78 + i * 30}, 240 ${90 + i * 28}`}
            stroke="#0b1f1a"
            strokeOpacity="0.25"
            strokeWidth="0.8"
          />
        ))}
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <path
            key={`v${i}`}
            d={`M${100 + i * 24} 70 C${95 + i * 24} 160, ${95 + i * 24} 240, ${110 + i * 20} 300`}
            stroke="#0b1f1a"
            strokeOpacity="0.2"
            strokeWidth="0.7"
          />
        ))}
        <ellipse cx="130" cy="155" rx="9" ry="5" fill="#2a1c16" opacity="0.5" />
        <ellipse cx="190" cy="155" rx="9" ry="5" fill="#2a1c16" opacity="0.5" />
        <path d="M145 210c10 8 20 8 30 0" stroke="#6a3840" strokeWidth="2" />
        {/* Hair volume hint */}
        <path
          d="M95 120 C100 50, 220 50, 225 120 C200 90, 120 90, 95 120Z"
          fill="#1a1410"
          opacity="0.85"
        />
      </svg>
      <div className="absolute bottom-3 left-3 right-3 flex items-center justify-between rounded-sm border border-line/50 bg-forest-deep/85 px-3 py-2">
        <span className="text-[0.6rem] text-muted">Region: Midface · Intensity 42%</span>
        <span className="text-[0.6rem] text-gold">Photo-matched albedo</span>
      </div>
    </Chrome>
  );
}

export function StudioShowcase({
  layout = "stack"
}: {
  layout?: "stack" | "split";
}) {
  if (layout === "split") {
    return (
      <div className="grid gap-6 lg:grid-cols-2">
        <Studio2DFrame />
        <Studio3DFrame />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <Studio2DFrame />
      <Studio3DFrame />
    </div>
  );
}
