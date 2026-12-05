import { z } from "zod";

/** Regras puras de identificação/endereço, compartilhadas por navegador e servidor. */
export const UFS = ["AC","AL","AP","AM","BA","CE","DF","ES","GO","MA","MT","MS","MG","PA","PB","PR","PE","PI","RJ","RN","RS","RO","RR","SC","SP","SE","TO"] as const;

export const onlyDigits = (v: string) => v.replace(/\D/g, "");

export const contactSchema = z.object({
  fullName: z.string().trim().min(5, "Informe seu nome completo.").max(120, "Nome muito longo.")
    .refine((v) => v.split(/\s+/).length >= 2, "Informe nome e sobrenome."),
  email: z.string().trim().max(254, "E-mail muito longo.").email("Informe um e-mail válido."),
  phone: z.string().trim().transform(onlyDigits)
    .refine((v) => /^[1-9]{2}9?\d{8}$/.test(v), "Informe DDD e número (ex.: 11 99999-9999)."),
});

export const addressSchema = z.object({
  cep: z.string().transform(onlyDigits).refine((v) => /^\d{8}$/.test(v), "O CEP deve ter 8 dígitos."),
  street: z.string().trim().min(3, "Informe o endereço.").max(150, "Endereço muito longo."),
  number: z.string().trim().min(1, "Informe o número (ou S/N).").max(10, "Número muito longo."),
  complement: z.string().trim().max(60, "Complemento muito longo."),
  district: z.string().trim().min(2, "Informe o bairro.").max(80, "Bairro muito longo."),
  city: z.string().trim().min(2, "Informe a cidade.").max(80, "Cidade muito longa."),
  state: z.string().trim().toUpperCase().refine((v) => (UFS as readonly string[]).includes(v), "Selecione o estado."),
});

export type ContactInput = z.input<typeof contactSchema>;
export type AddressInput = z.input<typeof addressSchema>;
export type FieldErrors = Record<string, string>;

export function validateWith<T extends z.ZodTypeAny>(schema: T, value: unknown): { ok: true; data: z.output<T> } | { ok: false; errors: FieldErrors } {
  const r = schema.safeParse(value);
  if (r.success) return { ok: true, data: r.data };
  const errors: FieldErrors = {};
  for (const issue of r.error.issues) {
    const key = String(issue.path[0] ?? "_");
    errors[key] ??= issue.message;
  }
  return { ok: false, errors };
}

export function formatCep(v: string) {
  const d = onlyDigits(v).slice(0, 8);
  return d.length > 5 ? `${d.slice(0, 5)}-${d.slice(5)}` : d;
}

export function formatPhone(v: string) {
  const d = onlyDigits(v).slice(0, 11);
  if (d.length <= 2) return d;
  if (d.length <= 6) return `(${d.slice(0, 2)}) ${d.slice(2)}`;
  const split = d.length === 11 ? 7 : 6;
  return `(${d.slice(0, 2)}) ${d.slice(2, split)}-${d.slice(split)}`;
}
