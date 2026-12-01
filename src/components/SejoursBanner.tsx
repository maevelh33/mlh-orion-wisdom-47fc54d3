import { Link } from "react-router-dom";
import { ArrowRight } from "lucide-react";
import FadeIn from "@/components/FadeIn";
import { CadreDore, CeintureOrion, Poussiere, Separateur, fondBordeaux, texteDore } from "@/components/SejoursDecor";
import { signature } from "@/data/sejours";

/** Bandeau de l'accueil qui mène à la page Séjours Orion. */
const SejoursBanner = () => (
  <section className="px-4 md:px-6 pt-16 md:pt-24 bg-background">
    <FadeIn className="max-w-6xl mx-auto">
      <Link
        to="/sejours"
        className={`group relative block overflow-hidden rounded-lg shadow-2xl ${fondBordeaux} px-8 py-16 md:py-20 text-center`}
      >
        <Poussiere />
        <CadreDore />
        <div className="relative">
          <p className="font-body text-[10px] md:text-xs tracking-[0.4em] uppercase text-[#c9a44c] mb-6">Nouveau</p>
          <CeintureOrion className="mb-7" />
          <h2 className={`font-display font-light uppercase tracking-[0.18em] text-4xl sm:text-5xl md:text-7xl leading-none ${texteDore}`}>
            Séjours <span className="whitespace-nowrap">Orion</span>
          </h2>
          <Separateur className="my-6 md:my-7" />
          <p className="font-display italic text-lg md:text-2xl text-[#f5ead6] max-w-xl mx-auto mb-3">{signature}</p>
          <p className="font-body text-xs md:text-sm leading-relaxed text-[#f5ead6]/70 mb-9">
            Petits groupes · Aucun prérequis
            <br />
            Premier séjour : hiver 2027
          </p>
          <span className="inline-flex items-center gap-3 whitespace-nowrap font-body text-[11px] md:text-sm tracking-[0.15em] sm:tracking-[0.25em] uppercase px-6 sm:px-8 py-4 bg-[#c9a44c] text-[#2b0a12] group-hover:bg-[#e0c27a] transition-colors">
            Découvrir les séjours
            <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-1" />
          </span>
        </div>
      </Link>
    </FadeIn>
  </section>
);

export default SejoursBanner;
