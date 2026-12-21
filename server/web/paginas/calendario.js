import { html, crudo } from '../html.js';
import * as ui from '../ui.js';
import { pagina } from '../layout.js';
import { fechaLarga, fechaHoraCorta, sumarDias, diasEntre, lunesDe, domingoDe, mesDe, diaSemana } from '../../lib/fechas.js';
import { UNIDADES, nombreUnidad } from '../../lib/unidades.js';
import { TIPOS, esDe } from '../../dominio/calendario.js';
import { comienzos } from '../../dominio/competencias.js';
import { textoSobre } from '../../lib/colores.js';
import { iconoDeTipo } from '../iconos-de-tipo.js';

const MESES = [
  'enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio',
  'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre',
];
const DIAS = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];

const nombreMes = (mes) => `${MESES[Number(mes.slice(5, 7)) - 1]} ${mes.slice(0, 4)}`;
const capitalizar = (texto) => texto.charAt(0).toUpperCase() + texto.slice(1);

function sumarMeses(mes, cuantos) {
  const total = Number(mes.slice(0, 4)) * 12 + Number(mes.slice(5, 7)) - 1 + cuantos;
  return `${Math.floor(total / 12)}-${String((total % 12) + 1).padStart(2, '0')}`;
}

/** "abril a julio de 2027", "20 al 21 feb 2027" o "20 mar 2027, 19:30". */
export function cuando(e) {
  if (e.precision === 'mes') {
    const a = e.desde.slice(0, 7);
    const b = e.hasta.slice(0, 7);
    if (a === b) return nombreMes(a);
    return a.slice(0, 4) === b.slice(0, 4)
      ? `${MESES[Number(a.slice(5)) - 1]} a ${nombreMes(b)}`
      : `${nombreMes(a)} a ${nombreMes(b)}`;
  }
  const hora = e.hora ? `, ${e.hora}` : '';
  if (e.desde === e.hasta) return `${fechaLarga(e.desde)}${hora}`;
  if (e.desde.slice(0, 7) === e.hasta.slice(0, 7)) return `${Number(e.desde.slice(8))} al ${fechaLarga(e.hasta)}${hora}`;
  return `${fechaLarga(e.desde)} al ${fechaLarga(e.hasta)}${hora}`;
}

// --- Filtros -----------------------------------------------------------------

/** La dirección de la pantalla con los filtros puestos, cambiando solo lo que se pide. */
export function consulta(filtros, cambios = {}) {
  const f = { ...filtros, ...cambios };
  const partes = [`mes=${f.mes}`];
  if (f.unidades.length > 0) partes.push(`unidad=${f.unidades.join(',')}`);
  if (f.tipo) partes.push(`tipo=${encodeURIComponent(f.tipo)}`);
  if (f.competencia) partes.push(`competencia=${encodeURIComponent(f.competencia)}`);
  if (f.canceladas) partes.push('canceladas=1');
  return partes.join('&');
}

const direccion = (filtros, cambios) => `/calendario?${consulta(filtros, cambios)}`;

function pasaFiltros(e, filtros, { sinUnidad = false } = {}) {
  if (e.estado === 'Cancelada' && !filtros.canceladas) return false;
  if (filtros.tipo && e.tipo !== filtros.tipo) return false;
  if (filtros.competencia && e.competencia_id !== filtros.competencia) return false;
  return sinUnidad || filtros.unidades.length === 0 || filtros.unidades.some((u) => esDe(e, u));
}

const tocaMes = (e, mes) => e.desde.slice(0, 7) <= mes && e.hasta.slice(0, 7) >= mes;

// --- Pantalla principal ------------------------------------------------------

export function render({ usuario, csrf, avisos, datos }) {
  const { filtros, eventos, editables } = datos;
  const visibles = eventos.filter((e) => pasaFiltros(e, filtros));
  const delMes = visibles.filter((e) => tocaMes(e, filtros.mes));
  const sinDia = delMes.filter((e) => e.precision === 'mes');
  const puedeCargar = editables.length > 0;

  const contenido = html`
    ${datos.ofrecerRevista ? cargaInicial({ csrf }) : ''}

    <section class="cal" data-calendario>
      <div class="cal-barra">
        <div class="cal-barra__mes">
          <a class="boton boton--secundario cal-flecha" href="${direccion(filtros, { mes: sumarMeses(filtros.mes, -1) })}" aria-label="Mes anterior">‹</a>
          <a class="boton boton--secundario cal-flecha" href="${direccion(filtros, { mes: sumarMeses(filtros.mes, 1) })}" aria-label="Mes siguiente">›</a>
          <h2>${capitalizar(nombreMes(filtros.mes))}</h2>
        </div>
        <div class="acciones-fila">
          ${ui.enlace(direccion(filtros, { mes: datos.hoy.slice(0, 7) }), 'Hoy', { clase: 'boton boton--secundario' })}
          ${puedeCargar
            ? html`<a class="boton" href="/calendario/nuevo?${consulta(filtros)}" data-abre-dialogo>+ Agregar</a>`
            : ''}
        </div>
      </div>

      ${tiraDeMeses({ filtros, visibles })}
      ${filtrosDeUnidad({ filtros, eventos, competencias: datos.competencias })}
      ${sinDia.length > 0 ? franjaSinDia({ sinDia, filtros }) : ''}
      ${grilla({ filtros, delMes, datos, puedeCargar })}

      <div class="cal-pie">
        <span class="cal-muestra cal-muestra--confirmada">Confirmada</span>
        <span class="cal-muestra cal-muestra--estimativa">Estimativa</span>
        <span>Fondo: competencia. Borde izquierdo: unidad.</span>
        ${puedeCargar ? html`<span class="cal-ayuda-arrastre">Tocá un día para agregar. Arrastrá una fecha para moverla.</span>` : ''}
        <a href="${direccion(filtros, { canceladas: !filtros.canceladas })}">${filtros.canceladas ? 'Ocultar canceladas' : 'Ver canceladas'}</a>
      </div>

      ${listaDelMes({ delMes, filtros })}

      ${puedeCargar
        ? html`
            <form method="post" data-mover hidden>
              <input type="hidden" name="csrf" value="${csrf}">
              <input type="hidden" name="version">
              <input type="hidden" name="desde">
              <input type="hidden" name="filtros" value="${consulta(filtros)}">
            </form>`
        : ''}
    </section>`;

  return pagina({
    titulo: 'Calendario',
    subtitulo: resumen(delMes),
    ruta: '/calendario',
    usuario,
    csrf,
    avisos,
    contenido,
    anchoCompleto: true,
  });
}

function resumen(delMes) {
  const vivas = delMes.filter((e) => e.estado !== 'Cancelada');
  if (vivas.length === 0) return 'No hay fechas en este mes.';
  const estimativas = vivas.filter((e) => e.estado === 'Estimativa').length;
  const total = vivas.length === 1 ? '1 fecha en el mes' : `${vivas.length} fechas en el mes`;
  return estimativas === 0 ? `${total}, todo confirmado.` : `${total}, ${estimativas} por confirmar.`;
}

function cargaInicial({ csrf }) {
  return ui.tarjeta({
    titulo: 'El calendario está vacío',
    cuerpo: html`
      <p>Podés arrancar con las fechas de la revista 2027. Entran todas como estimativas y después se corrigen una por una.</p>
      ${ui.formulario({ accion: '/calendario/revista', csrf, cuerpo: html`<div>${ui.boton('Cargar fechas de la revista')}</div>` })}`,
  });
}

/** Los doce meses del año, con cuántas fechas tiene cada uno. */
function tiraDeMeses({ filtros, visibles }) {
  const anio = filtros.mes.slice(0, 4);
  return html`
    <nav class="cal-meses" aria-label="Meses de ${anio}">
      ${MESES.map((nombre, i) => {
        const mes = `${anio}-${String(i + 1).padStart(2, '0')}`;
        const cuantas = visibles.filter((e) => tocaMes(e, mes)).length;
        return html`
          <a class="cal-meses__mes${mes === filtros.mes ? ' es-activa' : ''}" href="${direccion(filtros, { mes })}"
             aria-label="${capitalizar(nombre)}, ${cuantas} fechas" ${crudo(mes === filtros.mes ? 'aria-current="page"' : '')}>
            ${capitalizar(nombre.slice(0, 3))}<small>${cuantas || '·'}</small>
          </a>`;
      })}
    </nav>`;
}

/** Se pueden prender varias a la vez. El número es cuántas fechas tiene la unidad en el mes. */
function filtrosDeUnidad({ filtros, eventos, competencias }) {
  const delMes = eventos.filter((e) => tocaMes(e, filtros.mes) && pasaFiltros(e, filtros, { sinUnidad: true }));
  return html`
    <div class="cal-filtros">
      <div class="pestanas" role="group" aria-label="Filtrar por unidad">
        <a class="pestana${filtros.unidades.length === 0 ? ' pestana--activa' : ''}" href="${direccion(filtros, { unidades: [] })}">Todas</a>
        ${UNIDADES.map((u) => {
          const prendida = filtros.unidades.includes(u.id);
          const unidades = prendida ? filtros.unidades.filter((x) => x !== u.id) : [...filtros.unidades, u.id];
          return html`
            <a class="pestana cal-unidad u-${u.id}${prendida ? ' cal-unidad--activa' : ''}" href="${direccion(filtros, { unidades })}">
              <span class="cal-punto" aria-hidden="true"></span>${u.nombre}
              <small>${delMes.filter((e) => esDe(e, u.id)).length}</small>
              ${prendida ? html`<span class="solo-lector">(filtro puesto)</span>` : ''}
            </a>`;
        })}
      </div>
      <form method="get" action="/calendario" class="cal-tipo">
        <input type="hidden" name="mes" value="${filtros.mes}">
        ${filtros.unidades.length > 0 ? html`<input type="hidden" name="unidad" value="${filtros.unidades.join(',')}">` : ''}
        ${filtros.canceladas ? html`<input type="hidden" name="canceladas" value="1">` : ''}
        ${competencias.length > 0
          ? html`<select name="competencia" aria-label="Competencia" data-envia-al-cambiar>
              <option value="">Todas las competencias</option>
              ${competencias.map((c) => html`<option value="${c.id}" ${crudo(c.id === filtros.competencia ? 'selected' : '')}>${c.nombre}</option>`)}
            </select>`
          : ''}
        <select name="tipo" aria-label="Tipo de fecha" data-envia-al-cambiar>
          <option value="">Todos los tipos</option>
          ${TIPOS.map((t) => html`<option value="${t}" ${crudo(t === filtros.tipo ? 'selected' : '')}>${t}</option>`)}
        </select>
        <noscript>${ui.boton('Filtrar', { clase: 'boton boton--secundario boton--chico' })}</noscript>
      </form>
    </div>`;
}

const claseDeEvento = (e) => `cal-evento u-${e.unidad} cal-evento--${e.estado.toLowerCase()}`;
/**
 * Lo más específico manda: la fecha se pinta con el color de su competencia y, si no tiene,
 * con el de la unidad. El borde izquierdo es siempre el de la unidad.
 */
const colorDe = (e) => (e.competencia ? `--c:${e.competencia.color};--t:${textoSobre(e.competencia.color)}` : '');
const enlaceEvento = (e, filtros) => `/calendario/eventos/${e.id}?${consulta(filtros)}`;
/** Quiénes están a cargo, en una línea: las personas con usuario y, si hay, la anotada a mano. */
const aCargo = (e) =>
  [...(e.responsables || []).map((p) => `${p.nombre}${p.activo === 1 ? '' : ' (inactivo)'}`), e.responsable].filter(Boolean).join(', ');
const descripcion = (e) =>
  `${e.titulo}. ${e.tipo}, ${nombreUnidad(e.unidad)}, ${cuando(e)}, ${e.estado.toLowerCase()}${aCargo(e) ? `. A cargo: ${aCargo(e)}` : ''}`;

function franjaSinDia({ sinDia, filtros }) {
  return html`
    <div class="cal-sin-dia">
      <span class="cal-sin-dia__titulo">En el mes, sin día definido</span>
      ${sinDia.map(
        (e) => html`
          <a class="${claseDeEvento(e)}" style="${colorDe(e)}" href="${enlaceEvento(e, filtros)}" title="${descripcion(e)}" data-abre-dialogo>${iconoDeTipo(e.tipo)}${e.titulo}</a>`,
      )}
    </div>`;
}

/**
 * Acomoda las fechas de una semana en renglones. Cada una ocupa los días que le tocan y va
 * al primer renglón libre, así una fecha de varios días se ve como una sola barra.
 */
function renglones(eventos, lunes) {
  const domingo = sumarDias(lunes, 6);
  const ocupados = [];
  return eventos
    .filter((e) => e.desde <= domingo && e.hasta >= lunes)
    .map((e) => {
      const inicio = Math.max(0, diasEntre(lunes, e.desde));
      const fin = Math.min(6, diasEntre(lunes, e.hasta));
      let renglon = ocupados.findIndex((hasta) => hasta < inicio);
      if (renglon === -1) renglon = ocupados.length;
      ocupados[renglon] = fin;
      return { e, inicio, fin, renglon, sigue: e.hasta > domingo, viene: e.desde < lunes };
    });
}

function grilla({ filtros, delMes, datos, puedeCargar }) {
  const { desde, hasta } = mesDe(`${filtros.mes}-01`);
  const semanas = [];
  for (let lunes = lunesDe(desde); lunes <= domingoDe(hasta); lunes = sumarDias(lunes, 7)) semanas.push(lunes);
  // Los días grises de los bordes también muestran lo suyo, como en cualquier calendario.
  const conDia = datos.eventos.filter((e) => e.precision === 'dia' && pasaFiltros(e, filtros));

  return html`
    <div class="cal-grilla">
      <div class="cal-dias" aria-hidden="true">${DIAS.map((d) => html`<span>${d}</span>`)}</div>
      ${semanas.map(
        (lunes) => html`
          <div class="cal-semana">
            <div class="cal-semana__fondo">
              ${[0, 1, 2, 3, 4, 5, 6].map((i) => {
                const fecha = sumarDias(lunes, i);
                const clases = ['cal-dia'];
                if (fecha.slice(0, 7) !== filtros.mes) clases.push('cal-dia--otro-mes');
                if (fecha === datos.hoy) clases.push('cal-dia--hoy');
                if ([0, 6].includes(diaSemana(fecha))) clases.push('cal-dia--finde');
                return html`
                  <div class="${clases.join(' ')}" data-fecha="${fecha}">
                    ${puedeCargar
                      ? html`<a class="cal-dia__crear" href="/calendario/nuevo?fecha=${fecha}&${consulta(filtros)}"
                                aria-label="Agregar el ${fechaLarga(fecha)}" data-abre-dialogo><span>${Number(fecha.slice(8))}</span></a>`
                      : html`<span class="cal-dia__crear"><span>${Number(fecha.slice(8))}</span></span>`}
                  </div>`;
              })}
            </div>
            <div class="cal-semana__eventos">
              ${renglones(conDia, lunes).map(
                ({ e, inicio, fin, renglon, sigue, viene }) => html`
                  <a class="${claseDeEvento(e)}${viene ? ' cal-evento--viene' : ''}${sigue ? ' cal-evento--sigue' : ''}"
                     style="grid-column:${inicio + 1} / ${fin + 2};grid-row:${renglon + 1};${colorDe(e)}"
                     href="${enlaceEvento(e, filtros)}" title="${descripcion(e)}" data-abre-dialogo
                     ${datos.editables.includes(e.unidad) && e.estado !== 'Cancelada'
                       ? html`draggable="true" data-mueve="${e.id}" data-desde="${e.desde}" data-version="${e.version}"`
                       : crudo('draggable="false"')}><span>${iconoDeTipo(e.tipo)}${e.hora ? html`<b>${e.hora}</b> ` : ''}${e.titulo}</span></a>`,
              )}
            </div>
          </div>`,
      )}
    </div>`;
}

/** En el teléfono la grilla solo muestra marcas de color: los nombres se leen acá. */
function listaDelMes({ delMes, filtros }) {
  const conDia = delMes.filter((e) => e.precision === 'dia');
  return html`
    <div class="cal-lista">
      <h3>Fechas del mes</h3>
      ${conDia.length === 0
        ? html`<p class="menor">Ninguna fecha con día definido.</p>`
        : html`<ul class="lista-limpia">
            ${conDia.map(
              (e) => html`
                <li class="item cal-item u-${e.unidad}${e.estado === 'Cancelada' ? ' item--cancelada' : ''}" style="${colorDe(e)}">
                  <a class="item__titulo" href="${enlaceEvento(e, filtros)}" data-abre-dialogo><span
                    class="cal-punto cal-punto--fecha" aria-hidden="true"></span>${e.titulo}</a>
                  <span class="item__meta">${cuando(e)} · ${nombreUnidad(e.unidad)}${aCargo(e) ? ` · ${aCargo(e)}` : ''} ${etiquetaEstado(e.estado)}</span>
                </li>`,
            )}
          </ul>`}
    </div>`;
}

const etiquetaEstado = (estado) =>
  ui.estado(estado, { tono: estado === 'Confirmada' ? 'exito' : estado === 'Cancelada' ? 'neutro' : 'aviso' });

// --- Ficha de una fecha ------------------------------------------------------

export function ficha({ usuario, csrf, avisos, datos }) {
  const { evento, filtros, editables, historial } = datos;
  const editable = evento.estado !== 'Cancelada' && editables.includes(evento.unidad);
  const administra = editables.includes(evento.unidad);

  const contenido = html`
    <div class="cal-ficha" data-dialogo>
      <div class="cal-ficha__cabecera u-${evento.unidad}" style="${colorDe(evento)}">
        <span class="cal-punto cal-punto--fecha" aria-hidden="true"></span>
        <div>
          <h2>${evento.titulo}</h2>
          <p class="menor">${nombreUnidad(evento.unidad)}${evento.competencia ? ` · ${evento.competencia.nombre}` : ''} · ${cuando(evento)} ${etiquetaEstado(evento.estado)}</p>
        </div>
      </div>
      ${evento.motivo_cancelacion ? ui.aviso(evento.motivo_cancelacion, { tono: 'aviso', titulo: 'Cancelada' }) : ''}
      ${editable
        ? formularioDeEvento({
            accion: `/calendario/eventos/${evento.id}`,
            csrf,
            evento,
            filtros,
            editables,
            asignables: datos.asignables,
            competencias: datos.competencias,
            boton: 'Guardar',
          })
        : detalle(evento)}
      ${administra && evento.estado !== 'Cancelada'
        ? ui.detalleAbrible({
            titulo: 'Cancelar esta fecha',
            cuerpo: ui.formulario({
              accion: `/calendario/eventos/${evento.id}/cancelar`,
              csrf,
              version: evento.version,
              cuerpo: html`
                <input type="hidden" name="filtros" value="${consulta(filtros)}">
                ${ui.campo({ nombre: 'motivo', etiqueta: 'Por qué se cancela', obligatorio: true, atributos: 'minlength="5"' })}
                <div>${ui.boton('Cancelar la fecha', { clase: 'boton boton--peligro boton--chico' })}</div>`,
            }),
          })
        : ''}
      ${administra && evento.estado === 'Cancelada'
        ? ui.formulario({
            accion: `/calendario/eventos/${evento.id}/reactivar`,
            csrf,
            version: evento.version,
            cuerpo: html`
              <input type="hidden" name="filtros" value="${consulta(filtros)}">
              <div>${ui.boton('Reactivar como estimativa', { clase: 'boton boton--secundario' })}</div>`,
          })
        : ''}
      ${ui.detalleAbrible({
        titulo: `Cambios (${historial.length})`,
        cuerpo: html`<ul class="lista-limpia">${historial.map(cambio)}</ul>`,
      })}
    </div>`;

  return envolver({ titulo: 'Fecha del calendario', usuario, csrf, avisos, contenido, filtros });
}

const CAMBIOS = {
  'calendario.creado': 'La cargó',
  'calendario.editado': 'La editó',
  'calendario.movido': 'La movió',
  'calendario.cancelado': 'La canceló',
  'calendario.reactivado': 'La reactivó',
};

function cambio(h) {
  const antes = h.datos_anteriores ? JSON.parse(h.datos_anteriores) : null;
  const despues = h.datos_posteriores ? { ...antes, ...JSON.parse(h.datos_posteriores) } : null;
  const movida = antes && despues && cuando(antes) !== cuando(despues);
  const reasignada = antes && despues && aCargo(antes) !== aCargo(despues);
  return html`
    <li class="item">
      <span>${CAMBIOS[h.tipo] || h.tipo} ${h.actor_nombre || 'alguien'}</span>
      <span class="item__meta">${fechaHoraCorta(h.ocurrido_en)}${movida ? ` · de ${cuando(antes)} a ${cuando(despues)}` : ''}${reasignada ? ` · a cargo: ${aCargo(despues) || 'nadie'}` : ''}${h.motivo ? ` · ${h.motivo}` : ''}</span>
    </li>`;
}

function detalle(e) {
  return ui.listaDatos(html`
    ${ui.dato('Tipo', e.tipo)}
    ${e.competencia ? ui.dato('Competencia', e.competencia.nombre) : ''}
    ${ui.dato('Cuándo', cuando(e))}
    ${ui.dato('Sede', e.sede)}
    ${ui.dato('A cargo', aCargo(e))}
    ${e.involucradas.length > 0 ? ui.dato('También involucra a', e.involucradas.map(nombreUnidad).join(', ')) : ''}
    ${ui.dato('Notas', e.notas)}`);
}

// --- Alta --------------------------------------------------------------------

export function nuevo({ usuario, csrf, avisos, datos }) {
  const { filtros, fecha, editables } = datos;
  const elegida = filtros.unidades.find((u) => editables.includes(u)) || editables[0];
  const deCompetencia = datos.competencias.find((c) => c.id === filtros.competencia && c.activa === 1 && editables.includes(c.unidad));
  const contenido = html`
    <div class="cal-ficha" data-dialogo>
      <h2>Agregar al calendario</h2>
      ${formularioDeEvento({
        accion: '/calendario/eventos',
        csrf,
        evento: {
          unidad: deCompetencia?.unidad || elegida,
          competencia_id: deCompetencia?.id || null,
          tipo: filtros.tipo || 'Competencia',
          precision: 'dia',
          desde: fecha,
          hasta: fecha,
          estado: 'Estimativa',
          involucradas: [],
          responsables: [],
          temporada: fecha.slice(0, 4),
        },
        filtros,
        editables,
        asignables: datos.asignables,
        competencias: datos.competencias,
        boton: 'Agregar',
      })}
    </div>`;
  return envolver({ titulo: 'Agregar al calendario', usuario, csrf, avisos, contenido, filtros });
}

function envolver({ titulo, usuario, csrf, avisos, contenido, filtros }) {
  return pagina({
    titulo,
    ruta: '/calendario',
    usuario,
    csrf,
    avisos,
    contenido: html`<div class="tarjeta"><div class="tarjeta__cuerpo">${contenido}</div></div>`,
    acciones: ui.enlace(direccion(filtros), 'Volver al calendario', { clase: 'boton boton--texto' }),
  });
}

function opcionesDeMes(evento) {
  const anio = Number(evento.desde.slice(0, 4));
  const ultimo = Math.max(anio + 1, Number(evento.hasta.slice(0, 4)));
  const opciones = [];
  for (let a = anio - 1; a <= ultimo; a += 1) {
    MESES.forEach((nombre, i) => {
      opciones.push({ valor: `${a}-${String(i + 1).padStart(2, '0')}`, texto: `${nombre} ${a}` });
    });
  }
  return opciones;
}

/** Con más personas que estas aparece un buscador arriba de la lista. */
const PERSONAS_A_LA_VISTA = 8;

function eleccionDeResponsables({ evento, asignables }) {
  const elegida = (p) => evento.responsables.some((r) => r.id === p.id);
  const enOrden = [...asignables.filter(elegida), ...asignables.filter((p) => !elegida(p))];
  return html`
    <fieldset class="cal-form__precision cal-personas" data-personas>
      <legend class="campo__etiqueta">Responsables</legend>
      ${asignables.length > PERSONAS_A_LA_VISTA
        ? html`<input type="search" class="cal-personas__buscar" placeholder="Buscar persona" aria-label="Buscar persona" autocomplete="off" hidden>`
        : ''}
      <div class="cal-personas__lista">
        ${enOrden.map((p) =>
          ui.casilla({ nombre: `resp_${p.id}`, etiqueta: `${p.nombre}${p.activo === 1 ? '' : ' (inactivo)'}`, marcada: elegida(p) }),
        )}
      </div>
    </fieldset>
    ${evento.responsable
      ? ui.campo({
          nombre: 'responsable',
          etiqueta: 'Responsable anotado a mano',
          valor: evento.responsable,
          ayuda: 'Si tiene usuario, marcalo arriba y borrá este texto.',
        })
      : ''}`;
}

/**
 * Agrupadas por unidad. `data-comienzos` le sirve a app.js para proponer la competencia
 * mientras se escribe el nombre.
 */
function eleccionDeCompetencia({ evento, editables, competencias }) {
  const posibles = competencias.filter((c) => editables.includes(c.unidad) && (c.activa === 1 || c.id === evento.competencia_id));
  if (posibles.length === 0) return '';
  return html`
    <label class="campo">
      <span class="campo__etiqueta">Competencia</span>
      <select name="competencia_id" data-competencia>
        <option value="">Ninguna: usa el color de la unidad</option>
        ${UNIDADES.filter((u) => posibles.some((c) => c.unidad === u.id)).map(
          (u) => html`
            <optgroup label="${u.nombre}">
              ${posibles
                .filter((c) => c.unidad === u.id)
                .map(
                  (c) => html`<option value="${c.id}" data-unidad="${c.unidad}" data-comienzos="${comienzos(c).join('|')}"
                    ${crudo(c.id === evento.competencia_id ? 'selected' : '')}>${c.nombre}</option>`,
                )}
            </optgroup>`,
        )}
      </select>
    </label>`;
}

function formularioDeEvento({ accion, csrf, evento, filtros, editables, asignables, competencias, boton }) {
  const meses = opcionesDeMes(evento);
  const conDia = evento.precision === 'dia';
  return ui.formulario({
    accion,
    csrf,
    version: evento.version,
    clase: 'cal-form',
    cuerpo: html`
      <input type="hidden" name="filtros" value="${consulta(filtros)}">
      ${ui.campo({ nombre: 'titulo', etiqueta: 'Nombre', valor: evento.titulo, obligatorio: true, atributos: 'minlength="2" maxlength="120" autofocus' })}
      <div class="cal-form__dos">
        ${ui.seleccion({
          nombre: 'unidad',
          etiqueta: 'Unidad',
          valor: evento.unidad,
          opciones: UNIDADES.filter((u) => editables.includes(u.id)).map((u) => ({ valor: u.id, texto: u.nombre })),
        })}
        ${ui.seleccion({ nombre: 'tipo', etiqueta: 'Tipo', valor: evento.tipo, opciones: TIPOS.map((t) => ({ valor: t, texto: t })) })}
      </div>
      ${eleccionDeCompetencia({ evento, editables, competencias })}
      <fieldset class="cal-form__precision">
        <legend class="campo__etiqueta">Cuándo</legend>
        <label class="casilla"><input type="radio" name="precision" value="dia" ${crudo(conDia ? 'checked' : '')}><span>Día exacto</span></label>
        <label class="casilla"><input type="radio" name="precision" value="mes" ${crudo(conDia ? '' : 'checked')}><span>Solo sé el mes</span></label>
      </fieldset>
      <div class="cal-form__tres cal-form__con-dia">
        ${ui.campo({ nombre: 'desde', etiqueta: 'Desde', tipo: 'date', valor: conDia ? evento.desde : '' })}
        ${ui.campo({ nombre: 'hasta', etiqueta: 'Hasta', tipo: 'date', valor: conDia ? evento.hasta : '' })}
        ${ui.campo({ nombre: 'hora', etiqueta: 'Hora (opcional)', tipo: 'time', valor: evento.hora })}
      </div>
      <div class="cal-form__dos cal-form__con-mes">
        ${ui.seleccion({ nombre: 'mes_desde', etiqueta: 'Desde', valor: evento.desde.slice(0, 7), opciones: meses })}
        ${ui.seleccion({ nombre: 'mes_hasta', etiqueta: 'Hasta', valor: evento.hasta.slice(0, 7), opciones: meses })}
      </div>
      <div class="cal-form__dos">
        ${ui.seleccion({
          nombre: 'estado',
          etiqueta: 'Estado',
          valor: evento.estado,
          opciones: [
            { valor: 'Estimativa', texto: 'Estimativa' },
            { valor: 'Confirmada', texto: 'Confirmada' },
          ],
          ayuda: 'Para confirmar hace falta el día exacto.',
        })}
        ${ui.campo({ nombre: 'sede', etiqueta: 'Sede', valor: evento.sede })}
      </div>
      ${ui.detalleAbrible({
        titulo: 'Responsables y más datos',
        abierto: Boolean(evento.notas || evento.responsable || evento.responsables.length > 0 || evento.involucradas.length > 0),
        cuerpo: html`
          <div class="pila">
            ${eleccionDeResponsables({ evento, asignables })}
            <fieldset class="cal-form__precision">
              <legend class="campo__etiqueta">También involucra a</legend>
              ${UNIDADES.map((u) => ui.casilla({ nombre: `con_${u.id}`, etiqueta: u.nombre, marcada: evento.involucradas.includes(u.id) }))}
            </fieldset>
            <div class="cal-form__dos">
              ${ui.campo({ nombre: 'temporada', etiqueta: 'Temporada', tipo: 'number', valor: evento.temporada, atributos: 'min="2020" max="2100"' })}
            </div>
            ${ui.area({ nombre: 'notas', etiqueta: 'Notas', valor: evento.notas, filas: 2 })}
          </div>`,
      })}
      <div class="acciones-fila">${ui.boton(boton)}</div>`,
  });
}
