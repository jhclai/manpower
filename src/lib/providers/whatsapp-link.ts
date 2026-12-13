/** v1 "provider": a free wa.me click-to-chat link opened by the telecaller. No API, no cost. */
export function whatsappLink(phoneE164: string, text: string) {
  return `https://wa.me/${phoneE164.replace(/[^0-9]/g, "")}?text=${encodeURIComponent(text)}`;
}
