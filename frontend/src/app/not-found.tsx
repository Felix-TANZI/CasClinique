import { SearchX } from "lucide-react";
import { BoutonLien, EtatVide } from "@/composants/ui";

export default function Introuvable() {
  return (
    <main className="grid min-h-dvh place-items-center">
      <EtatVide titre="Page introuvable" icone={SearchX}>
        <p className="mb-3">L’adresse est incorrecte ou la page n’existe plus.</p>
        <BoutonLien href="/" variante="principal">Revenir à l’accueil</BoutonLien>
      </EtatVide>
    </main>
  );
}
