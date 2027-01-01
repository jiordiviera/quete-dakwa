import s from "./logo.module.css";

/* Lettres du nom : un seul module, l’arche. */
const arche = (x: number) => `M${x} 120V50a50 50 0 0 1 100 0V120H${x + 70}V84H${x + 30}V120ZM${x + 32} 58H${x + 68}V50a18 18 0 0 0-36 0Z`;
const K = "M112 0H146V40A62 62 0 0 0 178 0H214A96 96 0 0 1 181 60A96 96 0 0 1 214 120H178A62 62 0 0 0 146 80V120H112Z";
const W = "M226 0H258V74a15 15 0 0 0 30 0V0H320V74a15 15 0 0 0 30 0V0H382V72A46 46 0 0 1 304 104A46 46 0 0 1 226 72Z";

export default function Logo({ className = "" }: { className?: string }) {
  return (
    <span className={`${s.logo} ${className}`} role="img" aria-label="Quête d’Akwa">
      <span aria-hidden="true">Quête d’</span>
      <svg aria-hidden="true" viewBox="0 0 494 120"><path fill="currentColor" fillRule="evenodd" d={`${arche(0)}${K}${W}${arche(394)}`} /></svg>
    </span>
  );
}
