// Éléments visuels communs à la page Séjours Orion et à son bandeau sur l'accueil.

export const OR = "#c9a44c";

/** Fond bordeaux profond, plus clair au centre. */
export const fondBordeaux = "bg-[radial-gradient(ellipse_at_center,#7a1f33_0%,#5a1626_45%,#3b0d18_100%)]";

/** Texte doré en dégradé (titres). */
export const texteDore =
  "bg-[linear-gradient(180deg,#f6e3a8_0%,#d9b763_45%,#a8853a_100%)] bg-clip-text text-transparent";

/** Les trois étoiles de la ceinture d'Orion, légèrement en diagonale. */
export const CeintureOrion = ({ className = "" }: { className?: string }) => (
  <div className={`flex items-end justify-center gap-6 md:gap-9 ${className}`} aria-hidden="true">
    {[0, 1, 2].map((i) => (
      <span
        key={i}
        className="block w-1.5 h-1.5 md:w-2 md:h-2 rounded-full bg-[#f6e3a8] shadow-[0_0_10px_3px_rgba(246,227,168,0.55)] animate-pulse"
        style={{ transform: `translateY(${(1 - i) * 5}px)`, animationDelay: `${i * 0.7}s`, animationDuration: "3.5s" }}
      />
    ))}
  </div>
);

/** Poussière d'étoiles discrète en fond. */
const POUSSIERE = [
  [8, 18], [17, 72], [26, 35], [38, 85], [52, 12], [63, 62], [71, 28], [84, 80], [91, 44], [95, 14], [12, 52], [79, 8],
];
export const Poussiere = () => (
  <div className="absolute inset-0 pointer-events-none" aria-hidden="true">
    {POUSSIERE.map(([x, y], i) => (
      <span
        key={i}
        className="absolute w-[3px] h-[3px] rounded-full bg-[#f6e3a8]/50"
        style={{ left: `${x}%`, top: `${y}%`, opacity: 0.35 + (i % 3) * 0.2 }}
      />
    ))}
  </div>
);

/** Fin cadre doré double, avec de petits losanges aux coins. */
export const CadreDore = () => (
  <div className="absolute inset-3 md:inset-5 pointer-events-none" aria-hidden="true">
    <div className="absolute inset-0 border border-[#c9a44c]/45" />
    <div className="absolute inset-1.5 md:inset-2 border border-[#c9a44c]/20" />
    {["-top-1 -left-1", "-top-1 -right-1", "-bottom-1 -left-1", "-bottom-1 -right-1"].map((pos) => (
      <span key={pos} className={`absolute ${pos} w-2 h-2 rotate-45 bg-[#c9a44c]/80`} />
    ))}
  </div>
);

/** Séparateur doré avec une étoile au centre. */
export const Separateur = ({ className = "" }: { className?: string }) => (
  <div className={`flex items-center justify-center gap-3 ${className}`} aria-hidden="true">
    <span className="h-px w-16 md:w-28 bg-gradient-to-r from-transparent to-[#c9a44c]/70" />
    <span className="text-[#d9b763] text-xs">✦</span>
    <span className="h-px w-16 md:w-28 bg-gradient-to-l from-transparent to-[#c9a44c]/70" />
  </div>
);
