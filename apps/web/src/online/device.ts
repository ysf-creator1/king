/**
 * Cihazın gizli anahtarı (`king.lobby.secret`): bir kez üretilir. Sunucu oyuncu kodunu ve güç puanının kimliğini
 * bundan türetir; başka oyuncuya hiç gitmez. Taşıma koduyla başka telefondaki anahtar buraya yazılabilir.
 */
const SECRET_KEY = "king.lobby.secret";

const hex = (bytes: Uint8Array): string => Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");

export function deviceSecret(storage: Storage | undefined = globalThis.localStorage, randomBytes: (n: number) => Uint8Array = (n) => crypto.getRandomValues(new Uint8Array(n))): string {
  try {
    const saved = storage?.getItem(SECRET_KEY);
    if (saved && /^[0-9a-f]{32}$/.test(saved)) return saved;
  } catch {
    // Depolama yoksa her açılışta yeni kod.
  }
  const fresh = hex(randomBytes(16));
  adoptSecret(fresh, storage);
  return fresh;
}

export function adoptSecret(secret: string, storage: Storage | undefined = globalThis.localStorage): void {
  try {
    storage?.setItem(SECRET_KEY, secret);
  } catch {
    // yok say
  }
}
