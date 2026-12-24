import { html, parrafos } from '../html.js';
import * as ui from '../ui.js';
import { pagina } from '../layout.js';
import { fechaCorta, fechaHoraCorta, ahoraLocal } from '../../lib/fechas.js';
import { tarjetaOfrecidas } from './ligas.js';

function camposDeAgenda({ datos, reunion = {} }) {
  const personas = datos.usuariosActivos.filter((u) => u.rol !== 'Consulta');
  const [fecha, hora] = [(reunion.inicio || '').slice(0, 10), (reunion.inicio || '').slice(11, 16) || '18:00'];
  return html`
    ${ui.fechaElegible({ nombre: 'fecha', etiqueta: 'Fecha', valor: fecha, anios: datos.aniosAgenda, obligatorio: true })}
    ${ui.hora({ nombre: 'hora', etiqueta: 'Hora de inicio', valor: hora, obligatorio: true, ayuda: 'De 08 a 22.' })}
    ${ui.seleccion({
      nombre: 'modalidad',
      etiqueta: 'Dónde',
      valor: reunion.modalidad || 'En la liga',
      opciones: ui.OPCIONES_MODALIDAD,
      ayuda: 'El fin se calcula solo: 45 minutos en la liga, 3 horas si vamos al club.',
    })}
    ${ui.campo({ nombre: 'lugar', etiqueta: 'Dirección del club', valor: reunion.lugar, ayuda: 'Solo si la reunión es en el club.' })}
    ${ui.seleccion({
      nombre: 'director1_id',
      etiqueta: 'Quién la tiene',
      valor: reunion.director1_id,
      opciones: ui.opcionesUsuarios(personas, { incluirVacio: false }),
      vacioTexto: 'Elegí una persona',
      obligatorio: true,
    })}
    ${ui.seleccion({
      nombre: 'director2_id',
      etiqueta: 'Acompaña (opcional)',
      valor: reunion.director2_id,
      opciones: ui.opcionesUsuarios(personas),
    })}
    ${ui.seleccion({
      nombre: 'acta_responsable_id',
      etiqueta: 'Quién toma nota',
      valor: reunion.acta_responsable_id,
      opciones: ui.opcionesUsuarios(personas, { incluirVacio: false }),
      vacioTexto: 'Elegí una persona',
      obligatorio: true,
    })}`;
}

export function nueva({ usuario, csrf, avisos, datos }) {
  return pagina({
    titulo: 'Reunión de BAFI',
    subtitulo: 'Los clubes son los mismos de Futsala.',
    ruta: '/agenda',
    usuario,
    csrf,
    avisos,
    acciones: ui.enlace('/agenda?liga=bafi', 'Volver a la agenda', { clase: 'boton boton--texto' }),
    contenido: ui.tarjeta({
      titulo: 'Agendar',
      subtitulo: 'Queda programada al guardarla.',
      cuerpo: ui.formulario({
        accion: '/bafi/reuniones',
        csrf,
        clase: 'formulario--filas',
        cuerpo: html`
          ${ui.seleccion({
            nombre: 'club_id',
            etiqueta: 'Club',
            valor: datos.clubId,
            opciones: datos.clubes.map((c) => ({ valor: c.id, texto: c.nombre })),
            vacioTexto: 'Elegí el club',
            obligatorio: true,
            ayuda: datos.esDireccion
              ? html`¿No está? ${ui.enlace('/clubes#nuevo', 'Crear el club')}`
              : 'Si no está en la lista, lo crea Dirección.',
          })}
          ${camposDeAgenda({ datos })}
          ${ui.campo({ nombre: 'nota', etiqueta: 'Observaciones (opcional)' })}
          <div style="align-self:end">${ui.boton('Agendar')}</div>`,
      }),
    }),
  });
}

export function reunion({ usuario, csrf, avisos, datos }) {
  const { reunion: r, puedeEscribir } = datos;
  const abierta = puedeEscribir && r.estado !== 'Cancelada';
  const base = `/bafi/reuniones/${r.id}`;
  return pagina({
    titulo: `Reunión de BAFI del ${fechaCorta(r.inicio)}`,
    subtitulo: r.club_nombre,
    ruta: '/agenda',
    usuario,
    csrf,
    avisos,
    acciones: ui.enlace('/agenda?liga=bafi', 'Volver a la agenda', { clase: 'boton boton--texto' }),
    contenido: html`
      ${ui.tarjeta({
        titulo: 'Reunión',
        tono: r.modalidad === 'En el club' ? 'visita' : 'acento',
        subtitulo: ui.enlace(`/clubes/${r.club_id}`, r.club_nombre),
        acciones: ui.estado(r.estado),
        cuerpo: html`
          ${ui.listaDatos(html`
            ${ui.dato('Inicio', ui.fechaHora(r.inicio))}
            ${ui.dato('Fin', ui.fechaHora(r.fin))}
            ${ui.dato('Dónde', html`${ui.etiquetaModalidad(r.modalidad)}${r.lugar ? html` ${r.lugar}` : ''}`)}
            ${ui.dato('La tiene', `${r.director1_nombre}${r.director2_nombre ? ` y ${r.director2_nombre}` : ''}`)}
            ${ui.dato('Toma nota', r.acta_responsable_nombre)}
          `)}
          ${r.estado === 'Cancelada' ? ui.aviso(r.motivo_cancelacion, { tono: 'alerta', titulo: 'Reunión cancelada' }) : ''}
          ${r.estado === 'Programada' && r.fin < ahoraLocal()
            ? ui.aviso('Ya pasó y sigue como programada. Completá el acta y marcala como realizada, o cancelala con el motivo.', {
                tono: 'aviso',
                titulo: 'Falta decir si se hizo',
              })
            : ''}
          ${datos.superposiciones.length > 0
            ? ui.aviso('', {
                tono: 'aviso',
                titulo: 'Aviso de superposición de agenda (no bloquea)',
                lista: datos.superposiciones.map(
                  (o) => `${o.agenda === 'bafi' ? 'BAFI' : 'Futsala'}, ${o.club_nombre}: ${fechaHoraCorta(o.inicio)} a ${fechaHoraCorta(o.fin)}`,
                ),
              })
            : ''}
          ${abierta && r.estado === 'Programada'
            ? html`<div class="separador"></div>
                <div class="acciones-fila">
                  ${ui.enlace('#acta', 'Completar el acta', { clase: 'boton boton--chico' })}
                  ${ui.detalleAbrible({
                    titulo: 'Cancelar la reunión',
                    cuerpo: ui.formulario({
                      accion: `${base}/cancelar`,
                      csrf,
                      version: r.version,
                      confirmar: 'La reunión cancelada se conserva como registro. ¿Confirmás?',
                      cuerpo: html`
                        ${ui.area({ nombre: 'motivo', etiqueta: 'Motivo de la cancelación', obligatorio: true, filas: 2 })}
                        ${ui.boton('Cancelar reunión', { clase: 'boton boton--peligro boton--chico' })}`,
                    }),
                  })}
                </div>`
            : ''}`,
      })}

      ${ui.tarjeta({
        titulo: 'Acta',
        id: 'acta',
        subtitulo: 'Se puede corregir siempre: el historial guarda quién la cambió y qué decía antes.',
        cuerpo: abierta
          ? ui.formulario({
              accion: `${base}/acta`,
              csrf,
              version: r.version,
              cuerpo: html`
                ${ui.area({ nombre: 'delegados_presentes', etiqueta: 'Quiénes participaron', valor: r.delegados_presentes, filas: 2 })}
                ${ui.area({
                  nombre: 'acta',
                  etiqueta: 'Qué se habló',
                  valor: r.acta,
                  filas: 6,
                  placeholder: 'Temas, acuerdos y lo que respondió el club.',
                })}
                ${ui.area({ nombre: 'proximo_paso', etiqueta: 'Próximo paso', valor: r.proximo_paso, filas: 2 })}
                ${ui.campo({ nombre: 'fecha_recontacto', etiqueta: 'Cuándo volvemos a hablar', tipo: 'date', valor: r.fecha_recontacto })}
                ${ui.area({ nombre: 'nota', etiqueta: 'Observaciones', valor: r.nota, filas: 2 })}
                <div class="acciones-fila">
                  ${ui.boton('Guardar acta')}
                  ${r.estado === 'Programada'
                    ? ui.boton('Guardar y marcar como realizada', { clase: 'boton boton--secundario', nombre: 'luego', valor: 'realizada' })
                    : ''}
                </div>`,
            })
          : ui.listaDatos(html`
              ${ui.dato('Participantes', parrafos(r.delegados_presentes))}
              ${ui.dato('Qué se habló', parrafos(r.acta))}
              ${ui.dato('Próximo paso', parrafos(r.proximo_paso))}
              ${ui.dato('Cuándo volvemos a hablar', ui.fecha(r.fecha_recontacto))}
              ${ui.dato('Observaciones', parrafos(r.nota))}
            `),
      })}

      ${tarjetaOfrecidas({ csrf, accion: `${base}/ligas`, ofrecidas: datos.ofrecidas, puedeEscribir: abierta })}

      ${abierta
        ? ui.detalleAbrible({
            titulo: 'Cambiar fecha, lugar o personas',
            cuerpo: ui.formulario({
              accion: `${base}/agenda`,
              csrf,
              version: r.version,
              clase: 'formulario--filas',
              cuerpo: html`${camposDeAgenda({ datos, reunion: r })}
                <div style="align-self:end">${ui.boton('Guardar agenda', { clase: 'boton boton--chico' })}</div>`,
            }),
          })
        : ''}`,
  });
}

/** En la ficha del club, al lado de las reuniones de Futsala. */
export function tarjetaReuniones({ club, reuniones, puedeEscribir }) {
  return ui.tarjeta({
    titulo: 'Reuniones de BAFI',
    id: 'reuniones-bafi',
    acciones: puedeEscribir
      ? ui.enlace(`/bafi/reuniones/nueva?club=${club.id}`, 'Agendar en BAFI', { clase: 'boton boton--secundario boton--chico' })
      : null,
    cuerpo:
      reuniones.length === 0
        ? ui.vacio('Todavía no hay reuniones de BAFI con este club.')
        : html`<ul class="lista-limpia">
            ${reuniones.map(
              (m) => html`<li class="item ${m.estado === 'Cancelada' ? 'item--cancelada' : ''}">
                <div class="fila-entre">
                  <span class="item__titulo">${ui.enlace(`/bafi/reuniones/${m.id}`, fechaHoraCorta(m.inicio))}</span>
                  ${ui.estado(m.estado)}
                </div>
                <span class="item__meta">${ui.etiquetaModalidad(m.modalidad)} ${m.director1_nombre} · nota: ${m.acta_responsable_nombre}</span>
                ${m.acta ? html`<span class="item__meta texto-largo">${m.acta}</span>` : ''}
              </li>`,
            )}
          </ul>`,
  });
}
