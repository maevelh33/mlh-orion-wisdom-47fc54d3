import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Moon } from "lucide-react";
import FadeIn from "@/components/FadeIn";
import { chambreReservee, prixSejour, type ReservationRow } from "@/lib/sejours";
import { supabase } from "@/lib/supabase";
import { useSejoursListe } from "./useSejours";

const libelle: Record<ReservationRow["statut"], string> = {
  invitee: "Invitation à réserver",
  acompte: "Place réservée · solde à régler",
  payee: "Réglé",
  annulee: "Annulée",
};

/** Réservations de Séjours Orion dans l'espace client (rattachées par l'adresse e-mail). */
const SejoursCard = ({ userId }: { userId: string | undefined }) => {
  const { sejours = [] } = useSejoursListe();
  const reservations = useQuery({
    queryKey: ["mes-sejours", userId],
    enabled: Boolean(supabase && userId),
    queryFn: async (): Promise<ReservationRow[]> => {
      const { data, error } = await supabase!.from("sejour_reservations").select("*").eq("user_id", userId!).neq("statut", "annulee").order("created_at", { ascending: false });
      if (error) throw error;
      return data as ReservationRow[];
    },
  });
  const liste = reservations.data ?? [];
  if (!liste.length) return null;

  return (
    <FadeIn className="mb-16">
      <h2 className="font-body text-xs tracking-[0.3em] uppercase text-bordeaux mb-6">Mes séjours</h2>
      <ul className="space-y-3">
        {liste.map((r) => (
          <li key={r.id}>
            <Link to={`/sejours/reserver/${r.token}`} className="flex gap-5 p-5 bg-cream border border-[#c9a44c]/30 rounded-sm hover:border-[#c9a44c] transition-colors">
              <Moon className="w-7 h-7 text-[#a8853a] shrink-0 mt-1" />
              <div className="min-w-0">
                <p className="font-display text-2xl text-foreground leading-tight">{sejours.find((s) => s.id === r.sejour_id)?.titre ?? "Séjour Orion"}</p>
                <p className="font-body text-sm text-muted-foreground mt-1">
                  {libelle[r.statut]}
                  {r.chambre_nom && ` · ${chambreReservee(r)}`}
                  {r.prix_cents != null && r.statut !== "invitee" && ` · ${prixSejour(r.montant_paye_cents)} réglés sur ${prixSejour(r.prix_cents)}`}
                </p>
              </div>
            </Link>
          </li>
        ))}
      </ul>
    </FadeIn>
  );
};

export default SejoursCard;
