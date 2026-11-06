import { storeConfig } from "@/config/store";

const fmt = new Intl.NumberFormat(storeConfig.locale, { style: "currency", currency: storeConfig.currency });
export const formatPrice = (v: number) => fmt.format(v);
