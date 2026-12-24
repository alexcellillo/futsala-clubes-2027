// Un ícono por tipo de fecha. El color ya lo usan la competencia y la unidad, así que el
// tipo se distingue por la forma. Toman el color del texto.
import { crudo } from './html.js';

const TRAZOS = {
  Competencia: '<path d="M7 4h10v5a5 5 0 0 1-10 0V4zM7 5H4a3 3 0 0 0 3 4M17 5h3a3 3 0 0 1-3 4M12 14v4M8 20h8"/>',
  Evento: '<path d="M12 3l2.6 5.6 6.1.7-4.5 4.2 1.2 6L12 16.5 6.6 19.5l1.2-6L3.3 9.3l6.1-.7L12 3z"/>',
  Viaje: '<path d="M21 3L3 10.5l7 3.5 3.5 7L21 3zM10 14l4-4"/>',
  Cursada: '<path d="M12 5L2 9.5 12 14l10-4.5L12 5zM6 12v5c3 2.5 9 2.5 12 0v-5"/>',
  Vencimiento: '<path d="M12 7v5l3.5 2"/><circle cx="12" cy="12" r="9"/>',
  Receso: '<path d="M8 5v14M16 5v14"/>',
};

export function iconoDeTipo(tipo) {
  const trazo = TRAZOS[tipo];
  if (!trazo) return '';
  return crudo(
    `<svg class="cal-tipo-icono" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${trazo}</svg>`,
  );
}
