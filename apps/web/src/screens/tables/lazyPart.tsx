import { use, type ComponentType, type FunctionComponent } from "react";

/**
 * Oyunun ekran parçası (tahta, özet görünümü) ayrı dosyada iner: ilk açılışta yalnız menü yüklenir,
 * her yeni oyun yalnız kendi parçasını büyütür. `preload` oyun sayfası açılınca çağrılır; yüklenmiş
 * parça beklemeden çizilir (React.lazy ilk çizimde her zaman bekletir, testler de anında çizim ister).
 */
export interface LazyLoader {
  readonly preload: () => Promise<void>;
  readonly loaded: () => boolean;
}

/** Bir dosyanın dışa aktardıklarını bir kez yükler; aynı dosyadan birden çok parça aynı yükleyiciyi paylaşır. */
export function loader<M>(load: () => Promise<M>): LazyLoader & { readonly get: () => M | null } {
  let mod: M | null = null;
  let pending: Promise<void> | null = null;
  // Yükleme hatası saklanmaz: bir sonraki deneme dosyayı yeniden ister (güncelleme sırasında dosya
  // bir an bulunamayabilir).
  const preload = () =>
    (pending ??= load().then(
      (m) => void (mod = m),
      (error: unknown) => {
        pending = null;
        throw error;
      },
    ));
  return { preload, loaded: () => mod !== null, get: () => mod };
}

/** Yükleyicinin dosyasından bir bileşen: yüklenmişse hemen, değilse yüklenince (`Suspense` içinde) çizilir. */
export function lazyPart<M, P extends object>(from: LazyLoader & { readonly get: () => M | null }, pick: (m: M) => ComponentType<P>): FunctionComponent<P> {
  function LazyPart(props: P) {
    let mod = from.get();
    if (mod === null) {
      use(from.preload());
      mod = from.get()!;
    }
    const Part = pick(mod);
    return <Part {...props} />;
  }
  return LazyPart;
}
