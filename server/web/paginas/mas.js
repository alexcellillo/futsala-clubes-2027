import { html } from '../html.js';
import * as ui from '../ui.js';
import { pagina, menuDe } from '../layout.js';

/** En el teléfono no está la columna lateral: acá quedan las pantallas que no entran en la barra. */
export function render({ usuario, csrf, avisos }) {
  const { deMas } = menuDe(usuario);
  return pagina({
    titulo: 'Más',
    subtitulo: 'El resto de las pantallas.',
    ruta: '/mas',
    usuario,
    csrf,
    avisos,
    contenido: ui.tarjeta({
      titulo: 'Pantallas',
      cuerpo: html`<ul class="lista-limpia">
        ${deMas.map((item) => html`<li><a class="item item--menu" href="${item.href}">${item.texto}</a></li>`)}
      </ul>`,
    }),
  });
}
