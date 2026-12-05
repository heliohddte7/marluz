<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `add_connector` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

## Project rules
- UI reads data only through `catalog` in `src/lib/catalog.ts` (CatalogRepository); never import `src/data/demo` from components/routes — keeps backend swappable.
- Stock status logic lives only in `src/lib/stock.ts` and is display-only; critical stock/auth rules belong in the backend.
- Categories come from data, never hardcoded in components — admin will manage them later.
- Store settings (name, WhatsApp, currency) live in `src/config/store.ts` — single place to configure.
- Portability notes for GitHub/Vercel are kept in `docs/ARQUITETURA.md`.
- Keep the storefront mobile overlay outside the backdrop-filtered header — filtered ancestors constrain fixed positioning and prevent full-viewport coverage.

## Project rules (Stage 2)
- Catalog data source is selected only by `storeConfig.catalogSource`; demo and database catalogs never mix — keeps the approved storefront until explicit switch.
- Admin writes go through `src/lib/db/admin.functions.ts` (requireSupabaseAuth + has_role check, user-scoped client, never service role) — defense in depth with RLS.
- Product saves use the `admin_save_product` RPC, updating variants by id and deactivating removed ones — preserves variant identity for future stock history.
- Product images live in the private `product-images` bucket and are served via server-signed URLs — unpublished photos stay private.

## Project rules (Stage 3)
- Stock balance changes go exclusively through `public._stock_apply` (exposed via `admin_stock_move` for manual moves and `_stock_record_opening` inside `admin_save_product` for new variants); `authenticated` has no UPDATE privilege on `physical_stock`/`reserved_stock` and `stock_movements` is append-only — enforces auditable, atomic, idempotent inventory.
- Stock movement types, reason codes, labels and pure validations live in `src/lib/stock-movements.ts` — single source of truth shared by UI and server error translation.

## Project rules (Stage 4)
- Retail cart, favorites, pricing (integer cents), availability resolution, versioned localStorage persistence and checkout contract live in `src/lib/shop/*` — keeps display/selection decoupled from future transactional checkout.
- Variant pricing precedence is centralized in `src/lib/shop/pricing.ts` (variant price override > valid product sale price > regular price) and browser values are non-authoritative — server checkout must recalculate and revalidate.
- Cart localStorage stores only identifiers and requested quantities (never prices or stock), scoped by `storeConfig.catalogSource`, read after hydration without overwriting before initial load — prevents SSR mismatches and cross-source leakage.

## Project rules (Stage 5.1)
- Checkout personal data lives only in page memory (never localStorage/sessionStorage/logs) — LGPD minimization.
- Checkout price/availability preview is computed server-side by `getCheckoutPreview` from ids+quantities only; browser prices are discarded — client values are never authoritative.
- Customer/address validation lives in `src/lib/shop/customer-validation.ts`, shared by client and server — single source of rules.
- Server-side public catalog reads go through `src/lib/db/catalog.server.ts` — server fns must not call other server fns.
- Order finalization stays disabled until shipping (5.3) and payments (5.4) are approved.
