import { MessageCircle } from "lucide-react";
import { storeConfig } from "@/config/store";

export function WhatsAppButton() {
  if (!storeConfig.whatsappNumber) return null;
  const href = `https://wa.me/${storeConfig.whatsappNumber}?text=${encodeURIComponent(storeConfig.whatsappMessage)}`;
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      aria-label="Atendimento por WhatsApp"
      className="fixed bottom-5 right-5 z-40 flex h-12 w-12 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-lg transition hover:scale-105"
    >
      <MessageCircle className="h-5 w-5" />
    </a>
  );
}
