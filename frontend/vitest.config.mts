import { fileURLToPath } from "node:url";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

const chemin = (cible: string) => fileURLToPath(new URL(cible, import.meta.url));

// Règles et serveur sous Node, composants (.tsx) dans un navigateur simulé.
export default defineConfig({
  plugins: [react()],
  resolve: { alias: { "@": chemin("./src"), "server-only": chemin("./tests/vide.ts") } },
  test: {
    testTimeout: 20_000, // Le hachage des mots de passe est volontairement lent.
    projects: [
      { extends: true, test: { name: "regles", environment: "node", include: ["src/**/*.test.ts"] } },
      {
        extends: true,
        test: { name: "ecrans", environment: "jsdom", include: ["src/**/*.test.tsx"], setupFiles: ["./tests/preparation.ts"] },
      },
    ],
  },
});
