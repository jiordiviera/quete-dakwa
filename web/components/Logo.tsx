// Logo original : « AKWA » dessiné en tracés, « QUÊTE D' » en Barlow Condensed. Le losange du premier A reprend le repère de quête du jeu.
const A = "M0 100 30 0H56L86 100H62L57 80H29L24 100ZM43 30 54 50 43 66 32 50Z";
const K = "M0 0H24V38L48 0H76L47 46 78 100H50L31 64 24 74V100H0Z";
const W = "M0 0H24L33 64 47 0H69L83 64 92 0H116L98 100H72L58 42 44 100H18Z";
const letters = [[A, 0], [K, 94], [W, 176], [A, 298]] as const;

export default function Logo({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="-12 -68 416 208" className={className} role="img" aria-label="Quête d'Akwa">
      <text x="196" y="-14" textAnchor="middle" fill="#fff" fontSize="58" fontWeight="800" letterSpacing="6" style={{ fontFamily: "var(--police-titre)" }}>
        QUÊTE D&apos;
      </text>
      <g transform="skewX(-7) translate(8 0)" fillRule="evenodd" strokeLinejoin="round">
        {letters.map(([d, x], i) => <path key={i} d={d} transform={`translate(${x + 7} 8)`} fill="#C96E43" stroke="#C96E43" strokeWidth="6" />)}
        {letters.map(([d, x], i) => <path key={i} d={d} transform={`translate(${x} 0)`} fill="#E8B92E" stroke="#292B2A" strokeWidth="3" />)}
      </g>
      <g transform="skewX(-30)">
        <rect x="60" y="118" width="370" height="16" rx="3" fill="#292B2A" />
        <path d="M70 126H420" stroke="#fff" strokeWidth="3" strokeDasharray="22 14" className="motion-safe:animate-[route_1.2s_linear_infinite]" />
      </g>
    </svg>
  );
}
