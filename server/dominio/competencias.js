// Las competencias que se juegan, cada una con su color.
//
// El color es el que la gente ya reconoce (la Munich es verde, Estrellas es morada): en el
// calendario pinta la fecha entera. Las administra Dirección. No se borran: se dejan de
// usar, y las fechas que ya las tienen las conservan.
import { uno, todos, ejecutar, enTransaccion } from '../db.js';
import { exigirDireccion } from '../auth.js';
import { ahora } from '../lib/fechas.js';
import { ErrorNegocio, ErrorNoEncontrado } from '../lib/errores.js';
import { IDS_UNIDADES } from '../lib/unidades.js';
import * as v from '../lib/validar.js';
import { registrar, actualizar } from './registro.js';

/**
 * Las de la revista FUTSALA Temporada 2027, con el color de su isotipo o de su página.
 * `empieza` son otros comienzos de nombre que también le corresponden.
 */
export const DE_LA_REVISTA = [
  { id: 'la-copa', nombre: 'La Copa', unidad: 'afa', color: '#5dbded' },
  { id: 'torneo-ingreso-afa', nombre: 'Torneo Ingreso AFA', unidad: 'afa', color: '#0399d5' },
  {
    id: 'torneo-joma',
    nombre: 'Torneo Joma',
    unidad: 'liga',
    color: '#153f93',
    empieza: ['playoffs joma', 'torneo apertura', 'torneo clausura'],
  },
  { id: 'copa-munich', nombre: 'Copa Munich de la Liga', unidad: 'liga', color: '#66ae36', empieza: ['copa munich'] },
  { id: 'copa-de-campeones', nombre: 'Copa de Campeones', unidad: 'liga', color: '#9f8103' },
  { id: 'supercopa', nombre: 'Supercopa', unidad: 'liga', color: '#cf1b3f' },
  { id: 'copa-de-las-estrellas', nombre: 'Copa de las Estrellas', unidad: 'liga', color: '#57579f' },
  { id: 'copa-pro', nombre: 'Copa Pro', unidad: 'liga', color: '#39b7c9' },
  { id: 'copa-premier', nombre: 'Copa Premier', unidad: 'liga', color: '#f37b33' },
  { id: 'torneo-de-verano', nombre: 'Torneo de Verano', unidad: 'liga', color: '#0b8f8f' },
];

const ETIQUETAS = { nombre: 'Nombre', unidad: 'Unidad', color: 'Color', activa: 'En uso' };

export function todas() {
  return todos('SELECT * FROM competencia ORDER BY nombre COLLATE NOCASE');
}

export function obtener(id) {
  return id ? uno('SELECT * FROM competencia WHERE id = ?', id) : null;
}

export function cuantasFechas(id) {
  return uno('SELECT count(*) AS n FROM evento_calendario WHERE competencia_id = ?', id).n;
}

/** La competencia que corresponde a un nombre como "LA COPA - Fecha 1", dentro de una unidad. */
export function porTitulo(titulo, unidad, lista = todas()) {
  const buscado = `${v.normalizar(titulo)} `;
  const candidatas = lista
    .filter((c) => c.unidad === unidad && c.activa === 1)
    .flatMap((c) => comienzos(c).map((texto) => ({ c, texto })))
    .filter(({ texto }) => buscado.startsWith(`${texto} `));
  // "Supercopa Internacional" le gana a "Supercopa".
  candidatas.sort((a, b) => b.texto.length - a.texto.length);
  return candidatas[0]?.c || null;
}

/** Con qué puede empezar el nombre de una fecha de esta competencia. */
export function comienzos(competencia) {
  const conocidos = DE_LA_REVISTA.find((c) => c.id === competencia.id)?.empieza || [];
  return [v.normalizar(competencia.nombre), ...conocidos];
}

function leer(datos) {
  const color = String(datos.color || '').trim().toLowerCase();
  if (!/^#[0-9a-f]{6}$/.test(color)) throw new ErrorNegocio('El color no es válido.');
  return {
    nombre: v.textoObligatorio(datos.nombre, 'El nombre', { minimo: 2 }),
    unidad: v.opcion(datos.unidad, IDS_UNIDADES, 'La unidad'),
    color,
  };
}

function exigirNombreLibre(nombre, propio = null) {
  const repetida = todas().find((c) => c.id !== propio && v.normalizar(c.nombre) === v.normalizar(nombre));
  if (repetida) throw new ErrorNegocio(`Ya existe ${repetida.nombre}.`);
}

function idLibre(nombre) {
  const base = v.normalizar(nombre).replaceAll(' ', '-') || 'competencia';
  let id = base;
  for (let i = 2; obtener(id); i += 1) id = `${base}-${i}`;
  return id;
}

function insertar(actor, id, campos, motivo = null) {
  ejecutar(
    'INSERT INTO competencia (id, nombre, unidad, color, creado_en) VALUES (?, ?, ?, ?, ?)',
    id,
    campos.nombre,
    campos.unidad,
    campos.color,
    ahora(),
  );
  registrar({ actor, tipo: 'competencia.creada', entidad: 'competencia', entidadId: id, motivo, datosPosteriores: campos });
}

export function crear(actor, datos) {
  exigirDireccion(actor, 'administrar las competencias');
  const campos = leer(datos);
  exigirNombreLibre(campos.nombre);
  return enTransaccion(() => {
    const id = idLibre(campos.nombre);
    insertar(actor, id, campos);
    return obtener(id);
  });
}

export function editar(actor, id, datos) {
  exigirDireccion(actor, 'administrar las competencias');
  const actual = obtener(id);
  if (!actual) throw new ErrorNoEncontrado('Esa competencia no existe.');
  const campos = { ...leer(datos), activa: v.booleano(datos.activa) ? 1 : 0 };
  exigirNombreLibre(campos.nombre, id);
  if (campos.unidad !== actual.unidad && cuantasFechas(id) > 0) {
    throw new ErrorNegocio(`${actual.nombre} ya tiene fechas en su unidad: no se la puede pasar a otra.`);
  }
  return enTransaccion(() => {
    const cambiada = actualizar({
      tabla: 'competencia',
      id,
      campos,
      version: datos.version ?? null,
      etiquetas: ETIQUETAS,
      volverA: '/admin#competencias',
    });
    registrar({
      actor,
      tipo: 'competencia.editada',
      entidad: 'competencia',
      entidadId: id,
      datosAnteriores: actual,
      datosPosteriores: campos,
    });
    return cambiada;
  });
}

/** Las de otra instalación, con su mismo id. Las llama `calendario.trasladar`. */
export function trasladar(actor, filas) {
  exigirDireccion(actor, 'administrar las competencias');
  for (const fila of filas) {
    insertar(actor, String(fila.id), leer(fila), 'Trasladada desde ensayo');
    if (fila.activa !== 1) ejecutar('UPDATE competencia SET activa = 0 WHERE id = ?', String(fila.id));
  }
}

/** Crea las de la revista que todavía no estén. Las que existan quedan como están. */
export function cargarDeLaRevista(actor) {
  exigirDireccion(actor, 'administrar las competencias');
  return enTransaccion(() => {
    const nombres = new Set(todas().map((c) => v.normalizar(c.nombre)));
    const faltan = DE_LA_REVISTA.filter((c) => !obtener(c.id) && !nombres.has(v.normalizar(c.nombre)));
    for (const { id, nombre, unidad, color } of faltan) {
      insertar(actor, id, { nombre, unidad, color }, 'Revista FUTSALA Temporada 2027');
    }
    return faltan.length;
  });
}
