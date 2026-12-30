"use client";

import { useQueryClient } from "@tanstack/react-query";
import { Clock } from "lucide-react";
import { useRouter } from "next/navigation";
import { useRef, useState, useSyncExternalStore, type FormEvent } from "react";
import { Alerte, Bouton, Champ } from "@/composants/ui";
import { Connexion } from "@/contrats";
import { messageErreur } from "@/lib/api";
import { useConnexion } from "@/lib/requetes";
import { ACCUEIL } from "@/lib/roles";
import { ChampSecret } from "./champ-secret";

const abonner = () => () => {};

export function FormulaireConnexion({ expiree }: { expiree: boolean }) {
  const connexion = useConnexion();
  const client = useQueryClient();
  const routeur = useRouter();
  const formulaire = useRef<HTMLFormElement>(null);
  const [erreurs, setErreurs] = useState<{ identifiant?: string; mot_de_passe?: string }>({});
  // Bouton inactif avant le chargement du JavaScript : aucun envoi natif possible.
  const pret = useSyncExternalStore(abonner, () => true, () => false);

  const champ = (nom: string) => formulaire.current?.elements.namedItem(nom) as HTMLInputElement | null;

  const envoyer = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (connexion.isPending || connexion.isSuccess) return;
    const lu = Connexion.safeParse(Object.fromEntries(new FormData(e.currentTarget)));
    if (!lu.success) {
      const messages = Object.fromEntries(lu.error.issues.map((i) => [String(i.path[0]), i.message]));
      setErreurs(messages);
      champ(messages.identifiant ? "identifiant" : "mot_de_passe")?.focus();
      return;
    }
    setErreurs({});
    connexion.mutate(lu.data, {
      onSuccess: (utilisateur) => {
        client.clear(); // Rien du compte précédent ne doit rester en mémoire.
        routeur.replace(ACCUEIL[utilisateur.role]);
      },
      onError: () => {
        const secret = champ("mot_de_passe");
        if (secret) secret.value = "";
        secret?.focus();
      },
    });
  };

  return (
    <form ref={formulaire} method="post" noValidate onSubmit={envoyer} className="flex flex-col gap-3">
      {connexion.isError ? (
        <Alerte ton="rouge">{messageErreur(connexion.error)}</Alerte>
      ) : (
        expiree && <Alerte icone={Clock}>Votre session a expiré. Reconnectez-vous.</Alerte>
      )}
      <Champ libelle="Identifiant" name="identifiant" autoComplete="username" autoCapitalize="none" autoCorrect="off" spellCheck={false} maxLength={80} required erreur={erreurs.identifiant} />
      <ChampSecret libelle="Mot de passe" name="mot_de_passe" autoComplete="current-password" maxLength={200} required erreur={erreurs.mot_de_passe} />
      <Bouton type="submit" variante="principal" className="mt-1 w-full" disabled={!pret} enCours={connexion.isPending || connexion.isSuccess}>
        Se connecter
      </Bouton>
    </form>
  );
}
