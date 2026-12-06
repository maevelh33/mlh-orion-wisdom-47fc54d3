import { Youtube, Instagram, Twitch, BookOpen, Calendar, Heart, Sparkles, GraduationCap, ArrowRight } from "lucide-react";
import { Link } from "react-router-dom";
import FadeIn from "@/components/FadeIn";
import Trailer from "@/components/Trailer";
import TikTok from "@/components/icons/TikTok";
import { formation } from "@/data/formation";
import { formatPrice } from "@/lib/shop";
import { useCourse } from "@/shop/useCourse";

const externalLinks = [
  { icon: Youtube, label: "YouTube", desc: "Philosophie, psychologie, littérature", href: "https://www.youtube.com/@mlhorion", external: true },
  { icon: Instagram, label: "Instagram", desc: "Réflexions & coulisses", href: "https://www.instagram.com/mlh.orion", external: true },
  { icon: TikTok, label: "TikTok", desc: "Vidéos courtes", href: "https://www.tiktok.com/@mlhorion", external: true },
  { icon: Twitch, label: "Twitch", desc: "Lives & échanges", href: "https://www.twitch.tv/mlhorion", external: true },
  { icon: Heart, label: "Ko-fi", desc: "Me soutenir par un don", href: "https://ko-fi.com/mlhorion", external: true },
];

const ServicesSection = () => {
  const { course } = useCourse();
  return (
    <section id="services" className="py-24 md:py-32 bg-background">
      <div className="max-w-4xl mx-auto px-6">
        <FadeIn>
          <p className="font-body text-xs tracking-[0.4em] uppercase text-muted-foreground mb-4">
            Retrouvez-moi
          </p>
          <h2 className="font-display text-3xl md:text-5xl font-light text-foreground mb-2">
            Liens & Services
          </h2>
          <div className="w-12 h-px bg-bordeaux mb-12" />
        </FadeIn>

        {/* PRIMARY OFFER — Réserver un appel */}
        <FadeIn delay={0.1}>
          <div className="relative p-8 md:p-14 bg-cream rounded border-2 border-bordeaux/30 shadow-[0_20px_60px_-30px_hsl(var(--bordeaux)/0.4)] text-center mb-16 overflow-hidden">
            <div className="absolute top-4 right-4 inline-flex items-center gap-1.5 font-body text-[10px] tracking-[0.25em] uppercase text-bordeaux">
              <Sparkles className="w-3 h-3" /> Recommandé
            </div>

            <Calendar className="w-7 h-7 text-bordeaux mx-auto mb-5" />
            <h3 className="font-display text-3xl md:text-4xl font-light text-foreground mb-4">
              Réservez un appel personnalisé
            </h3>
            <p className="font-body text-base md:text-lg text-muted-foreground mb-2 max-w-xl mx-auto leading-relaxed">
              Vous souhaitez échanger, obtenir des conseils sur un sujet qui vous tient à cœur,
              poser les questions qui vous préoccupent, ou simplement discuter&nbsp;?
            </p>
            <p className="font-body text-base md:text-lg text-muted-foreground mb-8 max-w-xl mx-auto leading-relaxed">
              Je vous propose des appels sur rendez-vous, dans un cadre confidentiel et bienveillant.
            </p>

            <a
              href="https://tally.so/r/9qdl7p"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-block font-body text-sm tracking-[0.2em] uppercase px-10 py-4 bg-bordeaux text-primary-foreground hover:bg-bordeaux/90 active:scale-[0.97] transition-all"
            >
              Prendre rendez-vous
            </a>

            <p className="font-body text-xs tracking-[0.15em] uppercase text-muted-foreground/80 mt-5">
              50&nbsp;€ / heure · paiement sécurisé
            </p>
          </div>
        </FadeIn>

        {/* Formation — mise en avant */}
        <FadeIn delay={0.15}>
          <div className="mb-6 bg-cream border border-border rounded overflow-hidden grid md:grid-cols-[1.1fr_1fr]">
            <div className="p-5 md:p-6 md:pr-0 flex items-center">
              <div className="w-full">
                <Trailer youtubeId={formation.trailerYoutubeId} title={`Bande-annonce — ${formation.title}`} />
              </div>
            </div>
            <div className="p-7 md:p-9">
              <p className="inline-flex items-center gap-2 font-body text-[10px] tracking-[0.3em] uppercase text-bordeaux mb-3">
                <GraduationCap className="w-4 h-4" /> Formation en ligne
              </p>
              <h3 className="font-display text-2xl md:text-3xl font-light text-foreground mb-2">{formation.title}</h3>
              <p className="font-body text-sm text-muted-foreground leading-relaxed mb-4">{formation.tagline}</p>
              <p className="inline-block mb-5 px-2.5 py-1 border border-bordeaux/30 rounded-sm font-body text-[10px] tracking-[0.2em] uppercase text-bordeaux">
                {formation.niveau}
              </p>
              <ul className="space-y-2 mb-6">
                {formation.benefits.map((b) => (
                  <li key={b.text} className="flex items-start gap-2.5 font-body text-sm text-foreground leading-snug">
                    <b.icon className="w-4 h-4 text-bordeaux mt-0.5 shrink-0" />
                    {b.text}
                  </li>
                ))}
              </ul>
              <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
                <Link
                  to="/formation"
                  className="group inline-flex items-center gap-2 font-body text-xs tracking-[0.2em] uppercase px-6 py-3 bg-bordeaux text-primary-foreground hover:bg-bordeaux/90 active:scale-[0.97] transition-all"
                >
                  Découvrir la formation <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-1" />
                </Link>
                <p className="font-body text-sm text-muted-foreground">
                  <span className="font-display text-xl text-foreground">{formatPrice(course?.price_cents ?? 22500)}</span> · accès à vie
                </p>
              </div>
            </div>
          </div>
        </FadeIn>

        {/* Livres */}
        <FadeIn delay={0.2}>
          <Link
            to="/livres"
            className="mb-6 flex items-center gap-5 p-7 bg-card border border-border rounded hover:border-bordeaux/40 transition-colors group"
          >
            <BookOpen className="w-5 h-5 shrink-0 text-muted-foreground group-hover:text-bordeaux transition-colors" />
            <div>
              <h3 className="font-display text-xl font-medium text-foreground mb-1">Livres</h3>
              <p className="font-body text-sm text-muted-foreground">Découvrir mes ouvrages et essais</p>
            </div>
          </Link>
        </FadeIn>

        {/* Other links */}
        <div className="grid sm:grid-cols-2 lg:grid-cols-5 gap-4">
          {externalLinks.map((link, i) => (
            <FadeIn key={link.label} delay={0.25 + i * 0.08} className="sm:last:col-span-2 lg:last:col-span-1">
              <a
                href={link.href}
                target="_blank"
                rel="noopener noreferrer"
                className="block h-full p-6 bg-card border border-border rounded hover:border-bordeaux/40 transition-colors group"
              >
                <link.icon className="w-5 h-5 text-muted-foreground group-hover:text-bordeaux transition-colors mb-4" />
                <h3 className="font-display text-lg font-medium text-foreground mb-1">{link.label}</h3>
                <p className="font-body text-sm text-muted-foreground">{link.desc}</p>
              </a>
            </FadeIn>
          ))}
        </div>
      </div>
    </section>
  );
};

export default ServicesSection;
