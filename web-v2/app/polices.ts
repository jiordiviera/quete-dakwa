import localFont from "next/font/local";

// Polices « La galerie », sous licence OFL 1.1 (fichiers OFL-*.txt dans ./fonts), servies avec le site.
const affiche = localFont({ src: "./fonts/Ojuju.ttf", weight: "200 800", variable: "--police-affiche" });
const corps = localFont({ src: "./fonts/AtkinsonHyperlegibleNext.ttf", weight: "200 800", variable: "--police-corps" });

export const polices = `${affiche.variable} ${corps.variable}`;
