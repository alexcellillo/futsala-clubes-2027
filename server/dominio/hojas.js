// El código de la hoja impresa. Sale del identificador de la reunión, así que no se guarda
// en ningún lado: la misma reunión da siempre el mismo código.
import { createHash } from 'node:crypto';
import { todos } from '../db.js';
import { ErrorNoEncontrado } from '../lib/errores.js';

/** Sin 0, 1, I, L, O ni U: escritos a mano se confunden. */
const LETRAS = '23456789ABCDEFGHJKMNPQRSTVWXYZ';
const LARGO = 6;

export function codigoDe(reunionId) {
  const huella = createHash('sha256').update(`hoja:${reunionId}`).digest();
  let numero = huella.readUIntBE(0, 6);
  let codigo = '';
  for (let i = 0; i < LARGO; i += 1) {
    codigo += LETRAS[numero % LETRAS.length];
    numero = Math.floor(numero / LETRAS.length);
  }
  return codigo;
}

/** La reunión de un código, aunque lo hayan escrito en minúsculas o con espacios. */
export function reunionDe(codigo) {
  const limpio = String(codigo).toUpperCase().replace(/[^0-9A-Z]/g, '');
  const halladas = todos('SELECT id FROM reunion').filter((m) => codigoDe(m.id) === limpio);
  // Que dos reuniones coincidan es muy improbable, pero nunca se abre la equivocada.
  if (halladas.length !== 1) {
    throw new ErrorNoEncontrado(`No encontramos la reunión de la hoja ${limpio || 'sin código'}. Buscala por el nombre del club.`);
  }
  return halladas[0];
}
