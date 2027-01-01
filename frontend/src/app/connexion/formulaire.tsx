"use client";

import { Eye, EyeOff, LogIn, ShieldAlert } from "lucide-react";
import { useRouter } from "next/navigation";
import { useRef, useState, type FormEvent } from "react";
import { Marque } from "@/composants/cadre/marque";
import { Alerte, Bouton, Champ, Panneau } from "@/composants/ui";
import { Connexion } from "@/contrats";
import { messageErreur } from "@/lib/api";
import { useConnexion } from "@/lib/requetes";
import { ACCUEIL } from "@/lib/roles";

type Erreurs = Partial<Record<keyof Connexion, string>>;

export function FormulaireConnexion({ expiree }: { expiree: boolean }) {
  const routeur = useRouter();
  const connexion = useConnexion();
  const formulaire = useRef<HTMLFormElement>(null);
  const [erreurs, setErreurs] = useState<Erreurs>({});
  const [visible, setVisible] = useState(false);

  const champ = (nom: keyof Connexion) => formulaire.current?.elements.namedItem(nom) as HTMLInputElement | null;

  const envoyer = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const lu = Connexion.safeParse(Object.fromEntries(new FormData(e.currentTarget)));
    if (!lu.success) {
      const nouvelles: Erreurs = {};
      for (const { path, message } of lu.error.issues) nouvelles[path[0] as keyof Connexion] ??= message;
      setErreurs(nouvelles);
      champ(nouvelles.identifiant ? "identifiant" : "mot_de_passe")?.focus();
      return;
    }
    setErreurs({});
    connexion.mutate(lu.data, {
      onSuccess: (utilisateur) => routeur.replace(ACCUEIL[utilisateur.role]),
      onError: () => {
        const saisie = champ("mot_de_passe");
        if (saisie) saisie.value = "";
        saisie?.focus();
      },
    });
  };

  return (
    <main className="grid min-h-dvh place-items-center p-4">
      <div className="flex w-full max-w-sm flex-col gap-4">
        <div className="flex items-center justify-center gap-2">
          <Marque taille={32} />
          <p className="text-titre font-bold">CasClinique</p>
        </div>
        <Panneau corps="p-5">
          <h1 className="text-titre font-bold">Connexion</h1>
          <p className="mb-4 text-encre-2">Entraînement au diagnostic médical.</p>
          {/* method="post" : sans JavaScript, le mot de passe ne doit jamais finir dans l'adresse. */}
          <form ref={formulaire} method="post" noValidate onSubmit={envoyer} className="flex flex-col gap-4">
            {connexion.error ? (
              <Alerte ton="rouge">{messageErreur(connexion.error)}</Alerte>
            ) : (
              expiree && <Alerte>Votre session a expiré. Reconnectez-vous pour continuer.</Alerte>
            )}
            <Champ
              libelle="Identifiant"
              name="identifiant"
              autoComplete="username"
              autoCapitalize="none"
              spellCheck={false}
              maxLength={80}
              required
              autoFocus
              erreur={erreurs.identifiant}
            />
            <div className="relative">
              <Champ
                libelle="Mot de passe"
                name="mot_de_passe"
                type={visible ? "text" : "password"}
                autoComplete="current-password"
                maxLength={200}
                required
                className="pr-11"
                erreur={erreurs.mot_de_passe}
              />
              <button
                type="button"
                aria-label={visible ? "Masquer le mot de passe" : "Afficher le mot de passe"}
                onClick={() => setVisible(!visible)}
                className="commande absolute top-5 right-0 inline-flex w-10 items-center justify-center rounded-commande text-bleu"
              >
                {visible ? <EyeOff size={16} aria-hidden /> : <Eye size={16} aria-hidden />}
              </button>
            </div>
            {/* Reste inactif après le succès, le temps que l'accueil s'ouvre. */}
            <Bouton type="submit" variante="principal" icone={LogIn} enCours={connexion.isPending || connexion.isSuccess}>
              Se connecter
            </Bouton>
          </form>
        </Panneau>
        <p className="flex items-start gap-1.5 text-petit text-encre-2">
          <ShieldAlert size={14} aria-hidden className="mt-px shrink-0 text-rouge" />
          Outil pédagogique, pas clinique : ne pas l’utiliser pour soigner un patient. Accès perdu ? Demandez à votre administrateur.
        </p>
      </div>
    </main>
  );
}
