import { strings } from "../i18n";
import s from "./TeaGlass.module.css";

/** Çay bardağı: kart oyunlarında o eli başlatan oyuncunun plakasında, el bitene kadar durur. */
export function TeaGlass() {
  return (
    <svg className={s.glass} viewBox="0 0 26 32" role="img" aria-label={strings.table.starter}>
      <ellipse cx="13" cy="28.5" rx="12" ry="3" fill="#fbf8ef" stroke="#b8801b" />
      <path d="M6 5h14c0 5-3.4 6.4-3.4 10.500S20 21 19.300 26.500H6.700C6 21 9.400 19.600 9.400 15.500S6 10 6 5z" fill="#fff" fillOpacity=".35" stroke="#fff" strokeWidth="1.200" />
      <path d="M7 9h12c-.6 3-2.900 4-2.900 6.700 0 3.600 3 5.300 2.700 10.200H7.200c-.3-4.900 2.700-6.600 2.700-10.200C9.900 13 7.600 12 7 9z" fill="#b5341b" />
      <path d="M10.500 3.500c-1-1 .8-1.600 0-3M15 3.500c-1-1 .8-1.600 0-3" stroke="#fff" strokeOpacity=".8" fill="none" strokeLinecap="round" />
    </svg>
  );
}
