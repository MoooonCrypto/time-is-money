// In-app purchases through RevenueCat (SDK: react-native-purchases). The SDK is an optional dependency:
// until it is installed (and a key is set) this reports "not available" and the person stays on the free
// plan; nothing is faked in release builds. Development builds can flip Pro by hand (see dev.tsx).
//
// RevenueCat setup (dashboard): entitlement "pro"; offering "default" with a monthly package ($rc_monthly,
// subscription) and a lifetime package ($rc_lifetime, non-consumable). Product ids: see docs/MONETIZATION.md.
import Constants from "expo-constants";

export const ENTITLEMENT_ID = "pro";

export type Plan = "monthly" | "lifetime";

export interface Prices {
  monthly: string | null;
  lifetime: string | null;
}

export interface PurchasesApi {
  /** The SDK is installed and configured. */
  available: boolean;
  getIsPro(): Promise<boolean>;
  getPrices(): Promise<Prices>;
  /** true = now Pro. A cancelled purchase resolves false. */
  buy(plan: Plan): Promise<boolean>;
  restore(): Promise<boolean>;
  /** Called whenever the entitlement changes. Returns the unsubscribe function. */
  subscribe(cb: (isPro: boolean) => void): () => void;
}

function loadSdk(): any | null {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const mod = require("react-native-purchases");
    return mod?.default ?? mod;
  } catch {
    return null;
  }
}

function createApi(): PurchasesApi {
  const extra = (Constants.expoConfig?.extra ?? {}) as { revenueCatIosKey?: string | null };
  const key = extra.revenueCatIosKey || null;
  const Purchases = key ? loadSdk() : null;
  if (!Purchases || !key) return unavailableApi();

  let configured = false;
  const ensure = () => {
    if (!configured) {
      Purchases.configure({ apiKey: key });
      configured = true;
    }
  };
  const isProOf = (info: any): boolean => !!info?.entitlements?.active?.[ENTITLEMENT_ID];
  const packageOf = async (plan: Plan): Promise<any | null> => {
    const offerings = await Purchases.getOfferings();
    const current = offerings?.current;
    return (plan === "monthly" ? current?.monthly : current?.lifetime) ?? null;
  };

  return {
    available: true,
    async getIsPro() {
      ensure();
      return isProOf(await Purchases.getCustomerInfo());
    },
    async getPrices() {
      ensure();
      const [m, l] = await Promise.all([packageOf("monthly"), packageOf("lifetime")]);
      return { monthly: m?.product?.priceString ?? null, lifetime: l?.product?.priceString ?? null };
    },
    async buy(plan) {
      ensure();
      const pkg = await packageOf(plan);
      if (!pkg) throw new Error("商品を取得できませんでした");
      try {
        const res = await Purchases.purchasePackage(pkg);
        return isProOf(res?.customerInfo);
      } catch (e) {
        if ((e as { userCancelled?: boolean })?.userCancelled) return false;
        throw e;
      }
    },
    async restore() {
      ensure();
      return isProOf(await Purchases.restorePurchases());
    },
    subscribe(cb) {
      ensure();
      const listener = (info: any) => cb(isProOf(info));
      Purchases.addCustomerInfoUpdateListener(listener);
      return () => Purchases.removeCustomerInfoUpdateListener?.(listener);
    },
  };
}

function unavailableApi(): PurchasesApi {
  return {
    available: false,
    getIsPro: async () => false,
    getPrices: async () => ({ monthly: null, lifetime: null }),
    buy: async () => {
      throw new Error("購入はまだ利用できません");
    },
    restore: async () => false,
    subscribe: () => () => undefined,
  };
}

export const purchases: PurchasesApi = createApi();
