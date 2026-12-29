// Lo que quedó por preguntarle a un club después de una reunión, disciplina por disciplina.
// Nunca cuenta como acordado: responder una pregunta no toca el acta ni la reconfirmación.
import { uno, todos, ejecutar, enTransaccion } from '../db.js';
import { nuevoId, exigirEscritura } from '../auth.js';
import { ahora } from '../lib/fechas.js';
import { ErrorNegocio, ErrorNoEncontrado } from '../lib/errores.js';
import * as v from '../lib/validar.js';
import { ordenPorPlanilla } from '../lib/disciplinas.js';
import { registrar } from './registro.js';

/**
 * Las disciplinas de los planes abiertos que ya tuvieron una reunión, cada una con su
 * pregunta, si la hay, y lo último que respondió el club. `planId` acota a un plan.
 *
 * Hay pregunta si se marcó como dudosa, o si quedó en blanco y nadie la respondió todavía.
 */
function leer(planId = null) {
  const eventos = new Map();
  for (const e of todos(
    `SELECT e.*, u.nombre AS creado_por_nombre FROM pregunta_evento e
     JOIN usuario u ON u.id = e.creado_por_id ORDER BY e.rowid`,
  )) {
    if (!eventos.has(e.detalle_id)) eventos.set(e.detalle_id, []);
    eventos.get(e.detalle_id).push(e);
  }
  return todos(
    `SELECT d.id, d.plan_id, d.disciplina, d.divisiones_2026, d.intencion_2027, d.acordado_texto,
            d.tiras_acordadas, p.club_id, m.id AS reunion_id, m.inicio AS reunion_inicio
     FROM plan_detalle d
     JOIN plan p ON p.id = d.plan_id
     JOIN reunion m ON m.id = (SELECT x.id FROM reunion x WHERE x.plan_id = d.plan_id AND x.estado = 'Realizada'
                               ORDER BY x.inicio DESC, x.rowid DESC LIMIT 1)
     WHERE p.estado = 'Abierta' AND (? IS NULL OR d.plan_id = ?)
       AND NOT EXISTS (SELECT 1 FROM reconfirmacion r WHERE r.plan_id = d.plan_id AND r.validada_en IS NOT NULL)
     ORDER BY ${ordenPorPlanilla('d')}`,
    planId,
    planId,
  ).map((d) => {
    const suyos = eventos.get(d.id) || [];
    const respuesta = suyos.filter((e) => e.tipo === 'respuesta').at(-1) || null;
    const dudosa = suyos.at(-1)?.tipo === 'duda';
    const enBlanco = d.acordado_texto === null && d.tiras_acordadas === null;
    return { ...d, respuesta, dudosa, pendiente: dudosa || (enBlanco && !respuesta) };
  });
}

/** Las pendientes de cada plan, para recorrer muchos clubes con una sola lectura. */
export function pendientesPorPlan() {
  const mapa = new Map();
  for (const p of leer().filter((x) => x.pendiente)) {
    if (!mapa.has(p.plan_id)) mapa.set(p.plan_id, []);
    mapa.get(p.plan_id).push(p);
  }
  return mapa;
}

/** Lo pendiente y lo ya respondido de un plan. */
export function dePlan(planId) {
  const filas = planId ? leer(planId) : [];
  return { pendientes: filas.filter((f) => f.pendiente), respondidas: filas.filter((f) => !f.pendiente && f.respuesta) };
}

/** Las disciplinas de un plan con la casilla "Queda por preguntar" puesta. */
export function dudosas(planId) {
  return new Set(
    todos(
      `SELECT e.detalle_id FROM pregunta_evento e JOIN plan_detalle d ON d.id = e.detalle_id
       WHERE d.plan_id = ? AND e.tipo = 'duda'
         AND e.rowid = (SELECT max(x.rowid) FROM pregunta_evento x WHERE x.detalle_id = e.detalle_id)`,
      planId,
    ).map((e) => e.detalle_id),
  );
}

function agregar(actor, { detalleId, reunionId, tipo, respuesta = null }) {
  ejecutar(
    'INSERT INTO pregunta_evento (id, detalle_id, reunion_id, tipo, respuesta, creado_en, creado_por_id) VALUES (?, ?, ?, ?, ?, ?, ?)',
    nuevoId(), detalleId, reunionId, tipo, respuesta, ahora(), actor.id,
  );
}

/**
 * Las casillas del acta. Los permisos y el bloqueo del acta los controla quien llama
 * (`reuniones.guardarAcuerdos`). `duda_antes_<id>` dice cómo estaba la casilla al abrir la
 * pantalla: si no la tocaron, no se pisa lo que otra persona respondió mientras tanto.
 */
export function guardarDudas(actor, reunion, disciplinas, datos) {
  const puestas = dudosas(reunion.plan_id);
  for (const d of disciplinas) {
    const antes = datos[`duda_antes_${d.id}`];
    const dudosa = datos[`duda_${d.id}`] === '1';
    if (antes === undefined || dudosa === (antes === '1') || dudosa === puestas.has(d.id)) continue;
    agregar(actor, { detalleId: d.id, reunionId: reunion.id, tipo: dudosa ? 'duda' : 'sin duda' });
    registrar({
      actor,
      tipo: dudosa ? 'pregunta.marcada' : 'pregunta.desmarcada',
      entidad: 'plan_detalle',
      entidadId: d.id,
      planId: reunion.plan_id,
      reunionId: reunion.id,
      datosPosteriores: { disciplina: d.disciplina },
    });
  }
}

/** Anota qué contestó el club y cierra la pregunta. */
export function responder(actor, detalleId, datos) {
  exigirEscritura(actor, 'responder preguntas pendientes');
  return enTransaccion(() => {
    const detalle = uno(
      `SELECT d.id, d.plan_id, d.disciplina, c.nombre AS club_nombre, c.contacto_directo
       FROM plan_detalle d JOIN plan p ON p.id = d.plan_id JOIN club c ON c.id = p.club_id WHERE d.id = ?`,
      detalleId,
    );
    if (!detalle) throw new ErrorNoEncontrado('Esa disciplina no existe.');
    if (detalle.contacto_directo === 1 && actor.rol !== 'Direccion') {
      throw new ErrorNegocio(`A ${detalle.club_nombre} lo contacta Dirección: la respuesta la carga Dirección.`);
    }
    const respuesta = v.textoObligatorio(datos.respuesta, 'Lo que respondió el club', { minimo: 2 });
    const pregunta = leer(detalle.plan_id).find((p) => p.id === detalleId && p.pendiente);
    if (!pregunta) {
      throw new ErrorNegocio(`Lo de ${detalle.disciplina} ya no está pendiente.`, {
        ayuda: 'Puede que otra persona lo haya respondido recién.',
      });
    }
    agregar(actor, { detalleId, reunionId: pregunta.reunion_id, tipo: 'respuesta', respuesta });
    registrar({
      actor,
      tipo: 'pregunta.respondida',
      entidad: 'plan_detalle',
      entidadId: detalleId,
      planId: detalle.plan_id,
      reunionId: pregunta.reunion_id,
      datosAnteriores: { disciplina: detalle.disciplina, respuesta: null },
      datosPosteriores: { disciplina: detalle.disciplina, respuesta },
    });
    return pregunta;
  });
}
