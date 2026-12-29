// En qué liga juega cada club. Una reunión de Futsala puede terminar en BAFI y al revés: se
// anota qué se le ofreció en cada una y, cuando se define, qué se decidió.
import { uno, todos, ejecutar, enTransaccion } from '../db.js';
import { nuevoId, exigirEscritura } from '../auth.js';
import { ahora } from '../lib/fechas.js';
import { ErrorNoEncontrado } from '../lib/errores.js';
import { LIGAS } from '../lib/ligas.js';
import * as v from '../lib/validar.js';
import * as clubes from './clubes.js';
import { registrar } from './registro.js';

export const ANIO = 2027;

/** De qué agenda es la reunión: la columna que la guarda y cómo se llega a su club. */
const AGENDAS = {
  liga: {
    columna: 'reunion_id',
    club: 'SELECT p.club_id FROM reunion m JOIN plan p ON p.id = m.plan_id WHERE m.id = ?',
  },
  bafi: { columna: 'reunion_bafi_id', club: 'SELECT club_id FROM reunion_bafi WHERE id = ?' },
};

const VIGENTES = `
  SELECT cl.*, c.nombre AS club_nombre, u.nombre AS creado_por_nombre,
         IFNULL(m.inicio, b.inicio) AS reunion_inicio,
         CASE WHEN cl.reunion_bafi_id IS NOT NULL THEN 'bafi' WHEN cl.reunion_id IS NOT NULL THEN 'liga' END AS agenda
  FROM club_liga cl
  JOIN club c ON c.id = cl.club_id
  JOIN usuario u ON u.id = cl.creado_por_id
  LEFT JOIN reunion m ON m.id = cl.reunion_id
  LEFT JOIN reunion_bafi b ON b.id = cl.reunion_bafi_id
  WHERE cl.anulado_en IS NULL AND cl.anio = ${ANIO}`;

export function porClub(clubId) {
  return todos(`${VIGENTES} AND cl.club_id = ? ORDER BY cl.creado_en`, clubId);
}

/** Las ligas ofrecidas en una reunión. `agenda` es 'liga' o 'bafi'. */
export function ofrecidasEn(agenda, reunionId) {
  return todos(`${VIGENTES} AND cl.${AGENDAS[agenda].columna} = ?`, reunionId).map((f) => f.liga);
}

/** Todos los clubes activos, según en qué punto esté la conversación sobre su liga. */
export function panorama() {
  const porId = new Map();
  for (const fila of todos(`${VIGENTES} ORDER BY cl.creado_en`)) {
    if (!porId.has(fila.club_id)) {
      porId.set(fila.club_id, { club_id: fila.club_id, club_nombre: fila.club_nombre, ofrecidas: [], decididas: [] });
    }
    porId.get(fila.club_id)[fila.estado === 'Decidida' ? 'decididas' : 'ofrecidas'].push(fila);
  }
  const lista = [...porId.values()].sort((a, b) => a.club_nombre.localeCompare(b.club_nombre, 'es'));
  return {
    sinOferta: todos('SELECT id, nombre FROM club WHERE activo = 1 ORDER BY nombre').filter((c) => !porId.has(c.id)),
    sinDefinir: lista.filter((c) => c.decididas.length === 0),
    definidos: lista.filter((c) => c.decididas.length > 0),
  };
}

export function guardarOfrecidas(actor, agenda, reunionId, datos) {
  exigirEscritura(actor, 'anotar qué liga se ofreció');
  const { columna, club } = AGENDAS[agenda];
  const clubId = uno(club, reunionId)?.club_id;
  if (!clubId) throw new ErrorNoEncontrado('Esa reunión no existe.');
  return sincronizar(actor, { clubId, estado: 'Ofrecida', columna, reunionId, agenda, datos });
}

export function decidir(actor, clubId, datos) {
  exigirEscritura(actor, 'definir la liga de un club');
  clubes.exigir(clubId);
  return sincronizar(actor, { clubId, estado: 'Decidida', datos });
}

/** Deja vigentes las ligas marcadas: agrega las nuevas y anula las que se desmarcaron. */
function sincronizar(actor, { clubId, estado, columna = null, reunionId = null, agenda = null, datos }) {
  const decidida = estado === 'Decidida';
  return enTransaccion(() => {
    const vigentes = todos(
      `SELECT * FROM club_liga WHERE anulado_en IS NULL AND club_id = ? AND anio = ? AND estado = ?
       ${columna ? `AND ${columna} = ?` : ''}`,
      ...[clubId, ANIO, estado, ...(columna ? [reunionId] : [])],
    );
    let cambios = 0;
    for (const { id: liga } of LIGAS) {
      const marcada = v.booleano(datos[`liga_${liga}`]) === 1;
      const vigente = vigentes.find((f) => f.liga === liga);
      if (marcada === Boolean(vigente)) continue;
      cambios += 1;
      if (marcada) {
        ejecutar(
          `INSERT INTO club_liga (id, club_id, anio, liga, estado, ${columna ? `${columna}, ` : ''}creado_en, creado_por_id)
           VALUES (?, ?, ?, ?, ?, ${columna ? '?, ' : ''}?, ?)`,
          ...[nuevoId(), clubId, ANIO, liga, estado, ...(columna ? [reunionId] : []), ahora(), actor.id],
        );
      } else {
        ejecutar('UPDATE club_liga SET anulado_en = ?, anulado_por_id = ? WHERE id = ?', ahora(), actor.id, vigente.id);
      }
      registrar({
        actor,
        tipo: decidida
          ? marcada ? 'liga.decidida' : 'liga.decision_anulada'
          : marcada ? 'liga.ofrecida' : 'liga.oferta_anulada',
        entidad: 'club',
        entidadId: clubId,
        datosPosteriores: { liga, agenda, anio: ANIO, reunion: reunionId },
      });
    }
    return cambios;
  });
}
