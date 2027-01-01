// Icônes dessinées pour le jeu : grille de 24, trait de 2, bouts ronds.
// Toujours accompagnées d'un libellé ou d'un nom accessible.
const paths = {
  piece: <><ellipse cx="12" cy="7" rx="8" ry="3"/><path d="M4 7v5c0 1.7 3.6 3 8 3s8-1.3 8-3V7M4 12v5c0 1.7 3.6 3 8 3s8-1.3 8-3v-5"/></>,
  pause: <path d="M8 5v14M16 5v14"/>,
  parler: <><path d="M4 5h16v11H10l-5 4v-4H4z"/><path d="M8 10.5h.1M12 10.5h.1M16 10.5h.1"/></>,
  courir: <><circle cx="15" cy="4.5" r="2"/><path d="M13 8l-4 5 4 3-2 5M13 8l3 4h4M9 13l-3 4H3M12.5 8.5L8 9"/></>,
  sac: <path d="M5 9h14l-1 11H6zM8.5 9V7a3.5 3.5 0 017 0v2"/>,
  tel: <><rect x="7" y="2.500" width="10" height="19" rx="2"/><path d="M11 18h2"/></>,
  panier: <path d="M3 10h18l-2 10H5zM7 10l4-6M17 10l-4-6M9 14v2M12 14v2M15 14v2"/>,
  moto: <><circle cx="5" cy="17" r="3.5"/><circle cx="19" cy="17" r="3.5"/><path d="M5 17l4-6h6l4 6M9 11H6M14 11l-1-4h3"/></>,
  pas: <path d="M8 3c2 0 3 2 3 5s-1 5-3 5-3-3-3-5 1-5 3-5zM6 16h4v2a2 2 0 01-4 0zM16 9c2 0 3 2 3 4s-1 5-3 5-3-2-3-5 1-4 3-4zM14 20h4v0a2 2 0 01-4 0z"/>,
  aller: <path d="M4 12L20 4l-6 16-3-6z"/>,
  frein: <><circle cx="12" cy="12" r="8"/><path d="M12 8v5M12 16h.1"/></>,
  accel: <path d="M12 19V6M6 11l6-6 6 6"/>,
  gauche: <path d="M15 5l-7 7 7 7"/>,
  droite: <path d="M9 5l7 7-7 7"/>,
  klaxon: <path d="M4 9v6h4l8 4V5L8 9zM19 9v6"/>,
  fermer: <path d="M6 6l12 12M18 6L6 18"/>,
  broche: <><path d="M12 21s7-6.5 7-11.5a7 7 0 10-14 0C5 14.500 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/></>,
  personne: <><circle cx="12" cy="8" r="4"/><path d="M4 21c1-5 4-7 8-7s7 2 8 7"/></>,
};

export type IconName = keyof typeof paths;
export const iconNames = Object.keys(paths) as IconName[];

export default function Icon({ name, className = "size-6" }: { name: IconName; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      {paths[name]}
    </svg>
  );
}
