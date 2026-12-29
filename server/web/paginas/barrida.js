import { html } from '../html.js';
import * as ui from '../ui.js';
import { pagina } from '../layout.js';
import { esDireccion } from '../../auth.js';
import { fechaCorta, fechaHoraCorta } from '../../lib/fechas.js';
import { tarjetaPreguntas } from './preguntas.js';
import { RESULTADOS } from '../../dominio/barrida.js';

const MEDIOS = [
  { valor: 'Telefono', texto: 'Hablé o llamé por teléfono' },
  { valor: 'WhatsApp', texto: 'Escribí por WhatsApp' },
  { valor: 'Email', texto: 'Mandé un correo' },
  { valor: 'Presencial', texto: 'Nos vimos en persona' },
];
const MEDIO_CORTO = { Telefono: 'Teléfono', Email: 'Correo', Presencial: 'En persona' };

const NO_CONFIRMA = 'Revisado quiere decir que miramos el club. No confirma su participación.';

function avance({ total, revisados, porcentaje }) {
  return html`
    <p class="avance__texto"><strong>${revisados} de ${total} revisados · ${porcentaje} %</strong></p>
    <progress class="avance" max="${Math.max(total, 1)}" value="${revisados}" aria-label="Clubes revisados">${porcentaje} %</progress>`;
}

// --- Tablero -------------------------------------------------------------------

export function tablero({ usuario, csrf, avisos, datos }) {
  const { ronda, cobertura, filtros, enlace } = datos;
  const direccion = esDireccion(usuario);
  const escribe = direccion || usuario.rol === 'Ayudante';
  const quedan = cobertura.total - cobertura.revisados;

  const contenido = html`
    ${ronda
      ? ui.tarjeta({
          titulo: ronda.nombre,
          tono: 'acento',
          subtitulo: `Abierta el ${fechaCorta(ronda.abierta_en)} por ${ronda.abierta_por_nombre}.`,
          cuerpo: html`
            ${avance(cobertura)}
            <p class="menor">${quedan > 0 ? `Quedan ${quedan}. ` : 'Están todos revisados. '}${NO_CONFIRMA}</p>
            ${escribe && quedan > 0
              ? html`<p class="barrida__acciones">${ui.enlace(enlace('/barrida/siguiente'), 'Seguir con el próximo club', { clase: 'boton' })}</p>`
              : ''}`,
        })
      : ui.tarjeta({
          titulo: 'No hay una ronda abierta',
          tono: 'acento',
          cuerpo: html`
            <p>Una ronda recorre todos los clubes de Futsala, uno por uno. Se puede cortar y retomar cuando quieras.</p>
            ${direccion
              ? ui.formulario({
                  accion: '/barrida/rondas',
                  csrf,
                  clase: 'formulario--filas',
                  cuerpo: html`
                    ${ui.campo({ nombre: 'nombre', etiqueta: 'Nombre de la ronda', valor: `Ronda ${datos.cerradas.length + 1}`, obligatorio: true })}
                    <div style="align-self:end">${ui.boton('Empezar la ronda')}</div>`,
                })
              : ui.aviso('La abre Dirección.')}`,
        })}

    <div class="kpis">
      ${datos.listas.map((l) =>
        ui.kpi({
          titulo: l.texto,
          valor: l.cantidad,
          href: `/barrida?ver=todos&lista=${l.valor}`,
          tono: l.cantidad === 0 ? 'neutro' : l.valor === 'vencidos' ? 'alerta' : 'aviso',
        }),
      )}
    </div>
    <div class="separador"></div>

    ${ui.tarjeta({
      titulo: `Clubes (${datos.total})`,
      cuerpo: html`
        <form method="get" action="/barrida" class="formulario formulario--filas filtros">
          ${ui.campo({ nombre: 'q', etiqueta: 'Nombre del club', valor: filtros.busqueda, atributos: 'autocomplete="off"' })}
          ${ui.abrirFiltros({ abierto: Boolean(filtros.lista || filtros.responsable || filtros.ver !== 'pendientes') })}
          <div class="filtros__mas">
            ${ui.seleccion({
              nombre: 'ver',
              etiqueta: 'Revisión',
              valor: filtros.ver,
              opciones: [
                { valor: 'pendientes', texto: 'Pendientes de revisar' },
                { valor: 'revisados', texto: 'Revisados' },
                { valor: 'todos', texto: 'Todos' },
              ],
            })}
            ${ui.seleccion({ nombre: 'lista', etiqueta: 'Qué le falta', valor: filtros.lista, vacioTexto: 'Cualquiera', opciones: datos.listas })}
            ${ui.seleccion({
              nombre: 'responsable',
              etiqueta: 'Responsable',
              valor: filtros.responsable,
              vacioTexto: 'Cualquiera',
              opciones: [{ valor: 'ninguno', texto: 'Sin asignar' }, ...ui.opcionesUsuarios(datos.usuariosActivos, { incluirVacio: false })],
            })}
          </div>
          <div class="acciones-fila" style="align-self:end">
            ${ui.boton('Filtrar', { clase: 'boton boton--secundario' })}
            ${ui.enlace('/barrida', 'Limpiar', { clase: 'boton boton--texto' })}
          </div>
        </form>
        <div class="separador"></div>
        ${datos.clubes.length === 0
          ? ui.vacio('Ningún club coincide con lo elegido.')
          : html`<ul class="lista-limpia">${datos.clubes.map((f) => itemClub(f, enlace))}</ul>
              ${ui.paginador({
                numero: datos.numero,
                paginas: datos.paginas,
                nombre: 'Páginas de la barrida',
                direccion: (pagina) => enlace('/barrida', { pagina }),
              })}`}`,
    })}

    ${quedanAfuera(datos.afuera)}

    ${datos.cerradas.length > 0
      ? ui.tarjeta({
          titulo: 'Rondas anteriores',
          cuerpo: html`<ul class="lista-limpia">
            ${datos.cerradas.map(
              (r) => html`<li class="item">
                <span class="item__titulo">${ui.enlace(`/barrida/rondas/${r.id}`, r.nombre)}</span>
                <span class="item__meta">${r.revisados} de ${r.total} revisados · del ${fechaCorta(r.abierta_en)} al ${fechaCorta(r.cerrada_en)}</span>
              </li>`,
            )}
          </ul>`,
        })
      : ''}

    ${ronda && direccion
      ? ui.detalleAbrible({
          titulo: 'Cerrar esta ronda',
          cuerpo: ui.formulario({
            accion: `/barrida/rondas/${ronda.id}/cerrar`,
            csrf,
            confirmar: quedan > 0
              ? `Quedan ${quedan} clubes sin revisar y así van a figurar. Una ronda cerrada no se vuelve a abrir.`
              : 'Una ronda cerrada no se vuelve a abrir.',
            cuerpo: html`
              <p class="menor">Queda guardada con lo que se revisó y lo que no. Después se puede empezar otra desde cero.</p>
              <div>${ui.boton('Cerrar la ronda', { clase: 'boton boton--peligro' })}</div>`,
          }),
        })
      : ''}`;

  return pagina({
    titulo: 'Barrida',
    subtitulo: 'Todos los clubes de Futsala, uno por uno.',
    ruta: '/barrida',
    usuario,
    csrf,
    avisos,
    contenido,
  });
}

function itemClub(f, enlace) {
  return html`
    <li class="item ${f.vencido ? 'item--alerta' : ''}">
      <div class="fila-entre">
        <span class="item__titulo">${ui.enlace(enlace(`/barrida/clubes/${f.id}`), f.nombre)}</span>
        <span class="acciones-fila">
          ${f.revisado ? ui.estado('Revisado', { tono: 'info' }) : f.revision?.salteado_en ? ui.estado('Quedó para el final') : ''}
          ${alertas(f)}
        </span>
      </div>
      <span class="item__meta">${f.contacto} · responsable ${f.responsable_nombre || 'sin asignar'}</span>
      <span class="item__meta">${proxima(f)}</span>
    </li>`;
}

function alertas(f) {
  return html`
    ${f.activo !== 1 ? ui.estado('Club inactivo', { tono: 'neutro' }) : ''}
    ${f.vencido ? ui.estado('Seguimiento vencido', { tono: 'alerta' }) : ''}
    ${f.plan_id ? '' : ui.estado('Sin plan del ciclo', { tono: 'aviso' })}
    ${f.preguntas.length > 0
      ? ui.estado(f.preguntas.length === 1 ? '1 pregunta pendiente' : `${f.preguntas.length} preguntas pendientes`, { tono: 'aviso' })
      : ''}
    ${f.responsable_id ? '' : ui.estado('Sin responsable', { tono: 'aviso' })}
    ${ui.etiquetaContactoDirecto(f)}`;
}

function proxima(f) {
  const { accion, fecha } = f.proxima;
  if (!accion && !fecha) return f.cerrado ? 'Sin nada pendiente' : 'Sin próxima acción';
  return [accion, fecha && fechaCorta(fecha)].filter(Boolean).join(' · ');
}

/** Que se vea quién no entra en la cuenta: si no, "100 %" podría esconder clubes. */
function quedanAfuera({ inactivos, soloBafi }) {
  const total = inactivos.length + soloBafi.length;
  if (total === 0) return '';
  const grupo = (titulo, clubes) =>
    clubes.length === 0
      ? ''
      : html`<p><strong>${titulo} (${clubes.length}):</strong> ${clubes.map(
          (c, i) => html`${i > 0 ? ', ' : ''}${ui.enlace(`/clubes/${c.id}`, c.nombre)}`,
        )}</p>`;
  return html`
    ${ui.detalleAbrible({
      titulo: `${total} ${total === 1 ? 'club no entra' : 'clubes no entran'} en la barrida`,
      cuerpo: html`${grupo('Inactivos', inactivos)}${grupo('Definidos solo para BAFI y sin plan de Futsala', soloBafi)}`,
    })}
    <div class="separador"></div>`;
}

// --- Un club por vez --------------------------------------------------------------

export function unClub({ usuario, csrf, avisos, datos }) {
  const { club, fila: f, ronda, enlace } = datos;
  const contenido = html`
    ${ronda ? html`<div class="barrida__avance">${avance(datos.cobertura)}</div>` : ''}
    ${f ? '' : ui.aviso('Este club no entra en la barrida: está inactivo o es solo de BAFI.', { tono: 'aviso' })}
    ${f ? html`<div class="barrida">${resumen({ f, csrf, datos, usuario })}${acciones({ f, csrf, datos, usuario })}</div>` : ''}
    ${tarjetaPreguntas({
      preguntas: datos.preguntas,
      csrf,
      puede: datos.puedeTrabajar,
      accion: (id) => enlace(`/barrida/clubes/${club.id}/preguntas/${id}`),
    })}
    ${datos.gestiones.length > 0 ? ultimas(datos.gestiones) : ''}`;

  return pagina({
    titulo: club.nombre,
    subtitulo: [ronda?.nombre || 'Sin ronda abierta', `Prioridad ${club.prioridad}`, club.localidad].filter(Boolean).join(' · '),
    ruta: '/barrida',
    usuario,
    csrf,
    avisos,
    contenido,
    acciones: html`
      ${ui.enlace(`/clubes/${club.id}`, 'Ver la ficha', { clase: 'boton boton--secundario' })}
      ${ui.enlace(enlace('/barrida'), 'Volver a la lista', { clase: 'boton boton--texto' })}`,
  });
}

function resumen({ f, csrf, datos, usuario }) {
  const renglon = (nombre, valor) => html`<div><dt>${nombre}</dt><dd>${valor}</dd></div>`;
  const reunion = f.realizada || f.programada;
  return ui.tarjeta({
    titulo: 'Cómo está',
    cuerpo: html`
      <p class="acciones-fila">${f.revisado ? ui.estado('Revisado', { tono: 'info' }) : ''}${alertas(f)}
        ${f.conflictos > 0 ? ui.estado('Conflicto de datos', { tono: 'alerta' }) : ''}
        ${f.tareas_vencidas > 0 ? ui.estado(`${f.tareas_vencidas} tarea(s) vencida(s)`, { tono: 'alerta' }) : ''}
        ${f.reuniones_sin_marcar > 0 ? ui.estado('Reunión pasada sin marcar', { tono: 'aviso' }) : ''}</p>
      <dl class="renglones">
        ${renglon('Responsable', f.responsable_nombre || 'Sin asignar')}
        ${renglon('Contacto del club', contactoDelClub(f))}
        ${renglon('Estado de contacto', f.contacto)}
        ${renglon('Última gestión', f.ultimaGestion ? `${fechaCorta(f.ultimaGestion.fecha)} · ${MEDIO_CORTO[f.ultimaGestion.texto] || f.ultimaGestion.texto || 'Contacto'}` : 'Ninguna')}
        ${renglon('Reunión', reunion ? ui.enlace(`/reuniones/${reunion.id}`, `${reunion.estado}${reunion.inicio ? ` · ${fechaCorta(reunion.inicio)}` : ''}`) : 'Sin reunión')}
        ${renglon('Acta', f.realizada ? (f.realizada.acta_estado === 'Validada' ? ui.estado('Aprobada', { tono: 'exito' }) : ui.estado(f.realizada.acta_estado)) : '—')}
        ${renglon('Reconfirmación', f.ficha ? ui.enlace(`/reconfirmacion/${f.ficha.id}`, f.ficha.estado) : 'Sin ficha')}
        ${renglon('Equipos previstos', equipos(f.detalles))}
        ${renglon('Próxima acción', proxima(f))}
        ${f.notas ? renglon('Observaciones', f.notas) : ''}
      </dl>
      ${esDireccion(usuario)
        ? ui.detalleAbrible({
            titulo: f.responsable_id ? 'Cambiar el responsable' : 'Asignar un responsable',
            cuerpo: ui.formulario({
              accion: datos.enlace(`/barrida/clubes/${f.id}/responsable`),
              csrf,
              version: f.version,
              cuerpo: html`
                ${ui.seleccion({ nombre: 'responsable_id', etiqueta: 'Responsable en FUTSALA', valor: f.responsable_id, opciones: ui.opcionesUsuarios(datos.usuariosActivos) })}
                <div>${ui.boton('Guardar el responsable', { clase: 'boton boton--secundario' })}</div>`,
            }),
          })
        : ''}`,
  });
}

function contactoDelClub(f) {
  const telefono = f.contacto_telefono && String(f.contacto_telefono).replace(/[^\d+]/g, '');
  if (!f.contacto_nombre && !f.contacto_telefono && !f.contacto_email) return 'Sin cargar';
  return html`${f.contacto_nombre || ''}${f.contacto_nombre && (telefono || f.contacto_email) ? ' · ' : ''}${
    telefono
      ? html`<a href="tel:${telefono}">${f.contacto_telefono}</a>`
      : f.contacto_telefono || (f.contacto_email ? html`<a href="mailto:${f.contacto_email}">${f.contacto_email}</a>` : '')
  }`;
}

/** Lo más firme que haya de cada disciplina: final, acordado, pretendido o lo de 2026. */
function equipos(detalles) {
  if (detalles.length === 0) return 'Sin cargar';
  return detalles
    .map((d) => {
      const cantidad = d.tiras_reconfirmadas ?? d.tiras_acordadas ?? d.tiras_propuestas ?? d.tiras_base;
      return `${d.disciplina}${cantidad === null ? '' : ` ${cantidad}`}`;
    })
    .join(' · ');
}

function acciones({ f, csrf, datos, usuario }) {
  const { ronda, vigente, enlace } = datos;
  if (!datos.puedeTrabajar) {
    return ui.tarjeta({
      titulo: '¿Qué pasó hoy?',
      cuerpo: ui.aviso(
        f.contacto_directo === 1 && usuario.rol === 'Ayudante'
          ? 'A este club lo contacta Dirección: las gestiones y la revisión las carga Dirección.'
          : 'Tu rol es de consulta: podés ver la barrida, no cargarla.',
      ),
    });
  }
  const aRevisar = ronda && !f.revisado;
  const guardar = (clase) => ui.boton(aRevisar ? 'Guardar sin marcar' : 'Guardar', { clase, nombre: 'accion', valor: 'guardar' });
  return ui.tarjeta({
    titulo: '¿Qué pasó hoy?',
    subtitulo: 'Si no hay nada nuevo, dejalo como está.',
    cuerpo: html`
      ${ui.formulario({
        accion: enlace(`/barrida/clubes/${f.id}`),
        csrf,
        cuerpo: html`
          <input type="hidden" name="ultima_gestion" value="${f.gestion?.id || ''}">
          ${f.fichaAbierta ? html`<input type="hidden" name="ficha_version" value="${f.ficha.version}">` : ''}
          <div class="barrida__par">
            ${ui.seleccion({ nombre: 'medio', etiqueta: 'Contacto', vacioTexto: 'Ninguno', opciones: MEDIOS })}
            ${ui.seleccion({ nombre: 'resultado', etiqueta: 'Cómo salió', vacioTexto: '—', opciones: RESULTADOS.map((r) => ({ valor: r, texto: r })) })}
          </div>
          ${ui.area({ nombre: 'nota', etiqueta: 'Nota', filas: 2 })}
          <div class="barrida__par">
            ${ui.campo({ nombre: 'proxima_accion', etiqueta: 'Próxima acción', valor: vigente.proxima_accion, placeholder: 'Llamar' })}
            ${ui.campo({
              nombre: 'proxima_fecha',
              etiqueta: 'Fecha',
              tipo: 'date',
              valor: vigente.proxima_fecha,
              ayuda: f.fichaAbierta ? 'Es la fecha de su reconfirmación.' : null,
            })}
          </div>
          <div class="barrida__acciones">
            ${aRevisar ? ui.boton('Revisado, ir al siguiente', { nombre: 'accion', valor: 'revisar' }) : ''}
            ${guardar(aRevisar ? 'boton boton--secundario' : 'boton')}
          </div>`,
      })}
      ${aRevisar
        ? ui.formulario({
            accion: enlace(`/barrida/clubes/${f.id}/saltar`),
            csrf,
            clase: 'barrida__saltar',
            cuerpo: ui.boton('Saltar por ahora', { clase: 'boton boton--texto' }),
          })
        : ''}
      ${ronda && f.revisado
        ? html`
            <div class="separador"></div>
            <p class="menor">Lo revisó ${f.revision.revisado_por_nombre} el ${fechaHoraCorta(f.revision.revisado_en)}.</p>
            <div class="barrida__acciones">
              ${ui.enlace(enlace('/barrida/siguiente'), 'Ir al siguiente pendiente', { clase: 'boton boton--secundario' })}
            </div>
            ${ui.formulario({
              accion: `/barrida/clubes/${f.id}/pendiente`,
              csrf,
              clase: 'barrida__saltar',
              cuerpo: ui.boton('Volver a dejar pendiente', { clase: 'boton boton--texto' }),
            })}`
        : ''}
      <p class="menor">${NO_CONFIRMA}</p>`,
  });
}

function ultimas(gestiones) {
  return ui.tarjeta({
    titulo: 'Últimas gestiones',
    cuerpo: html`<ul class="lista-limpia">
      ${gestiones.map(
        (g) => html`<li class="item">
          <span class="item__titulo">${g.medio ? `${MEDIO_CORTO[g.medio] || g.medio} · ${g.resultado}` : 'Sin contacto'}</span>
          ${g.nota ? html`<span class="texto-libre">${g.nota}</span>` : ''}
          ${g.proxima_accion || g.proxima_fecha
            ? html`<span class="item__meta">Sigue: ${[g.proxima_accion, g.proxima_fecha && fechaCorta(g.proxima_fecha)].filter(Boolean).join(' · ')}</span>`
            : ''}
          <span class="item__meta">${g.creado_por_nombre} · ${fechaHoraCorta(g.creado_en)}</span>
        </li>`,
      )}
    </ul>`,
  });
}

// --- Una ronda cerrada ---------------------------------------------------------------

export function ronda({ usuario, csrf, avisos, datos }) {
  const { ronda: r, clubes } = datos;
  const contenido = ui.tarjeta({
    titulo: `${r.revisados} de ${r.total} clubes revisados`,
    subtitulo: `Abierta el ${fechaCorta(r.abierta_en)} por ${r.abierta_por_nombre}. Cerrada el ${fechaCorta(r.cerrada_en)} por ${r.cerrada_por_nombre}.`,
    cuerpo: html`
      ${ui.tabla({
        clase: 'tabla--compacta apilada',
        columnas: ['Club', 'Revisión', 'Nota de ese momento', 'Qué seguía'],
        filas: clubes.map((c) => [
          ui.enlace(`/clubes/${c.club_id}`, c.club_nombre),
          c.revisado_en ? `${c.revisado_por_nombre} · ${fechaCorta(c.revisado_en)}` : ui.estado('Sin revisar', { tono: 'aviso' }),
          c.nota || '',
          [c.proxima_accion, c.proxima_fecha && fechaCorta(c.proxima_fecha)].filter(Boolean).join(' · '),
        ]),
      })}
      <p class="menor">${NO_CONFIRMA}</p>`,
  });
  return pagina({
    titulo: r.nombre,
    subtitulo: 'Ronda cerrada de la barrida.',
    ruta: '/barrida',
    usuario,
    csrf,
    avisos,
    contenido,
    acciones: ui.enlace('/barrida', 'Volver a la barrida', { clase: 'boton boton--secundario' }),
  });
}
