import { useEffect, useMemo, useRef, useState } from "react";
import { Sheet } from "../../components/Sheet";
import { strings } from "../../i18n";
import {
  canShareFiles,
  renderSharePng,
  shareCardModel,
  shareFileName,
  shareOrDownload,
  type ShareCardInput,
  type ShareCardModel,
} from "../../scorekeeper/shareCard";
import type { ShareThemeName } from "../../theme/tokens";
import s from "./Calc.module.css";

const t = strings.calc;
const THEMES: readonly ShareThemeName[] = ["felt", "night", "cream"];
const THEME_KEY = "king.calc.shareTheme";

function savedTheme(): ShareThemeName {
  try {
    const v = localStorage.getItem(THEME_KEY);
    return THEMES.includes(v as ShareThemeName) ? (v as ShareThemeName) : "felt";
  } catch {
    return "felt";
  }
}

export type ShareRenderer = (model: ShareCardModel, theme: ShareThemeName) => Promise<Blob>;

/**
 * Paylaşım görseli paneli (SPEC §6): tema seçimi, önizleme, paylaş / indir.
 * Hesaplayıcı ve bilgisayara karşı oyunun sonu aynı paneli kullanır.
 */
export function ShareSheet({
  input,
  onClose,
  render = renderSharePng,
}: {
  input: ShareCardInput;
  onClose: () => void;
  render?: ShareRenderer;
}) {
  const [theme, setTheme] = useState<ShareThemeName>(savedTheme);
  const [image, setImage] = useState<{ blob: Blob; url: string } | null>(null);
  const [status, setStatus] = useState<string | null>(t.rendering);
  const model = useMemo(() => shareCardModel(input), [input]);
  const [shareable] = useState(canShareFiles);
  const current = useRef<string | null>(null);

  useEffect(() => {
    let alive = true;
    render(model, theme)
      .then((blob) => {
        if (!alive) return;
        const url = URL.createObjectURL(blob);
        if (current.current) URL.revokeObjectURL(current.current);
        current.current = url;
        setImage({ blob, url });
        setStatus(null);
      })
      .catch(() => alive && setStatus(t.shareFailed));
    return () => {
      alive = false;
    };
  }, [model, theme, render]);

  useEffect(
    () => () => {
      if (current.current) URL.revokeObjectURL(current.current);
    },
    [],
  );

  const pickTheme = (next: ShareThemeName) => {
    setTheme(next);
    try {
      localStorage.setItem(THEME_KEY, next);
    } catch {
      // Tercih kaydedilemezse görsel yine çizilir.
    }
  };

  const send = async (preferShare: boolean) => {
    if (!image) return;
    const outcome = await shareOrDownload(image.blob, shareFileName(input.sessionName, input.date), model.title, preferShare);
    if (outcome === "downloaded") setStatus(t.downloaded);
  };

  return (
    <div className={s.sheetHost}>
      <Sheet title={t.shareTitle} subtitle={model.title} onClose={onClose}>
        <div className={s.segment} role="radiogroup" aria-label={t.theme}>
          {THEMES.map((name) => (
            <button
              key={name}
              type="button"
              role="radio"
              aria-checked={theme === name}
              className={theme === name ? s.segOn : s.seg}
              onClick={() => pickTheme(name)}
            >
              {t.themes[name]}
            </button>
          ))}
        </div>
        <div className={s.preview}>{image && <img src={image.url} alt={t.preview} />}</div>
        {status && (
          <p className={s.status} role="status">
            {status}
          </p>
        )}
        <div className={s.sheetActions}>
          {shareable && (
            <button type="button" className={s.accentButton} disabled={!image} onClick={() => void send(true)}>
              {t.shareButton}
            </button>
          )}
          <button type="button" className={shareable ? s.outline : s.accentButton} disabled={!image} onClick={() => void send(false)}>
            {t.downloadButton}
          </button>
        </div>
      </Sheet>
    </div>
  );
}
