// Onglet « Séjours » de l'administration : demandes d'appel, créneaux, et contenu des séjours
// (textes, photos, chambres et tarifs, catégorie VIP, activités). Chaque élément peut rester
// « à confirmer » : il s'affiche alors flouté sur le site, sans son contenu.
import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Copy, Crown, ExternalLink, Ban, Eye, EyeOff, ImagePlus, Mail, Phone, Plus, Trash2, X } from "lucide-react";
import { callApi } from "@/lib/api";
import { supabase } from "@/lib/supabase";
import { photoUrl } from "@/lib/sejoursPhotos";
import {
  bilanInscriptions,
  sejourConfirme,
  capaciteChambre,
  dateLongue,
  emailListe,
  PRIORITE_HEURES,
  chambreReservee,
  heureAppel,
  jourAppel,
  parsePrix,
  placesPrises,
  remboursementAnnulation,
  prixSejour,
  slugify,
  SEJOURS_BUCKET,
  STATUTS_APPEL,
  type ActiviteRow,
  type ChambreRow,
  type DemandeAppelRow,
  type PhotoRow,
  type ReservationRow,
  type SejourRow,
  type StatutAppel,
} from "@/lib/sejours";
import { formatDate, Notice, PrimaryButton, SecondaryButton } from "./ui";

type Message = { tone: "success" | "danger" | "neutral"; text: string } | null;

const inputClass =
  "w-full px-3 py-2 bg-background border border-border rounded-sm font-body text-sm text-foreground focus:outline-none focus:border-bordeaux";

const Field = ({ label, hint, children, className = "" }: { label: string; hint?: string; children: React.ReactNode; className?: string }) => (
  <label className={`block ${className}`}>
    <span className="block font-body text-[11px] tracking-[0.2em] uppercase text-muted-foreground mb-1.5">{label}</span>
    {children}
    {hint && <span className="block font-body text-xs text-muted-foreground/80 mt-1">{hint}</span>}
  </label>
);

const Card = ({ title, intro, children }: { title: string; intro?: React.ReactNode; children: React.ReactNode }) => (
  <section className="p-6 md:p-8 bg-card/50 border border-border rounded-sm">
    <h3 className="font-display text-2xl text-foreground mb-2">{title}</h3>
    {intro && <div className="font-body text-sm text-muted-foreground mb-6">{intro}</div>}
    {children}
  </section>
);

const Msg = ({ message }: { message: Message }) =>
  message ? (
    <div className="mt-4">
      <Notice tone={message.tone}>{message.text}</Notice>
    </div>
  ) : null;

const IconButton = ({ label, onClick, children, disabled = false, danger = false }: { label: string; onClick: () => void; children: React.ReactNode; disabled?: boolean; danger?: boolean }) => (
  <button
    type="button"
    onClick={onClick}
    disabled={disabled}
    aria-label={label}
    title={label}
    className={`p-1.5 rounded-sm text-muted-foreground disabled:opacity-30 ${danger ? "hover:text-destructive" : "hover:text-foreground"} hover:bg-muted`}
  >
    {children}
  </button>
);

/** Bascule « confirmé » (visible) / « à confirmer » (flouté sur le site). */
const Confirme = ({ value, onChange }: { value: boolean; onChange: (v: boolean) => void }) => (
  <button
    type="button"
    onClick={() => onChange(!value)}
    title={value ? "Visible sur le site. Cliquer pour flouter." : "Flouté sur le site. Cliquer pour confirmer."}
    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-sm border font-body text-[11px] tracking-[0.1em] uppercase transition-colors ${
      value ? "border-vert-antique/40 text-vert-antique bg-vert-antique/10" : "border-border text-muted-foreground bg-muted/50"
    }`}
  >
    {value ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
    {value ? "Confirmé" : "Flouté"}
  </button>
);

/** Chambre complète : bandeau « Complet » sur le site et plus de réservation possible. */
const Complete = ({ value, pleine, onChange }: { value: boolean; pleine: boolean; onChange: (v: boolean) => void }) => (
  <button
    type="button"
    onClick={() => onChange(!value)}
    title={
      value
        ? "Affichée « Complet » sur le site, plus réservable. Cliquer pour la rouvrir."
        : pleine
          ? "Toutes les places sont réservées : déjà affichée « Complet » sur le site."
          : "Cliquer pour la marquer complète sur le site."
    }
    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-sm border font-body text-[11px] tracking-[0.1em] uppercase transition-colors ${
      value ? "border-bordeaux/40 text-bordeaux bg-bordeaux/10" : "border-border text-muted-foreground bg-muted/50"
    }`}
  >
    <Ban className="w-3.5 h-3.5" />
    {value ? "Complète" : pleine ? "Pleine" : "Disponible"}
  </button>
);

const errorText = (e: unknown) => (e instanceof Error ? e.message : typeof e === "object" && e && "message" in e ? String((e as { message: string }).message) : String(e));

/** Réduit une photo (2000 px de large au plus) avant l'envoi, pour des pages rapides. */
const preparerPhoto = async (file: File): Promise<Blob> => {
  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, 2000 / Math.max(bitmap.width, bitmap.height));
    if (scale === 1 && file.size < 1_500_000) return file;
    const canvas = Object.assign(document.createElement("canvas"), { width: Math.round(bitmap.width * scale), height: Math.round(bitmap.height * scale) });
    canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    return await new Promise((resolve) => canvas.toBlob((b) => resolve(b ?? file), "image/jpeg", 0.85));
  } catch {
    return file;
  }
};

const envoyerPhoto = async (sejourId: string, file: File) => {
  if (!file.type.startsWith("image/")) throw new Error(`« ${file.name} » n'est pas une image.`);
  const blob = await preparerPhoto(file);
  const path = `${sejourId}/${crypto.randomUUID()}.jpg`;
  const { error } = await supabase!.storage.from(SEJOURS_BUCKET).upload(path, blob, { contentType: blob.type || "image/jpeg" });
  if (error) throw error;
  return path;
};

const supprimerFichier = (path: string | null | undefined) => (path ? supabase!.storage.from(SEJOURS_BUCKET).remove([path]) : Promise.resolve());

const useTable = <T,>(table: string, key: unknown[], build?: (q: ReturnType<ReturnType<NonNullable<typeof supabase>["from"]>["select"]>) => unknown) =>
  useQuery({
    queryKey: ["admin", table, ...key],
    queryFn: async (): Promise<T[]> => {
      let q = supabase!.from(table).select("*");
      if (build) q = build(q) as typeof q;
      const { data, error } = await q;
      if (error) throw error;
      return data as T[];
    },
  });

const useSejoursAdmin = () => useTable<SejourRow>("sejours", [], (q) => q.order("position").order("titre"));
const useDemandes = () => useTable<DemandeAppelRow>("appel_demandes", [], (q) => q.order("created_at", { ascending: false }));
const useReservations = () => useTable<ReservationRow>("sejour_reservations", [], (q) => q.order("created_at", { ascending: false }));

/** Échange la position de deux éléments voisins d'une liste. */
const deplacer = async (table: string, liste: { id: string; position: number }[], index: number, dir: -1 | 1) => {
  const a = liste[index];
  const b = liste[index + dir];
  if (!a || !b) return;
  // Positions égales (anciens éléments) : on renumérote toute la liste.
  if (a.position === b.position) {
    const ordre = [...liste];
    [ordre[index], ordre[index + dir]] = [ordre[index + dir], ordre[index]];
    await Promise.all(ordre.map((x, i) => supabase!.from(table).update({ position: i + 1 }).eq("id", x.id)));
    return;
  }
  await supabase!.from(table).update({ position: b.position }).eq("id", a.id);
  await supabase!.from(table).update({ position: a.position }).eq("id", b.id);
};

const prochainePosition = (liste: { position: number }[]) => Math.max(0, ...liste.map((x) => x.position)) + 1;

// ---------------------------------------------------------------------------
// Demandes d'appel
// ---------------------------------------------------------------------------
const quandAppel = (d: DemandeAppelRow) =>
  d.appel_le ? `${jourAppel(d.appel_le)} à ${heureAppel(d.appel_le)}` : d.disponibilites ? `À fixer · ${d.disponibilites}` : "À fixer";

/** Après l'appel : invitation à réserver, suivi de l'acompte et du solde, annulation. */
const Reservation = ({ demande, reservation, sejour }: { demande: DemandeAppelRow; reservation: ReservationRow | undefined; sejour: SejourRow | undefined }) => {
  const queryClient = useQueryClient();
  const [message, setMessage] = useState<Message>(null);
  const [busy, setBusy] = useState(false);
  const refresh = () => queryClient.invalidateQueries({ queryKey: ["admin"] });
  const action = async (body: Record<string, unknown>, ok: (r: Record<string, string>) => string) => {
    setBusy(true);
    try {
      const r = await callApi<Record<string, string>>("admin", body);
      setMessage({ tone: "success", text: ok(r) });
    } catch (e) {
      setMessage({ tone: "danger", text: errorText(e) });
    }
    setBusy(false);
    refresh();
  };
  const lien = reservation ? `${window.location.origin}/sejours/reserver/${reservation.token}` : "";
  const expiree = reservation?.statut === "invitee" && new Date(reservation.expire_le) < new Date();

  const annuler = async () => {
    if (!reservation) return;
    const calcul = remboursementAnnulation(reservation, sejour?.date_debut ?? null);
    const texte = reservation.montant_paye_cents
      ? calcul
        ? `\n\nSelon les conditions (${calcul.jours} jours avant le séjour), à rembourser : ${prixSejour(calcul.montant)}. Le remboursement se fait depuis le tableau de bord Stripe (les montants remboursés s'afficheront ici).`
        : "\n\nIndiquez la date de début du séjour pour calculer le remboursement selon les conditions."
      : "";
    if (!confirm(`Annuler la réservation de ${demande.prenom} ${demande.nom} ? Sa place sera libérée.${texte}`)) return;
    const { error } = await supabase!.from("sejour_reservations").update({ statut: "annulee" }).eq("id", reservation.id);
    setMessage(error ? { tone: "danger", text: error.message } : { tone: "success", text: "Réservation annulée, place libérée." });
    refresh();
  };

  if (!reservation && demande.statut !== "retenu") return null;
  const rembourse = reservation ? reservation.acompte_rembourse_cents + reservation.solde_rembourse_cents : 0;

  return (
    <div className="mt-4 p-4 border border-[#c9a44c]/40 bg-[#c9a44c]/5 rounded-sm">
      <p className="font-body text-[11px] tracking-[0.2em] uppercase text-[#8a6c2c] mb-2">Réservation</p>
      {!reservation ? (
        <div className="flex flex-wrap items-center gap-3">
          <PrimaryButton disabled={busy} onClick={() => action({ action: "sejour-inviter", demandeId: demande.id }, () => `Invitation envoyée à ${demande.email} (lien valable 72 h).`)}>
            <Mail className="w-4 h-4" /> Inviter à réserver
          </PrimaryButton>
          <span className="font-body text-xs text-muted-foreground">Envoie un lien personnel pour choisir sa chambre et payer l'acompte.</span>
        </div>
      ) : reservation.statut === "invitee" ? (
        <div className="space-y-3 font-body text-sm">
          <p className={expiree ? "text-bordeaux" : "text-foreground"}>
            {expiree ? "Lien expiré le " : "Lien envoyé, valable jusqu'au "}
            {jourAppel(reservation.expire_le)} à {heureAppel(reservation.expire_le)}
          </p>
          <div className="flex flex-wrap gap-2">
            <SecondaryButton disabled={busy} onClick={() => action({ action: "sejour-inviter", demandeId: demande.id }, () => "Nouveau lien envoyé (72 h).")}>
              <Mail className="w-4 h-4" /> Renvoyer un lien
            </SecondaryButton>
            <SecondaryButton onClick={() => navigator.clipboard.writeText(lien).then(() => setMessage({ tone: "success", text: "Lien copié." }))}>
              <Copy className="w-4 h-4" /> Copier le lien
            </SecondaryButton>
            <SecondaryButton onClick={annuler}>Annuler</SecondaryButton>
          </div>
        </div>
      ) : (
        <div className="space-y-3 font-body text-sm">
          <p className="text-foreground">
            {reservation.statut === "payee" ? "Entièrement réglée" : reservation.statut === "annulee" ? "Annulée" : "Acompte payé"} · {chambreReservee(reservation) ?? "—"} ·{" "}
            {prixSejour(reservation.montant_paye_cents)} payés sur {reservation.prix_cents != null ? prixSejour(reservation.prix_cents) : "—"}
            {rembourse > 0 && <span className="text-bordeaux"> · {prixSejour(rembourse)} remboursés</span>}
          </p>
          {reservation.solde_demande_le && reservation.statut === "acompte" && (
            <p className="text-xs text-muted-foreground">Solde demandé le {formatDate(reservation.solde_demande_le)}</p>
          )}
          {reservation.statut !== "annulee" && (
            <div className="flex flex-wrap gap-2">
              {reservation.statut === "acompte" && (
                <SecondaryButton disabled={busy} onClick={() => action({ action: "sejour-solde", reservationId: reservation.id }, () => "Demande de solde envoyée.")}>
                  <Mail className="w-4 h-4" /> Demander le solde
                </SecondaryButton>
              )}
              <SecondaryButton onClick={() => navigator.clipboard.writeText(lien).then(() => setMessage({ tone: "success", text: "Lien copié." }))}>
                <Copy className="w-4 h-4" /> Copier le lien
              </SecondaryButton>
              <SecondaryButton onClick={annuler}>Annuler la réservation</SecondaryButton>
            </div>
          )}
        </div>
      )}
      <Msg message={message} />
    </div>
  );
};

const DemandeCarte = ({ demande, sejour, reservation }: { demande: DemandeAppelRow; sejour: SejourRow | undefined; reservation: ReservationRow | undefined }) => {
  const sejourTitre = sejour?.titre ?? null;
  const queryClient = useQueryClient();
  const [notes, setNotes] = useState(demande.notes);
  const [message, setMessage] = useState<Message>(null);
  const refresh = () => queryClient.invalidateQueries({ queryKey: ["admin"] });

  const update = async (patch: Partial<DemandeAppelRow>, ok: string) => {
    const { error } = await supabase!.from("appel_demandes").update(patch).eq("id", demande.id);
    setMessage(error ? { tone: "danger", text: error.message } : { tone: "success", text: ok });
    refresh();
  };

  const changerStatut = (statut: StatutAppel) =>
    // Annuler libère le créneau, qui redevient réservable sur le site.
    update(statut === "annule" ? { statut, creneau_id: null } : { statut }, "Statut enregistré.");

  const passe = demande.appel_le && new Date(demande.appel_le) < new Date();
  return (
    <li className="p-5 bg-background border border-border rounded-sm">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <p className="font-display text-xl text-foreground">
            {demande.prenom} {demande.nom}
          </p>
          <p className="font-body text-xs text-muted-foreground">
            {sejourTitre ?? "Séjour non précisé"} · demande du {formatDate(demande.created_at)}
          </p>
        </div>
        <select value={demande.statut} onChange={(e) => changerStatut(e.target.value as StatutAppel)} className={inputClass.replace("w-full", "w-auto")} aria-label="Statut">
          {STATUTS_APPEL.map((s) => (
            <option key={s.id} value={s.id}>
              {s.label}
            </option>
          ))}
        </select>
      </div>
      <div className="mt-4 grid gap-2 sm:grid-cols-3 font-body text-sm">
        <p className={`first-letter:uppercase ${passe ? "text-muted-foreground" : "text-foreground"}`}>
          <span className="normal-case text-muted-foreground">Appel : </span>
          {quandAppel(demande)}
        </p>
        <a href={`tel:${demande.telephone.replace(/[^\d+]/g, "")}`} className="inline-flex items-center gap-1.5 text-bordeaux hover:underline">
          <Phone className="w-3.5 h-3.5" /> {demande.telephone}
        </a>
        <a href={`mailto:${demande.email}`} className="text-bordeaux hover:underline truncate">
          {demande.email}
        </a>
      </div>
      {demande.message && <p className="mt-3 p-3 bg-muted/50 rounded-sm font-body text-sm text-foreground whitespace-pre-line">{demande.message}</p>}
      <Reservation demande={demande} reservation={reservation} sejour={sejour} />
      <Field label="Mes notes (privées)" className="mt-4">
        <textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} className={inputClass} placeholder="Impressions après l'appel, points à vérifier…" />
      </Field>
      {notes !== demande.notes && (
        <div className="mt-2">
          <SecondaryButton onClick={() => update({ notes }, "Notes enregistrées.")}>Enregistrer les notes</SecondaryButton>
        </div>
      )}
      <Msg message={message} />
    </li>
  );
};

const Demandes = () => {
  const demandes = useDemandes();
  const sejours = useSejoursAdmin();
  const [filtre, setFiltre] = useState<StatutAppel | "tous">("a_appeler");
  const liste = (demandes.data ?? []).filter((d) => filtre === "tous" || d.statut === filtre);
  // Prochains appels d'abord, puis les demandes sans créneau.
  liste.sort((a, b) => (a.appel_le ?? "9999").localeCompare(b.appel_le ?? "9999"));
  const compte = (s: StatutAppel) => (demandes.data ?? []).filter((d) => d.statut === s).length;
  const reservations = useReservations();
  // La réservation en cours de chaque demande (la plus récente, hors annulées si possible).
  const reservationDe = (id: string) => {
    const liste = (reservations.data ?? []).filter((r) => r.demande_id === id);
    return liste.find((r) => r.statut !== "annulee") ?? liste[0];
  };

  return (
    <Card
      title="Demandes d'appel"
      intro="Chaque personne intéressée réserve un appel découverte de 15 minutes. Le statut et vos notes ne sont visibles que par vous. Passez une demande en « Retenu » pour l'inviter à réserver et payer."
    >
      <div className="flex flex-wrap gap-2 mb-6">
        {[...STATUTS_APPEL, { id: "tous" as const, label: "Toutes" }].map((s) => (
          <button
            key={s.id}
            type="button"
            onClick={() => setFiltre(s.id)}
            className={`px-3 py-1.5 border rounded-sm font-body text-xs transition-colors ${
              filtre === s.id ? "border-bordeaux bg-bordeaux text-primary-foreground" : "border-border text-muted-foreground hover:text-foreground"
            }`}
          >
            {s.label}
            {s.id !== "tous" && ` (${compte(s.id)})`}
          </button>
        ))}
      </div>
      {demandes.isLoading ? (
        <p className="font-body text-sm text-muted-foreground">Chargement…</p>
      ) : liste.length ? (
        <ul className="space-y-3">
          {liste.map((d) => (
            <DemandeCarte key={d.id} demande={d} sejour={sejours.data?.find((x) => x.id === d.sejour_id)} reservation={reservationDe(d.id)} />
          ))}
        </ul>
      ) : (
        <p className="font-body text-sm text-muted-foreground">Aucune demande dans cette catégorie.</p>
      )}
    </Card>
  );
};

// ---------------------------------------------------------------------------
// Créneaux d'appel
// ---------------------------------------------------------------------------
interface CreneauRow {
  id: string;
  debut: string;
  duree_minutes: number;
}

const Creneaux = () => {
  const queryClient = useQueryClient();
  const depuis = useMemo(() => new Date(Date.now() - 12 * 3600_000).toISOString(), []);
  const creneaux = useTable<CreneauRow>("appel_creneaux", [depuis], (q) => q.gte("debut", depuis).order("debut"));
  const demandes = useDemandes();
  const [form, setForm] = useState({ date: "", debut: "18:00", fin: "", pas: "30" });
  const [message, setMessage] = useState<Message>(null);
  const refresh = () => queryClient.invalidateQueries({ queryKey: ["admin"] });

  const reservePar = (id: string) => demandes.data?.find((d) => d.creneau_id === id);

  const ajouter = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.date || !form.debut) return setMessage({ tone: "danger", text: "Choisissez une date et une heure." });
    const start = new Date(`${form.date}T${form.debut}`);
    const end = form.fin ? new Date(`${form.date}T${form.fin}`) : null;
    const pas = Number(form.pas) * 60_000;
    const debuts: string[] = [];
    for (let t = start.getTime(); end ? t + 15 * 60_000 <= end.getTime() : debuts.length === 0; t += pas) debuts.push(new Date(t).toISOString());
    if (!debuts.length) return setMessage({ tone: "danger", text: "L'heure de fin doit laisser au moins 15 minutes après le début." });
    if (start < new Date()) return setMessage({ tone: "danger", text: "Ce moment est déjà passé." });
    const { error } = await supabase!.from("appel_creneaux").upsert(
      debuts.map((debut) => ({ debut })),
      { onConflict: "debut", ignoreDuplicates: true },
    );
    setMessage(error ? { tone: "danger", text: error.message } : { tone: "success", text: `${debuts.length} créneau${debuts.length > 1 ? "x" : ""} ajouté${debuts.length > 1 ? "s" : ""}.` });
    refresh();
  };

  const supprimer = async (c: CreneauRow) => {
    const { error } = await supabase!.from("appel_creneaux").delete().eq("id", c.id);
    if (error) setMessage({ tone: "danger", text: error.message });
    refresh();
  };

  const parJour = new Map<string, CreneauRow[]>();
  for (const c of creneaux.data ?? []) parJour.set(jourAppel(c.debut), [...(parJour.get(jourAppel(c.debut)) ?? []), c]);

  return (
    <Card
      title="Créneaux d'appel"
      intro="Ouvrez les moments où vous pouvez appeler : les visiteurs choisissent parmi eux (au plus tard 2 h avant). Heures de votre ordinateur, donc de Paris si vous y êtes."
    >
      <form onSubmit={ajouter} className="grid gap-4 sm:grid-cols-2 lg:grid-cols-[1fr_8rem_8rem_11rem_auto] lg:items-end">
        <Field label="Date">
          <input type="date" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} className={inputClass} />
        </Field>
        <Field label="De">
          <input type="time" value={form.debut} onChange={(e) => setForm({ ...form, debut: e.target.value })} className={inputClass} />
        </Field>
        <Field label="À (facultatif)">
          <input type="time" value={form.fin} onChange={(e) => setForm({ ...form, fin: e.target.value })} className={inputClass} />
        </Field>
        <Field label="Intervalle">
          <select value={form.pas} onChange={(e) => setForm({ ...form, pas: e.target.value })} className={inputClass} disabled={!form.fin}>
            {["15", "20", "30", "45", "60"].map((m) => (
              <option key={m} value={m}>
                toutes les {m} min
              </option>
            ))}
          </select>
        </Field>
        <PrimaryButton type="submit">
          <Plus className="w-4 h-4" /> Ajouter
        </PrimaryButton>
      </form>
      <Msg message={message} />

      <div className="mt-8 space-y-5">
        {[...parJour].map(([jour, liste]) => (
          <div key={jour}>
            <p className="font-body text-xs tracking-[0.2em] uppercase text-muted-foreground mb-2">{jour}</p>
            <div className="flex flex-wrap gap-2">
              {liste.map((c) => {
                const d = reservePar(c.id);
                return (
                  <span
                    key={c.id}
                    className={`inline-flex items-center gap-2 pl-3 pr-1.5 py-1 border rounded-sm font-body text-sm ${
                      d ? "border-bordeaux/40 bg-bordeaux/5 text-bordeaux" : "border-border text-foreground"
                    }`}
                  >
                    {heureAppel(c.debut)}
                    {d ? (
                      <span className="pr-1.5 text-xs">· {d.prenom} {d.nom}</span>
                    ) : (
                      <IconButton label="Supprimer ce créneau" onClick={() => supprimer(c)} danger>
                        <X className="w-3.5 h-3.5" />
                      </IconButton>
                    )}
                  </span>
                );
              })}
            </div>
          </div>
        ))}
        {!creneaux.isLoading && parJour.size === 0 && (
          <p className="font-body text-sm text-muted-foreground">Aucun créneau à venir. Sans créneau, les visiteurs indiquent leurs disponibilités.</p>
        )}
      </div>
    </Card>
  );
};

// ---------------------------------------------------------------------------
// Contenu d'un séjour
// ---------------------------------------------------------------------------
/** Date ISO → valeur d'un champ « datetime-local » (heure locale). */
const versChampLocal = (iso: string | null) => {
  if (!iso) return "";
  const d = new Date(iso);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
};

const Infos = ({ sejour }: { sejour: SejourRow }) => {
  const queryClient = useQueryClient();
  const saved = {
    titre: sejour.titre,
    sous_titre: sejour.sous_titre,
    resume: sejour.resume,
    presentation: sejour.presentation,
    statut: sejour.statut,
    format: sejour.format,
    lieu: sejour.lieu,
    dates: sejour.dates,
    ambiance: sejour.ambiance.join(","),
    acompte_pourcent: String(sejour.acompte_pourcent ?? 30),
    date_debut: sejour.date_debut ?? "",
    date_limite_inscription: sejour.date_limite_inscription ?? "",
    participants_min: sejour.participants_min ? String(sejour.participants_min) : "",
    whatsapp_url: sejour.whatsapp_url ?? "",
    ouverture_inscriptions: versChampLocal(sejour.ouverture_inscriptions),
  };
  const [form, setForm] = useState(saved);
  const [message, setMessage] = useState<Message>(null);
  const dirty = (Object.keys(saved) as (keyof typeof saved)[]).some((k) => form[k] !== saved[k]);
  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => setForm({ ...form, [k]: e.target.value });
  const refresh = () => queryClient.invalidateQueries({ queryKey: ["admin", "sejours"] });

  const update = async (patch: Partial<SejourRow>, ok = "Enregistré.") => {
    const { error } = await supabase!.from("sejours").update(patch).eq("id", sejour.id);
    setMessage(error ? { tone: "danger", text: error.message } : { tone: "success", text: ok });
    refresh();
  };

  const save = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.titre.trim()) return setMessage({ tone: "danger", text: "Le titre est obligatoire." });
    const acompte = Number(form.acompte_pourcent);
    if (!Number.isInteger(acompte) || acompte < 1 || acompte > 100) return setMessage({ tone: "danger", text: "L'acompte doit être un pourcentage entre 1 et 100." });
    if (form.whatsapp_url.trim() && !/^https:\/\/(chat\.whatsapp\.com|wa\.me)\//.test(form.whatsapp_url.trim()))
      return setMessage({ tone: "danger", text: "Le lien du groupe doit commencer par https://chat.whatsapp.com/" });
    const minimum = form.participants_min.trim() ? Number(form.participants_min) : null;
    if (minimum !== null && (!Number.isInteger(minimum) || minimum < 1)) return setMessage({ tone: "danger", text: "Nombre minimum de participants invalide." });
    update({
      ...form,
      titre: form.titre.trim(),
      ambiance: form.ambiance.split(","),
      acompte_pourcent: acompte,
      date_debut: form.date_debut || null,
      date_limite_inscription: form.date_limite_inscription || null,
      participants_min: minimum,
      whatsapp_url: form.whatsapp_url.trim() || null,
      ouverture_inscriptions: form.ouverture_inscriptions ? new Date(form.ouverture_inscriptions).toISOString() : null,
    });
  };
  const couleurs = form.ambiance.split(",");

  return (
    <form onSubmit={save} className="space-y-5">
      <div className="grid gap-5 md:grid-cols-2">
        <Field label="Titre">
          <input value={form.titre} onChange={set("titre")} className={inputClass} placeholder="Séjour dans un Chalet" />
        </Field>
        <Field label="Sous-titre">
          <input value={form.sous_titre} onChange={set("sous_titre")} className={inputClass} placeholder="La neige, le calme, les conversations au coin du feu" />
        </Field>
        <Field label="Inscriptions" hint="Le premier séjour aux inscriptions ouvertes est mis en avant sur la page Séjours.">
          <select value={form.statut} onChange={set("statut")} className={inputClass}>
            <option value="ouvert">Inscriptions ouvertes (page et appel)</option>
            <option value="envisage">À venir : inscriptions fermées (carte seule)</option>
            <option value="complet">Complet (page visible, sans appel)</option>
          </select>
        </Field>
        <Field label="Format" hint="Facultatif, ex. « Week-end », « Semaine ».">
          <input value={form.format} onChange={set("format")} className={inputClass} />
        </Field>
        <div>
          <Field label="Lieu">
            <input value={form.lieu} onChange={set("lieu")} className={inputClass} placeholder="ex. Megève, Haute-Savoie" />
          </Field>
          <div className="mt-2">
            <Confirme value={sejour.lieu_confirme} onChange={(v) => update({ lieu_confirme: v }, v ? "Lieu affiché." : "Lieu flouté.")} />
          </div>
        </div>
        <div>
          <Field label="Dates">
            <input value={form.dates} onChange={set("dates")} className={inputClass} placeholder="ex. du 12 au 15 février 2027" />
          </Field>
          <div className="mt-2">
            <Confirme value={sejour.dates_confirmees} onChange={(v) => update({ dates_confirmees: v }, v ? "Dates affichées." : "Dates floutées.")} />
          </div>
        </div>
      </div>
      <div className="grid gap-5 md:grid-cols-2">
        <Field label="Acompte (%)" hint="Payé à la réservation ; le solde ensuite.">
          <input inputMode="numeric" value={form.acompte_pourcent} onChange={set("acompte_pourcent")} className={inputClass} />
        </Field>
        <Field label="Premier jour du séjour" hint="Sert au calcul des remboursements en cas d'annulation. Non affiché.">
          <input type="date" value={form.date_debut} onChange={set("date_debut")} className={inputClass} />
        </Field>
        <Field
          label="Ouverture des inscriptions"
          hint={`Pendant les ${PRIORITE_HEURES} h qui suivent, seule la liste prioritaire peut réserver son appel ; ensuite, tout le monde. Vide : ouvert à tous dès maintenant.`}
        >
          <input type="datetime-local" value={form.ouverture_inscriptions} onChange={set("ouverture_inscriptions")} className={inputClass} />
        </Field>
        <Field label="Date limite d'inscription" hint="Affichée sur la page. Le soir de cette date, les appels et les nouvelles réservations ferment.">
          <input type="date" value={form.date_limite_inscription} onChange={set("date_limite_inscription")} className={inputClass} />
        </Field>
        <Field label="Participants minimum" hint="Affiché sur la page. S'il n'est pas atteint à la date limite, vous annulez le séjour et tout le monde est remboursé.">
          <input inputMode="numeric" value={form.participants_min} onChange={set("participants_min")} className={inputClass} placeholder="ex. 6" />
        </Field>
        <Field
          label="Groupe WhatsApp privé"
          hint="Lien d'invitation (WhatsApp > groupe > Inviter via un lien). Jamais affiché au public : seuls les participants qui ont payé le voient, une fois le séjour confirmé."
        >
          <input value={form.whatsapp_url} onChange={set("whatsapp_url")} className={inputClass} placeholder="https://chat.whatsapp.com/…" />
        </Field>
      </div>
            <Field label="Résumé (carte de la page Séjours)">
        <textarea rows={2} value={form.resume} onChange={set("resume")} className={inputClass} />
      </Field>
      <Field label="Présentation (page du séjour)" hint="Sautez une ligne entre deux paragraphes.">
        <textarea rows={6} value={form.presentation} onChange={set("presentation")} className={inputClass} />
      </Field>
      <Field label="Couleurs de l'image floue" hint="Utilisées tant qu'il n'y a pas de photo.">
        <div className="flex gap-2">
          {[0, 1, 2].map((i) => (
            <input
              key={i}
              type="color"
              value={couleurs[i] ?? "#b59a6e"}
              onChange={(e) => {
                const c = [...couleurs];
                c[i] = e.target.value;
                setForm({ ...form, ambiance: c.join(",") });
              }}
              className="w-12 h-9 p-0.5 bg-background border border-border rounded-sm cursor-pointer"
            />
          ))}
        </div>
      </Field>
      <div className="flex items-center gap-4">
        <PrimaryButton type="submit">Enregistrer</PrimaryButton>
        {dirty && <span className="font-body text-xs text-bordeaux">Modifications non enregistrées</span>}
      </div>
      <Msg message={message} />
    </form>
  );
};

const Photos = ({ sejour }: { sejour: SejourRow }) => {
  const queryClient = useQueryClient();
  const photos = useTable<PhotoRow>("sejour_photos", [sejour.id], (q) => q.eq("sejour_id", sejour.id).order("position").order("created_at"));
  const [message, setMessage] = useState<Message>(null);
  const [busy, setBusy] = useState(false);
  const liste = photos.data ?? [];
  const refresh = () => queryClient.invalidateQueries({ queryKey: ["admin"] });

  const ajouter = async (files: FileList | null) => {
    if (!files?.length) return;
    setBusy(true);
    setMessage({ tone: "neutral", text: `Envoi de ${files.length} photo${files.length > 1 ? "s" : ""}…` });
    try {
      let pos = prochainePosition(liste);
      for (const file of Array.from(files)) {
        const path = await envoyerPhoto(sejour.id, file);
        const { error } = await supabase!.from("sejour_photos").insert({ sejour_id: sejour.id, path, position: pos++ });
        if (error) throw error;
      }
      setMessage({ tone: "success", text: "Photos ajoutées. Elles restent floutées jusqu'à ce que vous les confirmiez." });
    } catch (e) {
      setMessage({ tone: "danger", text: errorText(e) });
    }
    setBusy(false);
    refresh();
  };

  const update = async (p: PhotoRow, patch: Partial<PhotoRow>) => {
    const { error } = await supabase!.from("sejour_photos").update(patch).eq("id", p.id);
    if (error) setMessage({ tone: "danger", text: error.message });
    refresh();
  };

  const supprimer = async (p: PhotoRow) => {
    if (!confirm("Supprimer cette photo ?")) return;
    await supprimerFichier(p.path);
    await supabase!.from("sejour_photos").delete().eq("id", p.id);
    refresh();
  };

  return (
    <div>
      <p className="font-body text-sm text-muted-foreground mb-4">La première photo sert de couverture sur la page Séjours.</p>
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
        {liste.map((p, i) => (
          <figure key={p.id} className="border border-border rounded-sm bg-background overflow-hidden">
            <div className="relative aspect-[4/3] bg-muted">
              <img src={photoUrl(p.path) ?? ""} alt="" className={`w-full h-full object-cover ${p.confirmee ? "" : "blur-[3px] opacity-80"}`} />
              {i === 0 && <span className="absolute top-2 left-2 px-2 py-0.5 bg-background/90 font-body text-[10px] uppercase tracking-[0.15em]">Couverture</span>}
            </div>
            <figcaption className="p-2 space-y-2">
              <input
                defaultValue={p.legende}
                onBlur={(e) => e.target.value !== p.legende && update(p, { legende: e.target.value })}
                placeholder="Légende"
                className={`${inputClass} py-1.5 text-xs`}
              />
              <div className="flex items-center justify-between">
                <Confirme value={p.confirmee} onChange={(v) => update(p, { confirmee: v })} />
                <span className="flex">
                  <IconButton label="Avancer" disabled={i === 0} onClick={() => deplacer("sejour_photos", liste, i, -1).then(refresh)}>
                    <ArrowLeft className="w-3.5 h-3.5" />
                  </IconButton>
                  <IconButton label="Reculer" disabled={i === liste.length - 1} onClick={() => deplacer("sejour_photos", liste, i, 1).then(refresh)}>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </IconButton>
                  <IconButton label="Supprimer" danger onClick={() => supprimer(p)}>
                    <Trash2 className="w-3.5 h-3.5" />
                  </IconButton>
                </span>
              </div>
            </figcaption>
          </figure>
        ))}
        <label
          className={`flex flex-col items-center justify-center gap-2 aspect-[4/3] border border-dashed border-border rounded-sm font-body text-xs text-muted-foreground hover:border-bordeaux hover:text-bordeaux cursor-pointer ${busy ? "opacity-50 pointer-events-none" : ""}`}
        >
          <ImagePlus className="w-6 h-6" />
          Ajouter des photos
          <input type="file" accept="image/*" multiple className="sr-only" onChange={(e) => ajouter(e.target.files).then(() => (e.target.value = ""))} />
        </label>
      </div>
      <Msg message={message} />
    </div>
  );
};

const euros = (cents: number | null) => (cents != null ? (cents / 100).toFixed(2).replace(".", ",").replace(",00", "") : "");

const ChambreEditeur = ({ chambre, index, liste, prises }: { chambre: ChambreRow; index: number; liste: ChambreRow[]; prises: number }) => {
  const queryClient = useQueryClient();
  const saved = {
    nom: chambre.nom,
    couchage: chambre.couchage,
    places: chambre.places ? String(chambre.places) : "",
    prix: euros(chambre.prix_cents),
    prixDuo: euros(chambre.prix_duo_cents),
    description: chambre.description,
    avantages: chambre.avantages,
  };
  const [form, setForm] = useState(saved);
  const [open, setOpen] = useState(false);
  const [message, setMessage] = useState<Message>(null);
  const dirty = (Object.keys(saved) as (keyof typeof saved)[]).some((k) => form[k] !== saved[k]);
  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setForm({ ...form, [k]: e.target.value });
  const refresh = () => queryClient.invalidateQueries({ queryKey: ["admin"] });

  const update = async (patch: Partial<ChambreRow>, ok = "Chambre enregistrée.") => {
    const { error } = await supabase!.from("sejour_chambres").update(patch).eq("id", chambre.id);
    setMessage(error ? { tone: "danger", text: error.message } : { tone: "success", text: ok });
    refresh();
  };

  const save = (e: React.FormEvent) => {
    e.preventDefault();
    const prix = parsePrix(form.prix);
    if (Number.isNaN(prix)) return setMessage({ tone: "danger", text: "Prix illisible. Écrivez par exemple « 890 » ou « 1 250,50 »." });
    const prixDuo = parsePrix(form.prixDuo);
    if (Number.isNaN(prixDuo)) return setMessage({ tone: "danger", text: "Prix Duo illisible. Écrivez par exemple « 1 600 » ou laissez vide." });
    const places = form.places.trim() ? Number(form.places) : null;
    if (places !== null && (!Number.isInteger(places) || places < 1)) return setMessage({ tone: "danger", text: "Nombre de places invalide." });
    if (!form.nom.trim()) return setMessage({ tone: "danger", text: "Le nom est obligatoire." });
    update({ nom: form.nom.trim(), couchage: form.couchage.trim(), places, prix_cents: prix, prix_duo_cents: prixDuo, description: form.description.trim(), avantages: form.avantages.trim() });
  };

  const photo = async (file: File | undefined) => {
    if (!file) return;
    try {
      setMessage({ tone: "neutral", text: "Envoi de la photo…" });
      const path = await envoyerPhoto(chambre.sejour_id, file);
      await supprimerFichier(chambre.photo_path);
      update({ photo_path: path }, "Photo enregistrée.");
    } catch (e) {
      setMessage({ tone: "danger", text: errorText(e) });
    }
  };

  const supprimer = async () => {
    if (!confirm(`Supprimer « ${chambre.nom} » ?`)) return;
    await supprimerFichier(chambre.photo_path);
    await supabase!.from("sejour_chambres").delete().eq("id", chambre.id);
    refresh();
  };

  return (
    <li className="border border-border rounded-sm bg-background">
      <div className="flex flex-wrap items-center gap-3 px-4 py-3">
        <button type="button" onClick={() => setOpen((o) => !o)} className="flex-1 min-w-0 text-left">
          <span className="font-body text-sm text-foreground">
            {chambre.vip && <Crown className="inline w-3.5 h-3.5 mr-1.5 text-[#a8853a]" />}
            {chambre.nom}
          </span>
          <span className="ml-3 font-body text-xs text-muted-foreground">{chambre.prix_cents != null ? prixSejour(chambre.prix_cents) : "prix à définir"}</span>
          {chambre.prix_duo_cents != null && <span className="ml-3 font-body text-xs text-muted-foreground">Duo {prixSejour(chambre.prix_duo_cents)}</span>}
          <span className={`ml-3 font-body text-xs ${prises > capaciteChambre(chambre) ? "text-destructive" : "text-muted-foreground"}`}>
            {prises}/{capaciteChambre(chambre)} place{capaciteChambre(chambre) > 1 ? "s" : ""} prise{capaciteChambre(chambre) > 1 ? "s" : ""}
          </span>
          {dirty && <span className="ml-3 font-body text-xs text-bordeaux">non enregistré</span>}
        </button>
        <Complete
          value={chambre.complete}
          pleine={prises >= capaciteChambre(chambre)}
          onChange={(v) => update({ complete: v }, v ? "Chambre affichée « Complet » sur le site." : "Chambre de nouveau disponible.")}
        />
        <Confirme value={chambre.confirmee} onChange={(v) => update({ confirmee: v }, v ? "Chambre visible sur le site." : "Chambre floutée.")} />
        <span className="flex">
          <IconButton label="Monter" disabled={index === 0} onClick={() => deplacer("sejour_chambres", liste, index, -1).then(refresh)}>
            <ArrowUp className="w-4 h-4" />
          </IconButton>
          <IconButton label="Descendre" disabled={index === liste.length - 1} onClick={() => deplacer("sejour_chambres", liste, index, 1).then(refresh)}>
            <ArrowDown className="w-4 h-4" />
          </IconButton>
          <IconButton label="Supprimer" danger onClick={supprimer}>
            <Trash2 className="w-4 h-4" />
          </IconButton>
        </span>
      </div>
      {open && (
        <form onSubmit={save} className="px-4 pb-5 pt-1 space-y-4 border-t border-border">
          <div className="grid gap-4 md:grid-cols-[2fr_2fr_1fr_1fr_1fr] pt-4">
            <Field label="Nom">
              <input value={form.nom} onChange={set("nom")} className={inputClass} />
            </Field>
            <Field label="Couchage">
              <input value={form.couchage} onChange={set("couchage")} className={inputClass} placeholder="1 lit double" />
            </Field>
            <Field label="Places">
              <input inputMode="numeric" value={form.places} onChange={set("places")} className={inputClass} />
            </Field>
            <Field label="Prix (€ / pers.)">
              <input inputMode="decimal" value={form.prix} onChange={set("prix")} className={inputClass} />
            </Field>
            <Field label="Prix Duo (€ / 2 pers.)">
              <input inputMode="decimal" value={form.prixDuo} onChange={set("prixDuo")} className={inputClass} placeholder="aucun" />
            </Field>
          </div>
          <p className="font-body text-xs text-muted-foreground -mt-2">
            Prix Duo : prix total pour deux personnes qui partagent la chambre (laisser vide s'il n'y a pas d'offre Duo). Une réservation en duo
            compte pour deux places.
          </p>
          <label className="flex items-center gap-3 font-body text-sm text-foreground cursor-pointer w-fit">
            <input type="checkbox" checked={chambre.vip} onChange={(e) => update({ vip: e.target.checked }, e.target.checked ? "Rangée en catégorie VIP." : "Retirée de la catégorie VIP.")} className="accent-[hsl(var(--bordeaux))]" />
            Catégorie VIP
          </label>
          <Field label="Description">
            <textarea rows={3} value={form.description} onChange={set("description")} className={inputClass} />
          </Field>
          <Field label="Avantages" hint="Un par ligne, ex. « Salle de bain privée », « Petit-déjeuner servi en chambre ».">
            <textarea rows={3} value={form.avantages} onChange={set("avantages")} className={inputClass} />
          </Field>
          <div className="flex flex-wrap items-center gap-4">
            <PrimaryButton type="submit">Enregistrer</PrimaryButton>
            <label className="inline-flex items-center gap-2 font-body text-xs tracking-[0.15em] uppercase text-muted-foreground hover:text-foreground cursor-pointer">
              <ImagePlus className="w-4 h-4" /> {chambre.photo_path ? "Changer la photo" : "Ajouter une photo"}
              <input type="file" accept="image/*" className="sr-only" onChange={(e) => photo(e.target.files?.[0])} />
            </label>
            {chambre.photo_path && <img src={photoUrl(chambre.photo_path) ?? ""} alt="" className="h-12 w-16 object-cover rounded-sm" />}
          </div>
          <Msg message={message} />
        </form>
      )}
    </li>
  );
};

const Chambres = ({ sejour }: { sejour: SejourRow }) => {
  const queryClient = useQueryClient();
  const reservations = useReservations();
  const prises = placesPrises((reservations.data ?? []).filter((r) => r.sejour_id === sejour.id));
  const chambres = useTable<ChambreRow>("sejour_chambres", [sejour.id], (q) => q.eq("sejour_id", sejour.id).order("position").order("created_at"));
  const liste = chambres.data ?? [];
  const ajouter = async (vip: boolean) => {
    await supabase!.from("sejour_chambres").insert({ sejour_id: sejour.id, nom: vip ? "Suite" : "Nouvelle chambre", vip, position: prochainePosition(liste) });
    queryClient.invalidateQueries({ queryKey: ["admin"] });
  };
  return (
    <div>
      <ul className="space-y-2 mb-4">
        {liste.map((c, i) => (
          <ChambreEditeur key={c.id} chambre={c} index={i} liste={liste} prises={prises.get(c.id) ?? 0} />
        ))}
      </ul>
      <div className="flex flex-wrap gap-3">
        <SecondaryButton onClick={() => ajouter(false)}>
          <Plus className="w-4 h-4" /> Ajouter une chambre
        </SecondaryButton>
        <SecondaryButton onClick={() => ajouter(true)}>
          <Crown className="w-4 h-4" /> Ajouter une chambre VIP
        </SecondaryButton>
      </div>
    </div>
  );
};

const ActiviteEditeur = ({ activite, index, liste }: { activite: ActiviteRow; index: number; liste: ActiviteRow[] }) => {
  const queryClient = useQueryClient();
  const saved = { moment: activite.moment, titre: activite.titre, description: activite.description };
  const [form, setForm] = useState(saved);
  const [message, setMessage] = useState<Message>(null);
  const dirty = (Object.keys(saved) as (keyof typeof saved)[]).some((k) => form[k] !== saved[k]);
  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setForm({ ...form, [k]: e.target.value });
  const refresh = () => queryClient.invalidateQueries({ queryKey: ["admin"] });
  const update = async (patch: Partial<ActiviteRow>, ok: string) => {
    const { error } = await supabase!.from("sejour_activites").update(patch).eq("id", activite.id);
    setMessage(error ? { tone: "danger", text: error.message } : { tone: "success", text: ok });
    refresh();
  };
  return (
    <li className="p-4 border border-border rounded-sm bg-background">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!form.titre.trim()) return setMessage({ tone: "danger", text: "Le titre est obligatoire." });
          update({ moment: form.moment.trim(), titre: form.titre.trim(), description: form.description.trim() }, "Activité enregistrée.");
        }}
        className="space-y-3"
      >
        <div className="grid gap-3 md:grid-cols-[12rem_1fr_auto] md:items-end">
          <Field label="Moment">
            <input value={form.moment} onChange={set("moment")} className={inputClass} placeholder="Jour 1 · soir" />
          </Field>
          <Field label="Activité">
            <input value={form.titre} onChange={set("titre")} className={inputClass} />
          </Field>
          <span className="flex items-center gap-1">
            <Confirme value={activite.confirmee} onChange={(v) => update({ confirmee: v }, v ? "Activité visible." : "Activité floutée.")} />
            <IconButton label="Monter" disabled={index === 0} onClick={() => deplacer("sejour_activites", liste, index, -1).then(refresh)}>
              <ArrowUp className="w-4 h-4" />
            </IconButton>
            <IconButton label="Descendre" disabled={index === liste.length - 1} onClick={() => deplacer("sejour_activites", liste, index, 1).then(refresh)}>
              <ArrowDown className="w-4 h-4" />
            </IconButton>
            <IconButton
              label="Supprimer"
              danger
              onClick={async () => {
                if (!confirm(`Supprimer « ${activite.titre} » ?`)) return;
                await supabase!.from("sejour_activites").delete().eq("id", activite.id);
                refresh();
              }}
            >
              <Trash2 className="w-4 h-4" />
            </IconButton>
          </span>
        </div>
        <textarea rows={2} value={form.description} onChange={set("description")} className={inputClass} placeholder="Détails (facultatif)" />
        {dirty && <SecondaryButton type="submit">Enregistrer</SecondaryButton>}
        <Msg message={message} />
      </form>
    </li>
  );
};

const Activites = ({ sejour }: { sejour: SejourRow }) => {
  const queryClient = useQueryClient();
  const activites = useTable<ActiviteRow>("sejour_activites", [sejour.id], (q) => q.eq("sejour_id", sejour.id).order("position").order("created_at"));
  const liste = activites.data ?? [];
  return (
    <div>
      <ul className="space-y-2 mb-4">
        {liste.map((a, i) => (
          <ActiviteEditeur key={a.id} activite={a} index={i} liste={liste} />
        ))}
      </ul>
      <SecondaryButton
        onClick={async () => {
          await supabase!.from("sejour_activites").insert({ sejour_id: sejour.id, titre: "Nouvelle activité", position: prochainePosition(liste) });
          queryClient.invalidateQueries({ queryKey: ["admin"] });
        }}
      >
        <Plus className="w-4 h-4" /> Ajouter une activité
      </SecondaryButton>
    </div>
  );
};

/** Inscrits, minimum, date limite ; et l'annulation du séjour avec remboursement intégral. */
const Inscriptions = ({ sejour }: { sejour: SejourRow }) => {
  const queryClient = useQueryClient();
  const reservations = useReservations();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<Message>(null);
  const siennes = (reservations.data ?? []).filter((r) => r.sejour_id === sejour.id);
  const bilan = bilanInscriptions(sejour, siennes);
  const payees = siennes.filter((r) => r.statut === "acompte" || r.statut === "payee");
  const encaisse = payees.reduce((t, r) => t + r.montant_paye_cents - r.acompte_rembourse_cents - r.solde_rembourse_cents, 0);
  if (!sejour.date_limite_inscription && !sejour.participants_min && !sejour.annule_le && payees.length === 0) return null;

  const confirme = payees.length > 0 && sejourConfirme(sejour, bilan.inscrits);
  const envoyerGroupe = async () => {
    if (!confirm(`Envoyer le lien du groupe WhatsApp par e-mail aux ${payees.length} participant${payees.length > 1 ? "s" : ""} ?`)) return;
    setBusy(true);
    try {
      const r = await callApi<{ envoyes: number; total: number }>("admin", { action: "sejour-groupe", sejourId: sejour.id });
      setMessage({ tone: r.envoyes === r.total ? "success" : "danger", text: `Lien envoyé à ${r.envoyes} participant${r.envoyes > 1 ? "s" : ""} sur ${r.total}.` });
    } catch (e) {
      setMessage({ tone: "danger", text: errorText(e) });
    }
    setBusy(false);
  };

  const annuler = async () => {
    if (
      !confirm(
        `Annuler « ${sejour.titre} » ?\n\n${payees.length} réservation${payees.length > 1 ? "s" : ""} payée${payees.length > 1 ? "s" : ""} : ${prixSejour(encaisse)} seront remboursés à 100 % par Stripe, chaque personne recevra un e-mail, et le séjour sera retiré du site.\n\nC'est définitif.`,
      )
    )
      return;
    setBusy(true);
    try {
      const r = await callApi<{ rembourses: number; erreurs: string[] }>("admin", { action: "sejour-annuler", sejourId: sejour.id });
      setMessage(
        r.erreurs.length
          ? { tone: "danger", text: `Annulation incomplète, relancez-la. ${r.erreurs.join(" · ")}` }
          : { tone: "success", text: `Séjour annulé : ${r.rembourses} personne${r.rembourses > 1 ? "s" : ""} remboursée${r.rembourses > 1 ? "s" : ""} et prévenue${r.rembourses > 1 ? "s" : ""}.` },
      );
    } catch (e) {
      setMessage({ tone: "danger", text: errorText(e) });
    }
    setBusy(false);
    queryClient.invalidateQueries({ queryKey: ["admin"] });
  };

  return (
    <div className={`mb-6 p-4 rounded-sm border ${bilan.aAnnuler ? "border-destructive/60 bg-destructive/5" : "border-border bg-muted/30"} space-y-3`}>
      <p className="font-body text-sm text-foreground">
        <strong>{bilan.inscrits}</strong> participant{bilan.inscrits > 1 ? "s" : ""} inscrit{bilan.inscrits > 1 ? "s" : ""}
        {sejour.participants_min ? ` sur ${sejour.participants_min} minimum` : ""}
        {sejour.date_limite_inscription && ` · inscriptions ${bilan.closes ? "closes depuis le" : "jusqu'au"} ${dateLongue(sejour.date_limite_inscription)}`}
      </p>
      {sejour.annule_le ? (
        <p className="font-body text-sm text-bordeaux">Séjour annulé le {formatDate(sejour.annule_le)} : les participants ont été remboursés.</p>
      ) : bilan.aAnnuler ? (
        <p className="font-body text-sm text-destructive">La date limite est passée et le minimum n'est pas atteint : le séjour doit être annulé.</p>
      ) : bilan.closes && sejour.participants_min ? (
        <p className="font-body text-sm text-foreground">Minimum atteint : le séjour est confirmé.</p>
      ) : confirme && sejour.participants_min ? (
        <p className="font-body text-sm text-foreground">Minimum atteint.</p>
      ) : null}
      <div className="flex flex-wrap gap-2">
        {confirme && (
          <SecondaryButton disabled={busy || !sejour.whatsapp_url} onClick={envoyerGroupe} title={sejour.whatsapp_url ? undefined : "Ajoutez d'abord le lien du groupe dans les infos."}>
            Envoyer le lien du groupe WhatsApp
          </SecondaryButton>
        )}
        {!sejour.annule_le && (bilan.aAnnuler || payees.length > 0) && (
          <SecondaryButton disabled={busy} onClick={annuler}>
            {busy ? "En cours…" : "Annuler le séjour et rembourser tout le monde"}
          </SecondaryButton>
        )}
      </div>
      <Msg message={message} />
    </div>
  );
};

const onglets = [
  { id: "infos", label: "Textes et lieu" },
  { id: "photos", label: "Photos" },
  { id: "chambres", label: "Chambres et tarifs" },
  { id: "activites", label: "Activités" },
] as const;

const SejourEditeur = ({ sejour, index, liste }: { sejour: SejourRow; index: number; liste: SejourRow[] }) => {
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [onglet, setOnglet] = useState<(typeof onglets)[number]["id"]>("infos");
  const refresh = () => queryClient.invalidateQueries({ queryKey: ["admin"] });

  const supprimer = async () => {
    if (!confirm(`Supprimer « ${sejour.titre} », avec ses photos, chambres et activités ? Les demandes d'appel sont conservées.`)) return;
    const { data: photos } = await supabase!.from("sejour_photos").select("path").eq("sejour_id", sejour.id);
    const { data: chambres } = await supabase!.from("sejour_chambres").select("photo_path").eq("sejour_id", sejour.id);
    const fichiers = [...(photos ?? []).map((p) => p.path), ...(chambres ?? []).map((c) => c.photo_path)].filter(Boolean) as string[];
    if (fichiers.length) await supabase!.storage.from(SEJOURS_BUCKET).remove(fichiers);
    await supabase!.from("sejours").delete().eq("id", sejour.id);
    refresh();
  };

  return (
    <li className="border border-border rounded-sm bg-background">
      <div className="flex flex-wrap items-center gap-3 px-4 py-3">
        <button type="button" onClick={() => setOpen((o) => !o)} className="flex-1 min-w-0 text-left">
          <span className="font-display text-lg text-foreground">{sejour.titre}</span>
          <span className="ml-3 font-body text-xs text-muted-foreground">
            {sejour.statut === "ouvert" ? "Inscriptions ouvertes" : sejour.statut === "complet" ? "Complet" : "À venir · inscriptions fermées"}
            {sejour.annule_le ? " · annulé" : !sejour.publie && " · masqué"}
          </span>
        </button>
        <label className="flex items-center gap-2 font-body text-xs text-muted-foreground cursor-pointer">
          <input
            type="checkbox"
            checked={sejour.publie}
            onChange={async (e) => {
              await supabase!.from("sejours").update({ publie: e.target.checked }).eq("id", sejour.id);
              refresh();
            }}
            className="accent-[hsl(var(--bordeaux))]"
          />
          Publié
        </label>
        <Link to={`/sejours/${sejour.id}`} target="_blank" className="p-1.5 text-muted-foreground hover:text-foreground" title="Voir la page (aperçu, même inscriptions fermées)">
          <ExternalLink className="w-4 h-4" />
        </Link>
        <span className="flex">
          <IconButton label="Monter" disabled={index === 0} onClick={() => deplacer("sejours", liste, index, -1).then(refresh)}>
            <ArrowUp className="w-4 h-4" />
          </IconButton>
          <IconButton label="Descendre" disabled={index === liste.length - 1} onClick={() => deplacer("sejours", liste, index, 1).then(refresh)}>
            <ArrowDown className="w-4 h-4" />
          </IconButton>
          <IconButton label="Supprimer le séjour" danger onClick={supprimer}>
            <Trash2 className="w-4 h-4" />
          </IconButton>
        </span>
      </div>
      {open && (
        <div className="px-4 pb-6 border-t border-border">
          <div className="pt-5">
            <Inscriptions sejour={sejour} />
          </div>
          <div role="tablist" className="flex gap-1 border-b border-border mb-6 overflow-x-auto">
            {onglets.map((o) => (
              <button
                key={o.id}
                type="button"
                role="tab"
                aria-selected={onglet === o.id}
                onClick={() => setOnglet(o.id)}
                className={`px-4 py-3 -mb-px border-b-2 font-body text-xs tracking-[0.15em] uppercase whitespace-nowrap ${
                  onglet === o.id ? "border-bordeaux text-bordeaux" : "border-transparent text-muted-foreground hover:text-foreground"
                }`}
              >
                {o.label}
              </button>
            ))}
          </div>
          {onglet === "infos" && <Infos sejour={sejour} />}
          {onglet === "photos" && <Photos sejour={sejour} />}
          {onglet === "chambres" && <Chambres sejour={sejour} />}
          {onglet === "activites" && <Activites sejour={sejour} />}
        </div>
      )}
    </li>
  );
};

const ListeSejours = () => {
  const queryClient = useQueryClient();
  const sejours = useSejoursAdmin();
  const [titre, setTitre] = useState("");
  const [message, setMessage] = useState<Message>(null);
  const liste = sejours.data ?? [];

  const ajouter = async (e: React.FormEvent) => {
    e.preventDefault();
    const id = slugify(titre.replace(/^séjour\s+(dans un|dans une|au|à la|à|en)\s+/i, ""));
    if (!titre.trim() || !id) return setMessage({ tone: "danger", text: "Donnez un titre au séjour." });
    if (liste.some((s) => s.id === id)) return setMessage({ tone: "danger", text: "Un séjour porte déjà ce nom." });
    if (id === "reserver") return setMessage({ tone: "danger", text: "Ce nom est réservé par le site. Choisissez-en un autre." });
    const { error } = await supabase!.from("sejours").insert({ id, titre: titre.trim(), position: prochainePosition(liste) });
    setMessage(error ? { tone: "danger", text: error.message } : { tone: "success", text: `Séjour créé : mlhorion.com/sejours/${id}` });
    setTitre("");
    queryClient.invalidateQueries({ queryKey: ["admin"] });
  };

  return (
    <Card
      title="Les séjours"
      intro={
        <>
          Ouvrez un séjour pour modifier ses textes, son lieu, ses photos, ses chambres et ses activités. Tout ce qui est <strong>flouté</strong>{" "}
          apparaît flou sur le site, sans son contenu (les prix flous ne peuvent pas être lus). Tout nouvel élément commence flouté, et ce
          qui est laissé vide (prix, lieu, dates, photos) reste flou même confirmé.
        </>
      }
    >
      {sejours.isError && <Notice tone="danger">Séjours introuvables : la migration « sejours » a-t-elle été exécutée dans Supabase ?</Notice>}
      <ul className="space-y-2">
        {liste.map((s, i) => (
          <SejourEditeur key={s.id} sejour={s} index={i} liste={liste} />
        ))}
      </ul>
      <form onSubmit={ajouter} className="mt-6 flex flex-col sm:flex-row gap-3">
        <input value={titre} onChange={(e) => setTitre(e.target.value)} placeholder="Séjour au Château" className={inputClass} />
        <SecondaryButton type="submit" className="whitespace-nowrap">
          <Plus className="w-4 h-4" /> Nouveau séjour
        </SecondaryButton>
      </form>
      <Msg message={message} />
    </Card>
  );
};

/** Liste prioritaire : adresses ajoutées à la main (collées depuis le formulaire), visibles de l'administratrice seule. */
const ListePrioritaire = () => {
  const queryClient = useQueryClient();
  const liste = useTable<{ email: string; ajoute_le: string }>("liste_prioritaire", [], (q) => q.order("ajoute_le", { ascending: false }).order("email"));
  const [texte, setTexte] = useState("");
  const [recherche, setRecherche] = useState("");
  const [ouvert, setOuvert] = useState(false);
  const [message, setMessage] = useState<Message>(null);
  const refresh = () => queryClient.invalidateQueries({ queryKey: ["admin"] });
  const toutes = liste.data ?? [];
  const visibles = toutes.filter((l) => l.email.includes(recherche.trim().toLowerCase()));

  const ajouter = async (e: React.FormEvent) => {
    e.preventDefault();
    const emails = emailListe(texte);
    if (!emails.length) return setMessage({ tone: "danger", text: "Aucune adresse e-mail reconnue." });
    const deja = new Set(toutes.map((l) => l.email));
    const nouvelles = emails.filter((e) => !deja.has(e));
    const { error } = await supabase!.from("liste_prioritaire").upsert(
      emails.map((email) => ({ email })),
      { onConflict: "email", ignoreDuplicates: true },
    );
    if (error) return setMessage({ tone: "danger", text: error.message });
    setTexte("");
    setMessage({ tone: "success", text: `${nouvelles.length} adresse${nouvelles.length > 1 ? "s" : ""} ajoutée${nouvelles.length > 1 ? "s" : ""}${emails.length > nouvelles.length ? ` (${emails.length - nouvelles.length} déjà dans la liste)` : ""}.` });
    refresh();
  };

  const retirer = async (email: string) => {
    if (!confirm(`Retirer ${email} de la liste prioritaire ?`)) return;
    await supabase!.from("liste_prioritaire").delete().eq("email", email);
    refresh();
  };

  const copier = () =>
    navigator.clipboard.writeText(toutes.map((l) => l.email).join("\n")).then(() => setMessage({ tone: "success", text: `${toutes.length} adresses copiées.` }));

  return (
    <Card
      title={`Liste prioritaire · ${toutes.length}`}
      intro={
        <>
          À l'ouverture de chaque séjour, ces personnes ont {PRIORITE_HEURES} h pour réserver leur appel avant tout le monde (réglez l'ouverture dans les infos du
          séjour). Si elles ont un compte avec la même adresse, leur espace l'indique.
        </>
      }
    >
      <form onSubmit={ajouter} className="space-y-3">
        <Field label="Ajouter des adresses" hint="Collez-en autant que vous voulez : une par ligne, ou séparées par des virgules.">
          <textarea rows={3} value={texte} onChange={(e) => setTexte(e.target.value)} className={inputClass} placeholder="prenom@example.com" />
        </Field>
        <div className="flex flex-wrap gap-2">
          <PrimaryButton type="submit">
            <Plus className="w-4 h-4" /> Ajouter
          </PrimaryButton>
          <SecondaryButton type="button" onClick={() => setOuvert((o) => !o)}>
            {ouvert ? "Masquer la liste" : "Voir la liste"}
          </SecondaryButton>
          {toutes.length > 0 && (
            <SecondaryButton type="button" onClick={copier}>
              <Copy className="w-4 h-4" /> Copier toutes les adresses
            </SecondaryButton>
          )}
        </div>
      </form>
      <Msg message={message} />
      {ouvert && (
        <div className="mt-6">
          <input value={recherche} onChange={(e) => setRecherche(e.target.value)} className={`${inputClass} mb-3`} placeholder="Rechercher une adresse" />
          <ul className="divide-y divide-border border border-border rounded-sm max-h-80 overflow-y-auto">
            {visibles.map((l) => (
              <li key={l.email} className="flex items-center justify-between gap-3 px-4 py-2 font-body text-sm">
                <span className="truncate text-foreground">{l.email}</span>
                <IconButton label="Retirer" danger onClick={() => retirer(l.email)}>
                  <X className="w-4 h-4" />
                </IconButton>
              </li>
            ))}
            {!visibles.length && <li className="px-4 py-3 font-body text-sm text-muted-foreground">Aucune adresse.</li>}
          </ul>
        </div>
      )}
    </Card>
  );
};

const AdminSejours = () => (
  <div className="space-y-8">
    <Demandes />
    <Creneaux />
    <ListePrioritaire />
    <ListeSejours />
  </div>
);

export default AdminSejours;
