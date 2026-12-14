import { useEffect, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ArrowLeft, BedDouble, CalendarDays, Crown, MapPin, Phone, Users, X } from "lucide-react";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import FadeIn from "@/components/FadeIn";
import {
  BoutonDore,
  CadreDore,
  CeintureOrion,
  Floute,
  PastilleConfirmer,
  Poussiere,
  Separateur,
  TitreSection,
  Visuel,
  fondBordeaux,
  texteDore,
} from "@/components/SejoursDecor";
import { appelDecouverte, sejoursParDefaut } from "@/data/sejours";
import { dateLongue, heureAppel, inscriptionsCloses, jourAppel, phaseInscriptions, PRIORITE_HEURES, lignes, paragraphes, prixSejour, type ChambrePublique, type PhotoPublique, type SejourDetail as Detail } from "@/lib/sejours";
import { supabase } from "@/lib/supabase";
import { photoUrl } from "@/lib/sejoursPhotos";
import { useSejour } from "@/shop/useSejours";
import { Inclus } from "./Sejours";
import NotFound from "./NotFound";

/** Sans base de données (aperçu), la page s'affiche avec la carte par défaut, tout à confirmer. */
const parDefaut = (id: string | undefined): Detail | null => {
  const carte = sejoursParDefaut.find((s) => s.id === id);
  return carte ? { ...carte, presentation: "", lieu: null, dates: null, date_limite_inscription: null, participants_min: null, ouverture_inscriptions: null, photos: [], chambres: [], activites: [] } : null;
};

/** On peut réserver son appel maintenant (y compris pendant l'accès prioritaire : la page d'appel vérifie la liste). */
const appelPossible = (sejour: Detail) =>
  sejour.statut === "ouvert" && !inscriptionsCloses(sejour.date_limite_inscription) && phaseInscriptions(sejour.ouverture_inscriptions).phase !== "avant";

const lienAppel = (sejour: Detail) => `/sejours/${sejour.id}/appel`;

/** Relance au fil de la page : une phrase et le bouton d'appel. */
const RelanceAppel = ({ sejour, question, fond = "bg-background" }: { sejour: Detail; question: string; fond?: string }) =>
  appelPossible(sejour) ? (
    <section className={`px-6 pb-16 md:pb-24 ${fond}`}>
      <FadeIn className="max-w-2xl mx-auto text-center border-y border-[#c9a44c]/40 py-8 md:py-10">
        <p className="font-display italic text-xl md:text-2xl text-foreground">{question}</p>
        <p className="mt-2 mb-6 font-body text-sm text-muted-foreground">Réservez un appel découverte : 15 minutes, gratuit et sans engagement.</p>
        <BoutonDore to={lienAppel(sejour)}>
          <Phone className="w-4 h-4" /> Réserver mon appel gratuit
        </BoutonDore>
      </FadeIn>
    </section>
  ) : null;

/** Bouton flottant : visible pendant la lecture, caché sur le haut de page et sur l'appel final. */
const AppelFlottant = ({ sejour, visible }: { sejour: Detail; visible: boolean }) =>
  appelPossible(sejour) ? (
    <Link
      to={lienAppel(sejour)}
      aria-hidden={!visible}
      tabIndex={visible ? 0 : -1}
      className={`fixed z-40 bottom-4 right-4 left-4 sm:left-auto inline-flex items-center justify-center gap-2 px-5 py-3.5 rounded-full bg-[#c9a44c] text-[#2b0a12] font-body text-[11px] tracking-[0.2em] uppercase shadow-[0_10px_30px_rgba(43,10,18,0.35)] hover:bg-[#e0c27a] transition-all duration-300 ${
        visible ? "opacity-100 translate-y-0" : "opacity-0 translate-y-4 pointer-events-none"
      }`}
    >
      <Phone className="w-4 h-4" /> Appel gratuit · 15 min
    </Link>
  ) : null;

const Hero = ({ sejour }: { sejour: Detail }) => (
  <section className={`relative overflow-hidden ${fondBordeaux} px-6 pt-32 pb-20 md:pt-40 md:pb-28`}>
    <Poussiere />
    <CadreDore />
    <FadeIn className="relative max-w-4xl mx-auto text-center">
      <Link
        to="/sejours"
        className="inline-flex items-center gap-2 mb-10 font-body text-[10px] md:text-xs tracking-[0.3em] uppercase text-[#e0c27a]/90 hover:text-[#f6e3a8]"
      >
        <ArrowLeft className="w-3.5 h-3.5" /> Tous les séjours
      </Link>
      <CeintureOrion className="mb-8" />
      <h1 className={`font-display font-light text-4xl sm:text-5xl md:text-7xl leading-tight ${texteDore}`}>{sejour.titre}</h1>
      {sejour.sous_titre && <p className="mt-5 font-display italic text-xl md:text-2xl text-[#f5ead6]/95">{sejour.sous_titre}</p>}
      <Separateur className="my-8" />
      <ul className="flex flex-wrap justify-center gap-x-7 gap-y-3 font-body text-xs md:text-sm text-[#f5ead6]/85">
        <li className="inline-flex items-center gap-2">
          <MapPin className="w-4 h-4 text-[#c9a44c]" /> {sejour.lieu ?? <Floute>Lieu dévoilé bientôt</Floute>}
        </li>
        <li className="inline-flex items-center gap-2">
          <CalendarDays className="w-4 h-4 text-[#c9a44c]" /> {sejour.dates ?? <Floute>Dates à venir</Floute>}
        </li>
        <li className="inline-flex items-center gap-2">
          <Users className="w-4 h-4 text-[#c9a44c]" /> 6 à 10 personnes{sejour.format ? ` · ${sejour.format}` : ""}
        </li>
      </ul>
      {sejour.statut === "ouvert" && inscriptionsCloses(sejour.date_limite_inscription) && (
        <p className="mt-8 inline-block px-3 py-1.5 border border-[#c9a44c]/60 font-body text-[10px] tracking-[0.3em] uppercase text-[#e0c27a]">
          Inscriptions closes
        </p>
      )}
      {sejour.statut === "ouvert" && !inscriptionsCloses(sejour.date_limite_inscription) && phaseInscriptions(sejour.ouverture_inscriptions).phase === "avant" && (
        <p className="mt-8 inline-block px-3 py-1.5 border border-[#c9a44c]/60 font-body text-[10px] tracking-[0.3em] uppercase text-[#e0c27a]">
          Ouverture des inscriptions le {jourAppel(sejour.ouverture_inscriptions!)} à {heureAppel(sejour.ouverture_inscriptions!)}
        </p>
      )}
      {sejour.statut === "ouvert" && !inscriptionsCloses(sejour.date_limite_inscription) && phaseInscriptions(sejour.ouverture_inscriptions).phase === "prioritaire" && (
        <p className="mt-8 inline-flex items-center gap-2 px-3 py-1.5 border border-[#c9a44c]/60 font-body text-[10px] tracking-[0.3em] uppercase text-[#e0c27a]">
          <span className="w-1.5 h-1.5 rounded-full bg-[#e0c27a] animate-pulse" /> Accès prioritaire · ouverture à tous le{" "}
          {jourAppel(phaseInscriptions(sejour.ouverture_inscriptions).ouvertATous!)}
        </p>
      )}
      {sejour.statut === "ouvert" && !inscriptionsCloses(sejour.date_limite_inscription) && phaseInscriptions(sejour.ouverture_inscriptions).phase === "tous" && (
        <p className="mt-8 inline-flex items-center gap-2 px-3 py-1.5 border border-[#c9a44c]/60 font-body text-[10px] tracking-[0.3em] uppercase text-[#e0c27a]">
          <span className="w-1.5 h-1.5 rounded-full bg-[#e0c27a] animate-pulse" /> Inscriptions ouvertes
          {sejour.date_limite_inscription ? ` jusqu'au ${dateLongue(sejour.date_limite_inscription)}` : " · Places limitées"}
        </p>
      )}
      {appelPossible(sejour) && (
        <div className="mt-10">
          <BoutonDore to={lienAppel(sejour)}>
            <Phone className="w-4 h-4" /> Réserver mon appel gratuit
          </BoutonDore>
          <p className="mt-3 font-body text-[11px] tracking-[0.2em] uppercase text-[#f5ead6]/70">15 minutes · sans engagement</p>
        </div>
      )}
      {sejour.statut === "complet" && (
        <p className="mt-8 inline-block px-3 py-1.5 border border-[#c9a44c]/60 font-body text-[10px] tracking-[0.3em] uppercase text-[#e0c27a]">Complet</p>
      )}
    </FadeIn>
  </section>
);

const Galerie = ({ sejour, ouvrir }: { sejour: Detail; ouvrir: (p: PhotoPublique) => void }) => {
  const photos = sejour.photos;
  // Sans photo : trois images floues aux couleurs du séjour.
  const cases = photos.length ? photos : [0, 1, 2].map((i) => ({ id: `vide-${i}`, path: "", confirmee: false, legende: null }));
  return (
    <section className="px-4 md:px-6 py-14 md:py-20 bg-background">
      <FadeIn className="max-w-6xl mx-auto">
        <div className={`grid gap-2 md:gap-3 ${cases.length > 1 ? "md:grid-cols-4 md:grid-rows-2" : ""} md:h-[520px]`}>
          {cases.slice(0, 5).map((p, i) => {
            const cliquable = p.confirmee && p.path;
            // Grande photo à gauche, les suivantes se partagent la droite (jusqu'à 4).
            const n = cases.length;
            const classe =
              i === 0
                ? n > 1
                  ? "md:col-span-2 md:row-span-2"
                  : ""
                : n === 2
                  ? "md:col-span-2 md:row-span-2"
                  : n === 3 || (n === 4 && i === 1)
                    ? "md:col-span-2"
                    : "";
            return (
              <button
                key={p.id}
                type="button"
                disabled={!cliquable}
                onClick={() => cliquable && ouvrir(p)}
                className={`relative h-56 sm:h-72 md:h-auto overflow-hidden rounded-sm ${i > 0 ? "hidden sm:block" : ""} ${classe} ${cliquable ? "cursor-zoom-in" : "cursor-default"}`}
                aria-label={cliquable ? `Agrandir la photo${p.legende ? ` : ${p.legende}` : ""}` : undefined}
              >
                <Visuel src={photoUrl(p.path)} confirmee={p.confirmee} ambiance={sejour.ambiance} alt={p.legende ?? sejour.titre} className="absolute inset-0" />
                {!p.confirmee && (
                  <span className="absolute top-3 left-3">
                    <PastilleConfirmer />
                  </span>
                )}
                {i === 4 && photos.length > 5 && (
                  <span className="absolute inset-0 flex items-center justify-center bg-black/45 font-body text-sm tracking-[0.2em] uppercase text-white">
                    + {photos.length - 5} photos
                  </span>
                )}
              </button>
            );
          })}
        </div>
        {!photos.length && <p className="mt-4 text-center font-body text-sm text-muted-foreground">Les photos du lieu seront dévoilées très bientôt.</p>}
        {photos.length > 1 && (
          <div className="sm:hidden mt-2 flex gap-2 overflow-x-auto [scrollbar-width:none]">
            {photos.slice(1).map((p) => (
              <button key={p.id} type="button" disabled={!p.confirmee} onClick={() => p.confirmee && ouvrir(p)} className="relative shrink-0 w-28 h-20 rounded-sm overflow-hidden">
                <Visuel src={photoUrl(p.path)} confirmee={p.confirmee} ambiance={sejour.ambiance} className="absolute inset-0" />
              </button>
            ))}
          </div>
        )}
      </FadeIn>
    </section>
  );
};

const Visionneuse = ({ photos, photo, fermer, changer }: { photos: PhotoPublique[]; photo: PhotoPublique; fermer: () => void; changer: (p: PhotoPublique) => void }) => {
  const visibles = photos.filter((p) => p.confirmee);
  const index = visibles.findIndex((p) => p.id === photo.id);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") fermer();
      if (e.key === "ArrowRight") changer(visibles[(index + 1) % visibles.length]);
      if (e.key === "ArrowLeft") changer(visibles[(index - 1 + visibles.length) % visibles.length]);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [index, visibles, fermer, changer]);
  return (
    <div role="dialog" aria-modal="true" aria-label="Photo du séjour" className="fixed inset-0 z-[60] bg-black/90 flex items-center justify-center p-4" onClick={fermer}>
      <button type="button" onClick={fermer} aria-label="Fermer" className="absolute top-4 right-4 p-2 text-white/80 hover:text-white">
        <X className="w-6 h-6" />
      </button>
      <figure className="max-w-5xl w-full" onClick={(e) => e.stopPropagation()}>
        <img src={photoUrl(photo.path) ?? ""} alt={photo.legende ?? ""} className="w-full max-h-[80vh] object-contain" />
        {photo.legende && <figcaption className="mt-3 text-center font-display italic text-lg text-white/85">{photo.legende}</figcaption>}
        {visibles.length > 1 && (
          <p className="mt-2 text-center font-body text-xs text-white/50">
            {index + 1} / {visibles.length} · flèches du clavier pour naviguer
          </p>
        )}
      </figure>
    </div>
  );
};

const Presentation = ({ sejour }: { sejour: Detail }) => {
  const texte = paragraphes(sejour.presentation);
  const intro = texte.length ? texte : [sejour.resume].filter(Boolean);
  if (!intro.length) return null;
  return (
    <section className="px-6 pb-16 md:pb-24 bg-background">
      <FadeIn className="max-w-3xl mx-auto text-center">
        <TitreSection surtitre="Le séjour" titre="L'esprit du lieu" />
        {intro.map((p) => (
          <p key={p} className="font-display text-lg md:text-xl text-foreground/85 leading-relaxed mb-5 whitespace-pre-line">
            {p}
          </p>
        ))}
      </FadeIn>
    </section>
  );
};

const Programme = ({ sejour }: { sejour: Detail }) => {
  if (!sejour.activites.length) return null;
  return (
    <section className="px-6 py-20 md:py-28 bg-cream">
      <div className="max-w-3xl mx-auto">
        <FadeIn>
          <TitreSection surtitre="Le programme" titre="Les activités" />
        </FadeIn>
        <ol className="relative border-l border-[#c9a44c]/40 ml-2 space-y-10">
          {sejour.activites.map((a, i) => (
            <FadeIn key={a.id} delay={Math.min(i, 4) * 0.06}>
              <li className="relative pl-8">
                <span className="absolute -left-[5px] top-1.5 w-2.5 h-2.5 rotate-45 bg-[#c9a44c]" aria-hidden="true" />
                {a.moment && <p className="font-body text-[10px] md:text-xs tracking-[0.3em] uppercase text-[#a8853a] mb-1.5">{a.moment}</p>}
                {a.confirmee ? (
                  <>
                    <h3 className="font-display text-xl md:text-2xl text-foreground">{a.titre}</h3>
                    {a.description && <p className="mt-1.5 font-body text-sm leading-relaxed text-muted-foreground whitespace-pre-line">{a.description}</p>}
                  </>
                ) : (
                  <>
                    <h3 className="font-display text-xl md:text-2xl text-foreground">
                      <Floute>Une activité bientôt dévoilée</Floute>
                    </h3>
                    <p className="mt-1.5 font-body text-sm text-muted-foreground">
                      <Floute>Les détails de ce moment seront annoncés prochainement.</Floute>
                    </p>
                  </>
                )}
              </li>
            </FadeIn>
          ))}
        </ol>
      </div>
    </section>
  );
};

const CarteChambre = ({ chambre, ambiance }: { chambre: ChambrePublique; ambiance: string[] }) => {
  const vip = chambre.vip;
  const ok = chambre.confirmee;
  const complete = !!chambre.complete;
  const avantages = lignes(chambre.avantages);
  return (
    <article
      className={`relative flex flex-col overflow-hidden rounded-sm ${
        vip ? `${fondBordeaux} border border-[#c9a44c]/50 text-[#f5ead6] shadow-xl` : "bg-background border border-border"
      }`}
    >
      <div className="relative">
        <div className={complete ? "grayscale-[60%] opacity-80" : ""}>
          <Visuel src={photoUrl(chambre.photo_path)} confirmee={ok} ambiance={ambiance} alt={chambre.nom} className="h-44" />
        </div>
        {complete && (
          <div className="absolute inset-x-0 top-1/2 -translate-y-1/2 py-2.5 bg-[#2b0a12]/85 backdrop-blur-[2px] border-y border-[#c9a44c]/60 text-center">
            <p className="font-body text-xs tracking-[0.4em] uppercase text-[#f6e3a8]">Complet</p>
            <p className="font-display italic text-sm text-[#f5ead6]/80">Cette chambre n'est plus disponible</p>
          </div>
        )}
        {!ok && (
          <span className="absolute top-3 left-3">
            <PastilleConfirmer />
          </span>
        )}
        {vip && (
          <span className="absolute top-3 right-3 inline-flex items-center gap-1.5 px-2.5 py-1 bg-[#c9a44c] text-[#2b0a12] font-body text-[10px] tracking-[0.25em] uppercase">
            <Crown className="w-3 h-3" /> VIP
          </span>
        )}
      </div>
      <div className="flex-1 flex flex-col p-6">
        <h3 className={`font-display text-2xl leading-tight mb-2 ${vip ? texteDore : "text-foreground"}`}>{chambre.nom}</h3>
        <p className={`flex flex-wrap gap-x-4 gap-y-1 font-body text-xs mb-4 ${vip ? "text-[#f5ead6]/75" : "text-muted-foreground"}`}>
          <span className="inline-flex items-center gap-1.5">
            <BedDouble className="w-3.5 h-3.5" /> {ok ? chambre.couchage || "Couchage précisé à l'appel" : <Floute>2 lits simples</Floute>}
          </span>
          {ok && chambre.places && (
            <span className="inline-flex items-center gap-1.5">
              <Users className="w-3.5 h-3.5" /> {chambre.places} {chambre.places > 1 ? "places" : "place"}
            </span>
          )}
        </p>
        <p className={`font-body text-sm leading-relaxed mb-4 whitespace-pre-line ${vip ? "text-[#f5ead6]/85" : "text-foreground/80"}`}>
          {ok ? chambre.description : <Floute>Une description détaillée de la chambre, de sa vue et de son confort.</Floute>}
        </p>
        {ok && avantages.length > 0 && (
          <ul className="space-y-1.5 mb-4">
            {avantages.map((a) => (
              <li key={a} className={`flex items-start gap-2 font-body text-sm ${vip ? "text-[#f5ead6]/90" : "text-foreground/80"}`}>
                <span className="text-[#c9a44c]" aria-hidden="true">
                  ✦
                </span>
                {a}
              </li>
            ))}
          </ul>
        )}
        <div className={`mt-auto pt-4 border-t ${vip ? "border-[#c9a44c]/30" : "border-border"} ${complete ? "opacity-60" : ""}`}>
          <p className={`font-display text-3xl font-light ${vip ? "text-[#f6e3a8]" : "text-foreground"}`}>
            {ok && chambre.prix_cents != null ? prixSejour(chambre.prix_cents) : <Floute>0 000 €</Floute>}
          </p>
          <p className={`font-body text-xs ${vip ? "text-[#f5ead6]/65" : "text-muted-foreground"}`}>
            {ok && chambre.prix_cents != null ? "par personne, pour le séjour" : "Tarif communiqué prochainement"}
          </p>
          {ok && chambre.prix_duo_cents != null && (
            <p className={`mt-3 inline-flex items-baseline gap-2 font-body text-sm ${vip ? "text-[#f5ead6]/90" : "text-foreground/80"}`}>
              <span className="text-[10px] tracking-[0.25em] uppercase text-[#c9a44c]">Offre Duo</span>
              <span className={`font-display text-xl ${vip ? "text-[#f6e3a8]" : "text-foreground"}`}>{prixSejour(chambre.prix_duo_cents)}</span>
              <span className={`text-xs ${vip ? "text-[#f5ead6]/65" : "text-muted-foreground"}`}>pour deux</span>
            </p>
          )}
        </div>
      </div>
    </article>
  );
};

const Chambres = ({ sejour }: { sejour: Detail }) => {
  if (!sejour.chambres.length) return null;
  const classiques = sejour.chambres.filter((c) => !c.vip);
  const vip = sejour.chambres.filter((c) => c.vip);
  const grille = (n: number) => `grid gap-5 ${n === 1 ? "max-w-md mx-auto" : n === 2 ? "md:grid-cols-2 max-w-3xl mx-auto" : "md:grid-cols-2 lg:grid-cols-3"}`;
  return (
    <section className="px-6 py-20 md:py-28 bg-background">
      <div className="max-w-6xl mx-auto">
        <FadeIn>
          <TitreSection surtitre="Chambres et tarifs" titre="Où vous dormirez" />
        </FadeIn>
        {classiques.length > 0 && (
          <FadeIn className={grille(classiques.length)}>
            {classiques.map((c) => (
              <CarteChambre key={c.id} chambre={c} ambiance={sejour.ambiance} />
            ))}
          </FadeIn>
        )}
        {vip.length > 0 && (
          <FadeIn className="mt-16">
            <div className="text-center mb-8">
              <p className="inline-flex items-center gap-2 font-body text-[10px] md:text-xs tracking-[0.4em] uppercase text-[#a8853a]">
                <Crown className="w-4 h-4" /> Catégorie VIP
              </p>
              <p className="mt-2 font-display italic text-lg text-muted-foreground">Les plus belles chambres, et quelques attentions en plus.</p>
            </div>
            <div className={grille(vip.length)}>
              {vip.map((c) => (
                <CarteChambre key={c.id} chambre={c} ambiance={sejour.ambiance} />
              ))}
            </div>
          </FadeIn>
        )}
        <p className="mt-10 text-center font-body text-xs text-muted-foreground">
          Prix par personne pour l'ensemble du séjour
          {sejour.chambres.some((c) => c.prix_duo_cents != null) && " ; l'offre Duo est le prix total pour deux personnes qui partagent la chambre"}. Repas et
          transport non compris.
        </p>
      </div>
    </section>
  );
};

const AppelCta = ({ sejour }: { sejour: Detail }) => (
  <section className={`relative overflow-hidden ${fondBordeaux} px-6 py-20 md:py-28`}>
    <Poussiere />
    <CadreDore />
    <FadeIn className="relative max-w-2xl mx-auto text-center">
      <CeintureOrion className="mb-8" />
      <h2 className={`font-display text-4xl md:text-5xl font-light mb-6 ${texteDore}`}>{appelDecouverte.titre}</h2>
      <p className="font-body text-sm md:text-base leading-relaxed text-[#f5ead6]/85 mb-6">{appelDecouverte.texte}</p>
      <p className="flex flex-wrap justify-center gap-x-5 gap-y-2 mb-10 font-body text-[11px] tracking-[0.2em] uppercase text-[#e0c27a]">
        <span>15 minutes</span>
        <span aria-hidden="true">·</span>
        <span>100 % gratuit</span>
        <span aria-hidden="true">·</span>
        <span>Sans engagement</span>
      </p>
      {sejour.statut === "envisage" ? (
        <p className="font-display italic text-xl text-[#f5ead6]">Les inscriptions ne sont pas encore ouvertes.</p>
      ) : sejour.statut === "complet" ? (
        <p className="font-display italic text-xl text-[#f5ead6]">Ce séjour est complet. Les prochaines dates seront annoncées sur la page Séjours.</p>
      ) : inscriptionsCloses(sejour.date_limite_inscription) ? (
        <p className="font-display italic text-xl text-[#f5ead6]">Les inscriptions à ce séjour sont closes. Les prochaines dates seront annoncées sur la page Séjours.</p>
      ) : phaseInscriptions(sejour.ouverture_inscriptions).phase === "avant" ? (
        <p className="font-display italic text-xl text-[#f5ead6]">
          Les inscriptions ouvrent le {jourAppel(sejour.ouverture_inscriptions!)} à {heureAppel(sejour.ouverture_inscriptions!)}, d'abord pour la liste prioritaire.
        </p>
      ) : (
        <>
          {phaseInscriptions(sejour.ouverture_inscriptions).phase === "prioritaire" && (
            <p className="mb-6 font-body text-sm text-[#f5ead6]/85">
              Pendant {PRIORITE_HEURES} h, les inscriptions sont réservées à la liste prioritaire. Elles ouvrent à tous le{" "}
              {jourAppel(phaseInscriptions(sejour.ouverture_inscriptions).ouvertATous!)} à {heureAppel(phaseInscriptions(sejour.ouverture_inscriptions).ouvertATous!)}.
            </p>
          )}
          <BoutonDore to={lienAppel(sejour)}>
            <Phone className="w-4 h-4" /> Ça m'intéresse
          </BoutonDore>
          {(sejour.date_limite_inscription || sejour.participants_min) && (
            <p className="mt-8 font-body text-xs leading-relaxed text-[#f5ead6]/70">
              {sejour.date_limite_inscription && <>Inscriptions jusqu'au {dateLongue(sejour.date_limite_inscription)}. </>}
              {sejour.participants_min && (
                <>
                  Le séjour est confirmé à partir de {sejour.participants_min} participants ; s'il n'a pas lieu, tout vous est remboursé.
                </>
              )}
            </p>
          )}
        </>
      )}
    </FadeIn>
  </section>
);

/** Page d'un séjour : photos, programme, chambres et tarifs, puis l'appel découverte. */
const SejourDetail = () => {
  const { id } = useParams();
  const query = useSejour(id);
  const sejour = supabase ? query.data : parDefaut(id);
  const [photo, setPhoto] = useState<PhotoPublique | null>(null);
  // Le bouton flottant apparaît une fois le haut de page passé, et s'efface sur l'appel final.
  const haut = useRef<HTMLDivElement>(null);
  const fin = useRef<HTMLDivElement>(null);
  const [vus, setVus] = useState({ haut: true, fin: false });
  useEffect(() => {
    if (!haut.current || !fin.current) return;
    const obs = new IntersectionObserver((entrees) =>
      setVus((v) => {
        const n = { ...v };
        for (const e of entrees)
          // « fin » reste vrai une fois l'appel final atteint ou dépassé (pied de page).
          n[e.target === haut.current ? "haut" : "fin"] = e.isIntersecting || (e.target === fin.current && e.boundingClientRect.top < 0);
        return n;
      }),
    );
    obs.observe(haut.current);
    obs.observe(fin.current);
    return () => obs.disconnect();
  }, [sejour]);

  useEffect(() => {
    if (sejour) document.title = `${sejour.titre} — Séjours Orion | MLH.ORION`;
  }, [sejour]);

  if (supabase && query.isLoading) return <div className="min-h-screen bg-background" />;
  // Inscriptions fermées : la page n'existe pas pour les visiteurs (la base ne la renvoie qu'à l'administratrice).
  if (!sejour || (!supabase && sejour.statut === "envisage")) return <NotFound />;

  return (
    <div className="min-h-screen flex flex-col bg-background">
      <Navbar />
      <main className="flex-1">
        {sejour.statut === "envisage" && (
          <p className="fixed bottom-4 inset-x-4 z-40 mx-auto max-w-xl px-4 py-3 bg-foreground text-background font-body text-xs text-center rounded-sm shadow-xl">
            Aperçu administratrice : inscriptions fermées. Les visiteurs ne voient ni cette page ni le bouton d'appel.
          </p>
        )}
        <div ref={haut}>
          <Hero sejour={sejour} />
        </div>
        <Galerie sejour={sejour} ouvrir={setPhoto} />
        <Presentation sejour={sejour} />
        <RelanceAppel sejour={sejour} question="Ce lieu vous appelle ?" />
        <Programme sejour={sejour} />
        <Chambres sejour={sejour} />
        {sejour.chambres.some((c) => !c.complete) && <RelanceAppel sejour={sejour} question="Une chambre vous intéresse ?" />}
        <section className="px-6 pb-20 md:pb-28 bg-background">
          <Inclus />
        </section>
        <div ref={fin}>
          <AppelCta sejour={sejour} />
        </div>
      </main>
      <Footer />
      {sejour.statut !== "envisage" && <AppelFlottant sejour={sejour} visible={!vus.haut && !vus.fin && !photo} />}
      {photo && <Visionneuse photos={sejour.photos} photo={photo} fermer={() => setPhoto(null)} changer={setPhoto} />}
    </div>
  );
};

export default SejourDetail;
