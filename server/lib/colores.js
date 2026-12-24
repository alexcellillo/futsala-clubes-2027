// Contraste de colores elegidos por las personas: el texto de encima se decide solo.

function luminancia(hex) {
  const [r, g, b] = [1, 3, 5]
    .map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export const TINTA_OSCURA = '#0b1220';

/** Blanco si se lee bien (4,5:1, el mínimo de accesibilidad); si no, el oscuro. */
export function textoSobre(hex) {
  return 1.05 / (luminancia(hex) + 0.05) >= 4.5 ? '#ffffff' : TINTA_OSCURA;
}
