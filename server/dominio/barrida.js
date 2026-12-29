// Barrida general: recorrer todos los clubes, de a uno, y dejar anotado qué sigue con cada
// uno. Revisar un club no confirma su participación: eso sale solo de la reconfirmación.
import { uno, todos, ejecutar, enTransaccion } from '../db.js';
import { nuevoId, exigirDireccion, exigirEscritura, esDireccion } from '../auth.js';
import { ahora, hoy } from '../lib/fechas.js';
import { ErrorNegocio, ErrorNoEncontrado, ErrorPermiso } from '../lib/errores.js';
import * as v from '../lib/validar.js';
import { ordenPorPlanilla } from '../lib/disciplinas.js';
import { registrar } from './registro.js';
import * as clubes from './clubes.js';
import * as ligas from './ligas.js';
import * as reconfirmaciones from './reconfirmaciones.js';
import * as preguntas from './preguntas.js';

/** Hoy solo Futsala hace barridas. Las tablas ya separan las ligas. */
const LIGA = 'liga';

export const RESULTADOS = ['Respondió', 'Espera respuesta', 'No respondió'];

export const LISTAS = [
  { valor: 'vencidos', texto: 'Seguimiento vencido', cumple: (f) => f.vencido },
  { valor: 'con-preguntas', texto: 'Con preguntas pendientes', cumple: (f) => f.preguntas.length > 0 },
  { valor: 'sin-gestion', texto: 'Sin ninguna gestión', cumple: (f) => !f.ultimaGestion },
  { valor: 'sin-responsable', texto: 'Sin responsable', cumple: (f) => !f.responsable_id },
  { valor: 'sin-plan', texto: 'Sin plan del ciclo', cumple: (f) => !f.plan_id },
  { valor: 'sin-fecha', texto: 'Sin próxima fecha', cumple: (f) => !f.cerrado && !f.proxima.fecha },
];

// --- Rondas ------------------------------------------------------------------

const RONDA = `
  SELECT r.*, a.nombre AS abierta_por_nombre, c.nombre AS cerrada_por_nombre
  FROM barrida_ronda r
  JOIN usuario a ON a.id = r.abierta_por_id
  LEFT JOIN usuario c ON c.id = r.cerrada_por_id`;

export function rondaAbierta() {
  return uno(`${RONDA} WHERE r.liga = ? AND r.cerrada_en IS NULL`, LIGA);
}

function exigirRondaAbierta() {
  const ronda = rondaAbierta();
  if (!ronda) throw new ErrorNegocio('No hay ninguna ronda abierta. La abre Dirección.');
  return ronda;
}

export function rondasCerradas() {
  return todos(
    `SELECT x.*, (SELECT count(*) FROM barrida_revision v WHERE v.ronda_id = x.id) AS total,
            (SELECT count(*) FROM barrida_revision v WHERE v.ronda_id = x.id AND v.revisado_en IS NOT NULL) AS revisados
     FROM (${RONDA}) x WHERE x.liga = ? AND x.cerrada_en IS NOT NULL ORDER BY x.cerrada_en DESC`,
    LIGA,
  );
}

/** Una ronda cerrada, con lo que se anotó de cada club en ese momento. */
export function rondaCerrada(id) {
  const ronda = rondasCerradas().find((r) => r.id === id);
  if (!ronda) throw new ErrorNoEncontrado('Esa ronda no existe o sigue abierta.');
  return {
    ronda,
    clubes: todos(
      `SELECT v.*, c.nombre AS club_nombre, u.nombre AS revisado_por_nombre, g.nota, g.proxima_accion, g.proxima_fecha
       FROM barrida_revision v
       JOIN club c ON c.id = v.club_id
       LEFT JOIN usuario u ON u.id = v.revisado_por_id
       LEFT JOIN gestion g ON g.id = v.gestion_id
       WHERE v.ronda_id = ? ORDER BY v.revisado_en IS NOT NULL, c.nombre`,
      id,
    ),
  };
}

export function abrirRonda(actor, datos) {
  exigirDireccion(actor, 'abrir una ronda de barrida');
  const nombre = v.textoObligatorio(datos.nombre, 'El nombre de la ronda', { minimo: 3 });
  return enTransaccion(() => {
    const abierta = rondaAbierta();
    if (abierta) throw new ErrorNegocio(`Ya hay una ronda abierta: ${abierta.nombre}. Cerrala antes de empezar otra.`);
    const id = nuevoId();
    ejecutar(
      'INSERT INTO barrida_ronda (id, liga, nombre, abierta_en, abierta_por_id) VALUES (?, ?, ?, ?, ?)',
      id, LIGA, nombre, ahora(), actor.id,
    );
    registrar({ actor, tipo: 'barrida.abierta', entidad: 'barrida_ronda', entidadId: id, datosPosteriores: { nombre } });
    return rondaAbierta();
  });
}

/** Cierra la ronda y deja fijo su padrón: también los clubes que quedaron sin revisar. */
export function cerrarRonda(actor, rondaId) {
  exigirDireccion(actor, 'cerrar una ronda de barrida');
  return enTransaccion(() => {
    const ronda = rondaAbierta();
    if (!ronda || ronda.id !== rondaId) throw new ErrorNegocio('Esa ronda ya está cerrada.');
    const { filas } = panorama();
    for (const f of filas.filter((x) => !x.revision)) {
      ejecutar('INSERT INTO barrida_revision (id, ronda_id, club_id) VALUES (?, ?, ?)', nuevoId(), ronda.id, f.id);
    }
    const { total, revisados } = cobertura(filas);
    ejecutar('UPDATE barrida_ronda SET cerrada_en = ?, cerrada_por_id = ? WHERE id = ?', ahora(), actor.id, ronda.id);
    registrar({
      actor,
      tipo: 'barrida.cerrada',
      entidad: 'barrida_ronda',
      entidadId: ronda.id,
      datosPosteriores: { nombre: ronda.nombre, total, revisados },
    });
    return { ...ronda, total, revisados };
  });
}

// --- Los clubes de la ronda ----------------------------------------------------

/** El último valor de cada clave: las filas llegan de la más vieja a la más nueva. */
const ultimaPor = (filas, clave) => new Map(filas.map((f) => [f[clave], f]));

function agrupar(filas, clave) {
  const mapa = new Map();
  for (const f of filas) {
    if (!mapa.has(f[clave])) mapa.set(f[clave], []);
    mapa.get(f[clave]).push(f);
  }
  return mapa;
}

/**
 * El padrón completo con todo lo que la barrida necesita ya resuelto, y quiénes quedan
 * afuera. Se lee entero y se cruza acá: son pocas consultas aunque haya cientos de clubes.
 */
export function panorama() {
  const ronda = rondaAbierta();
  const fecha = hoy();
  const gestiones = todos(
    `SELECT g.*, u.nombre AS creado_por_nombre FROM gestion g JOIN usuario u ON u.id = g.creado_por_id
     WHERE g.liga = ? ORDER BY g.creado_en, g.rowid`,
    LIGA,
  );
  const mapas = {
    gestion: ultimaPor(gestiones, 'club_id'),
    preguntas: preguntas.pendientesPorPlan(),
    contacto: ultimaPor(gestiones.filter((g) => g.medio), 'club_id'),
    detalles: agrupar(
      todos(`SELECT * FROM plan_detalle d ORDER BY ${ordenPorPlanilla('d')}`),
      'plan_id',
    ),
    reuniones: agrupar(
      todos(`SELECT id, plan_id, inicio, estado, acta_estado, fecha_recontacto FROM reunion ORDER BY IFNULL(inicio, creado_en)`),
      'plan_id',
    ),
    ficha: ultimaPor(
      todos('SELECT r.*, p.estado AS plan_estado FROM reconfirmacion r JOIN plan p ON p.id = r.plan_id'),
      'plan_id',
    ),
    revision: ultimaPor(
      ronda
        ? todos(
            `SELECT v.*, u.nombre AS revisado_por_nombre FROM barrida_revision v
             LEFT JOIN usuario u ON u.id = v.revisado_por_id WHERE v.ronda_id = ?`,
            ronda.id,
          )
        : [],
      'club_id',
    ),
  };
  const decididas = agrupar(todos("SELECT club_id, liga FROM club_liga WHERE anulado_en IS NULL AND estado = 'Decidida' AND anio = ?", ligas.ANIO), 'club_id');
  const soloDeBafi = (c) => !c.plan_id && decididas.has(c.id) && decididas.get(c.id).every((d) => d.liga === 'bafi');

  const filas = [];
  const afuera = { inactivos: [], soloBafi: [] };
  for (const club of clubes.listar()) {
    // Lo que ya se recorrió en esta ronda sigue contando aunque después el club se dé de baja.
    const recorrido = mapas.revision.has(club.id);
    if (!recorrido && club.activo !== 1) afuera.inactivos.push(club);
    else if (!recorrido && soloDeBafi(club)) afuera.soloBafi.push(club);
    else filas.push(completar(club, mapas, fecha));
  }
  return { ronda, filas, afuera };
}

function completar(club, mapas, fecha) {
  const reuniones = mapas.reuniones.get(club.plan_id) || [];
  const ficha = mapas.ficha.get(club.plan_id) || null;
  const gestion = mapas.gestion.get(club.id) || null;
  const f = {
    ...club,
    avance: clubes.avanceDe(club),
    ficha,
    fichaAbierta: Boolean(ficha && reconfirmaciones.enCurso(ficha)),
    gestion,
    realizada: reuniones.filter((m) => m.estado === 'Realizada').at(-1) || null,
    programada: reuniones.find((m) => m.estado === 'Programada') || null,
    detalles: mapas.detalles.get(club.plan_id) || [],
    preguntas: mapas.preguntas.get(club.plan_id) || [],
    revision: mapas.revision.get(club.id) || null,
    // Con el resultado final aprobado ya no hay seguimiento que pedir.
    cerrado: Boolean(ficha?.validada_en) || club.plan_estado === 'Cerrada' || club.plan_estado === 'Archivada',
  };
  f.revisado = Boolean(f.revision?.revisado_en);
  f.ultimaGestion = ultimaGestion(f, mapas.contacto.get(club.id));
  f.contacto = f.ultimaGestion?.estado || (f.programada ? 'Con reunión acordada' : 'Sin contacto');
  // Una reunión que se hizo después de la gestión deja vieja su próxima acción.
  const vieja = gestion && f.realizada?.inicio > gestion.creado_en.slice(0, 16);
  f.pedido = {
    accion: (!vieja && gestion?.proxima_accion) || null,
    fecha: (!vieja && gestion?.proxima_fecha) || null,
  };
  f.proxima = proxima(f, reuniones);
  f.vencido = Boolean(f.proxima.fecha && f.proxima.fecha < fecha);
  return f;
}

/** Lo último que se hizo con el club, venga de donde venga. El mismo día, manda la gestión. */
function ultimaGestion(f, contacto) {
  const posibles = [
    f.realizada?.inicio && { fecha: f.realizada.inicio.slice(0, 10), texto: 'Reunión', estado: 'Se reunió' },
    f.ficha?.fecha_contacto && {
      fecha: f.ficha.fecha_contacto,
      texto: f.ficha.canal,
      estado: f.ficha.estado === 'Sin respuesta' ? 'No respondió' : 'Respondió',
    },
    contacto && { fecha: contacto.creado_en.slice(0, 10), texto: contacto.medio, estado: contacto.resultado },
  ].filter(Boolean);
  return posibles.sort((a, b) => a.fecha.localeCompare(b.fecha)).at(-1) || null;
}

/**
 * Qué sigue y cuándo: una sola fecha por club. Con la ficha de reconfirmación abierta manda
 * la suya; si no, la última gestión, la reunión programada o lo que dejó el acta.
 */
function proxima(f, reuniones) {
  const { accion, fecha } = f.pedido;
  if (f.fichaAbierta) return { fecha: reconfirmaciones.proximaFecha(f.ficha), accion: accion || 'Reconfirmar', origen: 'ficha' };
  if (fecha) return { fecha, accion, origen: 'gestion' };
  if (f.cerrado) return { fecha: null, accion: null, origen: null };
  if (f.programada) return { fecha: f.programada.inicio.slice(0, 10), accion: 'Reunión programada', origen: 'reunion' };
  const acta = reuniones.filter((m) => m.acta_estado === 'Validada').at(-1);
  if (acta?.fecha_recontacto) return { fecha: acta.fecha_recontacto, accion: 'Abrir la reconfirmación', origen: 'acta' };
  return { fecha: null, accion, origen: accion ? 'gestion' : null };
}

/** Porcentaje hacia abajo: 100 % solo cuando están todos. */
export function cobertura(filas) {
  const revisados = filas.filter((f) => f.revisado).length;
  return { total: filas.length, revisados, porcentaje: filas.length ? Math.floor((revisados / filas.length) * 100) : 0 };
}

export function filtrar(filas, { ver = 'pendientes', lista = '', responsable = '', busqueda = '' } = {}) {
  const deLista = LISTAS.find((l) => l.valor === lista);
  const termino = v.normalizar(busqueda);
  return filas
    .filter((f) => (ver === 'pendientes' ? !f.revisado : ver === 'revisados' ? f.revisado : true))
    .filter((f) => !deLista || deLista.cumple(f))
    .filter((f) => (responsable === 'ninguno' ? !f.responsable_id : !responsable || f.responsable_id === responsable))
    .filter((f) => !termino || f.nombre_norm.includes(termino))
    .sort(enOrden);
}

/** Lo salteado al final, en el orden en que se salteó; el resto, por prioridad y nombre. */
function enOrden(a, b) {
  const salto = (f) => (f.revisado ? '' : f.revision?.salteado_en || '');
  return (
    salto(a).localeCompare(salto(b)) ||
    Number(a.prioridad) - Number(b.prioridad) ||
    a.nombre.localeCompare(b.nombre, 'es')
  );
}

/** A los clubes de contacto directo solo los trabaja Dirección. */
export function puedeTrabajar(actor, club) {
  return esDireccion(actor) || (actor?.rol === 'Ayudante' && actor.activo === 1 && club.contacto_directo !== 1);
}

/** El club que toca, dentro de los filtros puestos. */
export function siguiente(actor, filtros = {}, exceptoId = null) {
  const cola = filtrar(panorama().filas, { ...filtros, ver: 'pendientes' }).filter((f) => puedeTrabajar(actor, f));
  return cola.find((f) => f.id !== exceptoId) || cola[0] || null;
}

export function deClub(clubId) {
  clubes.exigir(clubId);
  const { ronda, filas } = panorama();
  return {
    ronda,
    cobertura: cobertura(filas),
    // Un club de baja o solo de BAFI no está en la ronda, pero su ficha se puede mirar.
    fila: filas.find((f) => f.id === clubId) || null,
    gestiones: todos(
      `SELECT g.*, u.nombre AS creado_por_nombre FROM gestion g JOIN usuario u ON u.id = g.creado_por_id
       WHERE g.club_id = ? AND g.liga = ? ORDER BY g.creado_en DESC, g.rowid DESC LIMIT 5`,
      clubId,
      LIGA,
    ),
  };
}

// --- Trabajar un club ----------------------------------------------------------

function exigirFila(actor, clubId, accion) {
  exigirEscritura(actor, accion);
  const club = clubes.exigir(clubId);
  if (!puedeTrabajar(actor, club)) {
    throw new ErrorPermiso('A este club lo contacta Dirección: las gestiones y la revisión las carga Dirección.');
  }
  const fila = panorama().filas.find((f) => f.id === clubId);
  if (!fila) throw new ErrorNegocio('Este club no está en la barrida: está inactivo o es solo de BAFI.');
  return fila;
}

/** Guarda lo que se cargó del club y, si se pide, lo marca revisado. Todo o nada. */
export function guardar(actor, clubId, datos, { revisar = false } = {}) {
  return enTransaccion(() => {
    const fila = exigirFila(actor, clubId, 'cargar gestiones');
    const ronda = revisar ? exigirRondaAbierta() : null;
    const gestion = registrarGestion(actor, fila, datos);
    if (!revisar) return { fila, gestion };
    if (fila.revisado) return { fila, gestion, yaRevisado: fila.revision.revisado_por_nombre };
    guardarRevision(ronda, fila, { revisado_en: ahora(), revisado_por_id: actor.id, gestion_id: gestion?.id ?? null });
    registrar({
      actor,
      tipo: 'barrida.revisado',
      entidad: 'club',
      entidadId: clubId,
      planId: fila.plan_id,
      datosPosteriores: { ronda: ronda.nombre },
    });
    return { fila, gestion };
  });
}

/** Lo deja para el final de la cola. No es una gestión y no va al historial. */
export function saltar(actor, clubId) {
  return enTransaccion(() => {
    const fila = exigirFila(actor, clubId, 'recorrer la barrida');
    const ronda = exigirRondaAbierta();
    if (!fila.revisado) guardarRevision(ronda, fila, { salteado_en: new Date().toISOString() });
    return fila;
  });
}

/** Por si se marcó sin querer. */
export function volverAPendiente(actor, clubId) {
  return enTransaccion(() => {
    const fila = exigirFila(actor, clubId, 'cambiar la revisión de un club');
    const ronda = exigirRondaAbierta();
    if (!fila.revisado) throw new ErrorNegocio('Ese club ya está pendiente.');
    guardarRevision(ronda, fila, { revisado_en: null, revisado_por_id: null, gestion_id: null, salteado_en: null });
    registrar({
      actor,
      tipo: 'barrida.pendiente',
      entidad: 'club',
      entidadId: clubId,
      planId: fila.plan_id,
      datosPosteriores: { ronda: ronda.nombre },
    });
    return fila;
  });
}

function guardarRevision(ronda, fila, campos) {
  const columnas = Object.keys(campos);
  if (fila.revision) {
    ejecutar(
      `UPDATE barrida_revision SET ${columnas.map((c) => `${c} = ?`).join(', ')} WHERE id = ?`,
      ...columnas.map((c) => campos[c]),
      fila.revision.id,
    );
    return;
  }
  ejecutar(
    `INSERT INTO barrida_revision (id, ronda_id, club_id, ${columnas.join(', ')})
     VALUES (?, ?, ?, ${columnas.map(() => '?').join(', ')})`,
    nuevoId(),
    ronda.id,
    fila.id,
    ...columnas.map((c) => campos[c]),
  );
}

/** Lo que el formulario muestra como próxima acción vigente. */
export function vigente(fila) {
  return {
    proxima_accion: fila.pedido.accion,
    proxima_fecha: fila.fichaAbierta ? fila.proxima.fecha : fila.pedido.fecha,
  };
}

/** Agrega una gestión si hay algo nuevo. Devuelve null si no se cargó ni cambió nada. */
function registrarGestion(actor, fila, datos) {
  const medio = v.opcion(datos.medio, reconfirmaciones.CANALES, 'El medio', { obligatorio: false });
  const resultado = v.opcion(datos.resultado, RESULTADOS, 'El resultado', { obligatorio: false });
  if (medio && !resultado) throw new ErrorNegocio('Falta decir cómo salió el contacto.', { campo: 'resultado' });
  if (resultado && !medio) throw new ErrorNegocio('Falta decir por dónde fue el contacto.', { campo: 'medio' });

  const antes = vigente(fila);
  const nota = v.texto(datos.nota);
  const accion = v.texto(datos.proxima_accion);
  // Una ficha abierta siempre tiene fecha: vaciarla acá no la borra.
  const fecha = v.fecha(datos.proxima_fecha, 'La próxima fecha') || (fila.fichaAbierta ? antes.proxima_fecha : null);
  const cambioFecha = fecha !== antes.proxima_fecha;
  if (!medio && !nota && accion === antes.proxima_accion && !cambioFecha) return null;

  if ((datos.ultima_gestion || '') !== (fila.gestion?.id || '')) {
    throw new ErrorNegocio('Otra persona cargó una gestión de este club recién.', {
      ayuda: 'Ya la ves en la pantalla. Revisá lo tuyo y volvé a guardar.',
    });
  }
  if (fecha && cambioFecha && fecha < hoy()) throw new ErrorNegocio('La próxima fecha ya pasó: elegí otra.', { campo: 'proxima_fecha' });
  if (fecha && !accion && !fila.fichaAbierta) {
    throw new ErrorNegocio('Falta decir qué hay que hacer en esa fecha.', { campo: 'proxima_accion' });
  }

  if (fila.fichaAbierta && cambioFecha) {
    reconfirmaciones.moverProximaFecha(actor, fila.ficha.id, { fecha, version: datos.ficha_version ?? null });
  }
  const guardada = {
    medio,
    resultado,
    nota,
    proxima_accion: accion,
    proxima_fecha: fila.fichaAbierta ? null : fecha,
  };
  const id = nuevoId();
  ejecutar(
    `INSERT INTO gestion (id, club_id, liga, medio, resultado, nota, proxima_accion, proxima_fecha, creado_en, creado_por_id)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    id, fila.id, LIGA, ...Object.values(guardada), ahora(), actor.id,
  );
  registrar({
    actor,
    tipo: 'gestion.cargada',
    entidad: 'club',
    entidadId: fila.id,
    planId: fila.plan_id,
    datosAnteriores: {
      medio: null,
      resultado: null,
      nota: null,
      proxima_accion: antes.proxima_accion,
      proxima_fecha: fila.pedido.fecha,
    },
    datosPosteriores: guardada,
  });
  return { id, ...guardada };
}
