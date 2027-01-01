import Accueil from "@/components/accueil/Accueil";
import { polices } from "./polices";

export default function Page() {
  return (
    <div className={polices}>
      <Accueil />
    </div>
  );
}
