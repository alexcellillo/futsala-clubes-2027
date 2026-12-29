// Código QR para la hoja impresa, hecho acá para no sumar una dependencia ni mandar la
// dirección a un servicio externo. Alcanza para un enlace corto: modo byte, corrección M
// (se lee aunque la hoja se manche un poco) y versiones 1 a 6, hasta 106 letras.

/** Por versión: bloques, datos por bloque y corrección por bloque, en bytes (nivel M). */
const VERSIONES = [null, [1, 16, 10], [1, 28, 16], [1, 44, 26], [2, 32, 18], [2, 43, 24], [4, 27, 16]];

// Cuentas en el campo GF(256) del estándar, con el polinomio 0x11d.
const EXP = [];
const LOG = [];
for (let i = 0, x = 1; i < 255; i += 1) {
  EXP[i] = x;
  LOG[x] = i;
  x = x & 0x80 ? (x << 1) ^ 0x11d : x << 1;
}
const por = (a, b) => (a && b ? EXP[(LOG[a] + LOG[b]) % 255] : 0);

function correccion(datos, largo) {
  let generador = [1];
  for (let i = 0; i < largo; i += 1) {
    const nuevo = [...generador, 0];
    generador.forEach((c, j) => { nuevo[j + 1] ^= por(c, EXP[i]); });
    generador = nuevo;
  }
  const resto = [...datos, ...new Array(largo).fill(0)];
  for (let i = 0; i < datos.length; i += 1) {
    const factor = resto[i];
    generador.forEach((c, j) => { resto[i + j] ^= por(c, factor); });
  }
  return resto.slice(datos.length);
}

function codificar(texto) {
  const bytes = [...new TextEncoder().encode(texto)];
  const version = VERSIONES.findIndex((v) => v && bytes.length + 2 <= v[0] * v[1]);
  if (version < 0) throw new Error('El texto no entra en el código QR.');
  const [bloques, porBloque, deCorreccion] = VERSIONES[version];
  const capacidad = bloques * porBloque;

  // 0100 (modo byte), el largo en 8 bits, los datos y 0000 de cierre: todo corrido medio byte.
  const medios = [4, bytes.length >> 4, bytes.length & 15, ...bytes.flatMap((b) => [b >> 4, b & 15]), 0];
  const datos = [];
  for (let i = 0; i < medios.length; i += 2) datos.push((medios[i] << 4) | medios[i + 1]);
  for (let relleno = 0xec; datos.length < capacidad; relleno ^= 0xec ^ 0x11) datos.push(relleno);

  const partes = Array.from({ length: bloques }, (_, i) => datos.slice(i * porBloque, (i + 1) * porBloque));
  const controles = partes.map((p) => correccion(p, deCorreccion));
  const intercalar = (listas) => listas[0].flatMap((_, i) => listas.map((l) => l[i]));
  return { version, mensaje: [...intercalar(partes), ...intercalar(controles)] };
}

const MASCARAS = [
  (f, c) => (f + c) % 2 === 0,
  (f) => f % 2 === 0,
  (f, c) => c % 3 === 0,
  (f, c) => (f + c) % 3 === 0,
  (f, c) => (Math.floor(f / 2) + Math.floor(c / 3)) % 2 === 0,
  (f, c) => ((f * c) % 2) + ((f * c) % 3) === 0,
  (f, c) => (((f * c) % 2) + ((f * c) % 3)) % 2 === 0,
  (f, c) => (((f + c) % 2) + ((f * c) % 3)) % 2 === 0,
];

/** Matriz de cuadraditos: true es negro. */
export function matriz(texto) {
  const { version, mensaje } = codificar(texto);
  const lado = 17 + 4 * version;
  const base = Array.from({ length: lado }, () => new Array(lado).fill(null));
  const poner = (f, c, negro) => { if (f >= 0 && c >= 0 && f < lado && c < lado) base[f][c] = negro; };

  // Los tres cuadrados grandes, con su borde blanco.
  for (const [f0, c0] of [[0, 0], [0, lado - 7], [lado - 7, 0]]) {
    for (let f = -1; f <= 7; f += 1) {
      for (let c = -1; c <= 7; c += 1) {
        const anillo = Math.max(Math.abs(f - 3), Math.abs(c - 3));
        poner(f0 + f, c0 + c, anillo !== 2 && anillo <= 3);
      }
    }
  }
  if (version > 1) {
    for (let f = -2; f <= 2; f += 1) {
      for (let c = -2; c <= 2; c += 1) poner(lado - 7 + f, lado - 7 + c, Math.max(Math.abs(f), Math.abs(c)) !== 1);
    }
  }
  for (let i = 8; i < lado - 8; i += 1) {
    base[6][i] = i % 2 === 0;
    base[i][6] = i % 2 === 0;
  }
  formato(base, 0);

  const opciones = MASCARAS.map((mascara, numero) => {
    const m = base.map((fila) => [...fila]);
    volcar(m, mensaje, mascara);
    formato(m, numero);
    return m;
  });
  return opciones.reduce((mejor, m) => (castigo(m) < castigo(mejor) ? m : mejor));
}

/** Los 15 bits que dicen el nivel de corrección (M) y la máscara, en sus dos copias. */
function formato(m, mascara) {
  let resto = mascara << 10;
  for (let i = 14; i >= 10; i -= 1) if (resto & (1 << i)) resto ^= 0x537 << (i - 10);
  const bits = ((mascara << 10) | resto) ^ 0x5412;
  const lado = m.length;
  for (let i = 0; i < 15; i += 1) {
    const negro = Boolean(bits & (1 << i));
    // Copia junto al cuadrado de arriba a la izquierda, salteando la línea de puntos.
    if (i < 8) m[i < 6 ? i : i + 1][8] = negro;
    else m[8][i === 8 ? 7 : 14 - i] = negro;
    // Copia repartida entre los otros dos.
    if (i < 8) m[8][lado - 1 - i] = negro;
    else m[lado - 15 + i][8] = negro;
  }
  m[lado - 8][8] = true;
}

/** Recorre de a dos columnas, de derecha a izquierda, subiendo y bajando. */
function volcar(m, mensaje, mascara) {
  const lado = m.length;
  let bit = 0;
  let sube = true;
  for (let derecha = lado - 1; derecha > 0; derecha -= 2) {
    if (derecha === 6) derecha -= 1;
    for (let paso = 0; paso < lado; paso += 1) {
      const f = sube ? lado - 1 - paso : paso;
      for (const c of [derecha, derecha - 1]) {
        if (m[f][c] !== null) continue;
        const valor = Boolean((mensaje[bit >> 3] ?? 0) & (0x80 >> (bit & 7)));
        m[f][c] = valor !== mascara(f, c);
        bit += 1;
      }
    }
    sube = !sube;
  }
}

/** Puntaje del estándar: cuanto menos, más fácil de leer para la cámara. */
function castigo(m) {
  const lado = m.length;
  let total = 0;
  const lineas = [...m, ...m.map((_, c) => m.map((fila) => fila[c]))].map((l) => l.map((x) => (x ? '1' : '0')).join(''));
  for (const linea of lineas) {
    for (const racha of linea.match(/0{5,}|1{5,}/g) || []) total += racha.length - 2;
    total += 40 * [...linea.matchAll(/(?=10111010000|00001011101)/g)].length;
  }
  for (let f = 0; f < lado - 1; f += 1) {
    for (let c = 0; c < lado - 1; c += 1) {
      if (m[f][c] === m[f][c + 1] && m[f][c] === m[f + 1][c] && m[f][c] === m[f + 1][c + 1]) total += 3;
    }
  }
  const negros = m.flat().filter(Boolean).length;
  return total + 10 * Math.floor(Math.abs((negros * 100) / (lado * lado) - 50) / 5);
}

/** El código como dibujo, con el margen blanco de cuatro cuadraditos que pide la cámara. */
export function dibujo(texto) {
  const m = matriz(texto);
  const lado = m.length + 8;
  const trazo = m.flatMap((fila, f) => fila.map((negro, c) => (negro ? `M${c + 4} ${f + 4}h1v1h-1z` : ''))).join('');
  return `<svg viewBox="0 0 ${lado} ${lado}" role="img" aria-label="Código QR de esta hoja" shape-rendering="crispEdges"><path fill="#fff" d="M0 0h${lado}v${lado}H0z"/><path fill="#000" d="${trazo}"/></svg>`;
}
