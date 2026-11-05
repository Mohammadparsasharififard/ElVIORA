/** Full-bleed abstract facial contour / mesh plane for the home hero. */
export function HeroVisual() {
  return (
    <div
      aria-hidden
      className="pointer-events-none absolute inset-0 overflow-hidden"
    >
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_70%_60%_at_75%_45%,rgba(197,165,114,0.1),transparent_65%)]" />
      <svg
        className="absolute -right-[8%] top-[8%] h-[92%] w-[72%] animate-mk-drift opacity-70 sm:opacity-90"
        viewBox="0 0 720 820"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        <defs>
          <linearGradient id="meshGold" x1="120" y1="40" x2="600" y2="780" gradientUnits="userSpaceOnUse">
            <stop stopColor="#c5a572" stopOpacity="0.55" />
            <stop offset="0.55" stopColor="#c5a572" stopOpacity="0.18" />
            <stop offset="1" stopColor="#c5a572" stopOpacity="0.05" />
          </linearGradient>
          <radialGradient id="glow" cx="0" cy="0" r="1" gradientUnits="userSpaceOnUse" gradientTransform="translate(360 360) rotate(90) scale(280 220)">
            <stop stopColor="#c5a572" stopOpacity="0.25" />
            <stop offset="1" stopColor="#c5a572" stopOpacity="0" />
          </radialGradient>
        </defs>
        <ellipse cx="360" cy="390" rx="250" ry="310" fill="url(#glow)" />
        {/* Contour silhouette */}
        <path
          d="M360 90c-88 18-168 98-178 230-8 108 28 198 88 268 42 48 86 78 90 132h0c4-54 48-84 90-132 60-70 96-160 88-268C528 188 448 108 360 90Z"
          stroke="url(#meshGold)"
          strokeWidth="1.2"
          fill="rgba(11,31,26,0.35)"
        />
        {/* Mesh lattice */}
        {[0, 1, 2, 3, 4, 5, 6, 7, 8].map((i) => (
          <path
            key={`h-${i}`}
            d={`M210 ${180 + i * 55} C280 ${160 + i * 58}, 440 ${160 + i * 58}, 510 ${180 + i * 55}`}
            stroke="#c5a572"
            strokeOpacity={0.12 + i * 0.02}
            strokeWidth="0.8"
          />
        ))}
        {[0, 1, 2, 3, 4, 5, 6].map((i) => (
          <path
            key={`v-${i}`}
            d={`M${230 + i * 42} 150 C${220 + i * 42} 320, ${220 + i * 42} 500, ${250 + i * 36} 680`}
            stroke="#c5a572"
            strokeOpacity={0.1 + (i % 3) * 0.03}
            strokeWidth="0.7"
          />
        ))}
        {/* Landmark points */}
        {[
          [360, 210],
          [310, 280],
          [410, 280],
          [360, 340],
          [300, 400],
          [420, 400],
          [330, 470],
          [390, 470],
          [360, 520]
        ].map(([x, y], i) => (
          <circle key={i} cx={x} cy={y} r="2.2" fill="#c5a572" fillOpacity="0.7" />
        ))}
        <path
          d="M300 400 C330 430, 390 430, 420 400"
          stroke="#c5a572"
          strokeOpacity="0.45"
          strokeWidth="1"
        />
        <path
          d="M310 280 C340 300, 380 300, 410 280"
          stroke="#c5a572"
          strokeOpacity="0.35"
          strokeWidth="1"
        />
      </svg>
      <div className="absolute inset-x-0 bottom-0 h-40 bg-gradient-to-t from-forest to-transparent" />
    </div>
  );
}
