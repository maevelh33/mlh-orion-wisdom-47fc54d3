// Séjours Orion : types et calculs partagés entre le site, l'administration et le serveur.
// Sans dépendance au navigateur (le serveur l'importe aussi) : les photos sont dans sejoursPhotos.ts.

export type StatutSejour = "ouvert" | "envisage" | "complet";

/** Carte de la page /sejours (fonction publique sejours_liste). */
export interface SejourCarte {
  id: string;
  titre: string;
  sous_titre: string;
  resume: string;
  statut: StatutSejour;
  format: string;
  ambiance: string[];
  couverture: string | null;
  couverture_confirmee: boolean | null;
}

export interface PhotoPublique {
  id: string;
  path: string;
  confirmee: boolean;
  legende: string | null;
}

/** Chambre telle que le public la reçoit : champs vides (null) tant qu'elle n'est pas confirmée. */
export interface ChambrePublique {
  id: string;
  nom: string;
  vip: boolean;
  confirmee: boolean;
  photo_path: string | null;
  description: string | null;
  couchage: string | null;
  avantages: string | null;
  prix_cents: number | null;
  /** Prix total pour deux personnes (offre Duo), ou null si la chambre n'en propose pas. */
  prix_duo_cents: number | null;
  places: number | null;
  /** Complète : cochée dans l'administration, ou toutes ses places réservées. */
  complete?: boolean;
}

export interface ActivitePublique {
  id: string;
  moment: string;
  confirmee: boolean;
  titre: string | null;
  description: string | null;
}

/** Page d'un séjour (fonction publique sejour_detail). */
export interface SejourDetail extends Omit<SejourCarte, "couverture" | "couverture_confirmee"> {
  presentation: string;
  lieu: string | null;
  dates: string | null;
  date_limite_inscription: string | null;
  participants_min: number | null;
  ouverture_inscriptions: string | null;
  photos: PhotoPublique[];
  chambres: ChambrePublique[];
  activites: ActivitePublique[];
}

/** Lignes complètes, pour l'administration. */
export interface SejourRow {
  id: string;
  position: number;
  titre: string;
  sous_titre: string;
  resume: string;
  presentation: string;
  statut: StatutSejour;
  format: string;
  lieu: string;
  lieu_confirme: boolean;
  dates: string;
  dates_confirmees: boolean;
  ambiance: string[];
  publie: boolean;
  acompte_pourcent: number;
  date_debut: string | null;
  date_limite_inscription: string | null;
  participants_min: number | null;
  annule_le: string | null;
  whatsapp_url: string | null;
  ouverture_inscriptions: string | null;
}
export interface PhotoRow {
  id: string;
  sejour_id: string;
  position: number;
  path: string;
  legende: string;
  confirmee: boolean;
}
export interface ChambreRow {
  id: string;
  sejour_id: string;
  position: number;
  nom: string;
  vip: boolean;
  description: string;
  couchage: string;
  avantages: string;
  prix_cents: number | null;
  prix_duo_cents: number | null;
  places: number | null;
  photo_path: string | null;
  confirmee: boolean;
  /** Marquée complète par l'administratrice : plus proposée à la réservation. */
  complete: boolean;
}
export interface ActiviteRow {
  id: string;
  sejour_id: string;
  position: number;
  moment: string;
  titre: string;
  description: string;
  confirmee: boolean;
}

export interface Creneau {
  id: string;
  debut: string;
  duree_minutes: number;
}

export type StatutAppel = "a_appeler" | "appele" | "retenu" | "non_retenu" | "annule";

export interface DemandeAppelRow {
  id: string;
  sejour_id: string | null;
  prenom: string;
  nom: string;
  email: string;
  telephone: string;
  message: string;
  creneau_id: string | null;
  appel_le: string | null;
  disponibilites: string;
  statut: StatutAppel;
  notes: string;
  created_at: string;
}

export const STATUTS_APPEL: { id: StatutAppel; label: string }[] = [
  { id: "a_appeler", label: "À appeler" },
  { id: "appele", label: "Appelé" },
  { id: "retenu", label: "Retenu" },
  { id: "non_retenu", label: "Non retenu" },
  { id: "annule", label: "Annulé" },
];

export const SEJOURS_BUCKET = "sejours";


const PARIS = "Europe/Paris";

/** « samedi 5 décembre » */
export const jourAppel = (iso: string) =>
  new Intl.DateTimeFormat("fr-FR", { timeZone: PARIS, weekday: "long", day: "numeric", month: "long" }).format(new Date(iso));

/** « 18 h 00 » */
export const heureAppel = (iso: string) =>
  new Intl.DateTimeFormat("fr-FR", { timeZone: PARIS, hour: "2-digit", minute: "2-digit" }).format(new Date(iso)).replace(":", " h ");

/** Créneaux regroupés par jour (heure de Paris), dans l'ordre. */
export const creneauxParJour = (creneaux: Creneau[]) => {
  const jours = new Map<string, Creneau[]>();
  for (const c of [...creneaux].sort((a, b) => a.debut.localeCompare(b.debut))) {
    const jour = jourAppel(c.debut);
    jours.set(jour, [...(jours.get(jour) ?? []), c]);
  }
  return [...jours].map(([jour, liste]) => ({ jour, creneaux: liste }));
};

/** Lignes non vides d'un texte (avantages VIP, un par ligne). */
export const lignes = (text: string | null | undefined) =>
  (text ?? "")
    .split("\n")
    .map((l) => l.replace(/^[-•·]\s*/, "").trim())
    .filter(Boolean);

/** Paragraphes d'un texte saisi dans l'administration. */
export const paragraphes = (text: string | null | undefined) =>
  (text ?? "")
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter(Boolean);

/** « 1 250 € » → 125000 ; null si vide, NaN si illisible. */
export const parsePrix = (input: string): number | null => {
  const v = input.replace(/[€\s\u202f\u00a0]/g, "").replace(",", ".");
  if (!v) return null;
  const n = Number(v);
  return Number.isFinite(n) && n >= 0 ? Math.round(n * 100) : NaN;
};

/** Identifiant d'adresse à partir d'un titre : « Séjour à Paris » → « sejour-a-paris ». */
export const slugify = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);

/** « 690 € », « 1 250,50 € » : sans centimes quand le prix est rond. */
export const prixSejour = (cents: number) =>
  new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR", minimumFractionDigits: cents % 100 ? 2 : 0 }).format(cents / 100);

// ---------------------------------------------------------------------------
// Réservation et paiement
// ---------------------------------------------------------------------------
export type StatutReservation = "invitee" | "acompte" | "payee" | "annulee";

export interface ReservationRow {
  id: string;
  sejour_id: string;
  demande_id: string | null;
  user_id: string | null;
  email: string;
  prenom: string;
  nom: string;
  token: string;
  expire_le: string;
  statut: StatutReservation;
  chambre_id: string | null;
  chambre_nom: string | null;
  prix_cents: number | null;
  duo: boolean;
  acompte_cents: number | null;
  montant_paye_cents: number;
  acompte_rembourse_cents: number;
  solde_rembourse_cents: number;
  acompte_session_id: string | null;
  acompte_payment_intent_id: string | null;
  solde_session_id: string | null;
  solde_payment_intent_id: string | null;
  acompte_paye_le: string | null;
  solde_paye_le: string | null;
  solde_demande_le: string | null;
  created_at: string;
}

/** « 15 janvier 2027 », pour une date sans heure (aaaa-mm-jj). */
export const dateLongue = (jour: string) =>
  new Intl.DateTimeFormat("fr-FR", { timeZone: "UTC", day: "numeric", month: "long", year: "numeric" }).format(new Date(`${jour}T12:00:00Z`));

/** Les inscriptions ferment le soir de la date limite (heure de Paris). */
export const inscriptionsCloses = (dateLimite: string | null, maintenant = new Date()) =>
  !!dateLimite && maintenant.toLocaleDateString("sv-SE", { timeZone: PARIS }) > dateLimite;

/** Participants inscrits (acompte payé ou tout réglé) ; un duo compte pour deux. */
export const participantsInscrits = (reservations: (Pick<ReservationRow, "statut"> & { duo?: boolean })[]) =>
  reservations.reduce((n, r) => n + (r.statut === "acompte" || r.statut === "payee" ? (r.duo ? 2 : 1) : 0), 0);

/** Bilan des inscriptions d'un séjour, pour l'administration. */
export const bilanInscriptions = (
  sejour: Pick<SejourRow, "date_limite_inscription" | "participants_min" | "annule_le">,
  reservations: (Pick<ReservationRow, "statut"> & { duo?: boolean })[],
  maintenant = new Date(),
) => {
  const inscrits = participantsInscrits(reservations);
  const closes = inscriptionsCloses(sejour.date_limite_inscription, maintenant);
  const atteint = sejour.participants_min == null || inscrits >= sejour.participants_min;
  return { inscrits, closes, atteint, aAnnuler: !sejour.annule_le && closes && !atteint };
};

/** Séjour confirmé : pas annulé, et minimum de participants atteint (ou pas de minimum). */
export const sejourConfirme = (sejour: Pick<SejourRow, "participants_min" | "annule_le">, inscrits: number) =>
  !sejour.annule_le && (sejour.participants_min == null || inscrits >= sejour.participants_min);

/** Ce que l'espace personnel reçoit (fonction mes_sejours) : rien d'autre que ce que la personne peut voir. */
export interface MaReservation {
  id: string;
  token: string | null;
  statut: StatutReservation;
  expire_le: string;
  chambre: string | null;
  duo: boolean;
  prix_cents: number | null;
  acompte_cents: number | null;
  paye_cents: number;
  rembourse_cents: number;
  acompte_paye_le: string | null;
  solde_paye_le: string | null;
  sejour: {
    id: string;
    titre: string;
    sous_titre: string;
    lieu: string | null;
    dates: string | null;
    date_limite_inscription: string | null;
    date_debut: string | null;
    participants_min: number | null;
    annule: boolean;
    confirme: boolean;
    whatsapp: string | null;
  };
}
export interface MonAppel {
  id: string;
  sejour: string;
  sejour_id: string | null;
  appel_le: string | null;
  etat: "prevu" | "a_planifier";
}
export interface MesSejours {
  prioritaire: boolean;
  reservations: MaReservation[];
  appels: MonAppel[];
}

/** Avance donnée à la liste prioritaire, à partir de l'ouverture des inscriptions. */
export const PRIORITE_HEURES = 48;

/**
 * Où en sont les inscriptions d'un séjour : pas encore ouvertes, réservées à la liste
 * prioritaire (48 h), ou ouvertes à tous. Sans date d'ouverture : ouvertes à tous.
 */
export const phaseInscriptions = (ouverture: string | null, maintenant = new Date()) => {
  if (!ouverture) return { phase: "tous" as const, ouvertATous: null };
  const debut = new Date(ouverture);
  const ouvertATous = new Date(debut.getTime() + PRIORITE_HEURES * 3600_000);
  const phase = maintenant < debut ? ("avant" as const) : maintenant < ouvertATous ? ("prioritaire" as const) : ("tous" as const);
  return { phase, ouvertATous: ouvertATous.toISOString() };
};

/** Normalise une adresse e-mail et dit si elle est lisible. */
export const emailListe = (texte: string) =>
  [...new Set(texte.split(/[\s,;]+/).map((e) => e.trim().toLowerCase()).filter((e) => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e)))];

/** Durée de validité du lien personnel envoyé après l'appel. */
export const VALIDITE_INVITATION_HEURES = 72;

/** Acompte arrondi à l'euro. */
export const acompteDe = (prixCents: number, pourcent: number) => Math.min(prixCents, Math.round((prixCents * pourcent) / 100 / 100) * 100);

/** Places déjà prises par chambre (réservations avec acompte ou réglées). */
export const placesPrises = (reservations: (Pick<ReservationRow, "chambre_id" | "statut"> & { duo?: boolean })[]) => {
  const prises = new Map<string, number>();
  for (const r of reservations)
    if (r.chambre_id && (r.statut === "acompte" || r.statut === "payee")) prises.set(r.chambre_id, (prises.get(r.chambre_id) ?? 0) + (r.duo ? 2 : 1));
  return prises;
};

/** Places d'une chambre. Sans nombre renseigné : une place, ou deux si elle propose l'offre Duo. */
export const capaciteChambre = (c: { places: number | null; prix_duo_cents: number | null }) => c.places ?? (c.prix_duo_cents != null ? 2 : 1);

/** Libellé de la chambre réservée, avec la mention Duo. */
export const chambreReservee = (r: { chambre_nom: string | null; duo?: boolean }) => (r.chambre_nom ? `${r.chambre_nom}${r.duo ? " · Duo" : ""}` : null);

/**
 * Conditions d'annulation par le participant, en jours avant le premier jour du séjour
 * (date_debut). Ces paliers sont la seule source : les CGV, la FAQ, la page de réservation,
 * les e-mails et le calcul de l'administration en sont tous tirés.
 */
export const ANNULATION = {
  /** Plus de ce nombre de jours avant : remboursement intégral. */
  integralAuDela: 45,
  /** De ce nombre de jours jusqu'à `integralAuDela` inclus : tout est remboursé sauf cette part de l'acompte. */
  partielDes: 30,
  partAcompteRetenue: 0.5,
  /** De ce nombre de jours jusqu'à `partielDes` (exclu) : l'acompte est conservé, le solde remboursé. En dessous : rien. */
  acompteConserveDes: 23,
};

/** Le solde se règle au plus tard ce nombre de jours avant le début ; en deçà, on paie tout à la réservation. */
export const SOLDE_JOURS_AVANT = 30;

/** Jours entiers entre `aujourdhui` et le premier jour du séjour. */
export const joursAvant = (dateDebut: string, aujourdhui = new Date()) =>
  Math.floor((new Date(`${dateDebut}T00:00:00`).getTime() - aujourdhui.getTime()) / 86_400_000);

/** Date limite du solde (aaaa-mm-jj) : 30 jours avant le premier jour du séjour. */
export const dateLimiteSolde = (dateDebut: string | null) => {
  if (!dateDebut) return null;
  const d = new Date(`${dateDebut}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() - SOLDE_JOURS_AVANT);
  return d.toISOString().slice(0, 10);
};

/** Réservation à moins de 30 jours du début : la totalité se règle en une fois. */
export const paiementIntegral = (dateDebut: string | null, aujourdhui = new Date()) =>
  !!dateDebut && joursAvant(dateDebut, aujourdhui) < SOLDE_JOURS_AVANT;

const partRetenue = () => (ANNULATION.partAcompteRetenue === 0.5 ? "la moitié" : `${Math.round(ANNULATION.partAcompteRetenue * 100)} %`);

/** Les quatre paliers d'annulation, rédigés une fois pour tout le site. */
export const PALIERS_ANNULATION = [
  `Plus de ${ANNULATION.integralAuDela} jours avant le début du séjour : remboursement intégral.`,
  `Entre ${ANNULATION.integralAuDela} et ${ANNULATION.partielDes} jours avant : tout est remboursé, sauf ${partRetenue()} de l'acompte.`,
  `Entre ${ANNULATION.partielDes - 1} et ${ANNULATION.acompteConserveDes} jours avant : l'acompte est conservé, le solde déjà versé est remboursé.`,
  `${ANNULATION.acompteConserveDes - 1} jours avant ou moins : aucun remboursement (la cession de votre place reste possible).`,
];

/** Les règles de paiement, rédigées une fois pour tout le site. */
/** Les paliers en une seule phrase (CGV, FAQ) : « plus de 45 jours avant… ; … ; … ». */
export const annulationEnPhrase = () =>
  PALIERS_ANNULATION.map((l) => (l.charAt(0).toLowerCase() + l.slice(1)).replace(/\.$/, "")).join(" ; ") + ".";

export const reglesPaiement = (pourcent: number | string = "30") => [
  `Acompte de ${pourcent} % à la réservation.`,
  `Solde à régler au plus tard ${SOLDE_JOURS_AVANT} jours avant le début du séjour.`,
  `Une réservation faite à moins de ${SOLDE_JOURS_AVANT} jours du début se règle en totalité, en une fois.`,
];

/** Montant à rembourser si le participant annule à la date `aujourdhui` (null si la date du séjour est inconnue). */
export const remboursementAnnulation = (
  r: Pick<ReservationRow, "acompte_cents" | "montant_paye_cents" | "acompte_rembourse_cents" | "solde_rembourse_cents">,
  dateDebut: string | null,
  aujourdhui = new Date(),
) => {
  if (!dateDebut) return null;
  const jours = joursAvant(dateDebut, aujourdhui);
  const dejaRembourse = r.acompte_rembourse_cents + r.solde_rembourse_cents;
  const acompte = r.acompte_cents ?? 0;
  let du: number;
  if (jours > ANNULATION.integralAuDela) du = r.montant_paye_cents;
  else if (jours >= ANNULATION.partielDes) du = r.montant_paye_cents - Math.round(acompte * ANNULATION.partAcompteRetenue);
  else if (jours >= ANNULATION.acompteConserveDes) du = r.montant_paye_cents - acompte;
  else du = 0;
  return { jours, montant: Math.max(0, Math.min(r.montant_paye_cents - dejaRembourse, du - dejaRembourse)) };
};
