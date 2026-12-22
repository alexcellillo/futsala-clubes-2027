// Calendario anual común a las unidades de negocio.
//
// Lo ve todo el equipo. Dirección carga y edita cualquier unidad; el resto, solo aquellas
// de las que es responsable, sea cual sea su rol. Nada se borra: se cancela con motivo.
import { uno, todos, ejecutar, enTransaccion } from '../db.js';
import { nuevoId, exigirActivo, exigirDireccion, esDireccion } from '../auth.js';
import { ahora, sumarDias, diasEntre, mesDe } from '../lib/fechas.js';
import { ErrorNegocio, ErrorNoEncontrado, ErrorPermiso } from '../lib/errores.js';
import { IDS_UNIDADES, nombreUnidad } from '../lib/unidades.js';
import * as v from '../lib/validar.js';
import { registrar, actualizar } from './registro.js';
import { REVISTA_2027 } from './revista-2027.js';
import * as competencias from './competencias.js';

export const TIPOS = ['Competencia', 'Evento', 'Viaje', 'Cursada', 'Vencimiento', 'Receso', 'Otro'];

const ETIQUETAS = {
  temporada: 'Temporada',
  unidad: 'Unidad',
  titulo: 'Nombre',
  competencia_id: 'Competencia',
  tipo: 'Tipo',
  desde: 'Desde',
  hasta: 'Hasta',
  precision: 'Precisión',
  hora: 'Hora',
  estado: 'Estado',
  sede: 'Sede',
  responsable: 'Responsable',
  notas: 'Notas',
};

// --- Permisos ----------------------------------------------------------------

/** Unidades que esta persona puede cargar y editar. */
export function unidadesEditables(usuario) {
  if (!usuario || usuario.activo !== 1) return [];
  if (esDireccion(usuario)) return [...IDS_UNIDADES];
  const propias = todos('SELECT unidad FROM unidad_responsable WHERE usuario_id = ?', usuario.id).map((f) => f.unidad);
  return IDS_UNIDADES.filter((id) => propias.includes(id));
}

function exigirUnidad(actor, unidad) {
  exigirActivo(actor);
  if (!unidadesEditables(actor).includes(unidad)) {
    throw new ErrorPermiso(`No podés cambiar las fechas de ${nombreUnidad(unidad)}.`, {
      ayuda: 'Las cargan la coordinación general y quien está a cargo de esa unidad.',
    });
  }
}

export function responsables() {
  return todos(
    `SELECT r.unidad, u.id, u.nombre, u.activo FROM unidad_responsable r
     JOIN usuario u ON u.id = r.usuario_id ORDER BY u.nombre`,
  );
}

export function agregarResponsable(actor, unidad, usuarioId) {
  exigirDireccion(actor, 'elegir responsables de unidad');
  v.opcion(unidad, IDS_UNIDADES, 'La unidad');
  const persona = uno('SELECT * FROM usuario WHERE id = ? AND activo = 1', v.texto(usuarioId));
  if (!persona) throw new ErrorNegocio('Elegí una persona activa.');
  if (uno('SELECT 1 AS x FROM unidad_responsable WHERE unidad = ? AND usuario_id = ?', unidad, persona.id)) return persona;
  return enTransaccion(() => {
    ejecutar('INSERT INTO unidad_responsable (unidad, usuario_id, creado_en) VALUES (?, ?, ?)', unidad, persona.id, ahora());
    registrar({
      actor,
      tipo: 'unidad.responsable_agregado',
      entidad: 'usuario',
      entidadId: persona.id,
      estadoPosterior: `Responsable de ${nombreUnidad(unidad)}`,
    });
    return persona;
  });
}

export function quitarResponsable(actor, unidad, usuarioId) {
  exigirDireccion(actor, 'elegir responsables de unidad');
  const persona = uno(
    `SELECT u.* FROM unidad_responsable r JOIN usuario u ON u.id = r.usuario_id WHERE r.unidad = ? AND r.usuario_id = ?`,
    unidad,
    usuarioId,
  );
  if (!persona) throw new ErrorNoEncontrado('Esa persona no es responsable de la unidad.');
  return enTransaccion(() => {
    ejecutar('DELETE FROM unidad_responsable WHERE unidad = ? AND usuario_id = ?', unidad, usuarioId);
    registrar({
      actor,
      tipo: 'unidad.responsable_quitado',
      entidad: 'usuario',
      entidadId: usuarioId,
      estadoAnterior: `Responsable de ${nombreUnidad(unidad)}`,
    });
    return persona;
  });
}

// --- Lectura -----------------------------------------------------------------

/** Suma a cada fecha su competencia, las otras unidades involucradas y las personas a cargo. */
function completar(eventos) {
  if (eventos.length === 0) return eventos;
  const involucradas = new Map();
  for (const fila of todos('SELECT evento_id, unidad FROM evento_unidad')) {
    if (!involucradas.has(fila.evento_id)) involucradas.set(fila.evento_id, []);
    involucradas.get(fila.evento_id).push(fila.unidad);
  }
  const aCargo = new Map();
  for (const { evento_id: eventoId, ...persona } of todos(
    `SELECT r.evento_id, u.id, u.nombre, u.activo FROM evento_responsable r
     JOIN usuario u ON u.id = r.usuario_id ORDER BY u.nombre`,
  )) {
    if (!aCargo.has(eventoId)) aCargo.set(eventoId, []);
    aCargo.get(eventoId).push(persona);
  }
  const deCompetencia = new Map(competencias.todas().map((c) => [c.id, c]));
  return eventos.map((e) => ({
    ...e,
    competencia: deCompetencia.get(e.competencia_id) || null,
    involucradas: involucradas.get(e.id) || [],
    responsables: aCargo.get(e.id) || [],
  }));
}

export function obtener(id) {
  const evento = uno('SELECT * FROM evento_calendario WHERE id = ?', id);
  return evento ? completar([evento])[0] : null;
}

/** Todo lo que toca el período, sin filtrar por unidad: los contadores necesitan el total. */
export function entre(desde, hasta) {
  return completar(
    todos(
      `SELECT * FROM evento_calendario WHERE desde <= ? AND hasta >= ?
       ORDER BY desde, julianday(hasta) - julianday(desde) DESC, hora, titulo`,
      hasta,
      desde,
    ),
  );
}

/**
 * A quién se puede poner a cargo de una fecha: cualquier persona activa, también quien solo
 * ve el calendario. Quien ya estaba y quedó inactivo sigue en la lista para no perderlo.
 */
export function asignables(evento = null) {
  const activas = todos('SELECT id, nombre, activo FROM usuario WHERE activo = 1 ORDER BY nombre');
  const inactivas = (evento?.responsables || []).filter((p) => p.activo !== 1);
  return [...activas, ...inactivas];
}

/** Una fecha es de su unidad dueña y también de las involucradas. */
export function esDe(evento, unidad) {
  return evento.unidad === unidad || evento.involucradas.includes(unidad);
}

/** El primer mes con algo cargado de acá en adelante, para no abrir en una hoja vacía. */
export function mesParaAbrir(fechaHoy) {
  const proximo = uno(
    `SELECT desde FROM evento_calendario WHERE hasta >= ? AND estado <> 'Cancelada' ORDER BY desde LIMIT 1`,
    mesDe(fechaHoy).desde,
  );
  const fecha = proximo && proximo.desde > fechaHoy ? proximo.desde : fechaHoy;
  return fecha.slice(0, 7);
}

export function hayFechas() {
  return uno('SELECT count(*) AS n FROM evento_calendario').n > 0;
}

export function historialDe(id) {
  return todos(
    `SELECT h.*, u.nombre AS actor_nombre FROM historial h LEFT JOIN usuario u ON u.id = h.actor_id
     WHERE h.entidad = 'evento_calendario' AND h.entidad_id = ? ORDER BY h.ocurrido_en DESC, h.rowid DESC`,
    id,
  );
}

// --- Escritura ---------------------------------------------------------------

/** Deja los datos del formulario listos para guardar. Con precisión de mes, toma meses enteros. */
function leer(datos, evento = null) {
  const precision = v.opcion(datos.precision, ['dia', 'mes'], 'La precisión');
  let desde;
  let hasta;
  if (precision === 'mes') {
    desde = mesDe(mesElegido(datos.mes_desde, 'El mes de inicio')).desde;
    hasta = mesDe(v.texto(datos.mes_hasta) ? mesElegido(datos.mes_hasta, 'El mes de fin') : desde).hasta;
  } else {
    desde = fechaReal(datos.desde, 'La fecha de inicio');
    hasta = v.texto(datos.hasta) ? fechaReal(datos.hasta, 'La fecha de fin') : desde;
  }
  if (hasta < desde) throw new ErrorNegocio('El fin no puede ser anterior al inicio.');

  const estado = v.opcion(datos.estado, ['Estimativa', 'Confirmada'], 'El estado');
  if (estado === 'Confirmada' && precision === 'mes') {
    throw new ErrorNegocio('Para confirmar una fecha hace falta el día exacto.');
  }
  const hora = precision === 'dia' ? v.texto(datos.hora) : null;
  if (hora && !/^([01][0-9]|2[0-3]):[0-5][0-9]$/.test(hora)) throw new ErrorNegocio('La hora no es válida.');

  const unidad = v.opcion(datos.unidad, IDS_UNIDADES, 'La unidad');
  const temporada = v.entero(datos.temporada, 'La temporada') ?? Number(desde.slice(0, 4));
  if (temporada < 2020 || temporada > 2100) throw new ErrorNegocio('La temporada no es válida.');

  return {
    campos: {
      temporada,
      unidad,
      titulo: v.textoObligatorio(datos.titulo, 'El nombre', { minimo: 2 }),
      competencia_id: competenciaElegida(datos.competencia_id, unidad, evento),
      tipo: v.opcion(datos.tipo, TIPOS, 'El tipo'),
      desde,
      hasta,
      precision,
      hora,
      estado,
      sede: v.texto(datos.sede),
      responsable: v.texto(datos.responsable),
      notas: v.texto(datos.notas),
    },
    involucradas: IDS_UNIDADES.filter((id) => id !== unidad && v.booleano(datos[`con_${id}`])),
    responsables: personasElegidas(datos, evento),
  };
}

/** Tiene que ser de la misma unidad. La que se dejó de usar solo vale para quien ya la tenía. */
function competenciaElegida(valor, unidad, evento) {
  const id = v.texto(valor);
  if (!id) return null;
  const competencia = competencias.obtener(id);
  if (!competencia || (competencia.activa !== 1 && evento?.competencia_id !== id)) {
    throw new ErrorNegocio('Esa competencia no existe o ya no se usa.');
  }
  if (competencia.unidad !== unidad) {
    throw new ErrorNegocio(`${competencia.nombre} es de ${nombreUnidad(competencia.unidad)}, no de ${nombreUnidad(unidad)}.`);
  }
  return id;
}

/** Cada persona llega en su propio campo, `resp_<id>`, igual que las unidades. */
function personasElegidas(datos, evento) {
  const pedidas = Object.keys(datos)
    .filter((clave) => clave.startsWith('resp_') && v.booleano(datos[clave]))
    .map((clave) => clave.slice('resp_'.length));
  const posibles = asignables(evento);
  return pedidas.map((id) => {
    const persona = posibles.find((p) => p.id === id);
    if (!persona) throw new ErrorNegocio('Una de las personas elegidas no existe o está inactiva.');
    return persona;
  });
}

/** `Date.parse` acepta el 31 de febrero y lo corre a marzo: acá se rechaza. */
function fechaReal(valor, etiqueta) {
  const fecha = v.fecha(valor, etiqueta, { obligatorio: true });
  if (sumarDias(fecha, 0) !== fecha) throw new ErrorNegocio(`${etiqueta} no existe en el calendario.`);
  return fecha;
}

function mesElegido(valor, etiqueta) {
  const mes = v.texto(valor);
  if (!mes || !/^\d{4}-(0[1-9]|1[0-2])$/.test(mes)) throw new ErrorNegocio(`${etiqueta} no es válido.`);
  return `${mes}-01`;
}

function guardarResponsables(id, personas) {
  ejecutar('DELETE FROM evento_responsable WHERE evento_id = ?', id);
  for (const p of personas) ejecutar('INSERT INTO evento_responsable (evento_id, usuario_id) VALUES (?, ?)', id, p.id);
}

function guardarInvolucradas(id, unidades) {
  ejecutar('DELETE FROM evento_unidad WHERE evento_id = ?', id);
  for (const unidad of unidades) ejecutar('INSERT INTO evento_unidad (evento_id, unidad) VALUES (?, ?)', id, unidad);
}

function insertar(actor, { campos, involucradas, responsables }, motivo = null) {
  const id = nuevoId();
  const columnas = Object.keys(campos);
  ejecutar(
    `INSERT INTO evento_calendario (id, ${columnas.join(', ')}, creado_por_id, creado_en)
     VALUES (?, ${columnas.map(() => '?').join(', ')}, ?, ?)`,
    id,
    ...columnas.map((c) => campos[c]),
    actor.id,
    ahora(),
  );
  guardarInvolucradas(id, involucradas);
  guardarResponsables(id, responsables);
  registrar({
    actor,
    tipo: 'calendario.creado',
    entidad: 'evento_calendario',
    entidadId: id,
    motivo,
    estadoPosterior: campos.estado,
    datosPosteriores: { ...campos, involucradas, responsables },
  });
  return id;
}

export function crear(actor, datos) {
  exigirActivo(actor);
  const leido = leer(datos);
  exigirUnidad(actor, leido.campos.unidad);
  return enTransaccion(() => obtener(insertar(actor, leido)));
}

function exigirEditable(actor, id) {
  const evento = obtener(id);
  if (!evento) throw new ErrorNoEncontrado('Esa fecha no existe.');
  exigirUnidad(actor, evento.unidad);
  return evento;
}

function guardar(
  actor,
  evento,
  campos,
  { tipo, version = null, involucradas = evento.involucradas, responsables = evento.responsables, motivo = null },
) {
  return enTransaccion(() => {
    actualizar({
      tabla: 'evento_calendario',
      id: evento.id,
      campos,
      version,
      etiquetas: ETIQUETAS,
      volverA: `/calendario/eventos/${evento.id}`,
    });
    guardarInvolucradas(evento.id, involucradas);
    guardarResponsables(evento.id, responsables);
    registrar({
      actor,
      tipo,
      entidad: 'evento_calendario',
      entidadId: evento.id,
      motivo,
      estadoAnterior: evento.estado,
      estadoPosterior: campos.estado ?? evento.estado,
      datosAnteriores: evento,
      datosPosteriores: { ...campos, involucradas, responsables },
    });
    return obtener(evento.id);
  });
}

export function editar(actor, id, datos) {
  const evento = exigirEditable(actor, id);
  if (evento.estado === 'Cancelada') throw new ErrorNegocio('Está cancelada. Reactivala antes de editarla.');
  const { campos, involucradas, responsables } = leer(datos, evento);
  // Pasarla a otra unidad exige poder editar las dos: si no, sería sacársela de encima.
  exigirUnidad(actor, campos.unidad);
  return guardar(actor, evento, campos, { tipo: 'calendario.editado', version: datos.version ?? null, involucradas, responsables });
}

/** Arrastrar en la grilla: cambia el inicio y conserva la duración. */
export function mover(actor, id, datos) {
  const evento = exigirEditable(actor, id);
  if (evento.estado === 'Cancelada') throw new ErrorNegocio('Está cancelada. Reactivala antes de moverla.');
  if (evento.precision !== 'dia') throw new ErrorNegocio('Todavía no tiene día. Abrila y elegí la fecha exacta.');
  const desde = fechaReal(datos.desde, 'La fecha');
  if (desde === evento.desde) return evento;
  const hasta = sumarDias(desde, diasEntre(evento.desde, evento.hasta));
  return guardar(actor, evento, { desde, hasta }, { tipo: 'calendario.movido', version: datos.version ?? null });
}

export function cancelar(actor, id, datos) {
  const evento = exigirEditable(actor, id);
  if (evento.estado === 'Cancelada') return evento;
  const motivo = v.textoObligatorio(datos.motivo, 'El motivo', { minimo: 5 });
  return guardar(
    actor,
    evento,
    { estado: 'Cancelada', motivo_cancelacion: motivo },
    { tipo: 'calendario.cancelado', version: datos.version ?? null, motivo },
  );
}

/** Vuelve como estimativa: que se haya cancelado obliga a confirmarla de nuevo. */
export function reactivar(actor, id, datos) {
  const evento = exigirEditable(actor, id);
  if (evento.estado !== 'Cancelada') return evento;
  return guardar(
    actor,
    evento,
    { estado: 'Estimativa', motivo_cancelacion: null },
    { tipo: 'calendario.reactivado', version: datos.version ?? null },
  );
}

/** Punto de partida: las fechas de la revista 2027, todas estimativas. Solo con el calendario vacío. */
export function cargarRevista(actor) {
  exigirDireccion(actor, 'cargar las fechas de la revista');
  return enTransaccion(() => {
    if (hayFechas()) throw new ErrorNegocio('El calendario ya tiene fechas cargadas. No se agregó nada.');
    competencias.cargarDeLaRevista(actor);
    for (const datos of REVISTA_2027) {
      const competencia_id = competencias.porTitulo(datos.titulo, datos.unidad)?.id;
      insertar(actor, leer({ ...datos, competencia_id, temporada: '2027', estado: 'Estimativa' }), 'Revista FUTSALA Temporada 2027');
    }
    return REVISTA_2027.length;
  });
}

/**
 * Trae el calendario de otra instalación (de ensayo a producción): competencias, fechas y
 * unidades involucradas. Solo con el calendario vacío, así no pisa nada. Las personas a
 * cargo no se traen, porque en ensayo son ficticias. Todo queda a nombre de `actor`.
 */
export function trasladar(actor, tablas) {
  exigirDireccion(actor, 'trasladar el calendario');
  const { competencia = [], evento_calendario: eventos = [], evento_unidad: involucradas = [] } = tablas || {};
  if (eventos.length === 0) throw new ErrorNegocio('No hay fechas para trasladar.');
  return enTransaccion(() => {
    if (hayFechas() || competencias.todas().length > 0) {
      throw new ErrorNegocio('El calendario ya tiene fechas o competencias. No se trasladó nada.');
    }
    competencias.trasladar(actor, competencia);
    for (const e of eventos) {
      const datos = {
        ...e,
        // Una cancelada se lee como estimativa y abajo recupera su estado y su motivo.
        estado: e.estado === 'Cancelada' ? 'Estimativa' : e.estado,
        competencia_id: null,
        mes_desde: e.desde.slice(0, 7),
        mes_hasta: e.hasta.slice(0, 7),
      };
      for (const { evento_id: id, unidad } of involucradas) if (id === e.id) datos[`con_${unidad}`] = '1';
      const leido = leer(datos);
      // Va directo: la competencia puede estar en desuso y la fecha igual la conserva.
      leido.campos.competencia_id = e.competencia_id;
      if (e.estado === 'Cancelada') Object.assign(leido.campos, { estado: 'Cancelada', motivo_cancelacion: e.motivo_cancelacion });
      insertar(actor, leido, 'Trasladada desde ensayo');
    }
    return { competencias: competencia.length, fechas: eventos.length };
  });
}

/**
 * Crea las competencias de la revista y le pone la suya a cada fecha ya cargada que no
 * tenga, si el nombre empieza igual y es de la misma unidad. No cambia ningún otro dato.
 */
export function cargarCompetencias(actor) {
  return enTransaccion(() => {
    const creadas = competencias.cargarDeLaRevista(actor);
    const lista = competencias.todas();
    let asociadas = 0;
    for (const { id } of todos("SELECT id FROM evento_calendario WHERE competencia_id IS NULL AND estado <> 'Cancelada'")) {
      const evento = obtener(id);
      const competencia = competencias.porTitulo(evento.titulo, evento.unidad, lista);
      if (!competencia) continue;
      guardar(actor, evento, { competencia_id: competencia.id }, { tipo: 'calendario.editado', motivo: `Se asoció a ${competencia.nombre}` });
      asociadas += 1;
    }
    return { creadas, asociadas };
  });
}
