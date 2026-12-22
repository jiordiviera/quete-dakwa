import Image from "next/image";
import Logo from "@/components/Logo";
import Menu from "@/components/Menu";
import Taxi from "@/components/Taxi";
import { LangSwitch } from "@/components/useLang";
import Text from "@/components/Text";

const controls = [
  [["ZQSD", "WASD"], ["marcher", "walk"]], [["Maj", "Shift"], ["courir", "run"]],
  [["E", "E"], ["parler", "talk"]], [["V", "V"], ["survoler", "fly over"]],
];
const enter = "motion-safe:animate-[entree_.7s_ease-out_backwards]";

export default function Home() {
  return (
    <main className="relative isolate flex min-h-full flex-col overflow-hidden">
      <Image
        src="/img/akwa-rue.jpg" alt="" fill preload sizes="100vw"
        className="-z-20 object-cover motion-safe:animate-[survol_28s_ease-in-out_infinite_alternate]"
      />
      <div className="absolute inset-0 -z-10 bg-gradient-to-t from-asphalte via-asphalte/70 to-asphalte/30 md:bg-gradient-to-r md:from-asphalte md:via-asphalte/75 md:to-transparent" />

      <div className="flex flex-1 flex-col items-center justify-center gap-4 px-6 py-7 md:gap-5 md:py-10 text-center md:items-start md:pl-[7vw] md:text-left">
        <p className={`${enter} rounded-full bg-tropical px-3 py-1 font-titre text-sm font-semibold tracking-widest uppercase`}>Douala · <Text fr="Cameroun" en="Cameroon" /></p>
        <h1 className={`${enter} [animation-delay:.1s]`}><Logo className="w-[min(30rem,86vw)] drop-shadow-xl" /></h1>
        <p className={`${enter} [animation-delay:.25s] font-titre text-2xl font-semibold text-sable`}><Text fr="Une ville. Des histoires. Toute une vie." en="One city. Many stories. A whole life." /></p>
        <p className={`${enter} [animation-delay:.35s] max-w-md text-white/85`}>
          <Text fr="Marchez dans Akwa, écoutez les vendeuses et le taximan, regardez passer les taxis et les benskins."
            en="Walk through Akwa, a district of Douala, listen to the street sellers and the taxi driver, or ride a benskin, the local motorcycle taxi." />
        </p>
        <div className={`${enter} [animation-delay:.45s]`}><Menu /></div>
        <ul className={`${enter} [animation-delay:.6s] hidden flex-wrap gap-4 text-sm text-white/75 sm:flex pointer-coarse:hidden`}>
          {controls.map(([key, action]) => (
            <li key={key[0]} className="flex items-center gap-2">
              <kbd className="rounded border border-white/40 bg-white/10 px-2 py-0.5 font-sans text-xs font-semibold"><Text fr={key[0]} en={key[1]} /></kbd><Text fr={action[0]} en={action[1]} />
            </li>
          ))}
        </ul>
      </div>

      <div className="relative h-14 shrink-0">
        <div className="absolute inset-x-0 bottom-0 h-7 bg-asphalte" />
        <div className="absolute inset-x-0 bottom-3 border-t-2 border-dashed border-white/50" />
        <div className="absolute bottom-3 left-0 hidden motion-safe:block motion-safe:animate-[traversee_11s_linear_infinite]">
          <Taxi className="w-24 motion-safe:animate-[cahot_.35s_ease-in-out_infinite]" />
        </div>
      </div>
      <LangSwitch className="absolute top-9 right-3" />
      <p className="absolute top-3 right-3 text-[11px] text-white/80 drop-shadow">NOVA 3D · <Text fr="© les contributeurs d’OpenStreetMap (ODbL)" en="© OpenStreetMap contributors (ODbL)" /></p>
    </main>
  );
}
