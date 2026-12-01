import { supabase } from "./supabase";
import { SEJOURS_BUCKET } from "./sejours";

/** Adresse publique d'une photo du stockage « sejours ». */
export const photoUrl = (path: string | null | undefined) =>
  path && supabase ? supabase.storage.from(SEJOURS_BUCKET).getPublicUrl(path).data.publicUrl : null;
