import { useEffect, useState } from "react";
import { strings } from "../../i18n";
import s from "./Tables.module.css";

/** "Pes et": yanlışlıkla basılmasın diye ikinci dokunuşta onaylanır; 4 saniye sonra vazgeçer. */
export function ResignButton({ onResign, disabled }: { onResign(): void; disabled: boolean }) {
  const [sure, setSure] = useState(false);
  useEffect(() => {
    if (!sure) return;
    const id = setTimeout(() => setSure(false), 4000);
    return () => clearTimeout(id);
  }, [sure]);
  return (
    <button type="button" className={sure ? s.main : s.small} disabled={disabled} onClick={() => (sure ? onResign() : setSure(true))}>
      {sure ? strings.tables.resignSure : strings.tables.resign}
    </button>
  );
}
