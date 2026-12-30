"use client";

import { Eye, EyeOff } from "lucide-react";
import { useState, type ComponentProps } from "react";
import { BoutonIcone, Champ } from "@/composants/ui";

export function ChampSecret(proprietes: Omit<ComponentProps<typeof Champ>, "type" | "className">) {
  const [visible, setVisible] = useState(false);
  return (
    <div className="relative">
      <Champ {...proprietes} type={visible ? "text" : "password"} className="pr-10 pointer-coarse:pr-12" autoCapitalize="none" spellCheck={false} />
      <div className="absolute top-5 right-0">
        <BoutonIcone
          libelle={visible ? "Masquer le mot de passe" : "Afficher le mot de passe"}
          icone={visible ? EyeOff : Eye}
          cote="basGauche"
          onClick={() => setVisible(!visible)}
        />
      </div>
    </div>
  );
}
