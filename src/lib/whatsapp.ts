/** Devuelve +52XXXXXXXXXX o null si el número no es válido (México, 10 dígitos). */
export function normalizeMx(input: string): string | null {
  const d = input.replace(/\D/g, '').replace(/^(52)?1?(?=\d{10}$)/, '');
  return /^\d{10}$/.test(d) ? `+52${d}` : null;
}

/** Enlace click-to-chat: abre WhatsApp con el mensaje listo; la persona pulsa enviar. Sin API ni costo. */
export const waLink = (phone: string, text?: string) =>
  `https://wa.me/${phone.replace(/\D/g, '')}${text ? `?text=${encodeURIComponent(text)}` : ''}`;
