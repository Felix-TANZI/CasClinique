import { ClipboardList } from "lucide-react";
import { NonDisponible, Panneau } from "@/composants/ui";
import { Rubrique, type Seance } from "@/contrats";
import { RUBRIQUES } from "@/lib/libelles";

export function Dossier({ seance }: { seance: Seance }) {
  return (
    <Panneau titre="Dossier" icone={ClipboardList} className="h-full" corps="flex flex-col">
      {/* Zone défilante atteignable au clavier. */}
      <div role="region" aria-label="Informations découvertes" tabIndex={0} className="min-h-0 flex-1 overflow-y-auto p-3">
      <div aria-live="polite" aria-relevant="additions" className="flex flex-col gap-3">
        <div className="rounded-commande bg-bleu-pale px-3 py-2">
          <h3 className="text-petit font-semibold text-bleu-fonce">{RUBRIQUES.motif}</h3>
          <p className="font-semibold">{seance.cas.motif}</p>
        </div>
        {Rubrique.options
          .filter((r) => r !== "motif")
          .map((rubrique) => {
            const trouvees = seance.decouvertes.filter((d) => d.rubrique === rubrique);
            return (
              <div key={rubrique}>
                <h3 className="text-petit font-semibold text-encre-2">{RUBRIQUES[rubrique]}</h3>
                {trouvees.length === 0 ? (
                  <p className="text-petit text-encre-2">À découvrir</p>
                ) : (
                  <dl className="mt-0.5 flex flex-col gap-1 border-l-2 border-bleu-moyen pl-2">
                    {trouvees.map((d) => (
                      <div key={d.id}>
                        <dt className="inline font-semibold">{d.libelle} : </dt>
                        <dd className="inline break-words">{d.disponible ? d.valeur : <NonDisponible />}</dd>
                      </div>
                    ))}
                  </dl>
                )}
              </div>
            );
          })}
      </div>
      </div>
    </Panneau>
  );
}
