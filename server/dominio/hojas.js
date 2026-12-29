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

function limpiar(codigo) {
  return String(codigo).toUpperCase().replace(/[^0-9A-Z]/g, '');
}

// Quien escanea sin haber ingresado vuelve a la hoja después de entrar. En la cookie viaja
// solo el código, nunca una dirección: por eso no puede llevar a otro sitio ni a otra
// pantalla. Abrir la hoja sigue exigiendo permiso.
const COOKIE_HOJA = 'futsala_hoja';
const FORMA = new RegExp(`^[${LETRAS}]{${LARGO}}$`);

export function cookiePendiente(codigo, { seguro = false } = {}) {
  const limpio = limpiar(codigo);
  if (!FORMA.test(limpio)) return null;
  return `${COOKIE_HOJA}=${limpio}; Path=/; HttpOnly; SameSite=Lax;${seguro ? ' Secure;' : ''} Max-Age=1800`;
}

export function cookiePendienteBorrar() {
  return `${COOKIE_HOJA}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`;
}

/** Adónde ir después de ingresar, o null si no había una hoja esperando. */
export function destinoPendiente(cookies) {
  const codigo = cookies[COOKIE_HOJA];
  return FORMA.test(codigo || '') ? `/h/${codigo}` : null;
}

/** La reunión de un código, aunque lo hayan escrito en minúsculas o con espacios. */
export function reunionDe(codigo) {
  const limpio = limpiar(codigo);
  const halladas = todos('SELECT id FROM reunion').filter((m) => codigoDe(m.id) === limpio);
  // Que dos reuniones coincidan es muy improbable, pero nunca se abre la equivocada.
  if (halladas.length !== 1) {
    throw new ErrorNoEncontrado(`No encontramos la reunión de la hoja ${limpio || 'sin código'}. Buscala por el nombre del club.`);
  }
  return halladas[0];
}
