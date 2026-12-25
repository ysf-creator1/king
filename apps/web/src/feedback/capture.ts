/** Nota eklenenler: masanın o anki hâli ve küçültülmüş görüntü. */
import { appStore } from "../game/useGame";
import { appOnlineStore } from "../online/useOnline";
import { appTablesStore } from "../tables/useTables";
import { activityOf } from "../usage/watch";

/** Masanın hâli. Çevrimiçi oyunda yalnız kendi görüşüm: başkasının eli telefonda zaten yoktur. Oda kodu ve oturum gitmez. */
export function captureTable(): unknown {
  const [game, tables, online] = [appStore().getState(), appTablesStore().getState(), appOnlineStore().getState()];
  const activity = activityOf(game, tables, online);
  if (activity === null) return undefined;
  if (activity === "king") return { oyun: "king", durum: game.session?.state };
  if (activity.startsWith("online:")) return { oyun: activity.slice(7), cevrimici: true, koltuk: online.session?.seat, gorus: activity === "online:king" ? online.game?.view : online.table?.view };
  return { oyun: activity, masa: tables.table };
}

const SIZES = [
  { side: 1600, quality: 0.82 },
  { side: 1200, quality: 0.7 },
  { side: 900, quality: 0.6 },
] as const;
const MAX_CHARS = 1_600_000;

/** Fotoğrafı JPEG olarak küçültür (base64). Yeniden çizildiği için konum gibi ek bilgiler silinir. Açılamazsa hata verir. */
export async function shrinkPhoto(file: Blob): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    for (const { side, quality } of SIZES) {
      const k = Math.min(1, side / Math.max(img.naturalWidth, img.naturalHeight));
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(img.naturalWidth * k));
      canvas.height = Math.max(1, Math.round(img.naturalHeight * k));
      const ctx = canvas.getContext("2d");
      if (!ctx) break;
      ctx.fillStyle = "#fff";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      const data = canvas.toDataURL("image/jpeg", quality).split(",")[1] ?? "";
      if (data.length > 0 && data.length <= MAX_CHARS) return data;
    }
    throw new Error("Görüntü küçültülemedi");
  } finally {
    URL.revokeObjectURL(url);
  }
}
