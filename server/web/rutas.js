import { todos, uno, enTransaccion, RUTA_DB, enLaNube } from '../db.js';
import * as auth from '../auth.js';
import { ErrorNegocio, ErrorNoEncontrado, ErrorPermiso } from '../lib/errores.js';
import { hoy, esFecha, fechaCorta, lunesDe, domingoDe, sumarDias, mesDe, ahoraLocal } from '../lib/fechas.js';
import * as entrega from '../lib/entrega.js';
import * as ensayo from '../lib/ensayo.js';

import * as usuarios from '../dominio/usuarios.js';
import * as clubes from '../dominio/clubes.js';
import * as planes from '../dominio/planes.js';
import * as reuniones from '../dominio/reuniones.js';
import * as compromisos from '../dominio/compromisos.js';
import * as reconfirmaciones from '../dominio/reconfirmaciones.js';
import * as conflictos from '../dominio/conflictos.js';
import * as accesos from '../dominio/accesos.js';
import * as ingreso from '../dominio/ingreso.js';
import * as firebase from '../lib/firebase.js';
import * as disponibilidad from '../dominio/disponibilidad.js';
import * as consultas from '../dominio/consultas.js';
import * as exportar from '../dominio/exportar.js';
import * as calendario from '../dominio/calendario.js';
import * as competencias from '../dominio/competencias.js';
import * as barrida from '../dominio/barrida.js';
import * as hojas from '../dominio/hojas.js';
import * as preguntas from '../dominio/preguntas.js';
import * as bafi from '../dominio/bafi.js';
import * as ligas from '../dominio/ligas.js';
import { IDS_UNIDADES, nombreUnidad } from '../lib/unidades.js';

import * as paginaInicio from './paginas/inicio.js';
import * as paginaClubes from './paginas/clubes.js';
import * as paginaClub from './paginas/club.js';
import * as paginaAgenda from './paginas/agenda.js';
import * as paginaCalendario from './paginas/calendario.js';
import * as paginaReunion from './paginas/reunion.js';
import * as paginaBarrida from './paginas/barrida.js';
import * as paginaBafi from './paginas/bafi.js';
import * as paginaLigas from './paginas/ligas.js';
import * as paginaCompromisos from './paginas/compromisos.js';
import * as paginaReconfirmacion from './paginas/reconfirmacion.js';
import * as paginaAdmin from './paginas/admin.js';
import * as paginaImprimir from './paginas/imprimir.js';
import * as paginaDisponibilidad from './paginas/disponibilidad.js';
import * as paginaMas from './paginas/mas.js';
import * as paginaAcerca from './paginas/acerca.js';
import * as varias from './paginas/varias.js';
import * as paginaIngreso from './paginas/ingreso.js';

const CICLO = consultas.CICLO;

/** Tabla de rutas. El primer patrón que coincide atiende el pedido. */
export const rutas = [
  ['GET', '/', verInicio],
  ['GET', '/sesion', verSesion],
  ['POST', '/sesion', pedirAcceso],
  ['GET', '/entrar/:token', verEntrar],
  ['POST', '/entrar', entrar],
  ['POST', '/sesion/salir', salir],
  ['POST', '/sesion/clave', entrarConClave],
  ['POST', '/sesion/google', entrarConGoogle],
  ['POST', '/sesion/ensayo', entrarAEnsayo],
  ['GET', '/registrarse', verRegistro],
  ['POST', '/registrarse', registrarse],
  ['GET', '/cuenta', verCuenta],
  ['POST', '/cuenta/clave', guardarClave],
  ['POST', '/cuenta/google', vincularGoogle],

  ['GET', '/clubes', verClubes],
  ['POST', '/clubes', crearClub],
  ['GET', '/clubes/:id', verClub],
  ['GET', '/clubes/:id/imprimir', imprimirClub],
  ['POST', '/clubes/:id', editarClub],
  ['POST', '/clubes/:id/contacto', editarContactoClub],
  ['POST', '/clubes/:id/plan', crearPlan],
  ['POST', '/clubes/:id/liga', decidirLiga],

  ['POST', '/planes/:id/cerrar', accionPlan(planes.cerrar)],
  ['POST', '/planes/:id/archivar', accionPlan(planes.archivar)],
  ['POST', '/planes/:id/reabrir', accionPlan(planes.reabrirPlan)],
  ['POST', '/planes/:id/detalles', agregarDisciplina],
  ['POST', '/detalles/:id', editarDisciplina],
  ['POST', '/planes/:id/reuniones', crearReunion],
  ['POST', '/planes/:id/reconfirmacion', crearReconfirmacion],

  ['GET', '/calendario', verCalendario],
  ['GET', '/calendario/nuevo', verNuevoEvento],
  ['POST', '/calendario/revista', cargarRevista],
  ['POST', '/calendario/eventos', crearEvento],
  ['GET', '/calendario/eventos/:id', verEvento],
  ['POST', '/calendario/eventos/:id', accionEvento(calendario.editar, 'Guardamos los cambios')],
  ['POST', '/calendario/eventos/:id/mover', accionEvento(calendario.mover, 'Movimos la fecha')],
  ['POST', '/calendario/eventos/:id/cancelar', accionEvento(calendario.cancelar, 'Cancelamos la fecha')],
  ['POST', '/calendario/eventos/:id/reactivar', accionEvento(calendario.reactivar, 'Reactivamos la fecha como estimativa')],

  ['GET', '/agenda', verAgenda],
  ['GET', '/ligas', verLigas],
  ['GET', '/bafi/reuniones/nueva', verNuevaDeBafi],
  ['POST', '/bafi/reuniones', crearDeBafi],
  ['GET', '/bafi/reuniones/:id', verReunionDeBafi],
  ['POST', '/bafi/reuniones/:id/agenda', accionDeBafi(bafi.editarAgenda, 'Guardamos la agenda.')],
  ['POST', '/bafi/reuniones/:id/acta', guardarActaDeBafi],
  ['POST', '/bafi/reuniones/:id/realizada', accionDeBafi(bafi.marcarRealizada, 'Marcamos la reunión como realizada.')],
  ['POST', '/bafi/reuniones/:id/cancelar', accionDeBafi(bafi.cancelar, 'Cancelamos la reunión. Queda registrada con su motivo.')],
  ['POST', '/bafi/reuniones/:id/ligas', guardarOfrecidas('bafi', '/bafi/reuniones')],
  ['GET', '/disponibilidad', verDisponibilidad],
  ['POST', '/disponibilidad/franjas', agregarFranja],
  ['POST', '/disponibilidad/franjas/:id/quitar', quitarFranja],
  ['POST', '/disponibilidad/ausencias', agregarAusencia],
  ['POST', '/disponibilidad/ausencias/:id/quitar', quitarAusencia],
  ['GET', '/reuniones/nueva', elegirClubParaAgendar],
  ['GET', '/reuniones/:id', verReunion],
  ['GET', '/reuniones/:id/imprimir', imprimirReunion],
  ['POST', '/reuniones/:id/agenda', accionReunion(reuniones.editarAgenda)],
  ['POST', '/reuniones/:id/programar', accionReunion(reuniones.programar)],
  ['POST', '/reuniones/:id/realizada', accionReunion(reuniones.marcarRealizada)],
  ['POST', '/reuniones/:id/cancelar', accionReunion(reuniones.cancelar)],
  ['POST', '/reuniones/:id/acta', guardarActa],
  ['POST', '/reuniones/:id/nota', guardarNota],
  ['POST', '/reuniones/:id/acta/enviar', accionReunion(reuniones.enviarActaARevision)],
  ['POST', '/reuniones/:id/acta/devolver', accionReunion(reuniones.devolverActa)],
  ['POST', '/reuniones/:id/acta/aprobar', accionReunion(reuniones.aprobarActa)],
  ['POST', '/reuniones/:id/acta/reabrir', accionReunion(reuniones.reabrirActa)],
  ['POST', '/reuniones/:id/compromisos', crearCompromiso],
  ['POST', '/reuniones/:id/ligas', guardarOfrecidas('liga', '/reuniones')],

  ['GET', '/compromisos', verCompromisos],
  ['POST', '/compromisos/:id', accionCompromiso(compromisos.editar)],
  ['POST', '/compromisos/:id/iniciar', accionCompromiso(compromisos.iniciar)],
  ['POST', '/compromisos/:id/cumplir', accionCompromiso(compromisos.cumplir)],
  ['POST', '/compromisos/:id/cancelar', accionCompromiso(compromisos.cancelarTarea)],

  ['GET', '/reconfirmacion', verColaReconfirmacion],
  ['GET', '/reconfirmacion/:id', verFichaReconfirmacion],
  ['POST', '/reconfirmacion/:id/contacto', accionFicha(reconfirmaciones.registrarContacto)],
  ['POST', '/reconfirmacion/:id/condicional', accionFicha(reconfirmaciones.registrarCondicional)],
  ['POST', '/reconfirmacion/:id/sin-respuesta', accionFicha(reconfirmaciones.registrarSinRespuesta)],
  ['POST', '/reconfirmacion/:id/reprogramar', reprogramarReconfirmacion],
  ['POST', '/reconfirmacion/:id/confirmar', confirmarResultado('Confirmado')],
  ['POST', '/reconfirmacion/:id/no-continua', confirmarResultado('No continua')],
  ['POST', '/reconfirmacion/:id/reabrir', accionFicha(reconfirmaciones.reabrir)],

  ['GET', '/barrida', verBarrida],
  ['GET', '/barrida/siguiente', irAlSiguiente],
  ['GET', '/barrida/clubes/:id', verClubDeBarrida],
  ['POST', '/barrida/clubes/:id', guardarEnBarrida],
  ['POST', '/barrida/clubes/:id/saltar', saltarEnBarrida],
  ['POST', '/barrida/clubes/:id/pendiente', volverAPendiente],
  ['POST', '/barrida/clubes/:id/responsable', asignarResponsable],
  ['POST', '/barrida/clubes/:id/preguntas/:detalle', responderPregunta('/barrida/clubes')],
  ['POST', '/clubes/:id/preguntas/:detalle', responderPregunta('/clubes')],
  ['POST', '/reconfirmacion/:id/preguntas/:detalle', responderPregunta('/reconfirmacion')],
  ['POST', '/barrida/rondas', abrirRonda],
  ['GET', '/barrida/rondas/:id', verRonda],
  ['POST', '/barrida/rondas/:id/cerrar', cerrarRonda],

  // El código QR de la hoja impresa apunta acá.
  ['GET', '/h', abrirHoja],
  ['GET', '/h/:codigo', abrirHoja],

  ['GET', '/historial', verHistorial],
  ['GET', '/indicadores/:clave', verIndicador],

  ['GET', '/admin', verAdmin],
  ['POST', '/admin/usuarios', crearUsuario],
  ['POST', '/admin/usuarios/:id', cambiarAcceso],
  ['POST', '/admin/usuarios/:id/acceso', generarAcceso],
  ['POST', '/admin/usuarios/:id/acceso/anular', anularAcceso],
  ['POST', '/admin/solicitudes/:id/aprobar', aprobarSolicitud],
  ['POST', '/admin/solicitudes/:id/rechazar', rechazarSolicitud],
  ['POST', '/admin/unidades/:unidad/responsables', agregarResponsable],
  ['POST', '/admin/unidades/:unidad/responsables/:id/quitar', quitarResponsable],
  ['POST', '/admin/competencias', crearCompetencia],
  ['POST', '/admin/competencias/revista', cargarCompetencias],
  ['POST', '/admin/competencias/:id', editarCompetencia],
  ['POST', '/admin/parametros', guardarParametros],
  ['POST', '/admin/conflictos/:id/resolver', resolverConflicto],

  ['GET', '/exportar', verExportar],
  ['GET', '/exportar/json', descargarJson],
  ['GET', '/exportar/csv/:tabla', descargarCsv],

  ['GET', '/mas', verMas],
  ['GET', '/acerca', verAcerca],
];

// --- Helpers comunes ---------------------------------------------------------

/** Años que se ofrecen al agendar: el del cierre y el del ciclo. */
function aniosParaAgendar() {
  const p = usuarios.parametros();
  const base = p ? p.anio_cierre : new Date().getFullYear();
  return [base, base + 1];
}

function listasDeUsuarios() {
  return {
    usuariosActivos: usuarios.activos(),
    directoresActivos: usuarios.activos('Direccion'),
  };
}

function soloLectura(ctx) {
  // Todas las pantallas de consulta exigen una sesión activa: un usuario inactivo
  // o sin identidad no accede a la información del ciclo.
  auth.exigirActivo(ctx.usuario);
}

// --- Inicio y sesión ---------------------------------------------------------

function verInicio(ctx) {
  soloLectura(ctx);
  return {
    html: paginaInicio.render({ ...ctx, datos: consultas.inicio(ctx.usuario) }),
  };
}

function verSesion(ctx) {
  const config = firebase.configuracion();
  return {
    html: varias.sesion({
      ...ctx,
      datos: {
        minutos: accesos.MINUTOS_VALIDO,
        comoLlega: entrega.comoLlega(),
        local: entrega.soloEnEstaMaquina(),
        firebase: config,
        personasDeEnsayo: ensayo.personas(ctx.req),
      },
    }),
    cookies: desafioGoogle(ctx, config),
  };
}

// --- Correo y contraseña, Google, registro y Mi cuenta -----------------------

/** La pantalla que muestra el botón de Google entrega el desafío de un solo uso. */
function desafioGoogle(ctx, config) {
  return config ? [firebase.cookieDesafio({ seguro: auth.origenDe(ctx.req).seguro })] : [];
}

function frenar(ctx) {
  if (accesos.demasiadosPedidos(procedenciaDe(ctx))) {
    throw new ErrorNegocio('Demasiados intentos seguidos. Esperá un minuto y volvé a probar.');
  }
}

function entrarComo(ctx, usuario, extra = []) {
  const hoja = hojas.destinoPendiente(auth.leerCookies(ctx.req.headers.cookie));
  return {
    redirect: hoja || '/',
    cookies: [
      auth.cookieSesion(usuario.id, { seguro: auth.origenDe(ctx.req).seguro }),
      ...(hoja ? [hojas.cookiePendienteBorrar()] : []),
      ...extra,
    ],
    aviso: { tono: 'exito', texto: `Entraste como ${usuario.nombre}.` },
  };
}

/** Solo existe en el sitio de ensayo, con personas ficticias (ver lib/ensayo.js). */
function entrarAEnsayo(ctx) {
  return entrarComo(ctx, ensayo.elegir(ctx.req, ctx.cuerpo.usuario_id));
}

function entrarConClave(ctx) {
  frenar(ctx);
  return entrarComo(ctx, ingreso.ingresarConClave(ctx.cuerpo));
}

/** Verifica el token de Google y que sea posterior al desafío que entregó esta pantalla. */
async function identidadGoogle(ctx) {
  const config = firebase.configuracion();
  if (!config) throw new ErrorNegocio('El ingreso con Google no está habilitado.');
  frenar(ctx);
  const identidad = await firebase.verificarToken(ctx.cuerpo.credencial, config.projectId);
  if (!identidad || !firebase.desafioCumplido(auth.leerCookies(ctx.req.headers.cookie), identidad)) {
    throw new ErrorNegocio('No se pudo verificar tu ingreso con Google.', {
      ayuda: 'Volvé a cargar la pantalla e intentá de nuevo.',
    });
  }
  return identidad;
}

async function entrarConGoogle(ctx) {
  const resultado = ingreso.ingresarConGoogle(await identidadGoogle(ctx));
  if (resultado.pendiente) {
    return {
      redirect: '/sesion',
      cookies: [firebase.cookieDesafioBorrar()],
      aviso: {
        tono: 'info',
        texto: 'Recibimos tu solicitud de acceso.',
        ayuda: 'Dirección tiene que aprobarla y asignarte un rol. Después entrás con el mismo botón de Google.',
      },
    };
  }
  return entrarComo(ctx, resultado.usuario, [firebase.cookieDesafioBorrar()]);
}

function verRegistro(ctx) {
  if (ctx.usuario) return { redirect: '/cuenta' };
  const config = firebase.configuracion();
  return { html: paginaIngreso.registro({ ...ctx, datos: { firebase: config } }), cookies: desafioGoogle(ctx, config) };
}

function registrarse(ctx) {
  frenar(ctx);
  ingreso.registrarse(ctx.cuerpo);
  return {
    redirect: '/sesion',
    aviso: {
      tono: 'exito',
      texto: 'Creamos tu cuenta. Queda pendiente hasta que Dirección la apruebe.',
      ayuda: 'Cuando la aprueben, entrás con tu correo y contraseña.',
    },
  };
}

function verCuenta(ctx) {
  auth.exigirActivo(ctx.usuario);
  const config = firebase.configuracion();
  return {
    html: paginaIngreso.cuenta({
      ...ctx,
      datos: { tieneClave: !!ctx.usuario.clave_hash, tieneGoogle: !!ctx.usuario.google_sub, firebase: config },
    }),
    cookies: ctx.usuario.google_sub ? [] : desafioGoogle(ctx, config),
  };
}

function guardarClave(ctx) {
  const tenia = !!ctx.usuario?.clave_hash;
  ingreso.cambiarClave(ctx.usuario, ctx.cuerpo);
  return { redirect: '/cuenta', aviso: { tono: 'exito', texto: tenia ? 'Cambiamos tu contraseña.' : 'Creamos tu contraseña.' } };
}

async function vincularGoogle(ctx) {
  auth.exigirActivo(ctx.usuario);
  ingreso.vincularGoogle(ctx.usuario, await identidadGoogle(ctx), ctx.cuerpo.clave);
  return {
    redirect: '/cuenta',
    cookies: [firebase.cookieDesafioBorrar()],
    aviso: { tono: 'exito', texto: 'Vinculamos tu cuenta Google. Ya podés entrar con el botón de Google.' },
  };
}

/**
 * Alguien pide su enlace. La respuesta es siempre la misma, exista o no ese correo: si
 * contestara distinto, esta pantalla serviría para averiguar quién tiene cuenta.
 */
function pedirAcceso(ctx) {
  // Mismo texto que cuando el correo no existe: quien golpea la pantalla no se entera de
  // nada, ni de que existe un límite.
  if (accesos.demasiadosPedidos(procedenciaDe(ctx))) {
    return { redirect: '/sesion', aviso: { tono: 'info', texto: respuestaDePedido(), ayuda: entrega.comoLlega() } };
  }
  const pedido = accesos.solicitar(ctx.cuerpo.email);
  if (pedido) {
    entrega.entregar({
      usuario: pedido.usuario,
      enlace: accesos.enlaceDe(pedido.token, baseDe(ctx)),
      expiraEn: pedido.expiraEn,
    });
  }
  return {
    redirect: '/sesion',
    aviso: {
      tono: 'info',
      texto: respuestaDePedido(),
      ayuda: entrega.comoLlega(),
    },
  };
}

function verEntrar(ctx) {
  const token = ctx.params.token;
  return {
    html: varias.entrar({
      ...ctx,
      datos: { token, valido: accesos.leer(token), minutos: accesos.MINUTOS_VALIDO },
    }),
  };
}

function entrar(ctx) {
  return entrarComo(ctx, accesos.usar(ctx.cuerpo.token));
}

function salir() {
  return { redirect: '/sesion', cookies: [auth.cookieSalir()], aviso: { tono: 'info', texto: 'Cerraste la sesión.' } };
}

/** Lo único que contesta la pantalla de acceso, pase lo que pase del otro lado. */
function respuestaDePedido() {
  return 'Listo. Si ese correo es de alguien del equipo, su enlace ya está generado.';
}

/**
 * De dónde viene el pedido, para contarlos. Detrás de un proxy la dirección del socket
 * es la del proxy y sería la misma para todos, así que ahí se usa la que el proxy
 * informa; se le cree solo porque se declaró que hay uno.
 */
function procedenciaDe(ctx) {
  if (process.env.FUTSALA_PROXY === '1') {
    const cabeceras = ctx.req?.headers || {};
    // Cloudflare pone la dirección real en CF-Connecting-IP, y a diferencia de
    // X-Forwarded-For no se le puede agregar nada por delante: la reescribe siempre.
    const deCloudflare = String(cabeceras['cf-connecting-ip'] || '').trim();
    if (deCloudflare) return deCloudflare;
    const reenviada = String(cabeceras['x-forwarded-for'] || '').split(',')[0].trim();
    if (reenviada) return reenviada;
  }
  return ctx.req?.socket?.remoteAddress || 'desconocida';
}

/** De dónde cuelga el enlace que se le pasa a la persona. */
function baseDe(ctx) {
  if (!ctx.req) return `http://localhost:${process.env.PORT || 4310}`;
  return auth.origenDe(ctx.req).base;
}

// --- Clubes ------------------------------------------------------------------

/** Una página se recorre en pocas pantallas de teléfono; con los 245 clubes juntos eran 48. */
const CLUBES_POR_PAGINA = 20;

/** Qué página mostrar: si piden una que no existe, la más cercana. */
function paginaPedida(ctx, total, porPagina) {
  const paginas = Math.max(1, Math.ceil(total / porPagina));
  const numero = Math.min(paginas, Math.max(1, Number.parseInt(ctx.query.get('pagina'), 10) || 1));
  return { numero, paginas };
}

function verClubes(ctx) {
  soloLectura(ctx);
  const busqueda = ctx.query.get('q') || '';
  const estado = ctx.query.get('estado') || '';
  const prioridad = ctx.query.get('prioridad') || '';
  const avance = ctx.query.get('avance') || '';
  const responsable = ctx.query.get('responsable') || '';
  const orden = ctx.query.get('orden') || 'pendiente';
  const lista = clubes.listar({ busqueda, estado, anioObjetivo: CICLO, prioridad, avance, responsable, orden });
  const { numero, paginas } = paginaPedida(ctx, lista.length, CLUBES_POR_PAGINA);
  return {
    html: paginaClubes.render({
      ...ctx,
      datos: {
        clubes: lista.slice((numero - 1) * CLUBES_POR_PAGINA, numero * CLUBES_POR_PAGINA),
        total: lista.length,
        desde: (numero - 1) * CLUBES_POR_PAGINA + 1,
        numero,
        paginas,
        busqueda,
        estado,
        prioridad,
        avance,
        responsable,
        orden,
        avances: clubes.AVANCES,
        ...listasDeUsuarios(),
      },
    }),
  };
}

function crearClub(ctx) {
  const club = clubes.crear(ctx.usuario, ctx.cuerpo);
  const parecidos = clubes.similares(club.nombre, club.id);
  return {
    redirect: `/clubes/${club.id}`,
    aviso: {
      tono: parecidos.length > 0 ? 'aviso' : 'exito',
      texto: `Creaste ${club.nombre}.`,
      ayuda:
        parecidos.length > 0
          ? `Atención: hay ${parecidos.length} club(es) con nombre parecido. Revisá que no sea un duplicado.`
          : 'Ahora podés crear su plan del ciclo 2026/2027.',
    },
  };
}

function verClub(ctx) {
  soloLectura(ctx);
  const datos = consultas.fichaClub(ctx.params.id, CICLO);
  if (!datos) throw new ErrorNoEncontrado('Ese club no existe.');
  return {
    html: paginaClub.render({
      ...ctx,
      datos: {
        ...datos,
        preguntas: preguntas.dePlan(datos.plan?.id),
        puedeResponder: barrida.puedeTrabajar(ctx.usuario, datos.club),
        ...listasDeUsuarios(),
        personas: nombresDelHistorial(),
        similares: clubes.similares(datos.club.nombre, datos.club.id),
        aniosAgenda: aniosParaAgendar(),
        ventana: reconfirmaciones.ventana(),
      },
    }),
  };
}

/** La hoja de la próxima reunión del club; sin reunión, sale sin código. */
function imprimirClub(ctx) {
  soloLectura(ctx);
  const club = clubes.exigir(ctx.params.id);
  const plan = planes.porClub(club.id, CICLO);
  const proxima = plan
    ? uno(
        `SELECT id FROM reunion WHERE plan_id = ? AND estado IN ('Borrador','Programada')
         ORDER BY IFNULL(inicio, creado_en) LIMIT 1`,
        plan.id,
      )
    : null;
  return hojaDe(ctx, { club, plan, reunion: proxima && reuniones.conContexto(proxima.id) });
}

function imprimirReunion(ctx) {
  soloLectura(ctx);
  const reunion = reuniones.conContexto(ctx.params.id);
  if (!reunion) throw new ErrorNoEncontrado('Esa reunión no existe.');
  return hojaDe(ctx, { club: clubes.exigir(reunion.club_id), plan: planes.obtener(reunion.plan_id), reunion });
}

/** Hoja de una carilla para llevar a la reunión: se imprime o se guarda como PDF. */
function hojaDe(ctx, { club, plan, reunion }) {
  const codigo = reunion ? hojas.codigoDe(reunion.id) : null;
  return {
    html: paginaImprimir.render({
      datos: {
        club,
        plan,
        detalles: plan ? planes.detalles(plan.id) : [],
        reunion,
        ventana: reconfirmaciones.ventana(),
        codigo,
        qr: codigo ? `${baseDe(ctx)}/h/${codigo}` : null,
      },
    }),
  };
}

/** Del código de la hoja al acta de su reunión. Sirve el QR y también escribirlo a mano. */
function abrirHoja(ctx) {
  const codigo = ctx.params.codigo ?? ctx.query.get('codigo');
  if (!ctx.usuario && codigo) {
    // No se dice si el código existe: eso se ve recién con la sesión iniciada.
    const pendiente = hojas.cookiePendiente(codigo, { seguro: auth.origenDe(ctx.req).seguro });
    return {
      redirect: '/sesion',
      cookies: pendiente ? [pendiente] : [],
      aviso: {
        tono: 'info',
        texto: 'Ingresá para abrir la hoja.',
        ayuda: pendiente ? 'Apenas entres, te llevamos a la reunión.' : null,
      },
    };
  }
  soloLectura(ctx);
  if (!codigo) return { html: varias.buscarHoja(ctx) };
  return { redirect: `/reuniones/${hojas.reunionDe(codigo).id}#acta` };
}

function editarClub(ctx) {
  const club = clubes.editar(ctx.usuario, ctx.params.id, ctx.cuerpo);
  return { redirect: `/clubes/${club.id}`, aviso: { tono: 'exito', texto: 'Guardamos los datos del club.' } };
}

function editarContactoClub(ctx) {
  const club = clubes.editarContacto(ctx.usuario, ctx.params.id, ctx.cuerpo);
  return { redirect: `/clubes/${club.id}`, aviso: { tono: 'exito', texto: 'Guardamos el contacto del club.' } };
}

function crearPlan(ctx) {
  const plan = planes.crear(ctx.usuario, ctx.params.id, ctx.cuerpo);
  return {
    redirect: `/clubes/${plan.club_id}`,
    aviso: {
      tono: 'exito',
      texto: `Creaste el plan ${plan.anio_cierre}/${plan.anio_objetivo}.`,
      ayuda: 'El club y los años ya quedaron fijos: la base no permite cambiarlos.',
    },
  };
}

// --- Plan --------------------------------------------------------------------

function accionPlan(operacion) {
  return (ctx) => {
    const plan = operacion(ctx.usuario, ctx.params.id, ctx.cuerpo);
    return {
      redirect: `/clubes/${plan.club_id}`,
      aviso: { tono: 'exito', texto: mensajeDeEstado(plan) },
    };
  };
}

function mensajeDeEstado(plan) {
  if (plan.estado === 'Cerrada') return 'Cerramos el plan. Su contenido queda bloqueado.';
  if (plan.estado === 'Archivada') return 'Archivamos el plan: sale de los indicadores del ciclo.';
  return 'Guardamos el cambio.';
}

function agregarDisciplina(ctx) {
  const detalle = planes.agregarDisciplina(ctx.usuario, ctx.params.id, ctx.cuerpo);
  const plan = planes.exigir(detalle.plan_id);
  return {
    redirect: `/clubes/${plan.club_id}#tiras`,
    aviso: { tono: 'exito', texto: `Agregamos la disciplina ${detalle.disciplina}.` },
  };
}

function editarDisciplina(ctx) {
  const detalle = planes.editarDisciplina(ctx.usuario, ctx.params.id, ctx.cuerpo);
  const plan = planes.exigir(detalle.plan_id);
  return {
    redirect: `/clubes/${plan.club_id}#tiras`,
    aviso: { tono: 'exito', texto: `Guardamos ${detalle.disciplina}.` },
  };
}

// --- Reuniones y actas -------------------------------------------------------

function crearReunion(ctx) {
  const reunion = reuniones.crear(ctx.usuario, ctx.params.id, ctx.cuerpo);
  const cruces = reuniones.superposiciones({ ...reunion, exceptoId: reunion.id });
  const fueraDeHorario = disponibilidad.avisoDeAgenda(reunion);
  const alertas = [
    fueraDeHorario,
    cruces.length > 0 ? 'Se superpone con otra reunión que comparte personas.' : null,
  ].filter(Boolean);
  return {
    redirect: `/reuniones/${reunion.id}`,
    aviso: {
      tono: alertas.length > 0 ? 'aviso' : 'exito',
      texto: 'Creamos la reunión en borrador.',
      ayuda: alertas.length > 0 ? `${alertas.join(' · ')} Se guardó igual.` : 'Revisá los datos y programala.',
    },
  };
}

function guardarNota(ctx) {
  const reunion = reuniones.guardarNota(ctx.usuario, ctx.params.id, ctx.cuerpo);
  // Se anota desde los dos lados: desde la ficha del club y desde la reunión. Se vuelve
  // a donde estaba quien escribió, y el club sale del plan, no del formulario.
  const plan = planes.exigir(reunion.plan_id);
  return {
    redirect:
      String(ctx.cuerpo.volver_a || '') === 'club'
        ? `/clubes/${plan.club_id}#reuniones`
        : `/reuniones/${reunion.id}`,
    aviso: { tono: 'exito', texto: reunion.nota ? 'Guardamos la observación.' : 'Borramos la observación.' },
  };
}

/**
 * El acta se guarda entera de una vez: lo que se conversó y lo que se acordó con cada
 * disciplina son el mismo documento y el mismo formulario. Van en una transacción: o
 * entra todo o no entra nada, para que no quede un acta a medias.
 */
function guardarActa(ctx) {
  const { reunion, cambiadas } = enTransaccion(() => {
    const guardada = reuniones.guardarActa(ctx.usuario, ctx.params.id, ctx.cuerpo);
    const acuerdos = reuniones.guardarAcuerdos(ctx.usuario, ctx.params.id, ctx.cuerpo);
    return { reunion: guardada, cambiadas: acuerdos.cambiadas };
  });
  const siguiente = seguirConElActa(ctx, { realizada: reuniones.marcarRealizada, enviar: reuniones.enviarActaARevision });
  if (siguiente) return { redirect: `/reuniones/${reunion.id}#acta`, aviso: siguiente };
  return {
    redirect: `/reuniones/${reunion.id}#acta`,
    aviso: {
      tono: 'exito',
      texto: 'Guardamos el acta.',
      ayuda:
        cambiadas > 0
          ? `Lo acordado quedó registrado en ${cambiadas} disciplina(s) y se ve en la ficha del club.`
          : null,
    },
  };
}

/**
 * Los botones del acta que además hacen algo: primero se guarda lo escrito, siempre, y
 * después se intenta el paso. Si falta un dato, lo escrito ya quedó guardado.
 */
function seguirConElActa(ctx, pasos) {
  const paso = Object.hasOwn(pasos, ctx.cuerpo.luego || '') ? pasos[ctx.cuerpo.luego] : null;
  if (!paso) return null;
  try {
    paso(ctx.usuario, ctx.params.id);
  } catch (error) {
    if (!(error instanceof ErrorNegocio)) throw error;
    return { tono: 'aviso', texto: `Guardamos lo que escribiste. ${error.message}` };
  }
  return {
    tono: 'exito',
    texto:
      ctx.cuerpo.luego === 'enviar'
        ? 'Guardamos el acta y la enviamos a revisión de Dirección.'
        : 'Guardamos el acta y marcamos la reunión como realizada.',
  };
}

function guardarActaDeBafi(ctx) {
  const reunion = bafi.guardarActa(ctx.usuario, ctx.params.id, ctx.cuerpo);
  return {
    redirect: `/bafi/reuniones/${reunion.id}#acta`,
    aviso: seguirConElActa(ctx, { realizada: bafi.marcarRealizada }) || { tono: 'exito', texto: 'Guardamos el acta.' },
  };
}

function verReunion(ctx) {
  soloLectura(ctx);
  const reunion = reuniones.conContexto(ctx.params.id);
  if (!reunion) throw new ErrorNoEncontrado('Esa reunión no existe.');
  const esDireccion = auth.esDireccion(ctx.usuario);
  return {
    html: paginaReunion.render({
      ...ctx,
      datos: {
        reunion,
        compromisos: compromisos.porReunion(reunion.id),
        // Todas las disciplinas del plan, en el orden de la planilla: el acta se completa
        // recorriéndolas, no buscando las que alguien vinculó antes.
        disciplinas: reuniones.disciplinasParaActa(reunion.id),
        dudosas: preguntas.dudosas(reunion.plan_id),
        puedeEditarActa: reuniones.puedeEditarActa(ctx.usuario, reunion),
        puedeCrearCompromisos:
          esDireccion ||
          (auth.esAyudante(ctx.usuario) &&
            reunion.acta_responsable_id === ctx.usuario.id &&
            reunion.acta_estado !== 'Validada'),
        // Los ayudantes agendan y coordinan; la aprobación del acta sigue siendo de Dirección.
        puedeAgendar: auth.puedeEscribir(ctx.usuario),
        aniosAgenda: aniosParaAgendar(),
        avisoDisponibilidad: disponibilidad.avisoDeAgenda(reunion),
        franjasDirector: reunion.director1_id ? disponibilidad.franjasDe(reunion.director1_id) : [],
        plan: planes.obtener(reunion.plan_id),
        esDireccion,
        superposiciones: reuniones.superposiciones({ ...reunion, exceptoId: reunion.id }),
        ofrecidas: ligas.ofrecidasEn('liga', reunion.id),
        ...listasDeUsuarios(),
      },
    }),
  };
}

function verDisponibilidad(ctx) {
  soloLectura(ctx);
  return {
    html: paginaDisponibilidad.render({ ...ctx, datos: { agendas: disponibilidad.porDireccion() } }),
  };
}

function agregarFranja(ctx) {
  const franja = disponibilidad.agregarFranja(ctx.usuario, ctx.cuerpo);
  return {
    redirect: '/disponibilidad',
    aviso: {
      tono: 'exito',
      texto: `Agregaste los ${disponibilidad.nombreDia(franja.dia_semana).toLowerCase()} de ${franja.desde} a ${franja.hasta}.`,
    },
  };
}

function quitarFranja(ctx) {
  disponibilidad.quitarFranja(ctx.usuario, ctx.params.id);
  return { redirect: '/disponibilidad', aviso: { tono: 'info', texto: 'Quitamos ese horario.' } };
}

function agregarAusencia(ctx) {
  disponibilidad.agregarAusencia(ctx.usuario, ctx.cuerpo);
  return {
    redirect: '/disponibilidad',
    aviso: { tono: 'exito', texto: 'Anotamos que no estás en esas fechas.' },
  };
}

function quitarAusencia(ctx) {
  disponibilidad.quitarAusencia(ctx.usuario, ctx.params.id);
  return { redirect: '/disponibilidad', aviso: { tono: 'info', texto: 'Quitamos esa ausencia.' } };
}

/**
 * Rangos que se eligen con un clic, en lugar de escribir dos fechas. El rango se
 * resuelve acá y no en la pantalla, para que el enlace que se comparte diga qué días
 * incluye y siga queriendo decir lo mismo mañana.
 */
function rangoRapido(nombre) {
  const h = hoy();
  switch (nombre) {
    case 'hoy':
      return { desde: h, hasta: h };
    case 'semana':
      return { desde: lunesDe(h), hasta: domingoDe(h) };
    case 'proxima':
      return { desde: sumarDias(lunesDe(h), 7), hasta: sumarDias(domingoDe(h), 7) };
    case 'mes':
      return mesDe(h);
    case 'porvenir':
      return { desde: h, hasta: null };
    default:
      return { desde: null, hasta: null };
  }
}

const VISTAS_AGENDA = ['dia', 'semana', 'persona', 'club'];

/** Cuántas reuniones no canceladas tiene cada agenda en la semana en curso. */
function reunionesDeLaSemana() {
  const semana = rangoRapido('semana');
  const vivas = (lista) => lista.filter((m) => m.estado !== 'Cancelada').length;
  return { futsala: vivas(reuniones.agenda(semana)), bafi: vivas(bafi.agenda(semana)) };
}

function verEntradaDeAgenda(ctx) {
  const proximas = [...reuniones.agenda({ desde: hoy() }), ...bafi.agenda({ desde: hoy() })]
    .filter((m) => m.estado === 'Programada')
    .sort((a, b) => a.inicio.localeCompare(b.inicio))
    .slice(0, 10);
  return {
    html: paginaAgenda.entrada({
      ...ctx,
      datos: { proximas, porSemana: reunionesDeLaSemana(), hoy: hoy(), ahora: ahoraLocal() },
    }),
  };
}

/**
 * Sin nada en la dirección se eligen los logos. Con filtros y sin liga es Futsala, para que
 * sigan sirviendo los enlaces guardados de antes de que hubiera dos agendas.
 */
function verAgenda(ctx) {
  soloLectura(ctx);
  if (ctx.query.size === 0) return verEntradaDeAgenda(ctx);
  const liga = ctx.query.get('liga') === 'bafi' ? 'bafi' : 'futsala';
  const agenda = liga === 'bafi' ? bafi : reuniones;
  const rango = ctx.query.get('rango') || '';
  const porRango = rangoRapido(rango);
  // Un rango rápido manda sobre las fechas sueltas: es lo último que tocó quien mira.
  const desde = (rango ? porRango.desde : ctx.query.get('desde')) || null;
  const hasta = (rango ? porRango.hasta : ctx.query.get('hasta')) || null;
  const estado = ctx.query.get('estado') || '';
  const persona = ctx.query.get('persona') || '';
  const clubId = ctx.query.get('club') || '';
  const modalidad = ctx.query.get('modalidad') || '';
  const pendientesDeActa = ctx.query.get('pendientes') === '1';
  const vista = VISTAS_AGENDA.includes(ctx.query.get('vista')) ? ctx.query.get('vista') : 'dia';
  const lista = agenda.agenda({ desde, hasta, estado, persona, clubId, modalidad, pendientesDeActa });

  // Avisos de superposición: pares de reuniones no canceladas que se cruzan y
  // comparten alguna persona. Es un aviso, no una validación que bloquee.
  const cruces = [];
  for (let i = 0; i < lista.length; i += 1) {
    for (let j = i + 1; j < lista.length; j += 1) {
      const a = lista[i];
      const b = lista[j];
      if (a.estado === 'Cancelada' || b.estado === 'Cancelada') continue;
      if (!a.inicio || !a.fin || !b.inicio || !b.fin) continue;
      if (!(a.inicio < b.fin && a.fin > b.inicio)) continue;
      const personasA = [a.director1_id, a.director2_id, a.acta_responsable_id].filter(Boolean);
      const personasB = [b.director1_id, b.director2_id, b.acta_responsable_id];
      if (personasA.some((persona) => personasB.includes(persona))) cruces.push({ a, b });
    }
  }

  return {
    html: paginaAgenda.render({
      ...ctx,
      datos: {
        reuniones: lista,
        desde: desde || '',
        hasta: hasta || '',
        estado,
        persona,
        clubId,
        modalidad,
        pendientesDeActa,
        rango,
        vista,
        cruces,
        clubesConReuniones: agenda.clubesConReuniones(),
        liga,
        porSemana: reunionesDeLaSemana(),
        hoy: hoy(),
        ahora: ahoraLocal(),
        ...listasDeUsuarios(),
      },
    }),
  };
}

/** En Futsala la reunión cuelga del plan del club: acá se elige el club y se sigue en su ficha. */
function elegirClubParaAgendar(ctx) {
  soloLectura(ctx);
  auth.exigirEscritura(ctx.usuario, 'agendar reuniones');
  const elegido = ctx.query.get('club');
  if (elegido) return { redirect: `/clubes/${clubes.exigir(elegido).id}#agendar` };
  return {
    html: paginaAgenda.elegirClub({
      ...ctx,
      datos: { clubes: todos('SELECT id, nombre FROM club WHERE activo = 1 ORDER BY nombre') },
    }),
  };
}

// --- BAFI y liga de cada club ------------------------------------------------

function alertasDeBafi(reunion) {
  return [
    disponibilidad.avisoDeAgenda(reunion),
    reuniones.superposiciones({ ...reunion, exceptoId: reunion.id }).length > 0
      ? 'Se superpone con otra reunión que comparte personas.'
      : null,
  ].filter(Boolean);
}

function verNuevaDeBafi(ctx) {
  soloLectura(ctx);
  auth.exigirEscritura(ctx.usuario, 'agendar reuniones');
  return {
    html: paginaBafi.nueva({
      ...ctx,
      datos: {
        clubId: ctx.query.get('club') || '',
        clubes: todos('SELECT id, nombre FROM club WHERE activo = 1 ORDER BY nombre'),
        esDireccion: auth.esDireccion(ctx.usuario),
        aniosAgenda: aniosParaAgendar(),
        ...listasDeUsuarios(),
      },
    }),
  };
}

function crearDeBafi(ctx) {
  const reunion = bafi.crear(ctx.usuario, ctx.cuerpo);
  return respuestaDeBafi(reunion, 'La reunión de BAFI quedó programada.');
}

function respuestaDeBafi(reunion, texto, ancla = '') {
  const alertas = reunion.estado === 'Programada' ? alertasDeBafi(reunion) : [];
  return {
    redirect: `/bafi/reuniones/${reunion.id}${ancla}`,
    aviso: {
      tono: alertas.length > 0 ? 'aviso' : 'exito',
      texto,
      ayuda: alertas.length > 0 ? `${alertas.join(' · ')} Se guardó igual.` : null,
    },
  };
}

function accionDeBafi(operacion, texto, ancla = '') {
  return (ctx) => respuestaDeBafi(operacion(ctx.usuario, ctx.params.id, ctx.cuerpo), texto, ancla);
}

function verReunionDeBafi(ctx) {
  soloLectura(ctx);
  const reunion = bafi.conContexto(ctx.params.id);
  if (!reunion) throw new ErrorNoEncontrado('Esa reunión de BAFI no existe.');
  return {
    html: paginaBafi.reunion({
      ...ctx,
      datos: {
        reunion,
        puedeEscribir: auth.puedeEscribir(ctx.usuario),
        superposiciones:
          reunion.estado === 'Programada' ? reuniones.superposiciones({ ...reunion, exceptoId: reunion.id }) : [],
        ofrecidas: ligas.ofrecidasEn('bafi', reunion.id),
        aniosAgenda: aniosParaAgendar(),
        ...listasDeUsuarios(),
      },
    }),
  };
}

function guardarOfrecidas(agenda, base) {
  return (ctx) => {
    const cambios = ligas.guardarOfrecidas(ctx.usuario, agenda, ctx.params.id, ctx.cuerpo);
    return {
      redirect: `${base}/${ctx.params.id}#ligas`,
      aviso: { tono: 'exito', texto: cambios > 0 ? 'Quedó anotado en la ficha del club.' : 'No había nada para cambiar.' },
    };
  };
}

function decidirLiga(ctx) {
  const cambios = ligas.decidir(ctx.usuario, ctx.params.id, ctx.cuerpo);
  return {
    redirect: `/clubes/${ctx.params.id}#liga`,
    aviso: { tono: 'exito', texto: cambios > 0 ? 'Guardamos la liga del club.' : 'No había nada para cambiar.' },
  };
}

function verLigas(ctx) {
  soloLectura(ctx);
  return { html: paginaLigas.render({ ...ctx, datos: ligas.panorama() }) };
}

function accionReunion(operacion) {
  return (ctx) => {
    const reunion = operacion(ctx.usuario, ctx.params.id, ctx.cuerpo);
    const fueraDeHorario =
      reunion.estado === 'Programada' || reunion.estado === 'Borrador'
        ? disponibilidad.avisoDeAgenda(reunion)
        : null;
    return {
      redirect: `/reuniones/${reunion.id}`,
      aviso: {
        tono: fueraDeHorario ? 'aviso' : 'exito',
        texto: mensajeDeReunion(reunion),
        ayuda: fueraDeHorario ? `${fueraDeHorario}. Se guardó igual.` : null,
      },
    };
  };
}

function mensajeDeReunion(reunion) {
  if (reunion.acta_estado === 'Validada') return 'Aprobamos el acta. Su contenido y lo acordado que respalda quedan bloqueados.';
  if (reunion.acta_estado === 'Para revisar') return 'Enviamos el acta a revisión de Dirección.';
  if (reunion.estado === 'Cancelada') return 'Cancelamos la reunión. Queda registrada con su motivo.';
  if (reunion.estado === 'Realizada') return 'Marcamos la reunión como realizada.';
  if (reunion.estado === 'Programada') return 'La reunión quedó programada.';
  return 'Guardamos los cambios.';
}

function crearCompromiso(ctx) {
  const tarea = compromisos.crear(ctx.usuario, ctx.params.id, ctx.cuerpo);
  return {
    redirect: `/reuniones/${tarea.reunion_id}#compromisos`,
    aviso: { tono: 'exito', texto: 'Agregamos el compromiso.' },
  };
}

// --- Compromisos -------------------------------------------------------------

function verCompromisos(ctx) {
  soloLectura(ctx);
  const filtro = ctx.query.get('filtro') || 'abiertos';
  const soloMias = ctx.query.get('mias') === '1';
  const tareas = compromisos.listar({
    filtro,
    responsableId: soloMias ? ctx.usuario.id : null,
  });
  const permisos = {};
  for (const tarea of tareas) permisos[tarea.id] = compromisos.puedeEditar(ctx.usuario, tarea);
  return {
    html: paginaCompromisos.render({
      ...ctx,
      datos: { tareas, filtro, soloMias, permisos, hoy: hoy(), ...listasDeUsuarios() },
    }),
  };
}

function accionCompromiso(operacion) {
  return (ctx) => {
    const tarea = operacion(ctx.usuario, ctx.params.id, ctx.cuerpo);
    return {
      redirect: `/compromisos#tarea-${tarea.id}`,
      aviso: { tono: 'exito', texto: 'Guardamos el compromiso.' },
    };
  };
}

// --- Reconfirmación ----------------------------------------------------------

function crearReconfirmacion(ctx) {
  const ficha = reconfirmaciones.crear(ctx.usuario, ctx.params.id, ctx.cuerpo);
  return {
    redirect: `/reconfirmacion/${ficha.id}`,
    aviso: { tono: 'exito', texto: 'Abrimos la ficha de reconfirmación.', ayuda: 'Hay una sola ficha final por plan.' },
  };
}

function verColaReconfirmacion(ctx) {
  soloLectura(ctx);
  const filtro = ctx.query.get('filtro') || 'abiertas';
  const ventana = reconfirmaciones.ventana();
  return {
    html: paginaReconfirmacion.renderCola({
      ...ctx,
      datos: {
        fichas: reconfirmaciones.cola({ filtro }),
        filtro,
        ventana,
        dentroDeVentana: hoy() >= ventana.inicio && hoy() <= ventana.fin,
      },
    }),
  };
}

function verFichaReconfirmacion(ctx) {
  soloLectura(ctx);
  const ficha = reconfirmaciones.obtener(ctx.params.id);
  if (!ficha) throw new ErrorNoEncontrado('Esa ficha no existe.');
  return {
    html: paginaReconfirmacion.renderFicha({
      ...ctx,
      datos: {
        ficha,
        detalles: planes.detalles(ficha.plan_id),
        preguntas: preguntas.dePlan(ficha.plan_id),
        puedeResponder: barrida.puedeTrabajar(ctx.usuario, clubes.exigir(ficha.club_id)),
        esDireccion: auth.esDireccion(ctx.usuario),
        faltantes: reconfirmaciones.faltantesParaConfirmar(ficha.plan_id),
        ventana: reconfirmaciones.ventana(),
        historial: todos(
          `SELECT h.*, u.nombre AS actor_nombre FROM historial h
           LEFT JOIN usuario u ON u.id = h.actor_id
           WHERE h.reconfirmacion_id = ? ORDER BY h.ocurrido_en DESC`,
          ficha.id,
        ),
      },
    }),
  };
}

function accionFicha(operacion) {
  return (ctx) => {
    const ficha = operacion(ctx.usuario, ctx.params.id, ctx.cuerpo);
    return {
      redirect: `/reconfirmacion/${ficha.id}`,
      aviso: { tono: 'exito', texto: mensajeDeFicha(ficha) },
    };
  };
}

function reprogramarReconfirmacion(ctx) {
  const ficha = reconfirmaciones.reprogramar(ctx.usuario, ctx.params.id, ctx.cuerpo);
  return {
    redirect: `/reconfirmacion/${ficha.id}`,
    aviso: {
      tono: 'exito',
      texto: `Corrimos la reconfirmación al ${fechaCorta(ficha.fecha_prevista)}.`,
      ayuda: 'El cambio queda en el historial de la ficha.',
    },
  };
}

function mensajeDeFicha(ficha) {
  if (ficha.estado === 'Confirmado') return 'Registramos la confirmación con su sello de aprobación.';
  if (ficha.estado === 'No continua') return 'Registramos que el club no continúa, con su sello de aprobación.';
  if (ficha.estado === 'Condicional') return 'Registramos la respuesta condicional. El caso sigue abierto.';
  if (ficha.estado === 'Sin respuesta') return 'Registramos el intento sin respuesta. El caso sigue abierto.';
  if (ficha.estado === 'Contactado') return 'Registramos el contacto.';
  return 'Guardamos la ficha.';
}

function confirmarResultado(resultado) {
  return (ctx) => {
    const ficha = reconfirmaciones.validarResultado(ctx.usuario, ctx.params.id, resultado, ctx.cuerpo);
    return {
      redirect: `/reconfirmacion/${ficha.id}`,
      aviso: { tono: 'exito', texto: mensajeDeFicha(ficha) },
    };
  };
}

// --- Barrida de clubes -------------------------------------------------------

const FILTROS_BARRIDA = ['ver', 'lista', 'responsable', 'q'];

/** Los filtros viajan de un club al siguiente: se recorre lo que se eligió en el tablero. */
function filtrosDeBarrida(parametros) {
  const f = Object.fromEntries(FILTROS_BARRIDA.map((c) => [c, parametros.get(c) || '']));
  return { filtros: { ver: f.ver || 'pendientes', lista: f.lista, responsable: f.responsable, busqueda: f.q }, direccion: f };
}

function conFiltros(ruta, valores, extra = {}) {
  const q = new URLSearchParams(Object.entries({ ...valores, ...extra }).filter(([, valor]) => valor));
  return q.size > 0 ? `${ruta}?${q}` : ruta;
}

function verBarrida(ctx) {
  soloLectura(ctx);
  const { filtros, direccion } = filtrosDeBarrida(ctx.query);
  const { ronda, filas, afuera } = barrida.panorama();
  const lista = barrida.filtrar(filas, filtros);
  const { numero, paginas } = paginaPedida(ctx, lista.length, CLUBES_POR_PAGINA);
  return {
    html: paginaBarrida.tablero({
      ...ctx,
      datos: {
        ronda,
        afuera,
        cobertura: barrida.cobertura(filas),
        listas: barrida.LISTAS.map((l) => ({ ...l, cantidad: filas.filter(l.cumple).length })),
        clubes: lista.slice((numero - 1) * CLUBES_POR_PAGINA, numero * CLUBES_POR_PAGINA),
        total: lista.length,
        numero,
        paginas,
        filtros,
        enlace: (ruta, extra) => conFiltros(ruta, direccion, extra),
        cerradas: barrida.rondasCerradas(),
        ...listasDeUsuarios(),
      },
    }),
  };
}

function irAlSiguiente(ctx) {
  soloLectura(ctx);
  const { filtros, direccion } = filtrosDeBarrida(ctx.query);
  return pasarA(barrida.siguiente(ctx.usuario, filtros), direccion);
}

/** Manda al club que toca; si no queda ninguno, al tablero. */
function pasarA(club, direccion, aviso = null) {
  if (club) return { redirect: conFiltros(`/barrida/clubes/${club.id}`, direccion), aviso };
  return {
    redirect: conFiltros('/barrida', direccion),
    aviso: { tono: 'exito', texto: [aviso?.texto, 'No te quedan clubes pendientes en esta lista.'].filter(Boolean).join(' ') },
  };
}

function verClubDeBarrida(ctx) {
  soloLectura(ctx);
  const datos = barrida.deClub(ctx.params.id);
  const { direccion } = filtrosDeBarrida(ctx.query);
  return {
    html: paginaBarrida.unClub({
      ...ctx,
      datos: {
        ...datos,
        club: datos.fila || clubes.exigir(ctx.params.id),
        puedeTrabajar: Boolean(datos.fila) && barrida.puedeTrabajar(ctx.usuario, datos.fila),
        vigente: datos.fila ? barrida.vigente(datos.fila) : null,
        preguntas: preguntas.dePlan(datos.fila?.plan_id),
        enlace: (ruta) => conFiltros(ruta, direccion),
        ...listasDeUsuarios(),
      },
    }),
  };
}

function guardarEnBarrida(ctx) {
  const { filtros, direccion } = filtrosDeBarrida(ctx.query);
  const revisar = ctx.cuerpo.accion !== 'guardar';
  const { fila, gestion, yaRevisado } = barrida.guardar(ctx.usuario, ctx.params.id, ctx.cuerpo, { revisar });
  if (!revisar) {
    return {
      redirect: conFiltros(`/barrida/clubes/${fila.id}`, direccion),
      aviso: gestion
        ? { tono: 'exito', texto: 'Guardamos la gestión.', ayuda: fila.revisado ? null : 'El club sigue pendiente de revisar.' }
        : { tono: 'info', texto: 'No había nada nuevo para guardar.' },
    };
  }
  return pasarA(barrida.siguiente(ctx.usuario, filtros), direccion, {
    tono: 'exito',
    texto: yaRevisado ? `${fila.nombre} ya lo había revisado ${yaRevisado}.` : `${fila.nombre}: revisado.`,
  });
}

function saltarEnBarrida(ctx) {
  const { filtros, direccion } = filtrosDeBarrida(ctx.query);
  const fila = barrida.saltar(ctx.usuario, ctx.params.id);
  return pasarA(barrida.siguiente(ctx.usuario, filtros, fila.id), direccion, {
    tono: 'info',
    texto: `Dejamos ${fila.nombre} para el final.`,
  });
}

function volverAPendiente(ctx) {
  const fila = barrida.volverAPendiente(ctx.usuario, ctx.params.id);
  return { redirect: `/barrida/clubes/${fila.id}`, aviso: { tono: 'exito', texto: `${fila.nombre} vuelve a estar pendiente.` } };
}

function asignarResponsable(ctx) {
  const club = clubes.asignarResponsable(ctx.usuario, ctx.params.id, ctx.cuerpo);
  const { direccion } = filtrosDeBarrida(ctx.query);
  return {
    redirect: conFiltros(`/barrida/clubes/${club.id}`, direccion),
    aviso: { tono: 'exito', texto: 'Guardamos el responsable.' },
  };
}

/** Vuelve a la pantalla desde la que se respondió, con los filtros de la barrida si había. */
function responderPregunta(pantalla) {
  return (ctx) => {
    const { disciplina } = preguntas.responder(ctx.usuario, ctx.params.detalle, ctx.cuerpo);
    const { direccion } = filtrosDeBarrida(ctx.query);
    return {
      redirect: `${conFiltros(`${pantalla}/${ctx.params.id}`, direccion)}#preguntas`,
      aviso: { tono: 'exito', texto: `Anotamos lo que respondió el club sobre ${disciplina}.` },
    };
  };
}

function abrirRonda(ctx) {
  const ronda = barrida.abrirRonda(ctx.usuario, ctx.cuerpo);
  return { redirect: '/barrida', aviso: { tono: 'exito', texto: `Empezó ${ronda.nombre}.` } };
}

function cerrarRonda(ctx) {
  const { nombre, revisados, total } = barrida.cerrarRonda(ctx.usuario, ctx.params.id);
  return {
    redirect: `/barrida/rondas/${ctx.params.id}`,
    aviso: { tono: 'exito', texto: `Cerramos ${nombre}: ${revisados} de ${total} clubes revisados.` },
  };
}

function verRonda(ctx) {
  soloLectura(ctx);
  return { html: paginaBarrida.ronda({ ...ctx, datos: barrida.rondaCerrada(ctx.params.id) }) };
}

// --- Historial e indicadores -------------------------------------------------

/** Antes se veían solo los últimos 200, todos juntos: lo anterior quedaba fuera de la pantalla. */
const EVENTOS_POR_PAGINA = 30;

/** Nombre de cada usuario, para leer el historial y para filtrarlo. */
function nombresDelHistorial() {
  return new Map(usuarios.listar().map((u) => [u.id, u.nombre]));
}

function verHistorial(ctx) {
  soloLectura(ctx);
  const tipo = ctx.query.get('tipo') || '';
  const persona = ctx.query.get('persona') || '';
  const total = consultas.contarHistorial({ tipo, persona });
  const { numero, paginas } = paginaPedida(ctx, total, EVENTOS_POR_PAGINA);
  return {
    html: varias.historial({
      ...ctx,
      datos: {
        eventos: consultas.historialGeneral({ tipo, persona, limite: EVENTOS_POR_PAGINA, desde: (numero - 1) * EVENTOS_POR_PAGINA }),
        total,
        numero,
        paginas,
        tipos: consultas.tiposDeEvento(),
        tipo,
        persona,
        personas: nombresDelHistorial(),
      },
    }),
  };
}

function verIndicador(ctx) {
  soloLectura(ctx);
  const detalle = consultas.registrosDeIndicador(ctx.params.clave, CICLO);
  if (!detalle) throw new ErrorNoEncontrado('Ese indicador no existe.');
  return { html: varias.indicador({ ...ctx, datos: { detalle } }) };
}

// --- Administración ----------------------------------------------------------

function datosAdmin() {
  const lista = usuarios.listar();
  const pendientesPorUsuario = {};
  const ultimoAcceso = {};
  for (const u of lista) {
    pendientesPorUsuario[u.id] = accesos.pendientesDe(u.id).length;
    const entro = uno(
      'SELECT usado_en FROM acceso WHERE usuario_id = ? AND usado_en IS NOT NULL ORDER BY usado_en DESC LIMIT 1',
      u.id,
    );
    ultimoAcceso[u.id] = entro ? entro.usado_en : null;
  }
  return {
    usuarios: lista,
    solicitudes: ingreso.pendientes(),
    parametros: usuarios.parametros(),
    conflictos: conflictos.listar(),
    pendientesPorUsuario,
    ultimoAcceso,
    enlaceGenerado: null,
    responsables: calendario.responsables(),
    competencias: competencias.todas().map((c) => ({ ...c, fechas: competencias.cuantasFechas(c.id) })),
  };
}

function verAdmin(ctx) {
  soloLectura(ctx);
  return { html: paginaAdmin.render({ ...ctx, datos: datosAdmin() }) };
}

/**
 * Dirección genera un enlace para alguien. Se muestra una sola vez, acá mismo: no se
 * redirige, porque una dirección con el enlace adentro quedaría en el historial del
 * navegador. En la base solo queda su hash, así que no se puede volver a leer.
 */
function generarAcceso(ctx) {
  const { usuario, token, expiraEn } = accesos.generarParaOtro(ctx.usuario, ctx.params.id);
  const enlace = accesos.enlaceDe(token, baseDe(ctx));
  entrega.entregar({ usuario, enlace, expiraEn, pedidoPor: ctx.usuario.nombre });
  return {
    html: paginaAdmin.render({
      ...ctx,
      datos: {
        ...datosAdmin(),
        enlaceGenerado: { usuarioId: usuario.id, enlace, minutos: expiraEn },
      },
    }),
  };
}

function anularAcceso(ctx) {
  const cuantos = accesos.anular(ctx.usuario, ctx.params.id);
  return {
    redirect: '/admin#usuarios',
    aviso: { tono: 'exito', texto: `Anulamos ${cuantos} enlace(s) sin usar.` },
  };
}

function aprobarSolicitud(ctx) {
  const creado = ingreso.aprobar(ctx.usuario, ctx.params.id, ctx.cuerpo);
  return {
    redirect: '/admin#usuarios',
    aviso: { tono: 'exito', texto: `Aprobamos a ${creado.nombre} como ${auth.perfilDe(creado)}. Ya puede entrar.` },
  };
}

function rechazarSolicitud(ctx) {
  const solicitud = ingreso.rechazar(ctx.usuario, ctx.params.id);
  return { redirect: '/admin#solicitudes', aviso: { tono: 'info', texto: `Rechazamos la solicitud de ${solicitud.nombre}.` } };
}

function crearUsuario(ctx) {
  const creado = usuarios.crear(ctx.usuario, ctx.cuerpo);
  return { redirect: '/admin#usuarios', aviso: { tono: 'exito', texto: `Agregamos a ${creado.nombre}.` } };
}

function cambiarAcceso(ctx) {
  const cambiado = usuarios.cambiarAcceso(ctx.usuario, ctx.params.id, ctx.cuerpo);
  return {
    redirect: '/admin#usuarios',
    aviso: { tono: 'exito', texto: `Actualizamos el acceso de ${cambiado.nombre}.` },
  };
}

function agregarResponsable(ctx) {
  const persona = calendario.agregarResponsable(ctx.usuario, ctx.params.unidad, ctx.cuerpo.usuario_id);
  return {
    redirect: '/admin#unidades',
    aviso: { tono: 'exito', texto: `${persona.nombre} ya puede cargar fechas de ${nombreUnidad(ctx.params.unidad)}.` },
  };
}

function quitarResponsable(ctx) {
  const persona = calendario.quitarResponsable(ctx.usuario, ctx.params.unidad, ctx.params.id);
  return {
    redirect: '/admin#unidades',
    aviso: { tono: 'info', texto: `${persona.nombre} ya no carga fechas de ${nombreUnidad(ctx.params.unidad)}.` },
  };
}

function crearCompetencia(ctx) {
  const creada = competencias.crear(ctx.usuario, ctx.cuerpo);
  return { redirect: '/admin#competencias', aviso: { tono: 'exito', texto: `Agregamos ${creada.nombre}.` } };
}

function editarCompetencia(ctx) {
  const cambiada = competencias.editar(ctx.usuario, ctx.params.id, ctx.cuerpo);
  return { redirect: '/admin#competencias', aviso: { tono: 'exito', texto: `Guardamos los cambios de ${cambiada.nombre}.` } };
}

function cargarCompetencias(ctx) {
  const { creadas, asociadas } = calendario.cargarCompetencias(ctx.usuario);
  return {
    redirect: '/admin#competencias',
    aviso: { tono: 'exito', texto: `Cargamos ${creadas} competencias y les pusimos color a ${asociadas} fechas.` },
  };
}

function guardarParametros(ctx) {
  usuarios.guardarParametros(ctx.usuario, ctx.cuerpo);
  return { redirect: '/admin#parametros', aviso: { tono: 'exito', texto: 'Guardamos los parámetros del ciclo.' } };
}

function resolverConflicto(ctx) {
  conflictos.resolver(ctx.usuario, ctx.params.id, ctx.cuerpo);
  return { redirect: '/admin#conflictos', aviso: { tono: 'exito', texto: 'Marcamos el conflicto como resuelto.' } };
}

// --- Calendario anual --------------------------------------------------------

/** Filtros de la dirección, limpios: lo que no se reconoce se ignora. */
function filtrosDeCalendario(parametros) {
  const mes = parametros.get('mes') || '';
  const tipo = parametros.get('tipo') || '';
  const pedidas = (parametros.get('unidad') || '').split(',');
  const competencia = competencias.obtener(parametros.get('competencia'));
  return {
    mes: /^20\d{2}-(0[1-9]|1[0-2])$/.test(mes) ? mes : calendario.mesParaAbrir(hoy()),
    unidades: IDS_UNIDADES.filter((id) => pedidas.includes(id)),
    tipo: calendario.TIPOS.includes(tipo) ? tipo : '',
    competencia: competencia?.id || '',
    canceladas: parametros.get('canceladas') === '1',
  };
}

function verCalendario(ctx) {
  soloLectura(ctx);
  const filtros = filtrosDeCalendario(ctx.query);
  const anio = filtros.mes.slice(0, 4);
  return {
    html: paginaCalendario.render({
      ...ctx,
      datos: {
        filtros,
        hoy: hoy(),
        // El año entero más los bordes: enero y diciembre muestran días de otro año.
        eventos: calendario.entre(sumarDias(`${anio}-01-01`, -7), sumarDias(`${anio}-12-31`, 7)),
        editables: calendario.unidadesEditables(ctx.usuario),
        competencias: competencias.todas(),
        ofrecerRevista: auth.esDireccion(ctx.usuario) && !calendario.hayFechas(),
      },
    }),
  };
}

function verNuevoEvento(ctx) {
  soloLectura(ctx);
  const editables = calendario.unidadesEditables(ctx.usuario);
  if (editables.length === 0) {
    throw new ErrorPermiso('No tenés unidades a cargo para agregar fechas.', { ayuda: 'Las asigna Dirección en Administración.' });
  }
  const filtros = filtrosDeCalendario(ctx.query);
  const pedida = ctx.query.get('fecha');
  const deHoy = hoy();
  const fecha = esFecha(pedida) ? pedida : deHoy.startsWith(filtros.mes) ? deHoy : `${filtros.mes}-01`;
  return { html: paginaCalendario.nuevo({ ...ctx, datos: { filtros, fecha, editables, asignables: calendario.asignables(), competencias: competencias.todas() } }) };
}

function verEvento(ctx) {
  soloLectura(ctx);
  const evento = calendario.obtener(ctx.params.id);
  if (!evento) throw new ErrorNoEncontrado('Esa fecha no existe.');
  return {
    html: paginaCalendario.ficha({
      ...ctx,
      datos: {
        evento,
        filtros: filtrosDeCalendario(ctx.query),
        editables: calendario.unidadesEditables(ctx.usuario),
        historial: calendario.historialDe(evento.id),
        asignables: calendario.asignables(evento),
        competencias: competencias.todas(),
      },
    }),
  };
}

/** Vuelve al mes que se estaba mirando, salvo que la fecha haya quedado en otro. */
function volverAlCalendario(ctx, evento, texto) {
  const filtros = filtrosDeCalendario(new URLSearchParams(ctx.cuerpo.filtros || ''));
  const aLaVista = evento.desde.slice(0, 7) <= filtros.mes && evento.hasta.slice(0, 7) >= filtros.mes;
  if (!aLaVista) filtros.mes = evento.desde.slice(0, 7);
  // Con un filtro puesto que la deja afuera, parecería que no se guardó.
  if (filtros.unidades.length > 0 && !filtros.unidades.some((u) => calendario.esDe(evento, u))) filtros.unidades = [];
  if (filtros.tipo && filtros.tipo !== evento.tipo) filtros.tipo = '';
  if (filtros.competencia && filtros.competencia !== evento.competencia_id) filtros.competencia = '';
  return {
    redirect: `/calendario?${paginaCalendario.consulta(filtros)}`,
    aviso: { tono: 'exito', texto: `${texto}: ${evento.titulo}, ${paginaCalendario.cuando(evento)}.` },
  };
}

function crearEvento(ctx) {
  return volverAlCalendario(ctx, calendario.crear(ctx.usuario, ctx.cuerpo), 'Agregamos la fecha');
}

function accionEvento(operacion, texto) {
  return (ctx) => volverAlCalendario(ctx, operacion(ctx.usuario, ctx.params.id, ctx.cuerpo), texto);
}

function cargarRevista(ctx) {
  const cuantas = calendario.cargarRevista(ctx.usuario);
  return {
    redirect: '/calendario',
    aviso: { tono: 'exito', texto: `Cargamos ${cuantas} fechas de la revista, todas como estimativas.` },
  };
}

// --- Exportación -------------------------------------------------------------

function verExportar(ctx) {
  auth.exigirDireccion(ctx.usuario, 'exportar los datos');
  return {
    html: varias.exportar({
      ...ctx,
      datos: {
        tablas: exportar.TABLAS.map((nombre) => ({
          nombre,
          filas: uno(`SELECT count(*) AS n FROM ${nombre}`).n,
        })),
        rutaBase: enLaNube() ? null : RUTA_DB,
      },
    }),
  };
}

function descargarJson(ctx) {
  auth.exigirDireccion(ctx.usuario, 'exportar los datos');
  return {
    archivo: {
      nombre: `futsala-respaldo-${hoy()}.json`,
      tipo: 'application/json; charset=utf-8',
      contenido: JSON.stringify(exportar.respaldoCompleto(), null, 2),
    },
  };
}

function descargarCsv(ctx) {
  auth.exigirDireccion(ctx.usuario, 'exportar los datos');
  const filas = exportar.datosDeTabla(ctx.params.tabla);
  if (filas === null) throw new ErrorNoEncontrado('Esa tabla no existe.');
  return {
    archivo: {
      nombre: `${ctx.params.tabla}-${hoy()}.csv`,
      tipo: 'text/csv; charset=utf-8',
      contenido: filas.length === 0 ? '' : exportar.aCsv(filas),
    },
  };
}

function verMas(ctx) {
  soloLectura(ctx);
  return { html: paginaMas.render(ctx) };
}

function verAcerca(ctx) {
  soloLectura(ctx);
  return {
    html: paginaAcerca.render({
      ...ctx,
      datos: {
        rutaBase: enLaNube() ? null : RUTA_DB,
        resumenPruebas:
          'Las pruebas crean su propia base temporal y no tocan los datos de esta instalación. ' +
          'Ninguna prueba envía mensajes ni usa servicios externos.',
      },
    }),
  };
}
