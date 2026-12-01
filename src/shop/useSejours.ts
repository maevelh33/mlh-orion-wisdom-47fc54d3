import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/lib/supabase";
import type { Creneau, SejourCarte, SejourDetail } from "@/lib/sejours";
import { sejoursParDefaut } from "@/data/sejours";

/** Cartes de la page /sejours ; la liste par défaut tant que la base n'est pas joignable. */
export const useSejoursListe = () => {
  const query = useQuery({
    queryKey: ["sejours"],
    enabled: Boolean(supabase),
    queryFn: async (): Promise<SejourCarte[]> => {
      const { data, error } = await supabase!.rpc("sejours_liste");
      if (error) throw error;
      return data as SejourCarte[];
    },
  });
  const sejours = !supabase || query.isError ? sejoursParDefaut : query.data;
  return { ...query, sejours };
};

/** Page d'un séjour (ce qui n'est pas confirmé arrive vide, pour être flouté). */
export const useSejour = (id: string | undefined) =>
  useQuery({
    queryKey: ["sejour", id],
    enabled: Boolean(supabase && id),
    queryFn: async (): Promise<SejourDetail | null> => {
      const { data, error } = await supabase!.rpc("sejour_detail", { sejour: id });
      if (error) throw error;
      return (data as SejourDetail | null) ?? null;
    },
  });

export const useCreneauxLibres = () =>
  useQuery({
    queryKey: ["creneaux-libres"],
    enabled: Boolean(supabase),
    queryFn: async (): Promise<Creneau[]> => {
      const { data, error } = await supabase!.rpc("creneaux_libres");
      if (error) throw error;
      return data as Creneau[];
    },
  });
