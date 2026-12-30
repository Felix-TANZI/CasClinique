"use client";

import { EtatErreur } from "@/composants/ui";

export default function Erreur({ reset }: { error: Error; reset: () => void }) {
  return (
    <main className="mx-auto max-w-xl pt-10">
      <EtatErreur message="Cette page n’a pas pu s’afficher." reessayer={reset} />
    </main>
  );
}
