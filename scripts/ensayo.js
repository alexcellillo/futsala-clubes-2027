// El sitio de ensayo: un Worker aparte, con su propia base y sus propias claves.
//
//   node scripts/ensayo.js publicar   publica este código en ensayo (no toca producción)
//   node scripts/ensayo.js datos      carga datos ficticios (solo si está vacío)
//   node scripts/ensayo.js enlace     enlace para entrar, de un solo uso
//
// Las claves de ensayo se crean solas la primera vez, en `.env.ensayo`, que no se
// versiona. Nunca se usan las de producción (`.env`): así, un comando de ensayo no puede
// abrir la base real ni por error.
//
// Agregá --url http://localhost:8787 para probar contra `wrangler dev --env ensayo`.
import { spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..');
const CLAVES = join(RAIZ, '.env.ensayo');
const USUARIO_FICTICIO = 'direccion1@example.invalid'; // lo crea scripts/seed.js

const argumentos = process.argv.slice(2);
const orden = argumentos[0];
const direccion = argumentos.includes('--url')
  ? argumentos[argumentos.indexOf('--url') + 1]
  : 'https://ensayo.futsalagestion.com.ar';

function salir(mensaje) {
  console.error(`\n  ${mensaje}\n`);
  process.exit(1);
}

function correr(programa, parametros, opciones = {}) {
  const { status, error } = spawnSync(programa, parametros, { cwd: RAIZ, stdio: 'inherit', ...opciones });
  if (error) salir(`No se pudo ejecutar ${programa}: ${error.message}`);
  if (status !== 0) process.exit(status ?? 1);
}

function crearClaves() {
  if (existsSync(CLAVES)) return;
  const clave = () => randomBytes(32).toString('hex');
  writeFileSync(CLAVES, `FUTSALA_SECRETO=${clave()}\nFUTSALA_MUDANZA=${clave()}\n`, { mode: 0o600 });
  console.log('  Claves de ensayo creadas en .env.ensayo');
}

/** El entorno de los scripts que le hablan a ensayo: su clave, y una base temporal. */
function entornoDeEnsayo(carpeta) {
  if (!existsSync(CLAVES)) salir('Falta .env.ensayo. Primero: npm run ensayo publicar');
  // Lo que ya está en el entorno le gana al archivo, así que se saca antes de leerlo.
  delete process.env.FUTSALA_MUDANZA;
  process.loadEnvFile(CLAVES);
  return {
    ...process.env,
    FUTSALA_DATOS: carpeta,
    FUTSALA_DB: join(carpeta, 'futsala.db'),
  };
}

/** Nada de esto lee ni escribe la base de esta computadora. */
function conBaseTemporal(fn) {
  const carpeta = mkdtempSync(join(tmpdir(), 'futsala-ensayo-'));
  process.on('exit', () => rmSync(carpeta, { recursive: true, force: true }));
  fn(entornoDeEnsayo(carpeta));
}

if (orden === 'publicar') {
  crearClaves();
  // Una sola línea fija, sin datos de afuera: en Windows npx solo corre dentro de una shell.
  correr('npx --yes wrangler@4 deploy --env ensayo --secrets-file .env.ensayo', [], { shell: true });
} else if (orden === 'datos') {
  conBaseTemporal((env) => {
    correr(process.execPath, ['scripts/seed.js'], { env, stdio: ['ignore', 'ignore', 'inherit'] });
    correr(process.execPath, ['scripts/nube.js', 'subir', direccion], { env });
  });
} else if (orden === 'enlace') {
  conBaseTemporal((env) => {
    correr(process.execPath, ['scripts/nube.js', 'enlace', direccion, USUARIO_FICTICIO], { env });
  });
} else {
  salir('Uso: npm run ensayo publicar | datos | enlace');
}
