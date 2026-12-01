import { useRef } from "react";
import { ArrowLeft, ArrowRight, Check, ChevronDown, Clock, MapPin, Minus, Sparkles, Users } from "lucide-react";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import FadeIn from "@/components/FadeIn";
import { CadreDore, CeintureOrion, Poussiere, Separateur, fondBordeaux, texteDore } from "@/components/SejoursDecor";
import {
  LISTE_PRIORITAIRE_URL,
  concept,
  etapes,
  inclus,
  nonInclus,
  piliers,
  questions,
  sejours,
  signature,
  type Sejour,
} from "@/data/sejours";

const lienListe = { href: LISTE_PRIORITAIRE_URL, target: "_blank", rel: "noopener noreferrer" } as const;

const BoutonDore = ({ children, className = "" }: { children: React.ReactNode; className?: string }) => (
  <a
    {...lienListe}
    className={`group inline-flex items-center justify-center gap-3 whitespace-nowrap font-body text-[11px] md:text-sm tracking-[0.12em] sm:tracking-[0.2em] md:tracking-[0.25em] uppercase px-5 sm:px-8 py-4 bg-[#c9a44c] text-[#2b0a12] hover:bg-[#e0c27a] transition-colors shadow-[0_8px_30px_rgba(201,164,76,0.25)] ${className}`}
  >
    {children}
    <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-1" />
  </a>
);

const BoutonInteret = ({ sejour, plein = false }: { sejour: Sejour; plein?: boolean }) => (
  <a
    {...lienListe}
    aria-label={`Ça m'intéresse : ${sejour.titre}`}
    className={`inline-flex items-center justify-center gap-2 font-body text-xs tracking-[0.2em] uppercase px-6 py-3 transition-colors ${
      plein
        ? "bg-bordeaux text-primary-foreground hover:bg-bordeaux/90"
        : "border border-bordeaux/40 text-bordeaux hover:bg-bordeaux hover:text-primary-foreground"
    }`}
  >
    Ça m'intéresse
  </a>
);

const TitreSection = ({ surtitre, titre, centre = true }: { surtitre: string; titre: string; centre?: boolean }) => (
  <div className={`mb-10 md:mb-14 ${centre ? "text-center" : ""}`}>
    <p className="font-body text-[10px] md:text-xs tracking-[0.4em] uppercase text-[#a8853a] mb-3">{surtitre}</p>
    <h2 className="font-display text-3xl md:text-5xl font-light text-foreground">{titre}</h2>
    <div className={`w-12 h-px bg-[#c9a44c] mt-5 ${centre ? "mx-auto" : ""}`} />
  </div>
);

/** En attendant les photos des lieux : une image floutée aux couleurs du séjour. */
const PhotoFloutee = ({ sejour, className = "" }: { sejour: Sejour; className?: string }) => {
  const [clair, moyen, sombre] = sejour.ambiance;
  return (
    <div className={`relative overflow-hidden ${className}`} aria-hidden="true">
      <div
        className="absolute -inset-10 blur-2xl scale-110"
        style={{
          background: `radial-gradient(circle at 25% 30%, ${clair} 0%, transparent 45%),
            radial-gradient(circle at 75% 65%, ${moyen} 0%, transparent 55%),
            radial-gradient(circle at 40% 90%, ${sombre} 0%, transparent 50%),
            linear-gradient(160deg, ${clair}, ${moyen} 55%, ${sombre})`,
        }}
      />
      <div className="absolute inset-0 bg-gradient-to-t from-black/35 via-transparent to-white/10" />
    </div>
  );
};

const Infos = ({ sejour, clair = false }: { sejour: Sejour; clair?: boolean }) => (
  <ul className={`flex flex-wrap gap-x-5 gap-y-2 font-body text-xs ${clair ? "text-[#f5ead6]/85" : "text-muted-foreground"}`}>
    <li className="inline-flex items-center gap-1.5">
      <MapPin className="w-3.5 h-3.5" /> {sejour.lieu}
    </li>
    <li className="inline-flex items-center gap-1.5">
      <Sparkles className="w-3.5 h-3.5" /> {sejour.saison}
    </li>
    <li className="inline-flex items-center gap-1.5">
      <Clock className="w-3.5 h-3.5" /> {sejour.format}
    </li>
  </ul>
);

const Hero = () => (
  <section className={`relative overflow-hidden ${fondBordeaux} px-6 pt-36 pb-24 md:pt-44 md:pb-32`}>
    <Poussiere />
    <CadreDore />
    <FadeIn className="relative max-w-6xl mx-auto text-center">
      <CeintureOrion className="mb-8 md:mb-10" />
      <h1 className={`font-display font-light uppercase tracking-[0.18em] md:tracking-[0.22em] text-5xl sm:text-6xl md:text-7xl xl:text-8xl leading-none ${texteDore}`}>
        Séjours <span className="whitespace-nowrap">Orion</span>
      </h1>
      <Separateur className="my-7 md:my-9" />
      <p className="font-display italic text-xl md:text-3xl text-[#f5ead6] leading-snug max-w-2xl mx-auto">{signature}</p>
      <p className="mt-6 font-body text-[10px] md:text-xs tracking-[0.5em] uppercase text-[#c9a44c]/90">Maëve Orion</p>
      <div className="mt-10 md:mt-12">
        <BoutonDore>Rejoindre la liste prioritaire</BoutonDore>
      </div>
    </FadeIn>
  </section>
);

const Concept = () => (
  <section className="px-6 py-20 md:py-28 bg-background">
    <div className="max-w-5xl mx-auto">
      <FadeIn className="max-w-3xl mx-auto text-center">
        <TitreSection surtitre="Le concept" titre="Quelques jours hors du temps" />
        {concept.map((p) => (
          <p key={p} className="font-display text-lg md:text-xl text-foreground/85 leading-relaxed mb-5">
            {p}
          </p>
        ))}
        <p className="inline-block mt-4 font-display italic text-xl md:text-2xl text-bordeaux">
          Aucun prérequis, il suffit d'être curieux.
        </p>
      </FadeIn>
      <div className="grid md:grid-cols-3 gap-4 md:gap-6 mt-14">
        {piliers.map((p, i) => (
          <FadeIn key={p.titre} delay={i * 0.1} className="text-center px-6 py-8 border border-[#c9a44c]/30 bg-cream rounded-sm">
            <span className="block text-[#c9a44c] mb-3" aria-hidden="true">
              ✦
            </span>
            <h3 className="font-display text-2xl text-foreground mb-2">{p.titre}</h3>
            <p className="font-body text-sm leading-relaxed text-muted-foreground">{p.texte}</p>
          </FadeIn>
        ))}
      </div>
    </div>
  </section>
);

const ProchainSejour = ({ sejour }: { sejour: Sejour }) => (
  <section className="px-6 pb-20 md:pb-28 bg-background">
    <div className="max-w-6xl mx-auto">
      <FadeIn>
        <TitreSection surtitre="Prochain séjour" titre="Le premier départ" />
        <article className={`relative overflow-hidden grid md:grid-cols-2 rounded-sm shadow-2xl ${fondBordeaux}`}>
          <PhotoFloutee sejour={sejour} className="min-h-[220px] md:min-h-[440px]" />
          <div className="relative p-8 md:p-12 flex flex-col justify-center">
            <div className="flex flex-wrap items-center gap-3 mb-6">
              <span className="inline-flex items-center gap-2 px-3 py-1.5 border border-[#c9a44c]/60 font-body text-[10px] tracking-[0.3em] uppercase text-[#e0c27a]">
                <span className="w-1.5 h-1.5 rounded-full bg-[#e0c27a] animate-pulse" /> Ouvert
              </span>
              <span className="font-body text-[10px] tracking-[0.3em] uppercase text-[#f5ead6]/80">Places limitées</span>
            </div>
            <h3 className={`font-display text-4xl md:text-5xl font-light mb-2 ${texteDore}`}>{sejour.titre}</h3>
            <p className="font-display italic text-lg text-[#f5ead6]/90 mb-5">{sejour.theme}</p>
            <Infos sejour={sejour} clair />
            <p className="font-body text-sm md:text-base leading-relaxed text-[#f5ead6]/85 mt-6 mb-8">{sejour.description}</p>
            <div className="flex flex-col sm:flex-row sm:items-center gap-4">
              <BoutonDore className="px-7 py-3.5">Ça m'intéresse</BoutonDore>
              <span className="inline-flex items-center gap-2 font-body text-xs text-[#f5ead6]/70">
                <Users className="w-4 h-4" /> 6 à 10 personnes
              </span>
            </div>
          </div>
        </article>
      </FadeIn>
    </div>
  </section>
);

const AutresSejours = ({ liste }: { liste: Sejour[] }) => {
  const rail = useRef<HTMLDivElement>(null);
  const defiler = (sens: 1 | -1) => {
    const el = rail.current;
    if (el) el.scrollBy({ left: sens * Math.min(el.clientWidth * 0.85, 400), behavior: "smooth" });
  };

  return (
    <section className="py-20 md:py-28 bg-cream overflow-hidden">
      <div className="max-w-6xl mx-auto px-6">
        <FadeIn>
          <div className="flex items-end justify-between gap-6">
            <TitreSection surtitre="À venir" titre="Les prochains séjours" centre={false} />
            <div className="hidden md:flex gap-2 mb-14">
              <button
                type="button"
                onClick={() => defiler(-1)}
                aria-label="Séjours précédents"
                className="w-11 h-11 inline-flex items-center justify-center border border-bordeaux/30 text-bordeaux hover:bg-bordeaux hover:text-primary-foreground transition-colors"
              >
                <ArrowLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => defiler(1)}
                aria-label="Séjours suivants"
                className="w-11 h-11 inline-flex items-center justify-center border border-bordeaux/30 text-bordeaux hover:bg-bordeaux hover:text-primary-foreground transition-colors"
              >
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
          <p className="font-body text-sm text-muted-foreground -mt-4 mb-8 max-w-xl">
            Les lieux sont en cours de sélection. Dites-nous lesquels vous tentent : les plus demandés ouvriront en premier.
          </p>
        </FadeIn>
      </div>

      <div
        ref={rail}
        className="flex gap-5 overflow-x-auto snap-x snap-mandatory scroll-smooth px-6 scroll-px-6 md:px-[max(1.5rem,calc((100vw-72rem)/2+1.5rem))] md:scroll-px-[max(1.5rem,calc((100vw-72rem)/2+1.5rem))] pb-4 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {liste.map((s) => (
          <article
            key={s.slug}
            className="snap-start shrink-0 w-[82%] sm:w-[340px] flex flex-col bg-background border border-border rounded-sm overflow-hidden"
          >
            <div className="relative">
              <PhotoFloutee sejour={s} className="h-44" />
              <span className="absolute top-3 left-3 px-2.5 py-1 bg-background/85 backdrop-blur-sm font-body text-[10px] tracking-[0.25em] uppercase text-foreground/80">
                À venir
              </span>
              <span className="absolute bottom-3 left-3 inline-flex items-center gap-1.5 font-body text-xs tracking-[0.15em] uppercase text-white drop-shadow">
                <MapPin className="w-3.5 h-3.5" /> {s.lieu}
              </span>
            </div>
            <div className="flex-1 flex flex-col p-6">
              <h3 className="font-display text-2xl text-foreground leading-tight mb-1">{s.titre}</h3>
              <p className="font-display italic text-base text-bordeaux mb-3">{s.theme}</p>
              <p className="font-body text-xs text-muted-foreground mb-3">
                {s.saison} · {s.format}
              </p>
              <p className="font-body text-sm leading-relaxed text-foreground/80 mb-6 flex-1">{s.description}</p>
              <BoutonInteret sejour={s} />
            </div>
          </article>
        ))}
      </div>
    </section>
  );
};

const CommentCaMarche = () => (
  <section className="px-6 py-20 md:py-28 bg-background">
    <div className="max-w-6xl mx-auto">
      <FadeIn>
        <TitreSection surtitre="Comment ça marche" titre="En quatre étapes" />
      </FadeIn>
      <ol className="grid sm:grid-cols-2 lg:grid-cols-4 gap-8 md:gap-6">
        {etapes.map((e, i) => (
          <FadeIn key={e.titre} delay={i * 0.1}>
            <li className="text-center sm:text-left">
              <span className={`block font-display text-5xl font-light mb-3 ${texteDore}`}>{i + 1}</span>
              <h3 className="font-display text-xl md:text-2xl text-foreground mb-2">{e.titre}</h3>
              <p className="font-body text-sm leading-relaxed text-muted-foreground">{e.texte}</p>
            </li>
          </FadeIn>
        ))}
      </ol>
    </div>
  </section>
);

const Inclus = () => (
  <section className="px-6 pb-20 md:pb-28 bg-background">
    <div className="max-w-4xl mx-auto grid md:grid-cols-[3fr_2fr] gap-5">
      <FadeIn className="p-7 md:p-9 bg-cream border border-[#c9a44c]/30 rounded-sm">
        <h3 className="font-display text-2xl md:text-3xl text-foreground mb-6">Ce qui est inclus</h3>
        <ul className="space-y-3.5">
          {inclus.map((t) => (
            <li key={t} className="flex items-start gap-3 font-body text-sm leading-relaxed text-foreground">
              <Check className="w-4 h-4 mt-0.5 text-[#a8853a] shrink-0" /> {t}
            </li>
          ))}
        </ul>
      </FadeIn>
      <FadeIn delay={0.1} className="p-7 md:p-9 border border-border rounded-sm">
        <h3 className="font-display text-2xl md:text-3xl text-foreground mb-6">Non inclus</h3>
        <ul className="space-y-3.5">
          {nonInclus.map((t) => (
            <li key={t} className="flex items-start gap-3 font-body text-sm leading-relaxed text-muted-foreground">
              <Minus className="w-4 h-4 mt-0.5 shrink-0" /> {t}
            </li>
          ))}
        </ul>
      </FadeIn>
    </div>
  </section>
);

const Faq = () => (
  <section className="px-6 py-20 md:py-28 bg-cream">
    <div className="max-w-3xl mx-auto">
      <FadeIn>
        <TitreSection surtitre="Questions fréquentes" titre="Avant de vous inscrire" />
      </FadeIn>
      <FadeIn className="divide-y divide-bordeaux/15 border-y border-bordeaux/15">
        {questions.map(({ q, r }) => (
          <details key={q} className="group py-5">
            <summary className="flex items-center justify-between gap-6 cursor-pointer list-none [&::-webkit-details-marker]:hidden">
              <span className="font-display text-lg md:text-xl text-foreground">{q}</span>
              <ChevronDown className="w-4 h-4 text-bordeaux shrink-0 transition-transform group-open:rotate-180" />
            </summary>
            <p className="font-body text-sm md:text-base leading-relaxed text-muted-foreground mt-3 pr-8">{r}</p>
          </details>
        ))}
      </FadeIn>
    </div>
  </section>
);

const AppelFinal = () => (
  <section className={`relative overflow-hidden ${fondBordeaux} px-6 py-20 md:py-28`}>
    <Poussiere />
    <CadreDore />
    <FadeIn className="relative max-w-2xl mx-auto text-center">
      <CeintureOrion className="mb-8" />
      <h2 className={`font-display text-4xl md:text-5xl font-light mb-5 ${texteDore}`}>Être parmi les premiers</h2>
      <p className="font-body text-sm md:text-base leading-relaxed text-[#f5ead6]/85 mb-10">
        Inscrivez-vous sur la liste prioritaire : vous recevrez les dates, les lieux et les tarifs avant tout le monde, et
        48 h pour réserver votre place. Sans engagement.
      </p>
      <BoutonDore>Rejoindre la liste prioritaire</BoutonDore>
    </FadeIn>
  </section>
);

/** Page « Séjours Orion » : séjours de conversation en petit groupe, dans des lieux d'exception. */
const Sejours = () => {
  const prochain = sejours.find((s) => s.statut === "ouvert");
  const autres = sejours.filter((s) => s !== prochain);

  return (
    <div className="min-h-screen flex flex-col bg-background">
      <Navbar />
      <main className="flex-1">
        <Hero />
        <Concept />
        {prochain && <ProchainSejour sejour={prochain} />}
        {autres.length > 0 && <AutresSejours liste={autres} />}
        <CommentCaMarche />
        <Inclus />
        <Faq />
        <AppelFinal />
      </main>
      <Footer />
    </div>
  );
};

export default Sejours;
