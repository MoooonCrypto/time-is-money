// Plan state: free or Pro (month ¥100 / lifetime ¥1,000). One flag the screens read (`isPro`).
// Lapsing does not touch what already exists: nothing is deleted or switched off; only creating new
// Pro things (more templates, strict, more windows) is closed.
import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";

import { purchases, type Plan, type Prices } from "../native/purchases";

export interface ProState {
  isPro: boolean;
  /** Purchases can be made (SDK + key present). */
  available: boolean;
  prices: Prices;
  buy(plan: Plan): Promise<boolean>;
  restore(): Promise<boolean>;
  /** Development builds only. */
  devSetPro(on: boolean): void;
}

const Ctx = createContext<ProState | null>(null);

export function ProProvider({ children }: { children: React.ReactNode }) {
  const [real, setReal] = useState(false);
  const [dev, setDev] = useState(false);
  const [prices, setPrices] = useState<Prices>({ monthly: null, lifetime: null });

  useEffect(() => {
    if (!purchases.available) return;
    let alive = true;
    purchases.getIsPro().then((v) => alive && setReal(v), () => undefined);
    purchases.getPrices().then((p) => alive && setPrices(p), () => undefined);
    const off = purchases.subscribe((v) => alive && setReal(v));
    return () => {
      alive = false;
      off();
    };
  }, []);

  const buy = useCallback(async (plan: Plan) => {
    const ok = await purchases.buy(plan);
    if (ok) setReal(true);
    return ok;
  }, []);
  const restore = useCallback(async () => {
    const ok = await purchases.restore();
    setReal(ok);
    return ok;
  }, []);

  const value = useMemo<ProState>(
    () => ({ isPro: real || (__DEV__ && dev), available: purchases.available, prices, buy, restore, devSetPro: (on) => __DEV__ && setDev(on) }),
    [real, dev, prices, buy, restore],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function usePro(): ProState {
  const v = useContext(Ctx);
  if (!v) throw new Error("usePro must be used inside ProProvider");
  return v;
}
