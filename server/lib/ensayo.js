// Ingreso directo al sitio de ensayo, sin enlace ni contraseña: abrir cualquier pantalla
// entra como la primera Dirección ficticia, y en /sesion se elige otra persona.
//
// Sirve para mirar y probar con datos ficticios. Para que nunca abra producción tienen
// que cumplirse tres condiciones a la vez, y cada una alcanza sola para cerrarlo:
//   1. la configuración declara FUTSALA_ENSAYO=1 (solo está en el Worker de ensayo);
//   2. el pedido llegó por el dominio de ensayo;
//   3. la persona elegida es ficticia: su correo termina en @example.invalid, un dominio
//      reservado que no puede ser de nadie.
import { uno, todos } from '../db.js';
import { origenDe, exigirActivo } from '../auth.js';
import { ErrorNoEncontrado } from './errores.js';

const FICTICIO = '%@example.invalid';

/** Si esta instalación es la de ensayo. Decide el cartel, no el ingreso. */
export function esEnsayo() {
  return process.env.FUTSALA_ENSAYO === '1';
}

export function ingresoDirecto(req) {
  return esEnsayo() && origenDe(req).host.startsWith('ensayo.');
}

export function personas(req) {
  if (!ingresoDirecto(req)) return [];
  return todos(
    `SELECT * FROM usuario WHERE activo = 1 AND email LIKE ?
     ORDER BY CASE rol WHEN 'Direccion' THEN 0 WHEN 'Ayudante' THEN 1 ELSE 2 END, nombre`,
    FICTICIO,
  );
}

/** Las pantallas donde se elige cómo entrar: ahí no se entra solo. */
const DE_INGRESO = ['sesion', 'entrar', 'registrarse'];

/** Con quién se entra al abrir una pantalla sin sesión, o null fuera de ensayo. */
export function personaAutomatica(req, patron) {
  if (DE_INGRESO.includes(patron.split('/')[1])) return null;
  return personas(req)[0] || null;
}

/** Devuelve a quién deja entrar. Fuera de ensayo contesta como si la pantalla no existiera. */
export function elegir(req, usuarioId) {
  if (!ingresoDirecto(req)) throw new ErrorNoEncontrado('No encontramos esa pantalla.');
  const usuario = uno('SELECT * FROM usuario WHERE id = ? AND email LIKE ?', String(usuarioId || ''), FICTICIO);
  if (!usuario) throw new ErrorNoEncontrado('Esa persona de prueba no existe.');
  return exigirActivo(usuario);
}
