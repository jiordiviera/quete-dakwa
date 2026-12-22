export default function Taxi({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 120 52" className={className} aria-hidden="true">
      <path d="M6 38V27q0-4 5-5l16-3 13-13q2-2 6-2h32q4 0 7 3l12 13 13 3q5 1 5 6v9q0 3-4 3H9q-3 0-3-3Z" fill="#E8B92E" />
      <path d="M36 20 45 10h15v10ZM65 10h13l9 10H65Z" fill="#292B2A" />
      <rect x="52" y="0" width="18" height="6" rx="1.5" fill="#fff" />
      <path d="M8 31H110" stroke="#C96E43" strokeWidth="3" />
      {[30, 92].map((x) => (
        <g key={x}><circle cx={x} cy="41" r="10" fill="#292B2A" /><circle cx={x} cy="41" r="4" fill="#bbb" /></g>
      ))}
    </svg>
  );
}
