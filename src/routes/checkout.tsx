import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useMemo, useState, type FormEvent } from "react";
import { storeConfig } from "@/config/store";
import { formatPrice } from "@/lib/format";
import { fromCents } from "@/lib/shop/pricing";
import { getCheckoutPreview } from "@/lib/shop/checkout-preview.functions";
import { CHECKOUT_MAX_LINES, type CheckoutPreviewLine } from "@/lib/shop/checkout";
import { lookupCep, mergeCepAddress, type CepAddress } from "@/lib/shop/cep";
import {
  UFS, addressSchema, contactSchema, formatCep, formatPhone, onlyDigits, validateWith,
  type AddressInput, type ContactInput, type FieldErrors,
} from "@/lib/shop/customer-validation";
import { useCart } from "@/hooks/useCart";
import { CheckoutSteps, Field, TextInput } from "@/components/shop/checkout/CheckoutFields";

export const Route = createFileRoute("/checkout")({
  head: () => ({
    meta: [
      { title: "Checkout — Mar Luz" },
      { name: "description", content: "Informe seus dados e revise as peças escolhidas na Mar Luz." },
      { name: "robots", content: "noindex" },
      { property: "og:title", content: "Checkout — Mar Luz" },
      { property: "og:description", content: "Informe seus dados e revise as peças escolhidas na Mar Luz." },
    ],
  }),
  component: CheckoutPage,
});

const btn = "bg-primary px-6 py-4 text-xs uppercase tracking-widest text-primary-foreground hover:opacity-90";
const btnGhost = "border border-border px-6 py-4 text-xs uppercase tracking-widest hover:bg-muted";
const CEP_MSG: Record<string, string> = {
  invalid: "O CEP deve ter 8 dígitos.",
  not_found: "CEP não encontrado. Confira o número ou preencha o endereço manualmente.",
  timeout: "A consulta do CEP demorou demais. Preencha o endereço manualmente ou tente de novo.",
  unavailable: "Não foi possível consultar o CEP agora. Preencha o endereço manualmente.",
};
const FIELD_LABEL: Record<keyof CepAddress, string> = { street: "endereço", district: "bairro", city: "cidade", state: "estado" };

function CheckoutPage() {
  const { items, hydrated } = useCart();
  const preview = useServerFn(getCheckoutPreview);
  // Dados pessoais ficam só em memória desta página (sem localStorage/sessionStorage).
  const [step, setStep] = useState(0);
  const [maxReached, setMaxReached] = useState(0);
  const [contact, setContact] = useState<ContactInput>({ fullName: "", email: "", phone: "" });
  const [address, setAddress] = useState<AddressInput>({ cep: "", street: "", number: "", complement: "", district: "", city: "", state: "" });
  const [errors, setErrors] = useState<FieldErrors>({});
  const [edited, setEdited] = useState<Set<keyof CepAddress>>(new Set());
  const [cepState, setCepState] = useState<{ loading: boolean; message?: string; conflicts?: { fields: Array<keyof CepAddress>; data: CepAddress } }>({ loading: false });

  const payload = useMemo(
    () => items.slice(0, CHECKOUT_MAX_LINES).map((i) => ({ productId: i.productId, variantId: i.variantId, quantity: i.quantity })),
    [items],
  );
  const previewQuery = useQuery({
    queryKey: ["checkout-preview", storeConfig.catalogSource, payload],
    queryFn: () => preview({ data: { items: payload } }),
    enabled: hydrated && payload.length > 0 && step === 3,
    retry: false,
    staleTime: 0,
  });

  function go(next: number) {
    setErrors({});
    setStep(next);
    setMaxReached((m) => Math.max(m, next));
    if (typeof window !== "undefined") window.scrollTo({ top: 0 });
  }

  function submitContact(e: FormEvent) {
    e.preventDefault();
    const r = validateWith(contactSchema, contact);
    if (!r.ok) return setErrors(r.errors);
    go(1);
  }
  function submitAddress(e: FormEvent) {
    e.preventDefault();
    const r = validateWith(addressSchema, address);
    if (!r.ok) return setErrors(r.errors);
    go(2);
  }

  function setAddr(key: keyof AddressInput, value: string) {
    setAddress((a) => ({ ...a, [key]: value }));
    if (key === "street" || key === "district" || key === "city" || key === "state") setEdited((s) => new Set(s).add(key));
  }

  async function searchCep() {
    if (onlyDigits(address.cep).length !== 8) {
      setErrors((e) => ({ ...e, cep: "O CEP deve ter 8 dígitos." }));
      return;
    }
    setErrors(({ cep: _c, ...rest }) => rest);
    setCepState({ loading: true });
    const r = await lookupCep(address.cep);
    if (r.status !== "ok") return setCepState({ loading: false, message: CEP_MSG[r.status] ?? "" });
    const { next, conflicts } = mergeCepAddress(address, r.address, edited);
    setAddress(next);
    setCepState({
      loading: false,
      message: "Endereço preenchido pelo CEP. Confira e complete o número.",
      ...(conflicts.length ? { conflicts: { fields: conflicts, data: r.address } } : {}),
    });
  }

  function applyCepConflicts() {
    const c = cepState.conflicts;
    if (!c) return;
    setAddress((a) => {
      const n = { ...a };
      for (const f of c.fields) n[f] = c.data[f];
      return n;
    });
    setEdited((s) => { const n = new Set(s); c.fields.forEach((f) => n.delete(f)); return n; });
    setCepState({ loading: false, message: "Dados do CEP aplicados." });
  }

  if (!hydrated) {
    return <div className="mx-auto max-w-3xl px-4 py-16 text-sm text-muted-foreground md:px-8">Carregando…</div>;
  }
  if (!items.length) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-16 text-center md:px-8">
        <h1 className="text-4xl">Checkout</h1>
        <p className="mt-4 text-muted-foreground">Seu carrinho está vazio.</p>
        <Link to="/produtos" search={{ q: undefined, categoria: undefined, ordem: undefined }} className={`mt-8 inline-block ${btn}`}>Ver peças</Link>
      </div>
    );
  }

  const data = previewQuery.data;

  return (
    <div className="mx-auto max-w-3xl px-4 py-10 md:px-8 md:py-12">
      <div className="mb-2 flex items-center justify-between gap-4">
        <h1 className="text-4xl md:text-5xl">Checkout</h1>
        <Link to="/carrinho" className="shrink-0 text-xs uppercase tracking-widest underline underline-offset-4">Voltar ao carrinho</Link>
      </div>
      <p className="mb-8 text-xs uppercase tracking-widest text-muted-foreground">
        {storeConfig.catalogSource === "demo" ? "Modo demonstrativo — " : ""}Nenhum pedido ou cobrança é gerado nesta fase
      </p>

      <CheckoutSteps current={step} maxReached={maxReached} onGo={go} />

      <div className="mt-8">
        {step === 0 && (
          <form onSubmit={submitContact} noValidate className="space-y-5" aria-label="Dados de contato">
            <h2 className="text-2xl">Seus dados</h2>
            <Field id="fullName" label="Nome completo" error={errors["fullName"]}>
              <TextInput id="fullName" autoComplete="name" value={contact.fullName} invalid={!!errors["fullName"]} onChange={(e) => setContact({ ...contact, fullName: e.target.value })} />
            </Field>
            <Field id="email" label="E-mail" error={errors["email"]}>
              <TextInput id="email" type="email" autoComplete="email" inputMode="email" value={contact.email} invalid={!!errors["email"]} onChange={(e) => setContact({ ...contact, email: e.target.value })} />
            </Field>
            <Field id="phone" label="Telefone / WhatsApp" error={errors["phone"]}>
              <TextInput id="phone" type="tel" autoComplete="tel-national" inputMode="tel" value={contact.phone} invalid={!!errors["phone"]} onChange={(e) => setContact({ ...contact, phone: formatPhone(e.target.value) })} />
            </Field>
            <p className="text-xs leading-relaxed text-muted-foreground">Usamos seus dados apenas para contato e entrega deste pedido. Não pedimos CPF nesta etapa.</p>
            <button type="submit" className={`w-full sm:w-auto ${btn}`}>Continuar para endereço</button>
          </form>
        )}

        {step === 1 && (
          <form onSubmit={submitAddress} noValidate className="space-y-5" aria-label="Endereço de entrega">
            <h2 className="text-2xl">Endereço de entrega</h2>
            <Field id="cep" label="CEP" error={errors["cep"]}>
              <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-2">
                <TextInput id="cep" inputMode="numeric" autoComplete="postal-code" value={address.cep} invalid={!!errors["cep"]} onChange={(e) => setAddress({ ...address, cep: formatCep(e.target.value) })} />
                <button type="button" onClick={searchCep} disabled={cepState.loading} className={`${btnGhost} py-3 disabled:opacity-60`}>
                  {cepState.loading ? "Buscando…" : "Buscar CEP"}
                </button>
              </div>
            </Field>
            {cepState.message && <p role="status" className="text-xs text-muted-foreground">{cepState.message}</p>}
            {cepState.conflicts && (
              <div className="border border-border bg-muted/40 p-3 text-xs">
                <p>O CEP sugere outros dados para: {cepState.conflicts.fields.map((f) => FIELD_LABEL[f]).join(", ")}. Mantivemos o que você digitou.</p>
                <button type="button" onClick={applyCepConflicts} className="mt-2 underline underline-offset-4">Usar dados do CEP</button>
              </div>
            )}
            <Field id="street" label="Endereço" error={errors["street"]}>
              <TextInput id="street" autoComplete="address-line1" value={address.street} invalid={!!errors["street"]} onChange={(e) => setAddr("street", e.target.value)} />
            </Field>
            <div className="grid grid-cols-2 gap-4">
              <Field id="number" label="Número" error={errors["number"]}>
                <TextInput id="number" value={address.number} invalid={!!errors["number"]} onChange={(e) => setAddr("number", e.target.value)} />
              </Field>
              <Field id="complement" label="Complemento" error={errors["complement"]}>
                <TextInput id="complement" autoComplete="address-line2" value={address.complement} invalid={!!errors["complement"]} onChange={(e) => setAddr("complement", e.target.value)} />
              </Field>
            </div>
            <Field id="district" label="Bairro" error={errors["district"]}>
              <TextInput id="district" value={address.district} invalid={!!errors["district"]} onChange={(e) => setAddr("district", e.target.value)} />
            </Field>
            <div className="grid grid-cols-[minmax(0,1fr)_6rem] gap-4">
              <Field id="city" label="Cidade" error={errors["city"]}>
                <TextInput id="city" autoComplete="address-level2" value={address.city} invalid={!!errors["city"]} onChange={(e) => setAddr("city", e.target.value)} />
              </Field>
              <Field id="state" label="Estado" error={errors["state"]}>
                <select id="state" value={address.state} aria-invalid={!!errors["state"] || undefined} onChange={(e) => setAddr("state", e.target.value)}
                  className={`w-full border bg-background px-2 py-3 text-sm ${errors["state"] ? "border-destructive" : "border-border"}`}>
                  <option value="">UF</option>
                  {UFS.map((uf) => <option key={uf} value={uf}>{uf}</option>)}
                </select>
              </Field>
            </div>
            <div className="flex flex-col-reverse gap-3 sm:flex-row">
              <button type="button" onClick={() => go(0)} className={btnGhost}>Voltar</button>
              <button type="submit" className={btn}>Continuar para entrega</button>
            </div>
          </form>
        )}

        {step === 2 && (
          <section className="space-y-5" aria-label="Entrega">
            <h2 className="text-2xl">Entrega</h2>
            <div className="border border-border p-5">
              <p className="text-sm font-medium">Modalidades de entrega em definição</p>
              <p className="mt-2 text-sm text-muted-foreground">O frete será calculado em uma próxima fase, de acordo com o seu CEP. Nenhum valor de frete é cobrado ou estimado agora.</p>
            </div>
            <div className="text-sm text-muted-foreground">
              Entregar em: {address.street}, {address.number}{address.complement ? ` — ${address.complement}` : ""} · {address.district} · {address.city}/{address.state} · CEP {formatCep(address.cep)}
            </div>
            <div className="flex flex-col-reverse gap-3 sm:flex-row">
              <button type="button" onClick={() => go(1)} className={btnGhost}>Voltar</button>
              <button type="button" onClick={() => go(3)} className={btn}>Revisar pedido</button>
            </div>
          </section>
        )}

        {step === 3 && (
          <section className="space-y-6" aria-label="Revisão">
            <h2 className="text-2xl">Revisão</h2>
            <div className="grid gap-4 text-sm sm:grid-cols-2">
              <div className="border border-border p-4">
                <p className="text-xs uppercase tracking-widest text-muted-foreground">Contato</p>
                <p className="mt-2">{contact.fullName}</p><p>{contact.email}</p><p>{contact.phone}</p>
                <button type="button" onClick={() => go(0)} className="mt-2 text-xs underline underline-offset-4">Editar</button>
              </div>
              <div className="border border-border p-4">
                <p className="text-xs uppercase tracking-widest text-muted-foreground">Endereço</p>
                <p className="mt-2">{address.street}, {address.number}{address.complement ? ` — ${address.complement}` : ""}</p>
                <p>{address.district} · {address.city}/{address.state}</p><p>CEP {formatCep(address.cep)}</p>
                <button type="button" onClick={() => go(1)} className="mt-2 text-xs underline underline-offset-4">Editar</button>
              </div>
            </div>

            <div aria-live="polite">
              {previewQuery.isPending && <p className="text-sm text-muted-foreground">Conferindo preços e disponibilidade…</p>}
              {previewQuery.isError && (
                <div className="border border-border p-4 text-sm">
                  <p>Não foi possível conferir preços e disponibilidade agora. Seus dados foram mantidos.</p>
                  <button type="button" onClick={() => previewQuery.refetch()} className="mt-2 text-xs underline underline-offset-4">Tentar novamente</button>
                </div>
              )}
              {data && (
                <>
                  <ul className="divide-y divide-border border-y border-border">
                    {data.lines.map((l) => <PreviewLine key={l.variantId} line={l} />)}
                  </ul>
                  {data.hasIssues && (
                    <p className="mt-3 text-xs text-destructive">Alguns itens têm pendência e ficaram fora do subtotal. <Link to="/carrinho" className="underline">Ajustar no carrinho</Link></p>
                  )}
                  <dl className="mt-5 space-y-2 text-sm">
                    <div className="flex justify-between"><dt className="text-muted-foreground">Subtotal (conferido)</dt><dd className="tabular-nums">{formatPrice(fromCents(data.eligibleSubtotalCents))}</dd></div>
                    <div className="flex justify-between"><dt className="text-muted-foreground">Frete</dt><dd>A calcular</dd></div>
                    <div className="flex justify-between text-base font-medium"><dt>Total</dt><dd>Disponível após o cálculo do frete</dd></div>
                  </dl>
                </>
              )}
            </div>

            <button type="button" disabled className={`w-full cursor-not-allowed opacity-60 ${btn}`}>Finalizar compra — em breve</button>
            <p className="text-xs leading-relaxed text-muted-foreground">
              A finalização, o frete e o pagamento serão liberados nas próximas fases. Nenhum pedido, reserva ou cobrança foi criado.
            </p>
            <button type="button" onClick={() => go(2)} className={btnGhost}>Voltar</button>
          </section>
        )}
      </div>
    </div>
  );
}

const STATUS_MSG: Record<CheckoutPreviewLine["status"], string | null> = {
  ok: null,
  insufficient: "Quantidade maior que a disponível",
  out_of_stock: "Esgotado",
  unavailable: "Indisponível",
  invalid_price: "Preço indisponível",
};

function PreviewLine({ line }: { line: CheckoutPreviewLine }) {
  const msg = STATUS_MSG[line.status];
  return (
    <li className="grid grid-cols-[minmax(0,1fr)_auto] gap-3 py-4 text-sm">
      <div className="min-w-0">
        <p className="truncate font-medium">{line.name}</p>
        <p className="text-xs text-muted-foreground">
          {[line.color, line.size].filter(Boolean).join(" · ")}{line.sku ? ` · SKU ${line.sku}` : ""} · {line.requestedQuantity} un.
          {line.unitCents !== null ? ` × ${formatPrice(fromCents(line.unitCents))}` : ""}
        </p>
        {msg && (
          <p className="mt-1 text-xs text-destructive">
            {msg}{line.availableQuantity !== null ? ` (disponível: ${line.availableQuantity})` : ""}
          </p>
        )}
      </div>
      <p className="shrink-0 tabular-nums">{line.status === "ok" ? formatPrice(fromCents(line.subtotalCents)) : "—"}</p>
    </li>
  );
}
