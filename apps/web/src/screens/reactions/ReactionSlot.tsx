import s from "./Reactions.module.css";

/**
 * Tepki düğmelerinin tahtada ayrılmış yeri (kendi plakamın yanı). Düğmeler buraya çizilir; yazı ve taşlar
 * bu yerin çevresine dizildiği için üstlerine binmez. Birden çok yuva varsa (ekran boyuna göre biri gizli) görüneni
 * kullanılır. Yuvası olmayan masada (King) düğmeler plakanın yanına ölçülür.
 */
export function ReactionSlot({ className }: { className?: string | undefined }) {
  return <span className={[s.slot, className ?? ""].join(" ")} data-reaction-slot="" />;
}
