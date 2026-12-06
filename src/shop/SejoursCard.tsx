import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { CalendarDays, Check, Clock, MapPin, MessageCircle, Moon, Phone, Sparkles } from "lucide-react";
import FadeIn from "@/components/FadeIn";
import { PRIORITE_HEURES, SOLDE_JOURS_AVANT, dateLimiteSolde, dateLongue, heureAppel, jourAppel, prixSejour, type MaReservation, type MesSejours, type MonAppel } from "@/lib/sejours";
import { supabase } from "@/lib/supabase";

const lienClass =
  "inline-flex items-center justify-center gap-2 font-body text-xs tracking-[0.2em] uppercase px-5 py-2.5 transition-colors";
const lienPrincipal = `${lienClass} bg-bordeaux text-primary-foreground hover:bg-bordeaux/90`;
const lienSecondaire = `${lienClass} border border-border text-foreground hover:border-bordeaux hover:text-bordeaux`;

const Etiquette = ({ children, ton = "neutre" }: { children: React.ReactNode; ton?: "ok" | "attente" | "neutre" | "alerte" }) => (
  <span
    className={`inline-flex items-center gap-1.5 px-2.5 py-1 font-body text-[10px] tracking-[0.2em] uppercase rounded-sm ${
      ton === "ok"
        ? "bg-vert-antique/15 text-vert-antique"
        : ton === "attente"
          ? "bg-[#c9a44c]/15 text-[#8a6c2c]"
          : ton === "alerte"
            ? "bg-bordeaux/10 text-bordeaux"
            : "bg-muted text-muted-foreground"
    }`}
  >
    {children}
  </span>
);

/** Où en est le séjour lui-même : confirmé, en attente du minimum, ou annulé. */
const EtatSejour = ({ r }: { r: MaReservation }) => {
  const s = r.sejour;
  if (s.annule)
    return (
      <p className="font-body text-sm text-bordeaux">
        Ce séjour a été annulé, faute d'un nombre suffisant de participants.
        {r.rembourse_cents > 0 && ` Vous avez été remboursé·e de ${prixSejour(r.rembourse_cents)}.`}
      </p>
    );
  if (r.statut === "annulee") return <p className="font-body text-sm text-muted-foreground">Cette réservation a été annulée.</p>;
  if (s.confirme && s.participants_min)
    return (
      <p className="flex items-center gap-2 font-body text-sm text-vert-antique">
        <Check className="w-4 h-4" /> Le séjour est confirmé : il aura bien lieu.
      </p>
    );
  if (!s.confirme && s.participants_min)
    return (
      <p className="font-body text-sm text-muted-foreground">
        Le séjour sera confirmé dès {s.participants_min} participants
        {s.date_limite_inscription ? `, au plus tard le ${dateLongue(s.date_limite_inscription)}` : ""}. S'il n'a pas lieu, tout vous est remboursé.
      </p>
    );
  return null;
};

const CarteReservation = ({ r }: { r: MaReservation }) => {
  const s = r.sejour;
  const expiree = r.statut === "invitee" && new Date(r.expire_le) < new Date();
  const reste = r.prix_cents != null ? Math.max(0, r.prix_cents - r.paye_cents) : 0;
  const lien = r.token ? `/sejours/reserver/${r.token}` : null;
  const limiteSolde = dateLimiteSolde(s.date_debut);
  const etiquette =
    s.annule || r.statut === "annulee" ? (
      <Etiquette>Annulé</Etiquette>
    ) : r.statut === "payee" ? (
      <Etiquette ton="ok">Entièrement réglé</Etiquette>
    ) : r.statut === "acompte" ? (
      <Etiquette ton="attente">Place réservée · solde à régler</Etiquette>
    ) : expiree ? (
      <Etiquette>Lien expiré</Etiquette>
    ) : (
      <Etiquette ton="alerte">À réserver</Etiquette>
    );

  const lignes: [string, string][] =
    r.statut === "invitee"
      ? []
      : [
          ["Chambre", r.chambre ? `${r.chambre}${r.duo ? " · Duo" : ""}` : "—"],
          ["Prix du séjour", r.prix_cents != null ? `${prixSejour(r.prix_cents)}${r.duo ? " pour deux" : ""}` : "—"],
          [
            "Acompte",
            r.acompte_cents != null
              ? `${prixSejour(r.acompte_cents)}${r.acompte_paye_le ? ` · réglé le ${dateLongue(r.acompte_paye_le.slice(0, 10))}` : ""}`
              : "—",
          ],
          ["Déjà réglé", prixSejour(r.paye_cents)],
          ...(r.statut === "acompte" ? [["Reste à régler", prixSejour(reste)] as [string, string]] : []),
          ...(r.statut === "acompte" && reste > 0 && !s.annule
            ? [["Solde à régler", limiteSolde ? `au plus tard le ${dateLongue(limiteSolde)}` : `au plus tard ${SOLDE_JOURS_AVANT} jours avant le séjour`] as [string, string]]
            : []),
          ...(r.rembourse_cents > 0 ? [["Remboursé", prixSejour(r.rembourse_cents)] as [string, string]] : []),
        ];

  return (
    <li className="bg-cream border border-[#c9a44c]/30 rounded-sm overflow-hidden">
      <div className="p-6 md:p-7">
        <div className="flex flex-wrap items-start justify-between gap-3 mb-4">
          <div className="flex gap-4 min-w-0">
            <Moon className="w-7 h-7 text-[#a8853a] shrink-0 mt-1" />
            <div className="min-w-0">
              <Link to={`/sejours/${s.id}`} className="font-display text-2xl text-foreground leading-tight hover:text-bordeaux transition-colors">
                {s.titre}
              </Link>
              {s.sous_titre && <p className="font-display italic text-base text-muted-foreground">{s.sous_titre}</p>}
            </div>
          </div>
          {etiquette}
        </div>

        <ul className="flex flex-wrap gap-x-6 gap-y-2 mb-5 font-body text-sm text-muted-foreground">
          <li className="inline-flex items-center gap-2">
            <CalendarDays className="w-4 h-4 text-[#a8853a]" /> {s.dates ?? "Dates communiquées très bientôt"}
          </li>
          <li className="inline-flex items-center gap-2">
            <MapPin className="w-4 h-4 text-[#a8853a]" /> {s.lieu ?? "Lieu dévoilé très bientôt"}
          </li>
        </ul>

        <div className="mb-5">
          <EtatSejour r={r} />
        </div>

        {r.statut === "invitee" && !s.annule && (
          <p className="font-body text-sm text-foreground mb-5">
            {expiree
              ? "Votre lien pour réserver a expiré. Écrivez-moi pour en recevoir un nouveau."
              : `Suite à notre appel, votre place vous attend : choisissez votre chambre et réglez l'acompte avant le ${jourAppel(r.expire_le)} à ${heureAppel(r.expire_le)}.`}
          </p>
        )}

        {lignes.length > 0 && (
          <dl className="divide-y divide-[#c9a44c]/20 font-body text-sm mb-6">
            {lignes.map(([k, v]) => (
              <div key={k} className="flex justify-between gap-4 py-2.5">
                <dt className="text-muted-foreground">{k}</dt>
                <dd className={`text-right ${k === "Reste à régler" || k === "Solde à régler" ? "text-bordeaux font-medium" : "text-foreground"}`}>{v}</dd>
              </div>
            ))}
          </dl>
        )}

        <div className="flex flex-wrap gap-2">
          {lien && r.statut === "invitee" && !expiree && !s.annule && (
            <Link to={lien} className={lienPrincipal}>
              Choisir ma chambre
            </Link>
          )}
          {lien && r.statut === "acompte" && reste > 0 && !s.annule && (
            <Link to={lien} className={lienPrincipal}>
              Régler le solde · {prixSejour(reste)}
            </Link>
          )}
          {s.whatsapp && (
            <a href={s.whatsapp} target="_blank" rel="noopener noreferrer" className={lienSecondaire}>
              <MessageCircle className="w-4 h-4" /> Groupe WhatsApp
            </a>
          )}
          {lien && (r.statut === "acompte" || r.statut === "payee") && (
            <Link to={lien} className={lienSecondaire}>
              Ma réservation
            </Link>
          )}
        </div>

        {(r.statut === "acompte" || r.statut === "payee") && !s.annule && (
          <p className="mt-5 font-body text-xs text-muted-foreground leading-relaxed">
            {s.whatsapp
              ? ""
              : "Dès que le séjour sera confirmé, le lien du groupe WhatsApp privé des participants apparaîtra ici. "}
            Un empêchement ?{" "}
            <Link to="/cgv" className="underline underline-offset-2 hover:text-foreground">
              Conditions d'annulation
            </Link>{" "}
            ·{" "}
            <Link to="/#contact" className="underline underline-offset-2 hover:text-foreground">
              m'écrire
            </Link>
          </p>
        )}
      </div>
    </li>
  );
};

const LigneAppel = ({ a }: { a: MonAppel }) => (
  <li className="flex gap-4 p-5 bg-background border border-border rounded-sm">
    <Phone className="w-5 h-5 text-[#a8853a] shrink-0 mt-0.5" />
    <div className="font-body text-sm">
      <p className="text-foreground">
        Appel découverte · {a.sejour}
        {a.sejour_id && (
          <Link to={`/sejours/${a.sejour_id}`} className="ml-2 text-xs text-muted-foreground underline underline-offset-2 hover:text-foreground">
            voir le séjour
          </Link>
        )}
      </p>
      <p className="mt-1 inline-flex items-center gap-1.5 text-muted-foreground">
        <Clock className="w-3.5 h-3.5" />
        {a.etat === "prevu" && a.appel_le
          ? `Le ${jourAppel(a.appel_le)} à ${heureAppel(a.appel_le)} : je vous appelle au numéro indiqué.`
          : "Je vous propose un moment très vite, selon vos disponibilités."}
      </p>
    </div>
  </li>
);

/** Séjours Orion dans l'espace client : réservations (rattachées au compte ou à l'e-mail) et appels à venir. */
const SejoursCard = ({ userId }: { userId: string | undefined }) => {
  const mes = useQuery({
    queryKey: ["mes-sejours", userId],
    enabled: Boolean(supabase && userId),
    queryFn: async (): Promise<MesSejours> => {
      const { data, error } = await supabase!.rpc("mes_sejours");
      if (error) throw error;
      return data as MesSejours;
    },
  });
  const reservations = mes.data?.reservations ?? [];
  const appels = mes.data?.appels ?? [];
  const prioritaire = mes.data?.prioritaire ?? false;
  if (!reservations.length && !appels.length && !prioritaire) return null;

  return (
    <FadeIn className="mb-16">
      <h2 className="font-body text-xs tracking-[0.3em] uppercase text-bordeaux mb-6">Mes séjours</h2>
      {prioritaire && (
        <div className="flex gap-4 p-5 mb-4 bg-[radial-gradient(ellipse_at_center,#7a1f33_0%,#5a1626_55%,#3b0d18_100%)] border border-[#c9a44c]/50 rounded-sm">
          <Sparkles className="w-5 h-5 text-[#e0c27a] shrink-0 mt-0.5" />
          <div>
            <p className="font-display text-xl text-[#f6e3a8]">Vous faites partie de la liste prioritaire</p>
            <p className="mt-1 font-body text-sm text-[#f5ead6]/85 leading-relaxed">
              À l'ouverture de chaque séjour, vous avez {PRIORITE_HEURES} h pour réserver votre appel découverte avant tout le monde.{" "}
              <Link to="/sejours" className="underline underline-offset-2 text-[#f6e3a8] hover:text-white">
                Voir les séjours
              </Link>
            </p>
          </div>
        </div>
      )}
      {reservations.length > 0 && (
        <ul className="space-y-4 mb-4">
          {reservations.map((r) => (
            <CarteReservation key={r.id} r={r} />
          ))}
        </ul>
      )}
      {appels.length > 0 && (
        <ul className="space-y-3">
          {appels.map((a) => (
            <LigneAppel key={a.id} a={a} />
          ))}
        </ul>
      )}
    </FadeIn>
  );
};

export default SejoursCard;
