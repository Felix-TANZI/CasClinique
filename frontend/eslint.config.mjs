import { defineConfig, globalIgnores } from "eslint/config";
import vitals from "eslint-config-next/core-web-vitals";
import ts from "eslint-config-next/typescript";

const stockageInterdit = "Aucune donnée dans le stockage du navigateur.";

export default defineConfig([
  ...vitals,
  ...ts,
  globalIgnores([".next/**", "next-env.d.ts", "playwright-report/**", "test-results/**", "coverage/**"]),
  {
    rules: {
      "react/no-danger": "error",
      "no-eval": "error",
      "no-console": ["error", { allow: ["error"] }],
      "no-restricted-globals": [
        "error",
        { name: "localStorage", message: stockageInterdit },
        { name: "sessionStorage", message: stockageInterdit },
        { name: "indexedDB", message: stockageInterdit },
      ],
    },
  },
  {
    files: ["src/composants/**", "src/lib/**"],
    rules: {
      "no-restricted-imports": ["error", { patterns: [{ group: ["@/serveur/*"], message: "Code réservé au serveur." }] }],
    },
  },
]);
