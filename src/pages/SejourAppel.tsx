import { useEffect, useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ArrowLeft, CalendarCheck, Check, Clock, MessageCircle, Phone } from "lucide-react";
import FadeIn from "@/components/FadeIn";
import { BoutonDore, CeintureOrion, texteDore } from "@/components/SejoursDecor";
import { sejoursParDefaut } from "@/data/sejours";
import { callApi } from "@/lib/api";
import { creneauxParJour, heureAppel, inscriptionsCloses, jourAppel, phaseInscriptions, PRIORITE_HEURES } from "@/lib/sejours";
import { supabase } from "@/lib/supabase";
import { useCreneauxLibres, useSejour } from "@/shop/useSejours";
import { Notice, PageShell } from "@/shop/ui";
import { useQueryClient } from "@tanstack/react-query";

const inputClass =
  "w-full px-4 py-3 bg-background border border-border rounded-sm font-body text-sm text-foreground placeholder:text-muted-foreground/60 focus:outline-none focus:border-bordeaux";

const Champ = ({ label, children, optionnel = false }: { label: string; children: React.ReactNode; optionnel?: boolean }) => (
  <label className="block">
    <span className="block font-body text-[11px] tracking-[0.2em] uppercase text-muted-foreground mb-1.5">
      {label}
      {optionnel && <span className="normal-case tracking-normal"> (facultatif)</span>}
    </span>
    {children}
  </label>
);

const attentes = [
  { icon: MessageCircle, texte: "Toutes vos questions : le lieu, les chambres, le programme, le groupe" },
  { icon: CalendarCheck, texte: "Le déroulé du séjour et la façon de réserver votre place" },
  { icon: Check, texte: "Aucun paiement, aucun engagement : juste un échange" },
];

/** Réservation de l'appel découverte (15 minutes, gratuit), étape obligatoire avant de réserver un séjour. */
const SejourAppel = () => {
  const { id } = useParams();
  const queryClient = useQueryClient();
  const sejourQuery = useSejour(id);
  const sejour = supabase ? sejourQuery.data : sejoursParDefaut.find((s) => s.id === id);
  const titre = sejour?.titre ?? null;
  const creneaux = useCreneauxLibres();
  const jours = useMemo(() => creneauxParJour(creneaux.data ?? []), [creneaux.data]);

  const [jour, setJour] = useState<string | null>(null);
  const [creneauId, setCreneauId] = useState<string | null>(null);
  const [autreMoment, setAutreMoment] = useState(false);
  const [form, setForm] = useState({ prenom: "", nom: "", email: "", telephone: "", message: "", disponibilites: "", site: "" });
  const [consentement, setConsentement] = useState(false);
  const [envoi, setEnvoi] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const [confirme, setConfirme] = useState<{ quand: string | null } | null>(null);

  const aucunCreneau = !creneaux.isLoading && jours.length === 0;
  const jourActif = jours.find((j) => j.jour === jour) ?? jours[0];

  useEffect(() => {
    document.title = "Réserver votre appel découverte — Séjours Orion | MLH.ORION";
  }, []);

  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const envoyer = async (e: React.FormEvent) => {
    e.preventDefault();
    setErreur(null);
    const parCreneau = !autreMoment && !aucunCreneau;
    if (parCreneau && !creneauId) return setErreur("Choisissez un créneau pour l'appel, ou indiquez vos disponibilités.");
    setEnvoi(true);
    try {
      const res = await callApi<{ quand: string | null }>("appel", {
        sejourId: id,
        ...form,
        creneauId: parCreneau ? creneauId : null,
        disponibilites: parCreneau ? "" : form.disponibilites,
        consentement,
      });
      setConfirme(res);
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (err) {
      setErreur(err instanceof Error ? err.message : String(err));
      // Créneau pris entre-temps : on recharge la liste.
      setCreneauId(null);
      queryClient.invalidateQueries({ queryKey: ["creneaux-libres"] });
    } finally {
      setEnvoi(false);
    }
  };

  if (supabase && sejourQuery.isLoading) return <div className="min-h-screen bg-background" />;

  // Appel possible seulement quand les inscriptions du séjour sont ouvertes.
  const closes = !!sejour && "date_limite_inscription" in sejour && inscriptionsCloses(sejour.date_limite_inscription ?? null);
  const ouverture = sejour && "ouverture_inscriptions" in sejour ? (sejour.ouverture_inscriptions ?? null) : null;
  const { phase, ouvertATous } = phaseInscriptions(ouverture);
  if (!confirme && (sejour?.statut !== "ouvert" || closes || phase === "avant"))
    return (
      <PageShell>
        <div className="max-w-xl mx-auto text-center py-10">
          <h1 className="font-display text-3xl md:text-4xl font-light text-foreground mb-4">{closes ? "Les inscriptions sont closes" : "Les inscriptions ne sont pas ouvertes"}</h1>
          <p className="font-body text-base text-muted-foreground mb-10">
            {closes
              ? "La date limite d'inscription à ce séjour est passée. Les prochaines dates seront annoncées sur la page Séjours."
              : phase === "avant" && ouverture
              ? `Les inscriptions ouvrent le ${jourAppel(ouverture)} à ${heureAppel(ouverture)}, d'abord pour la liste prioritaire.`
              : sejour?.statut === "complet"
              ? "Ce séjour est complet. Les prochaines dates seront annoncées sur la page Séjours."
              : "Les réservations d'appel ouvriront avec les inscriptions de ce séjour."}
          </p>
          <BoutonDore to="/sejours">Voir les séjours</BoutonDore>
        </div>
      </PageShell>
    );

  if (confirme)
    return (
      <PageShell>
        <FadeIn className="max-w-xl mx-auto text-center py-10">
          <CeintureOrion className="mb-8 [&>span]:bg-[#c9a44c] [&>span]:shadow-[0_0_10px_3px_rgba(201,164,76,0.35)]" />
          <h1 className={`font-display text-4xl md:text-5xl font-light mb-6 ${texteDore}`}>C'est noté, {form.prenom.trim()} !</h1>
          <p className="font-body text-base leading-relaxed text-muted-foreground mb-4">
            {confirme.quand ? (
              <>
                Je vous appellerai <strong className="text-foreground">{confirme.quand}</strong>, au <span className="whitespace-nowrap">{form.telephone.trim()}</span>.
              </>
            ) : (
              <>Je vous recontacte très vite au <span className="whitespace-nowrap">{form.telephone.trim()}</span> pour fixer ensemble le moment de notre appel.</>
            )}
          </p>
          <p className="font-body text-sm text-muted-foreground mb-10">Un e-mail de confirmation vient de vous être envoyé à {form.email.trim()}.</p>
          <Link to="/sejours" className="font-body text-xs tracking-[0.25em] uppercase text-bordeaux hover:underline underline-offset-4">
            Revenir aux séjours
          </Link>
        </FadeIn>
      </PageShell>
    );

  return (
    <PageShell wide>
      <Link
        to={id ? `/sejours/${id}` : "/sejours"}
        className="inline-flex items-center gap-2 mb-8 font-body text-xs tracking-[0.25em] uppercase text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="w-3.5 h-3.5" /> {titre ?? "Séjours Orion"}
      </Link>

      <div className="grid gap-12 lg:grid-cols-[1fr_22rem] lg:items-start">
        <FadeIn>
          <p className="font-body text-xs tracking-[0.4em] uppercase text-[#a8853a] mb-4">Séjours Orion{titre ? ` · ${titre}` : ""}</p>
          <h1 className="font-display text-4xl md:text-5xl font-light text-foreground mb-4">Réservez votre appel découverte</h1>
          <p className="font-body text-base leading-relaxed text-muted-foreground mb-10 max-w-2xl">
            Un échange de 15 minutes, entièrement gratuit, avant toute réservation. Choisissez le moment qui vous arrange : c'est moi qui vous
            appelle.
          </p>
          {phase === "prioritaire" && ouvertATous && (
            <p className="-mt-6 mb-10 max-w-2xl p-4 border border-[#c9a44c]/40 bg-[#c9a44c]/10 rounded-sm font-body text-sm text-foreground">
              Pendant {PRIORITE_HEURES} h, les appels sont réservés à la liste prioritaire : indiquez l'adresse e-mail avec laquelle vous vous y êtes
              inscrit·e. Ouverture à tous le {jourAppel(ouvertATous)} à {heureAppel(ouvertATous)}.
            </p>
          )}

          <form onSubmit={envoyer} className="space-y-10" noValidate>
            {/* 1. Le moment */}
            <fieldset>
              <legend className="font-display text-2xl text-foreground mb-1">1. Le moment de l'appel</legend>
              <p className="font-body text-xs text-muted-foreground mb-5">Heure de Paris · environ 15 minutes</p>

              {creneaux.isLoading && supabase ? (
                <p className="font-body text-sm text-muted-foreground">Chargement des créneaux…</p>
              ) : aucunCreneau ? (
                <div className="space-y-4">
                  <Notice>Aucun créneau n'est ouvert pour le moment : indiquez vos disponibilités, je vous propose un moment.</Notice>
                  <textarea
                    value={form.disponibilites}
                    onChange={set("disponibilites")}
                    rows={3}
                    placeholder="Par exemple : en semaine après 18 h, ou le samedi matin"
                    className={inputClass}
                  />
                </div>
              ) : (
                <>
                  {!autreMoment && (
                    <>
                      <div className="flex gap-2 overflow-x-auto pb-2 mb-4 [scrollbar-width:thin]" role="tablist" aria-label="Jour de l'appel">
                        {jours.map((j) => {
                          const actif = j.jour === jourActif?.jour;
                          return (
                            <button
                              key={j.jour}
                              type="button"
                              role="tab"
                              aria-selected={actif}
                              onClick={() => setJour(j.jour)}
                              className={`shrink-0 px-4 py-2.5 border font-body text-sm first-letter:uppercase transition-colors ${
                                actif ? "border-bordeaux bg-bordeaux text-primary-foreground" : "border-border text-foreground hover:border-bordeaux/50"
                              }`}
                            >
                              {j.jour}
                            </button>
                          );
                        })}
                      </div>
                      <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 gap-2" role="radiogroup" aria-label="Heure de l'appel">
                        {jourActif?.creneaux.map((c) => {
                          const choisi = c.id === creneauId;
                          return (
                            <button
                              key={c.id}
                              type="button"
                              role="radio"
                              aria-checked={choisi}
                              onClick={() => setCreneauId(c.id)}
                              className={`py-3 border font-body text-sm transition-colors ${
                                choisi ? "border-[#c9a44c] bg-[#c9a44c] text-[#2b0a12]" : "border-border text-foreground hover:border-[#c9a44c]"
                              }`}
                            >
                              {heureAppel(c.debut)}
                            </button>
                          );
                        })}
                      </div>
                    </>
                  )}
                  <label className="mt-5 flex items-center gap-3 cursor-pointer font-body text-sm text-muted-foreground">
                    <input type="checkbox" checked={autreMoment} onChange={(e) => setAutreMoment(e.target.checked)} className="accent-[hsl(var(--bordeaux))]" />
                    Aucun de ces créneaux ne me convient
                  </label>
                  {autreMoment && (
                    <textarea
                      value={form.disponibilites}
                      onChange={set("disponibilites")}
                      rows={3}
                      placeholder="Vos disponibilités, par exemple : en semaine après 18 h"
                      className={`${inputClass} mt-3`}
                    />
                  )}
                </>
              )}
            </fieldset>

            {/* 2. Les coordonnées */}
            <fieldset className="space-y-5">
              <legend className="font-display text-2xl text-foreground mb-5">2. Vos coordonnées</legend>
              <div className="grid sm:grid-cols-2 gap-5">
                <Champ label="Prénom">
                  <input required autoComplete="given-name" value={form.prenom} onChange={set("prenom")} className={inputClass} />
                </Champ>
                <Champ label="Nom">
                  <input required autoComplete="family-name" value={form.nom} onChange={set("nom")} className={inputClass} />
                </Champ>
                <Champ label="E-mail">
                  <input required type="email" autoComplete="email" value={form.email} onChange={set("email")} className={inputClass} />
                </Champ>
                <Champ label="Téléphone">
                  <input required type="tel" autoComplete="tel" placeholder="06 12 34 56 78" value={form.telephone} onChange={set("telephone")} className={inputClass} />
                </Champ>
              </div>
              <Champ label="Une question, ou ce qui vous attire dans ce séjour" optionnel>
                <textarea rows={4} value={form.message} onChange={set("message")} className={inputClass} />
              </Champ>
              {/* Piège à robots : invisible pour les visiteurs. */}
              <input type="text" name="site" tabIndex={-1} autoComplete="off" value={form.site} onChange={set("site")} className="hidden" aria-hidden="true" />
              <label className="flex items-start gap-3 cursor-pointer font-body text-sm leading-relaxed text-muted-foreground">
                <input type="checkbox" checked={consentement} onChange={(e) => setConsentement(e.target.checked)} className="mt-1 accent-[hsl(var(--bordeaux))]" />
                <span>
                  J'accepte que mes coordonnées servent à organiser cet appel et à me recontacter au sujet des Séjours Orion (
                  <Link to="/confidentialite" target="_blank" className="underline underline-offset-2 hover:text-foreground">
                    confidentialité
                  </Link>
                  ).
                </span>
              </label>
            </fieldset>

            {erreur && <Notice tone="danger">{erreur}</Notice>}

            <BoutonDore type="submit" disabled={envoi || !consentement} className="w-full sm:w-auto">
              {envoi ? "Envoi…" : "Réserver mon appel"}
            </BoutonDore>
          </form>
        </FadeIn>

        <FadeIn className="lg:sticky lg:top-28">
          <aside className="p-7 bg-cream border border-[#c9a44c]/30 rounded-sm">
            <Phone className="w-6 h-6 text-[#a8853a] mb-4" />
            <h2 className="font-display text-2xl text-foreground mb-2">Pendant l'appel</h2>
            <p className="font-body text-sm text-muted-foreground mb-5">Un moment pour faire connaissance, en toute simplicité.</p>
            <ul className="space-y-4">
              {attentes.map(({ icon: Icon, texte }) => (
                <li key={texte} className="flex items-start gap-3 font-body text-sm text-foreground">
                  <Icon className="w-4 h-4 mt-0.5 text-[#a8853a] shrink-0" />
                  {texte}
                </li>
              ))}
            </ul>
            <p className="mt-6 pt-5 border-t border-[#c9a44c]/25 flex items-center gap-2 font-body text-xs text-muted-foreground">
              <Clock className="w-3.5 h-3.5" /> 15 minutes · 100 % gratuit · sans engagement
            </p>
          </aside>
        </FadeIn>
      </div>
    </PageShell>
  );
};

export default SejourAppel;
