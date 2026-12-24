import { html } from '../html.js';
import * as ui from '../ui.js';
import { pagina } from '../layout.js';
import { fechaCorta } from '../../lib/fechas.js';
import { LIGAS, nombreLiga } from '../../lib/ligas.js';

function casillas(marcadas) {
  return html`<div class="acciones-fila">
    ${LIGAS.map((l) => ui.casilla({ nombre: `liga_${l.id}`, etiqueta: l.nombre, marcada: marcadas.includes(l.id) }))}
  </div>`;
}

/** Va en la pantalla de cada reunión, de Futsala o de BAFI. No es parte del acta. */
export function tarjetaOfrecidas({ csrf, accion, ofrecidas, puedeEscribir }) {
  return ui.tarjeta({
    titulo: 'Qué liga se le ofreció',
    id: 'ligas',
    subtitulo: 'Queda en la ficha y en el historial del club. Puede ser más de una.',
    cuerpo: puedeEscribir
      ? ui.formulario({
          accion,
          csrf,
          cuerpo: html`${casillas(ofrecidas)}
            <div>${ui.boton('Guardar ligas ofrecidas', { clase: 'boton boton--chico' })}</div>`,
        })
      : ofrecidas.length > 0
        ? html`<p>${ofrecidas.map(nombreLiga).join(', ')}</p>`
        : ui.vacio('No se anotó ninguna.'),
  });
}

function origen(f) {
  return html`${ui.enlace(
    f.agenda === 'bafi' ? `/bafi/reuniones/${f.reunion_bafi_id}` : `/reuniones/${f.reunion_id}`,
    `reunión de ${nombreLiga(f.agenda)}${f.reunion_inicio ? ` del ${fechaCorta(f.reunion_inicio)}` : ''}`,
  )}`;
}

/** En la ficha del club: lo ofrecido, con su reunión, y lo decidido. */
export function tarjetaLigas({ csrf, club, ligas, puedeEscribir }) {
  const ofrecidas = ligas.filter((f) => f.estado === 'Ofrecida');
  const decididas = ligas.filter((f) => f.estado === 'Decidida');
  return ui.tarjeta({
    titulo: 'Liga 2027',
    id: 'liga',
    subtitulo: 'Lo que se le ofreció en cada reunión y lo que se definió.',
    acciones:
      decididas.length > 0
        ? decididas.map((f) => ui.estado(nombreLiga(f.liga), { tono: 'exito' }))
        : ui.estado('Sin definir', { tono: ofrecidas.length > 0 ? 'aviso' : 'neutro' }),
    cuerpo: html`
      ${ofrecidas.length === 0
        ? ui.vacio('Todavía no se anotó ninguna oferta.', 'Se anota en cada reunión, de Futsala o de BAFI.')
        : html`<ul class="lista-limpia">
            ${ofrecidas.map(
              (f) => html`<li class="item">
                <span class="item__titulo">Se le ofreció ${nombreLiga(f.liga)}</span>
                <span class="item__meta">${origen(f)} · lo anotó ${f.creado_por_nombre}</span>
              </li>`,
            )}
          </ul>`}
      ${puedeEscribir
        ? html`<div class="separador"></div>${ui.detalleAbrible({
            titulo: decididas.length > 0 ? 'Cambiar la liga definida' : 'Definir en qué liga juega',
            cuerpo: ui.formulario({
              accion: `/clubes/${club.id}/liga`,
              csrf,
              cuerpo: html`${casillas(decididas.map((f) => f.liga))}
                <div>${ui.boton('Guardar definición', { clase: 'boton boton--chico' })}</div>`,
            }),
          })}`
        : ''}`,
  });
}

export function render({ usuario, csrf, avisos, datos }) {
  const fila = (c) => [
    ui.enlace(`/clubes/${c.club_id}#liga`, c.club_nombre),
    c.ofrecidas.length > 0
      ? c.ofrecidas.map((f) => html`<div>${nombreLiga(f.liga)} <span class="menor">en ${origen(f)}</span></div>`)
      : '—',
    c.decididas.map((f) => nombreLiga(f.liga)).join(', ') || '—',
  ];
  const tabla = (clubes, vacioTexto) =>
    ui.tabla({ clase: 'apilada', columnas: ['Club', 'Se le ofreció', 'Definida'], filas: clubes.map(fila), vacioTexto });
  return pagina({
    titulo: 'Liga de cada club',
    subtitulo: 'Temporada 2027. Se anota en las reuniones y se define en la ficha del club.',
    ruta: '/agenda',
    usuario,
    csrf,
    avisos,
    acciones: ui.enlace('/agenda', 'Volver a la agenda', { clase: 'boton boton--texto' }),
    contenido: html`
      ${ui.tarjeta({
        titulo: `Con oferta, sin definir (${datos.sinDefinir.length})`,
        cuerpo: tabla(datos.sinDefinir, 'Ningún club con ofertas está sin definir.'),
      })}
      ${ui.tarjeta({
        titulo: `Definidos (${datos.definidos.length})`,
        cuerpo: tabla(datos.definidos, 'Todavía no se definió ninguno.'),
      })}
      ${datos.sinOferta.length > 0
        ? ui.detalleAbrible({
            titulo: `Todavía sin ninguna oferta (${datos.sinOferta.length})`,
            cuerpo: html`<ul class="lista-limpia">
              ${datos.sinOferta.map((c) => html`<li>${ui.enlace(`/clubes/${c.id}#liga`, c.nombre)}</li>`)}
            </ul>`,
          })
        : ''}`,
  });
}
