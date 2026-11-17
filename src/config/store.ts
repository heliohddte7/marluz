// Configurações da loja (futuro: tela /admin/configuracoes).
export const storeConfig = {
  name: "Mar Luz",
  tagline: "Moda íntima com delicadeza",
  // WhatsApp oficial (formato internacional, só dígitos).
  whatsappNumber: "5511995773060",
  whatsappMessage: "Olá! Gostaria de atendimento.",
  email: "enfermeira_marlene@yahoo.com.br",
  currency: "BRL",
  locale: "pt-BR",
  // Fonte do catálogo público: "demo" (8 produtos fictícios) ou "database" (catálogo real).
  // Trocar para "database" somente após validação e aprovação explícita.
  catalogSource: "demo" as "demo" | "database",
  // Limites de imagens do painel.
  imageMaxBytes: 5 * 1024 * 1024,
  imageTypes: ["image/jpeg", "image/png", "image/webp"],
  // Validade dos links assinados das fotos (segundos).
  imageUrlTtl: 60 * 60 * 24,
};
