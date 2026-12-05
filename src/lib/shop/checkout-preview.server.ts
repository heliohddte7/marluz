import { storeConfig } from "@/config/store";
import { demoProducts } from "@/data/demo/products";
import { loadProducts } from "@/lib/db/catalog.server";
import { buildCheckoutPreview, type CheckoutPreviewInput } from "./checkout-preview";

export async function computeCheckoutPreview(input: CheckoutPreviewInput) {
  const ids = [...new Set(input.items.map((i) => i.productId))];
  const source = storeConfig.catalogSource;
  const products =
    source === "database"
      ? await loadProducts({ ids })
      : demoProducts.filter((p) => p.status === "active" && ids.includes(p.id));
  return buildCheckoutPreview(input, products, source);
}
