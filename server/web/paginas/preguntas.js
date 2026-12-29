// Las preguntas pendientes de un club, iguales en la ficha, la barrida y la reconfirmación.
import { html } from '../html.js';
import * as ui from '../ui.js';
import { fechaCorta, fechaHoraCorta } from '../../lib/fechas.js';

const NO_ES_ACUERDO = 'Lo que respondan queda anotado acá. No cambia el acta ni confirma la participación del club.';

/** `accion` arma la dirección que recibe la respuesta, según la pantalla. */
export function tarjetaPreguntas({ preguntas, csrf, puede, accion }) {
  const { pendientes, respondidas } = preguntas;
  if (pendientes.length + respondidas.length === 0) return '';
  return ui.tarjeta({
    titulo: pendientes.length > 0 ? `Falta preguntar (${pendientes.length})` : 'Preguntas respondidas',
    id: 'preguntas',
    subtitulo: NO_ES_ACUERDO,
    cuerpo: html`<ul class="lista-limpia">
      ${pendientes.map(
        (p) => html`<li class="item item--aviso">
          <span class="item__titulo">¿Qué hace con ${p.disciplina}?</span>
          <span class="item__meta"><span>${porQue(p)}</span></span>
          ${contexto(p)}
          ${puede
            ? ui.detalleAbrible({
                titulo: 'Anotar la respuesta',
                cuerpo: ui.formulario({
                  accion: accion(p.id),
                  csrf,
                  cuerpo: html`
                    ${ui.area({ nombre: 'respuesta', etiqueta: `Qué respondió sobre ${p.disciplina}`, filas: 2, obligatorio: true })}
                    <div>${ui.boton('Guardar la respuesta', { clase: 'boton boton--secundario' })}</div>`,
                }),
              })
            : ''}
        </li>`,
      )}
      ${respondidas.map(
        (p) => html`<li class="item">
          <span class="item__titulo">${p.disciplina}</span>
          <span class="texto-libre">${p.respuesta.respuesta}</span>
          <span class="item__meta">Lo anotó ${p.respuesta.creado_por_nombre} · ${fechaHoraCorta(p.respuesta.creado_en)}</span>
        </li>`,
      )}
    </ul>`,
  });
}

function porQue(p) {
  const reunion = ui.enlace(`/reuniones/${p.reunion_id}#acta`, `reunión del ${fechaCorta(p.reunion_inicio)}`);
  if (p.acordado_texto) return html`Quedó con dudas en la ${reunion}: “${p.acordado_texto}”`;
  return p.dudosa ? html`Quedó con dudas en la ${reunion}.` : html`No quedó nada anotado en la ${reunion}.`;
}

function contexto(p) {
  const partes = [p.divisiones_2026 && `2026: ${p.divisiones_2026}`, p.intencion_2027 && `Le planteamos: ${p.intencion_2027}`].filter(Boolean);
  return partes.length > 0 ? html`<span class="item__meta">${partes.join(' · ')}</span>` : '';
}
