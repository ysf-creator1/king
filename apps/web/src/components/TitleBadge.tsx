import type { TitleIndex } from "@king/protocol";
import { TITLE_IDS } from "@king/protocol";
import type { ReactNode } from "react";
import { strings } from "../i18n";

/** Unvan rozetleri: oturduğun yer yükselir (Çırak tabure, Kalfa sandalye, Usta koltuk, Pir taht). Özgün çizim. */
const SEATS: readonly ReactNode[] = [
  // Tabure
  <>
      <g stroke="#2a1505" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round">
      <path d="M13 24L9 43M35 24l4 19M18 25l-1 18M30 25l1 18" stroke="#2a1505" strokeWidth="6"/>
      <path d="M13 24L9 43M35 24l4 19M18 25l-1 18M30 25l1 18" stroke="#d08a45" strokeWidth="3"/>
      <path d="M12 35h24" stroke="#2a1505" strokeWidth="5"/>
      <path d="M12 35h24" stroke="#d08a45" strokeWidth="2.400"/>
      <path d="M7 17q17-6 34 0v8q-17 5-34 0z" fill="#f2cf86"/>
      <path d="M13 15.500v10.500M20 14.500v12.500M28 14.500v12.500M35 15.500v10.500M7.500 21q16.500 5 33 0" fill="none" stroke="#b77a2a" strokeWidth="1.500"/>
      </g>
  </>,
  // Sandalye
  <>
      <g stroke="#2a1505" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round">
      <path d="M12 5v38M36 5v38" stroke="#2a1505" strokeWidth="7"/>
      <path d="M12 5v38M36 5v38" stroke="#4fa3c7" strokeWidth="3.600"/>
      <path d="M12 9h24v5H12zM12 17h24v4H12z" fill="#7cc5e3"/>
      <path d="M8 26h32l2 7H6z" fill="#f2cf86"/>
      <path d="M15 26l-1.500 7M24 26v7M33 26l1.500 7" fill="none" stroke="#b77a2a" strokeWidth="1.500"/>
      </g>
  </>,
  // Koltuk
  <>
      <g stroke="#2a1505" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round">
      <path d="M11 40v4M37 40v4" strokeWidth="5"/>
      <path d="M10 24V14Q10 5 24 5t14 9v10z" fill="#c9382f"/>
      <path d="M12 26h24v10H12z" fill="#e2564b"/>
      <path d="M4 24q0-5 4.500-5T13 24v7h22v-7q0-5 4.500-5T44 24v16H4z" fill="#b22d26"/>
      <path d="M13 31h22v4H13z" fill="#ef7a6d"/>
      <circle cx="18" cy="13" r="1.200" fill="#ffd76a" stroke="none"/>
      <circle cx="30" cy="13" r="1.200" fill="#ffd76a" stroke="none"/>
      <circle cx="24" cy="19" r="1.200" fill="#ffd76a" stroke="none"/>
      </g>
  </>,
  // Taht
  <>
      <g stroke="#2a1505" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round">
      <path d="M9 13l-1-8 7 4 9-7 9 7 7-4-1 8v16H9z" fill="#f6c945"/>
      <path d="M14 14h20v15H14z" fill="#7a3fb0"/>
      <path d="M4 26h8v5h24v-5h8v14H4z" fill="#f6c945"/>
      <path d="M12 30h24v5H12z" fill="#9c5fd4"/>
      <path d="M8 40v4M40 40v4" strokeWidth="5"/>
      <circle cx="24" cy="6.500" r="2.200" fill="#e2352b" strokeWidth="1.200"/>
      <path d="M24 17l1.500 3 3.300.4-2.400 2.300.6 3.300-3-1.600-3 1.600.6-3.300-2.400-2.300 3.300-.4z" fill="#ffe28a" stroke="none"/>
      </g>
  </>,
];

/** Unvanın adı ("Usta"). */
export const titleName = (title: TitleIndex): string => strings.rating.titles[TITLE_IDS[title]];

/** Unvan rozeti. `plain`: adı yanında yazılıysa ekran okuyucu ikinci kez söylemesin. */
export function TitleBadge({ title, className, plain = false }: { title: TitleIndex; className?: string | undefined; plain?: boolean }) {
  return (
    <svg className={className} viewBox="-1 -1 50 50" data-title={TITLE_IDS[title]} {...(plain ? { "aria-hidden": true } : { role: "img", "aria-label": titleName(title) })}>
      {SEATS[title]}
    </svg>
  );
}
