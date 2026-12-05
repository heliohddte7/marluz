import { onlyDigits } from "./customer-validation";

export interface CepAddress { street: string; district: string; city: string; state: string }
export type CepResult =
  | { status: "ok"; address: CepAddress }
  | { status: "invalid" | "not_found" | "timeout" | "unavailable" };

/** Consulta ViaCEP (público, sem credencial). Nunca bloqueia o preenchimento manual. */
export async function lookupCep(raw: string, opts: { timeoutMs?: number; fetchImpl?: typeof fetch } = {}): Promise<CepResult> {
  const cep = onlyDigits(raw);
  if (!/^\d{8}$/.test(cep)) return { status: "invalid" };
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), opts.timeoutMs ?? 5000);
  try {
    const res = await (opts.fetchImpl ?? fetch)(`https://viacep.com.br/ws/${cep}/json/`, { signal: ctrl.signal });
    if (!res.ok) return { status: res.status === 400 ? "invalid" : "unavailable" };
    const body = (await res.json()) as Record<string, unknown>;
    if (body["erro"]) return { status: "not_found" };
    const s = (k: string) => (typeof body[k] === "string" ? (body[k] as string) : "");
    return { status: "ok", address: { street: s("logradouro"), district: s("bairro"), city: s("localidade"), state: s("uf") } };
  } catch (e) {
    return { status: e instanceof DOMException && e.name === "AbortError" ? "timeout" : "unavailable" };
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Mescla o endereço do CEP sem sobrescrever campos editados manualmente.
 * Retorna os campos que divergem e só seriam trocados por ação explícita.
 */
export function mergeCepAddress<T extends CepAddress>(current: T, fromCep: CepAddress, edited: ReadonlySet<keyof CepAddress>) {
  const next = { ...current };
  const conflicts: Array<keyof CepAddress> = [];
  for (const key of ["street", "district", "city", "state"] as const) {
    const value = fromCep[key];
    if (!value) continue;
    if (edited.has(key) && current[key].trim() && current[key].trim() !== value) conflicts.push(key);
    else next[key] = value as T[typeof key];
  }
  return { next, conflicts };
}
