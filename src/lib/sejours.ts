// Séjours Orion : types partagés entre le site, l'administration et le serveur.
import { supabase } from "./supabase";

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
  places: number | null;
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
  places: number | null;
  photo_path: string | null;
  confirmee: boolean;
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

/** Adresse publique d'une photo du stockage « sejours ». */
export const photoUrl = (path: string | null | undefined) =>
  path && supabase ? supabase.storage.from(SEJOURS_BUCKET).getPublicUrl(path).data.publicUrl : null;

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
