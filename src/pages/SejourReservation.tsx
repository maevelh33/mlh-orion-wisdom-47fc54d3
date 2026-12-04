import { useEffect, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { BedDouble, CalendarDays, Check, Crown, Lock, MapPin, MessageCircle, Users } from "lucide-react";
import FadeIn from "@/components/FadeIn";
import { BoutonDore, CeintureOrion, Visuel, texteDore } from "@/components/SejoursDecor";
import { callApi } from "@/lib/api";
import { PALIERS_ANNULATION, SOLDE_JOURS_AVANT, dateLongue, lignes, prixSejour } from "@/lib/sejours";
import { photoUrl } from "@/lib/sejoursPhotos";
import { Notice, PageShell } from "@/shop/ui";

interface ChambreDispo {
  id: string;
  nom: string;
  vip: boolean;
  couchage: string;
  description: string;
  avantages: string;
  photo_path: string | null;
  prix_cents: number;
  acompte_cents: number;
  prix_duo_cents: number | null;
  acompte_duo_cents: number | null;
  places_restantes: number;
}

interface Vue {
  etat: "choisir" | "expiree" | "acompte" | "payee" | "annulee";
  prenom: string;
  expire_le: string;
  sejour: { id: string; titre: string; sous_titre: string; lieu: string | null; dates: string | null; acompte_pourcent: number;
    date_limite_inscription: string | null;
    participants_min: number | null;
    inscriptions_closes: boolean;
    date_limite_solde: string | null;
    paiement_integral: boolean;
  };
  chambres: ChambreDispo[];
  reservation: { groupe: string | null; confirme: boolean; chambre: string | null; prix_cents: number | null; acompte_cents: number | null; paye_cents: number; solde_cents: number } | null;
}

const AMBIANCE = ["#efe3cc", "#b59a6e", "#4b3a30"];

const expireDans = (iso: string) => {
  const heures = Math.max(0, Math.round((new Date(iso).getTime() - Date.now()) / 3600_000));
  return heures >= 24 ? `${Math.floor(heures / 24)} j ${heures % 24} h` : `${heures} h`;
};

/** « au plus tard le 30 janvier 2027 », ou le délai en jours si la date de début n'est pas encore fixée. */
const echeanceSolde = (sejour: Vue["sejour"]) =>
  sejour.date_limite_solde ? `au plus tard le ${dateLongue(sejour.date_limite_solde)}` : `au plus tard ${SOLDE_JOURS_AVANT} jours avant le début du séjour`;

const Conditions = ({ pourcent, sejour }: { pourcent: number; sejour: Vue["sejour"] }) => (
  <ul className="space-y-1.5 font-body text-xs leading-relaxed text-muted-foreground">
    {sejour.paiement_integral ? (
      <li>· Le séjour commence dans moins de {SOLDE_JOURS_AVANT} jours : la totalité se règle en une fois, à la réservation.</li>
    ) : (
      <li>
        · Acompte de {pourcent} % à la réservation ; solde à régler <strong className="font-medium text-foreground">{echeanceSolde(sejour)}</strong>
        {sejour.date_limite_solde ? ` (${SOLDE_JOURS_AVANT} jours avant le début du séjour)` : ""}.
      </li>
    )}
    <li>
      · Annulation de votre part :
      <ul className="mt-1 ml-3 space-y-0.5">
        {PALIERS_ANNULATION.map((l) => (
          <li key={l}>– {l}</li>
        ))}
      </ul>
    </li>
    <li>· Vous pouvez à tout moment céder votre place à une personne de votre choix, après un appel avec elle.</li>
    {sejour.participants_min ? (
      <li>
        · Le séjour a lieu à partir de {sejour.participants_min} participants
        {sejour.date_limite_inscription ? ` inscrits au ${dateLongue(sejour.date_limite_inscription)}` : ""}. Sinon, il est annulé.
      </li>
    ) : null}
    <li>· Une fois le séjour confirmé, vous rejoindrez le groupe WhatsApp privé des participants.</li>
    <li>· Si le séjour est annulé de mon fait (groupe incomplet par exemple), tout vous est remboursé.</li>
  </ul>
);

/** Page personnelle (lien envoyé après l'appel) : choix de la chambre, acompte, puis solde. */
const SejourReservation = () => {
  const { token = "" } = useParams();
  const [params] = useSearchParams();
  const retourPaiement = params.get("paiement") === "ok";
  const [chambreId, setChambreId] = useState<string | null>(null);
  const [duo, setDuo] = useState(false);
  const [cgv, setCgv] = useState(false);
  const [envoi, setEnvoi] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);

  const vue = useQuery({
    queryKey: ["reservation", token],
    queryFn: () => callApi<Vue>("reservation", { action: "voir", token }),
    retry: false,
    // Retour de Stripe : le webhook peut mettre quelques secondes à enregistrer le paiement.
    refetchInterval: (q) => (retourPaiement && q.state.data?.etat === "choisir" ? 2500 : false),
  });

  useEffect(() => {
    document.title = "Ma réservation — Séjours Orion | MLH.ORION";
  }, []);

  const payer = async () => {
    setErreur(null);
    setEnvoi(true);
    try {
      const { url } = await callApi<{ url: string }>("reservation", { action: "payer", token, chambreId, cgv, duo });
      window.location.assign(url);
    } catch (e) {
      setErreur(e instanceof Error ? e.message : String(e));
      setEnvoi(false);
      vue.refetch();
    }
  };

  if (vue.isLoading) return <PageShell>{null}</PageShell>;
  if (vue.isError || !vue.data)
    return (
      <PageShell>
        <div className="max-w-xl mx-auto text-center py-10">
          <h1 className="font-display text-3xl md:text-4xl font-light text-foreground mb-4">Lien introuvable</h1>
          <p className="font-body text-base text-muted-foreground mb-10">{vue.error instanceof Error ? vue.error.message : "Ce lien de réservation n'existe pas."}</p>
          <BoutonDore to="/sejours">Voir les séjours</BoutonDore>
        </div>
      </PageShell>
    );

  const { etat, sejour, chambres, reservation, prenom } = vue.data;
  const choisie = chambres.find((c) => c.id === chambreId);
  // L'offre Duo n'est possible que si la chambre la propose et qu'il reste deux places.
  const duoPossible = !!choisie && choisie.prix_duo_cents != null && choisie.places_restantes >= 2;
  const enDuo = duo && duoPossible;
  const acompteAPayer = choisie ? (enDuo ? choisie.acompte_duo_cents! : choisie.acompte_cents) : 0;
  const pret = !!choisie && cgv;
  const enAttente = retourPaiement && etat === "choisir";

  const entete = (
    <>
      <p className="font-body text-xs tracking-[0.4em] uppercase text-[#a8853a] mb-4">Séjours Orion · Réservation</p>
      <h1 className={`font-display text-4xl md:text-5xl font-light mb-3 ${texteDore}`}>{sejour.titre}</h1>
      {sejour.sous_titre && <p className="font-display italic text-lg md:text-xl text-muted-foreground mb-5">{sejour.sous_titre}</p>}
      <ul className="flex flex-wrap gap-x-6 gap-y-2 font-body text-sm text-muted-foreground mb-10">
        {sejour.lieu && (
          <li className="inline-flex items-center gap-2">
            <MapPin className="w-4 h-4 text-[#a8853a]" /> {sejour.lieu}
          </li>
        )}
        {sejour.dates && (
          <li className="inline-flex items-center gap-2">
            <CalendarDays className="w-4 h-4 text-[#a8853a]" /> {sejour.dates}
          </li>
        )}
      </ul>
    </>
  );

  if (etat === "expiree" || etat === "annulee")
    return (
      <PageShell>
        <FadeIn className="max-w-xl mx-auto text-center py-6">
          {entete}
          <Notice>
            {etat === "expiree"
              ? "Ce lien a expiré : la place a pu être proposée à une autre personne. Répondez à l'e-mail d'invitation si vous souhaitez toujours venir."
              : "Cette réservation a été annulée."}
          </Notice>
        </FadeIn>
      </PageShell>
    );

  if (enAttente)
    return (
      <PageShell>
        <FadeIn className="max-w-xl mx-auto text-center py-10">
          <CeintureOrion className="mb-8 [&>span]:bg-[#c9a44c]" />
          <h1 className={`font-display text-4xl font-light mb-4 ${texteDore}`}>Paiement reçu, merci !</h1>
          <p className="font-body text-base text-muted-foreground">La confirmation de votre réservation arrive dans un instant…</p>
        </FadeIn>
      </PageShell>
    );

  if ((etat === "acompte" || etat === "payee") && reservation)
    return (
      <PageShell>
        <FadeIn className="max-w-2xl mx-auto">
          {entete}
          <div className="p-7 md:p-9 bg-cream border border-[#c9a44c]/30 rounded-sm">
            <p className="inline-flex items-center gap-2 font-body text-xs tracking-[0.25em] uppercase text-vert-antique mb-4">
              <Check className="w-4 h-4" /> {etat === "payee" ? "Réservation réglée" : "Place réservée"}
            </p>
            <h2 className="font-display text-3xl text-foreground mb-6">
              {etat === "payee" ? `Tout est en ordre, ${prenom} !` : `Votre place vous attend, ${prenom}`}
            </h2>
            <dl className="divide-y divide-[#c9a44c]/20 font-body text-sm">
              {[
                ["Chambre", reservation.chambre ?? "—"],
                ["Prix du séjour", reservation.prix_cents != null ? prixSejour(reservation.prix_cents) : "—"],
                ["Déjà réglé", prixSejour(reservation.paye_cents)],
                ["Reste à régler", prixSejour(reservation.solde_cents)],
                ...(etat === "acompte" && reservation.solde_cents > 0
                  ? [["Solde à régler", echeanceSolde(sejour)]]
                  : []),
              ].map(([k, v]) => (
                <div key={k} className="flex justify-between gap-4 py-3">
                  <dt className="text-muted-foreground">{k}</dt>
                  <dd className="text-foreground">{v}</dd>
                </div>
              ))}
            </dl>
            <div className="mt-8 flex items-start gap-3 p-4 border border-[#c9a44c]/30 rounded-sm">
              <MessageCircle className="w-5 h-5 mt-0.5 shrink-0 text-[#a8853a]" />
              {reservation.groupe ? (
                <div className="space-y-3">
                  <p className="font-body text-sm text-foreground">Le séjour est confirmé ! Rejoignez le groupe WhatsApp privé des participants.</p>
                  <a
                    href={reservation.groupe}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 font-body text-xs tracking-[0.2em] uppercase text-bordeaux underline underline-offset-4"
                  >
                    Rejoindre le groupe
                  </a>
                </div>
              ) : (
                <p className="font-body text-sm text-muted-foreground">
                  {reservation.confirme
                    ? "Le séjour est confirmé : je vous envoie très bientôt le lien du groupe WhatsApp privé des participants."
                    : "Dès que le séjour sera confirmé, vous recevrez ici et par e-mail le lien du groupe WhatsApp privé des participants."}
                </p>
              )}
            </div>
            {etat === "acompte" && reservation.solde_cents > 0 && (
              <div className="mt-8 space-y-5">
                <label className="flex items-start gap-3 cursor-pointer font-body text-sm text-muted-foreground">
                  <input type="checkbox" checked={cgv} onChange={(e) => setCgv(e.target.checked)} className="mt-1 accent-[hsl(var(--bordeaux))]" />
                  <span>
                    J'accepte les{" "}
                    <Link to="/cgv" target="_blank" className="underline underline-offset-2 hover:text-foreground">
                      conditions générales de vente
                    </Link>
                    .
                  </span>
                </label>
                {erreur && <Notice tone="danger">{erreur}</Notice>}
                <BoutonDore onClick={payer} disabled={!cgv || envoi}>
                  {envoi ? "Redirection…" : `Régler le solde · ${prixSejour(reservation.solde_cents)}`}
                </BoutonDore>
              </div>
            )}
          </div>
          <div className="mt-8">
            <Conditions pourcent={sejour.acompte_pourcent} sejour={sejour} />
          </div>
        </FadeIn>
      </PageShell>
    );

  // Choix de la chambre et acompte.
  return (
    <PageShell wide>
      <FadeIn>
        {entete}
        <h2 className="font-display text-3xl text-foreground mb-2">Bienvenue, {prenom}</h2>
        <p className="font-body text-base text-muted-foreground mb-2 max-w-2xl">
          {sejour.paiement_integral
            ? `Choisissez votre chambre, puis réglez votre séjour : comme il commence dans moins de ${SOLDE_JOURS_AVANT} jours, la totalité se règle en une fois.`
            : `Choisissez votre chambre, puis réglez l'acompte de ${sejour.acompte_pourcent} % qui réserve votre place. Le solde est à régler ${echeanceSolde(sejour)}, depuis cette même page.`}
        </p>
        <p className="inline-flex items-center gap-2 font-body text-xs text-bordeaux mb-10">
          <Lock className="w-3.5 h-3.5" /> Lien personnel, valable encore {expireDans(vue.data.expire_le)}
        </p>
      </FadeIn>

      {sejour.inscriptions_closes ? (
        <Notice>Les inscriptions à ce séjour sont closes : il n'est plus possible de réserver. Écrivez-moi si vous avez une question.</Notice>
      ) : chambres.length === 0 ? (
        <Notice>Les chambres ne sont pas encore ouvertes à la réservation. Je reviens vers vous très vite.</Notice>
      ) : (
        <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3 mb-12" role="radiogroup" aria-label="Chambre">
          {chambres.map((c) => {
            const complet = c.places_restantes < 1;
            const actif = c.id === chambreId;
            return (
              <button
                key={c.id}
                type="button"
                role="radio"
                aria-checked={actif}
                disabled={complet}
                onClick={() => {
                  setChambreId(c.id);
                  if (c.prix_duo_cents == null || c.places_restantes < 2) setDuo(false);
                }}
                className={`text-left flex flex-col overflow-hidden rounded-sm border-2 transition-colors bg-background ${
                  actif ? "border-[#c9a44c] shadow-xl" : "border-border hover:border-[#c9a44c]/50"
                } ${complet ? "opacity-50 cursor-not-allowed" : ""}`}
              >
                <div className="relative">
                  <Visuel src={photoUrl(c.photo_path)} confirmee ambiance={AMBIANCE} alt={c.nom} className="h-40" />
                  {c.vip && (
                    <span className="absolute top-3 right-3 inline-flex items-center gap-1.5 px-2.5 py-1 bg-[#c9a44c] text-[#2b0a12] font-body text-[10px] tracking-[0.25em] uppercase">
                      <Crown className="w-3 h-3" /> VIP
                    </span>
                  )}
                  {actif && (
                    <span className="absolute top-3 left-3 w-7 h-7 rounded-full bg-[#c9a44c] text-[#2b0a12] flex items-center justify-center">
                      <Check className="w-4 h-4" />
                    </span>
                  )}
                </div>
                <div className="flex-1 flex flex-col p-5">
                  <h3 className="font-display text-2xl text-foreground mb-2">{c.nom}</h3>
                  <p className="flex flex-wrap gap-x-4 gap-y-1 font-body text-xs text-muted-foreground mb-3">
                    {c.couchage && (
                      <span className="inline-flex items-center gap-1.5">
                        <BedDouble className="w-3.5 h-3.5" /> {c.couchage}
                      </span>
                    )}
                    <span className={`inline-flex items-center gap-1.5 ${c.places_restantes === 1 ? "text-bordeaux" : ""}`}>
                      <Users className="w-3.5 h-3.5" />
                      {complet ? "Complet" : c.places_restantes === 1 ? "Dernière place" : `${c.places_restantes} places restantes`}
                    </span>
                  </p>
                  {c.description && <p className="font-body text-sm text-foreground/80 mb-3 whitespace-pre-line">{c.description}</p>}
                  {lignes(c.avantages).length > 0 && (
                    <ul className="space-y-1 mb-3">
                      {lignes(c.avantages).map((a) => (
                        <li key={a} className="flex gap-2 font-body text-sm text-foreground/80">
                          <span className="text-[#c9a44c]">✦</span> {a}
                        </li>
                      ))}
                    </ul>
                  )}
                  <div className="mt-auto pt-3 border-t border-border">
                    <p className="font-display text-2xl text-foreground">{prixSejour(c.prix_cents)}</p>
                    <p className="font-body text-xs text-muted-foreground">par personne{sejour.paiement_integral ? "" : ` · acompte ${prixSejour(c.acompte_cents)}`}</p>
                    {c.prix_duo_cents != null && (
                      <p className="mt-2 font-body text-sm text-foreground/80">
                        <span className="text-[10px] tracking-[0.25em] uppercase text-[#a8853a] mr-2">Offre Duo</span>
                        {prixSejour(c.prix_duo_cents)} pour deux
                        {c.places_restantes < 2 && <span className="text-xs text-muted-foreground"> · plus possible</span>}
                      </p>
                    )}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      )}

      {chambres.length > 0 && !sejour.inscriptions_closes && (
        <div className="max-w-2xl space-y-6">
          {duoPossible && choisie && (
            <fieldset className="space-y-4 border border-border rounded-sm p-5">
              <legend className="px-2 font-body text-xs tracking-[0.3em] uppercase text-[#a8853a]">Formule</legend>
              <div className="grid gap-3 sm:grid-cols-2" role="radiogroup" aria-label="Formule">
                {[
                  { valeur: false, titre: "Seul·e", prix: choisie.prix_cents, detail: "par personne" },
                  { valeur: true, titre: "En duo", prix: choisie.prix_duo_cents!, detail: "pour deux personnes" },
                ].map((f) => (
                  <button
                    key={f.titre}
                    type="button"
                    role="radio"
                    aria-checked={duo === f.valeur}
                    onClick={() => setDuo(f.valeur)}
                    className={`text-left p-4 rounded-sm border-2 transition-colors ${duo === f.valeur ? "border-[#c9a44c]" : "border-border hover:border-[#c9a44c]/50"}`}
                  >
                    <span className="flex items-center gap-2 font-body text-sm text-foreground">
                      {f.valeur ? <Users className="w-4 h-4 text-[#a8853a]" /> : <BedDouble className="w-4 h-4 text-[#a8853a]" />} {f.titre}
                    </span>
                    <span className="block mt-1 font-display text-xl text-foreground">{prixSejour(f.prix)}</span>
                    <span className="block font-body text-xs text-muted-foreground">{f.detail}</span>
                  </button>
                ))}
              </div>
            </fieldset>
          )}
          <Conditions pourcent={sejour.acompte_pourcent} sejour={sejour} />
          <label className="flex items-start gap-3 cursor-pointer font-body text-sm text-muted-foreground">
            <input type="checkbox" checked={cgv} onChange={(e) => setCgv(e.target.checked)} className="mt-1 accent-[hsl(var(--bordeaux))]" />
            <span>
              J'accepte les{" "}
              <Link to="/cgv" target="_blank" className="underline underline-offset-2 hover:text-foreground">
                conditions générales de vente
              </Link>
              , dont les conditions d'annulation ci-dessus.
            </span>
          </label>
          {erreur && <Notice tone="danger">{erreur}</Notice>}
          <BoutonDore onClick={payer} disabled={!pret || envoi}>
            {envoi ? "Redirection…" : choisie ? `${sejour.paiement_integral ? "Régler le séjour" : "Payer l'acompte"} · ${prixSejour(acompteAPayer)}` : "Choisissez une chambre"}
          </BoutonDore>
          <p className="flex items-center gap-2 font-body text-xs text-muted-foreground">
            <Lock className="w-3.5 h-3.5" /> Paiement sécurisé par Stripe
          </p>
        </div>
      )}
    </PageShell>
  );
};

export default SejourReservation;
