import type { Metadata, Viewport } from "next";
import { connection } from "next/server";
import type { ReactNode } from "react";
import { Fournisseurs } from "@/composants/cadre/fournisseurs";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "CasClinique", template: "%s | CasClinique" },
  description: "Entraînement pédagogique au diagnostic médical.",
  robots: { index: false, follow: false },
};
export const viewport: Viewport = { themeColor: "#ffffff" };

export default async function Racine({ children }: { children: ReactNode }) {
  await connection(); // Rendu à la requête, nécessaire au jeton de la politique de sécurité.
  return (
    <html lang="fr">
      <body>
        <Fournisseurs>{children}</Fournisseurs>
      </body>
    </html>
  );
}
