// Éléments visuels communs aux pages Séjours Orion et au bandeau de l'accueil.
import { Link } from "react-router-dom";
import { ArrowRight, Lock } from "lucide-react";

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

// ---------------------------------------------------------------------------
// Pièces communes aux pages des séjours
// ---------------------------------------------------------------------------
const boutonDoreClass =
  "group inline-flex items-center justify-center gap-3 whitespace-nowrap font-body text-[11px] md:text-sm tracking-[0.12em] sm:tracking-[0.2em] md:tracking-[0.25em] uppercase px-5 sm:px-8 py-4 bg-[#c9a44c] text-[#2b0a12] hover:bg-[#e0c27a] transition-colors shadow-[0_8px_30px_rgba(201,164,76,0.25)] disabled:opacity-60 disabled:cursor-not-allowed";

/** Bouton doré : lien interne (`to`), externe (`href`) ou bouton. */
export const BoutonDore = ({
  children,
  to,
  href,
  className = "",
  ...props
}: { children: React.ReactNode; to?: string; href?: string; className?: string } & React.ButtonHTMLAttributes<HTMLButtonElement>) => {
  const content = (
    <>
      {children}
      <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-1" />
    </>
  );
  if (to)
    return (
      <Link to={to} className={`${boutonDoreClass} ${className}`}>
        {content}
      </Link>
    );
  if (href)
    return (
      <a href={href} target="_blank" rel="noopener noreferrer" className={`${boutonDoreClass} ${className}`}>
        {content}
      </a>
    );
  return (
    <button className={`${boutonDoreClass} ${className}`} {...props}>
      {content}
    </button>
  );
};

export const TitreSection = ({ surtitre, titre, centre = true, className = "" }: { surtitre: string; titre: string; centre?: boolean; className?: string }) => (
  <div className={`mb-10 md:mb-14 ${centre ? "text-center" : ""} ${className}`}>
    <p className="font-body text-[10px] md:text-xs tracking-[0.4em] uppercase text-[#a8853a] mb-3">{surtitre}</p>
    <h2 className="font-display text-3xl md:text-5xl font-light text-foreground">{titre}</h2>
    <div className={`w-12 h-px bg-[#c9a44c] mt-5 ${centre ? "mx-auto" : ""}`} />
  </div>
);

/**
 * Image d'un séjour : la photo (floutée tant qu'elle n'est pas confirmée) ou, sans photo,
 * un dégradé flou aux couleurs du séjour.
 */
export const Visuel = ({
  src,
  confirmee,
  ambiance,
  alt = "",
  className = "",
}: {
  src: string | null;
  confirmee: boolean;
  ambiance: string[];
  alt?: string;
  className?: string;
}) => {
  const [clair, moyen, sombre] = ambiance.length >= 3 ? ambiance : ["#efe3cc", "#b59a6e", "#4b3a30"];
  return (
    <div className={`${/\babsolute\b/.test(className) ? "" : "relative"} overflow-hidden bg-[#3b0d18] ${className}`}>
      {src ? (
        <img
          src={src}
          alt={confirmee ? alt : ""}
          loading="lazy"
          className={`absolute inset-0 w-full h-full object-cover ${confirmee ? "" : "blur-xl scale-110"}`}
        />
      ) : (
        <div
          aria-hidden="true"
          className="absolute -inset-10 blur-2xl scale-110"
          style={{
            background: `radial-gradient(circle at 25% 30%, ${clair} 0%, transparent 45%),
              radial-gradient(circle at 75% 65%, ${moyen} 0%, transparent 55%),
              radial-gradient(circle at 40% 90%, ${sombre} 0%, transparent 50%),
              linear-gradient(160deg, ${clair}, ${moyen} 55%, ${sombre})`,
          }}
        />
      )}
      {(!src || !confirmee) && <div className="absolute inset-0 bg-gradient-to-t from-black/35 via-transparent to-white/10" aria-hidden="true" />}
    </div>
  );
};

/** Texte factice flouté, à la place d'une information pas encore confirmée. */
export const Floute = ({ children = "Bientôt dévoilé", className = "" }: { children?: React.ReactNode; className?: string }) => (
  <span className={`inline-flex items-center gap-2 ${className}`}>
    <span className="blur-[5px] select-none" aria-hidden="true">
      {children}
    </span>
    <span className="sr-only">Information bientôt dévoilée</span>
  </span>
);

export const PastilleConfirmer = ({ clair = false }: { clair?: boolean }) => (
  <span
    className={`inline-flex items-center gap-1.5 px-2.5 py-1 font-body text-[10px] tracking-[0.25em] uppercase ${
      clair ? "bg-black/30 text-[#f5ead6]" : "bg-background/85 text-foreground/80"
    } backdrop-blur-sm`}
  >
    <Lock className="w-3 h-3" /> À confirmer
  </span>
);
