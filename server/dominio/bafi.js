// Agenda de BAFI: sus reuniones, con los mismos clubes y usuarios que Futsala.
//
// Los dos equipos trabajan juntos todos los días, así que no hay permisos por liga: cada uno
// hace en BAFI lo que su rol le permite en Futsala, y el historial guarda quién cambió qué,
// con el valor anterior y el nuevo. El acta no pasa por revisión.
import { uno, todos, ejecutar, enTransaccion } from '../db.js';
import { nuevoId, exigirEscritura } from '../auth.js';
import { ahora, ahoraLocal } from '../lib/fechas.js';
import { ErrorNegocio, ErrorNoEncontrado } from '../lib/errores.js';
import * as v from '../lib/validar.js';
import * as clubes from './clubes.js';
import { leerAgenda, exigirContactoPermitido } from './reuniones.js';
import { registrar, actualizar } from './registro.js';

const ETIQUETAS = {
  inicio: 'Inicio',
  fin: 'Fin',
  lugar: 'Lugar',
  modalidad: 'Dónde',
  director1_id: 'Quién la tiene',
  director2_id: 'Quién acompaña',
  acta_responsable_id: 'Quién toma nota',
  nota: 'Observaciones',
  delegados_presentes: 'Participantes',
  acta: 'Acta',
  proximo_paso: 'Próximo paso',
  fecha_recontacto: 'Cuándo volvemos a hablar',
};

const SELECCION = `
  SELECT m.*, c.nombre AS club_nombre, d1.nombre AS director1_nombre, d2.nombre AS director2_nombre,
         ar.nombre AS acta_responsable_nombre
  FROM reunion_bafi m
  JOIN club c ON c.id = m.club_id
  JOIN usuario d1 ON d1.id = m.director1_id
  LEFT JOIN usuario d2 ON d2.id = m.director2_id
  JOIN usuario ar ON ar.id = m.acta_responsable_id`;

export function conContexto(id) {
  return uno(`${SELECCION} WHERE m.id = ?`, id);
}

function exigir(id) {
  const reunion = uno('SELECT * FROM reunion_bafi WHERE id = ?', id);
  if (!reunion) throw new ErrorNoEncontrado('Esa reunión de BAFI no existe.');
  return reunion;
}

export function porClub(clubId) {
  return todos(`${SELECCION} WHERE m.club_id = ? ORDER BY m.inicio DESC`, clubId);
}

/** Los mismos filtros que la agenda de Futsala. Sin acta: ya pasaron y siguen programadas. */
export function agenda({
  desde = null,
  hasta = null,
  estado = '',
  persona = '',
  clubId = '',
  modalidad = '',
  pendientesDeActa = false,
} = {}) {
  const condiciones = [];
  const valores = [];
  const filtrar = (condicion, ...parametros) => {
    condiciones.push(condicion);
    valores.push(...parametros);
  };
  if (desde) filtrar('m.inicio >= ?', desde);
  if (hasta) filtrar('m.inicio <= ?', `${hasta}T23:59`);
  if (estado) filtrar('m.estado = ?', estado);
  if (persona) filtrar('(m.director1_id = ? OR m.director2_id = ? OR m.acta_responsable_id = ?)', persona, persona, persona);
  if (clubId) filtrar('m.club_id = ?', clubId);
  if (modalidad) filtrar('m.modalidad = ?', modalidad);
  if (pendientesDeActa) filtrar(`m.estado = 'Programada' AND m.fin < ?`, ahoraLocal());
  return todos(
    `${SELECCION} ${condiciones.length > 0 ? `WHERE ${condiciones.join(' AND ')}` : ''} ORDER BY m.inicio`,
    ...valores,
  );
}

export function clubesConReuniones() {
  return todos(
    'SELECT DISTINCT c.id, c.nombre FROM reunion_bafi m JOIN club c ON c.id = m.club_id ORDER BY c.nombre',
  );
}

function leer(datos) {
  // En BAFI también puede tener la reunión un ayudante.
  const campos = leerAgenda(datos, { rolesDeQuienLaTiene: ['Direccion', 'Ayudante'] });
  const faltan = [];
  if (!campos.inicio) faltan.push('la fecha y la hora');
  if (!campos.director1_id) faltan.push('quién tiene la reunión');
  if (!campos.acta_responsable_id) faltan.push('quién toma nota');
  if (faltan.length > 0) throw new ErrorNegocio(`Para agendar faltan: ${faltan.join(', ')}.`);
  return campos;
}

export function crear(actor, datos) {
  exigirEscritura(actor, 'agendar reuniones');
  const elegido = v.texto(datos.club_id);
  if (!elegido) throw new ErrorNegocio('Elegí el club.', { campo: 'club_id' });
  const club = clubes.exigir(elegido);
  exigirContactoPermitido(actor, club.id);
  const campos = { ...leer(datos), nota: v.texto(datos.nota) };

  return enTransaccion(() => {
    const id = nuevoId();
    const columnas = Object.keys(campos);
    ejecutar(
      `INSERT INTO reunion_bafi (id, club_id, creado_en, creado_por_id, ${columnas.join(', ')})
       VALUES (?, ?, ?, ?, ${columnas.map(() => '?').join(', ')})`,
      id,
      club.id,
      ahora(),
      actor.id,
      ...columnas.map((c) => campos[c]),
    );
    registrar({
      actor,
      tipo: 'bafi.creada',
      entidad: 'reunion_bafi',
      entidadId: id,
      estadoPosterior: 'Programada',
      datosPosteriores: campos,
    });
    return exigir(id);
  });
}

/** Guarda los campos y deja en el historial solo los que cambiaron, con su valor anterior. */
function guardar(actor, reunion, campos, datos, { tipo, motivo = null }) {
  const cambiados = Object.keys(campos).filter((c) => campos[c] !== reunion[c]);
  if (cambiados.length === 0) return reunion;
  const recorte = (fila) => Object.fromEntries(cambiados.filter((c) => c !== 'estado').map((c) => [c, fila[c]]));
  return enTransaccion(() => {
    const guardada = actualizar({
      tabla: 'reunion_bafi',
      id: reunion.id,
      campos,
      version: datos.version ?? null,
      etiquetas: ETIQUETAS,
      volverA: `/bafi/reuniones/${reunion.id}`,
    });
    const cambioEstado = guardada.estado !== reunion.estado;
    registrar({
      actor,
      tipo,
      entidad: 'reunion_bafi',
      entidadId: reunion.id,
      motivo,
      estadoAnterior: cambioEstado ? reunion.estado : null,
      estadoPosterior: cambioEstado ? guardada.estado : null,
      datosAnteriores: recorte(reunion),
      datosPosteriores: recorte(guardada),
    });
    return guardada;
  });
}

function exigirEditable(actor, reunionId, accion) {
  exigirEscritura(actor, accion);
  const reunion = exigir(reunionId);
  exigirContactoPermitido(actor, reunion.club_id);
  if (reunion.estado === 'Cancelada') {
    throw new ErrorNegocio('La reunión está cancelada. Se conserva como registro; agendá una nueva.');
  }
  return reunion;
}

export function editarAgenda(actor, reunionId, datos) {
  const reunion = exigirEditable(actor, reunionId, 'cambiar la agenda de una reunión');
  return guardar(actor, reunion, leer(datos), datos, { tipo: 'bafi.agenda' });
}

export function guardarActa(actor, reunionId, datos) {
  const reunion = exigirEditable(actor, reunionId, 'escribir el acta');
  const campos = {
    delegados_presentes: v.texto(datos.delegados_presentes),
    acta: v.texto(datos.acta),
    proximo_paso: v.texto(datos.proximo_paso),
    fecha_recontacto: v.fecha(datos.fecha_recontacto, 'La fecha para volver a hablar'),
    nota: v.texto(datos.nota),
  };
  if (campos.fecha_recontacto && campos.fecha_recontacto < reunion.inicio.slice(0, 10)) {
    throw new ErrorNegocio('La fecha para volver a hablar no puede ser anterior a la reunión.', {
      campo: 'fecha_recontacto',
    });
  }
  if (reunion.estado === 'Realizada') exigirContenido(campos);
  return guardar(actor, reunion, campos, datos, { tipo: 'bafi.acta' });
}

function exigirContenido(campos) {
  const faltan = [];
  if (!campos.delegados_presentes) faltan.push('quiénes participaron');
  if (!campos.acta) faltan.push('el acta');
  if (faltan.length > 0) {
    throw new ErrorNegocio(`Una reunión realizada necesita: ${faltan.join(' y ')}.`, {
      ayuda: 'Se completa en "Acta", en la misma pantalla.',
    });
  }
}

export function marcarRealizada(actor, reunionId, datos = {}) {
  const reunion = exigirEditable(actor, reunionId, 'marcar una reunión como realizada');
  if (reunion.estado !== 'Programada') throw new ErrorNegocio('La reunión ya está marcada como realizada.');
  exigirContenido(reunion);
  return guardar(actor, reunion, { estado: 'Realizada' }, datos, { tipo: 'bafi.realizada' });
}

export function cancelar(actor, reunionId, datos) {
  const reunion = exigirEditable(actor, reunionId, 'cancelar reuniones');
  if (reunion.estado === 'Realizada') throw new ErrorNegocio('La reunión ya se hizo: no se cancela.');
  const motivo = v.motivo(datos.motivo, 'El motivo de cancelación');
  return guardar(actor, reunion, { estado: 'Cancelada', motivo_cancelacion: motivo }, datos, {
    tipo: 'bafi.cancelada',
    motivo,
  });
}
