// La marque reprend la balance des indices : bleu pour, rouge contre.
export function Marque({ taille = 24 }: { taille?: number }) {
  return (
    <svg width={taille} height={taille} viewBox="0 0 24 24" aria-hidden>
      <rect x="11" y="2" width="2" height="20" rx="1" className="fill-encre" />
      <rect x="13" y="4" width="9" height="4" className="fill-bleu" />
      <rect x="13" y="10" width="6" height="4" className="fill-bleu" />
      <rect x="4" y="16" width="7" height="4" className="fill-rouge" />
    </svg>
  );
}
