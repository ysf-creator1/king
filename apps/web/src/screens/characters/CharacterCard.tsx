import { useState, type CSSProperties, type KeyboardEvent } from "react";
import { CHARACTERS, type CharacterId } from "../../bots/characters";
import { Sheet } from "../../components/Sheet";
import { format, strings } from "../../i18n";
import { useProgress } from "../../progress/useProgress";
import s from "./CharacterCard.module.css";

const t = strings.character;

/** Karakter kartı: lakap, seviye, tavrı ve sana karşı sonuçları. */
export function CharacterSheet({ id, onClose }: { id: CharacterId; onClose(): void }) {
  const record = useProgress((st) => st.progress.vs[id]);
  const text = strings.characters[id];
  const character = CHARACTERS[id];
  return (
    <Sheet
      fixed
      title={text.nick}
      subtitle={format(t.level, { level: strings.difficulty[character.level] })}
      leading={
        <span className={s.avatar} style={{ background: character.color }} aria-hidden="true">
          {text.name.charAt(0)}
        </span>
      }
      onClose={onClose}
    >
      <p className={s.about}>{text.about}</p>
      <p className={s.record} data-testid="character-record">
        {record && record[0] + record[1] > 0 ? format(t.record, { n: record[0] + record[1], won: record[0], lost: record[1] }) : t.recordNone}
      </p>
      <p className={s.note}>{t.note}</p>
    </Sheet>
  );
}

/**
 * Plakayı karakter kartı açan düğmeye çevirir (yalnız bilgisayar koltuğunda). Plakanın kök öğesine `props`
 * yayılır; `sheet` plakanın yanına çizilir. Avatar rengi `--avatar-bg` ile gelir.
 */
export function useCharacterPlate(id: CharacterId | null | undefined) {
  const [open, setOpen] = useState(false);
  if (!id) return { props: {}, sheet: null };
  const openCard = () => setOpen(true);
  const props = {
    role: "button",
    tabIndex: 0,
    // Ad görünen yazıdan gelir (plakadaki ad ve puan); açıklama ipucu olarak.
    title: format(t.open, { nick: strings.characters[id].nick }),
    "aria-haspopup": "dialog",
    "data-character": id,
    onClick: openCard,
    onKeyDown: (e: KeyboardEvent) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        openCard();
      }
    },
    style: { "--avatar-bg": CHARACTERS[id].color } as CSSProperties,
  } as const;
  // Panel plakanın içinde çizilir: tıklama ve tuşlar plakaya çıkıp kartı yeniden açmasın.
  const sheet = open ? (
    <span className={s.contain} onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()}>
      <CharacterSheet id={id} onClose={() => setOpen(false)} />
    </span>
  ) : null;
  return { props, sheet };
}
