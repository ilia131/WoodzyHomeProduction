import { ActionForm } from "@/components/validated-form";
import { Heart } from "lucide-react";
import { saveFavorite } from "@/app/actions";
import { favoriteIds } from "@/lib/catalog";

export async function FavoriteButton({ id, remove }: { id: number; remove?: boolean }) {
  const saved = remove ?? (await favoriteIds([id])).has(id);
  return <ActionForm action={saveFavorite} className="favorite-control" pressed={saved}
    label={saved ? "حذف از علاقه‌مندی‌ها" : "افزودن به علاقه‌مندی‌ها"}
    icon={<Heart size={18} fill={saved ? "currentColor" : "none"}/>}
    fields={[{ name: "product", label: "", type: "hidden", value: id }, { name: "remove", label: "", type: "hidden", value: saved }]}/>;
}
