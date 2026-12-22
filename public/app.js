// Mejoras mínimas de interfaz. La aplicación funciona sin JavaScript:
// todo se envía con formularios normales y se valida en el servidor.

// Confirmación dentro de la página. No se usa el cuadro de diálogo del navegador
// porque, si está bloqueado o alguien marcó "no mostrar más diálogos", devuelve que
// no y la acción se cancela sin decir nada: parece que el botón no funciona.
document.addEventListener('submit', (evento) => {
  const formulario = evento.target;
  if (formulario.dataset.confirmado === 'si') return recordarEnvio(formulario);
  const boton = evento.submitter;
  const mensaje = [avisoSinGuardar(formulario), boton?.dataset.confirmar || formulario.dataset.confirmar]
    .filter(Boolean)
    .join(' ');
  if (!mensaje) return recordarEnvio(formulario);
  evento.preventDefault();
  pedirConfirmacion(formulario, mensaje, boton);
});

// --- No perder lo escrito ------------------------------------------------------
// Una pantalla tiene varios formularios y cada botón guarda solo el suyo. Si en otro quedó
// algo sin guardar, se avisa antes de irse.
const comoVino = new Map();
const contenidoDe = (formulario) =>
  JSON.stringify([...new FormData(formulario)].filter(([, valor]) => typeof valor === 'string'));
const conservables = () => [...document.querySelectorAll('main form[method="post"]')];

function avisoSinGuardar(enviado) {
  const pendientes = [...comoVino].filter(([f, antes]) => f !== enviado && f.isConnected && contenidoDe(f) !== antes);
  if (pendientes.length === 0) return '';
  const donde = pendientes.map(([f]) => f.closest('.tarjeta')?.querySelector('h2')?.textContent.trim()).filter(Boolean);
  return `Hay cambios sin guardar${donde.length > 0 ? ` en ${[...new Set(donde)].join(' y ')}` : ''}. Si seguís, se pierden.`;
}

// Si el servidor rechaza lo enviado, vuelve a la misma pantalla con el motivo. Lo escrito se
// guarda en esta pestaña mientras viaja y se repone en su formulario.
const CLAVE_ENVIO = 'futsala_envio';
function recordarEnvio(formulario) {
  if (!comoVino.has(formulario) || formulario.querySelector('input[type="password"]')) return;
  try {
    const campos = [...new FormData(formulario)].filter(([n, valor]) => typeof valor === 'string' && n !== 'csrf' && n !== 'version');
    sessionStorage.setItem(CLAVE_ENVIO, JSON.stringify({ accion: formulario.getAttribute('action'), campos }));
  } catch {
    // Sin almacenamiento en el navegador, el envío sigue igual.
  }
}

function reponerEnvio() {
  let envio;
  try {
    envio = JSON.parse(sessionStorage.getItem(CLAVE_ENVIO));
    sessionStorage.removeItem(CLAVE_ENVIO);
  } catch {
    return;
  }
  if (!envio || !document.querySelector('.franja[data-error]')) return;
  const formulario = conservables().find((f) => f.getAttribute('action') === envio.accion);
  if (!formulario) return;
  for (const campo of formulario.elements) {
    if (!campo.name || campo.type === 'hidden' || campo.type === 'submit') continue;
    const valores = envio.campos.filter(([n]) => n === campo.name).map(([, valor]) => valor);
    if (campo.type === 'checkbox' || campo.type === 'radio') campo.checked = valores.includes(campo.value);
    else if (valores.length > 0) campo.value = valores[0];
  }
  formulario.closest('details')?.setAttribute('open', '');
}

// Al final de este archivo: otros arreglos de más abajo activan o desactivan campos.
queueMicrotask(() => {
  for (const formulario of conservables()) comoVino.set(formulario, contenidoDe(formulario));
  reponerEnvio();
});

function pedirConfirmacion(formulario, mensaje, boton) {
  formulario.querySelector('.confirmacion')?.remove();

  const caja = document.createElement('div');
  caja.className = 'confirmacion';
  const texto = document.createElement('p');
  texto.textContent = mensaje;
  const acciones = document.createElement('div');
  acciones.className = 'acciones-fila';

  const si = document.createElement('button');
  si.type = 'button';
  si.className = 'boton boton--chico';
  si.textContent = 'Sí, confirmar';
  si.addEventListener('click', () => {
    formulario.dataset.confirmado = 'si';
    caja.remove();
    if (typeof formulario.requestSubmit === 'function') formulario.requestSubmit(boton || undefined);
    else formulario.submit();
  });

  const no = document.createElement('button');
  no.type = 'button';
  no.className = 'boton boton--secundario boton--chico';
  no.textContent = 'Cancelar';
  no.addEventListener('click', () => caja.remove());

  acciones.append(si, no);
  caja.append(texto, acciones);
  formulario.append(caja);
  caja.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  si.focus();
}

// Cuando falta completar un campo obligatorio, el navegador frena el envío y muestra un
// globito que puede quedar fuera de la pantalla. Acá se abre la sección que lo contiene,
// se lleva el campo a la vista y se lo marca, para que no parezca que no pasó nada.
document.addEventListener(
  'invalid',
  (evento) => {
    const campo = evento.target;
    campo.closest('details')?.setAttribute('open', '');
    campo.classList.add('campo--error');
    if (!document.querySelector('.campo--error:not(:scope)')) {
      campo.scrollIntoView({ block: 'center', behavior: 'smooth' });
    }
  },
  true,
);

document.addEventListener('input', (evento) => evento.target.classList?.remove('campo--error'));
document.addEventListener('change', (evento) => evento.target.classList?.remove('campo--error'));

// Buscador de clubes: envía al soltar la tecla, sin perder el funcionamiento sin JS.
const buscador = document.querySelector('[data-buscador]');
if (buscador) {
  let temporizador;
  buscador.addEventListener('input', () => {
    clearTimeout(temporizador);
    temporizador = setTimeout(() => buscador.form.requestSubmit(), 350);
  });
}

// Abre la sección indicada en el enlace (#tiras, #reuniones, ...) si está plegada.
if (location.hash) {
  const destino = document.querySelector(location.hash);
  if (destino && destino.tagName === 'DETAILS') destino.open = true;
  // Al volver a una sección, el aviso de lo guardado quedaría arriba, fuera de la pantalla.
  const avisos = document.querySelectorAll('main > .franja');
  if (destino && avisos.length > 0) {
    destino.before(...avisos);
    // El navegador va solo hasta la sección: se le pide que frene antes, con el aviso a la vista.
    const alto = destino.getBoundingClientRect().top - avisos[0].getBoundingClientRect().top;
    const barra = document.querySelector('header')?.offsetHeight || 0;
    destino.style.scrollMarginTop = `${Math.ceil(alto + barra + 12)}px`;
    destino.scrollIntoView();
  }
}

// Listas que filtran apenas se elige una opción.
document.addEventListener('change', (evento) => {
  if (evento.target.matches?.('[data-envia-al-cambiar]')) evento.target.form.requestSubmit();
});

// --- Calendario --------------------------------------------------------------
// La ficha y el alta son páginas comunes. Acá se abren en un cuadro sobre el mes, para no
// perder de vista el calendario; si algo falla, el enlace sigue como siempre.
document.addEventListener('click', async (evento) => {
  const enlace = evento.target.closest?.('[data-abre-dialogo]');
  if (!enlace || evento.ctrlKey || evento.metaKey || evento.shiftKey || evento.button !== 0) return;
  if (typeof HTMLDialogElement !== 'function') return;
  evento.preventDefault();
  try {
    const respuesta = await fetch(enlace.href);
    const pagina = new DOMParser().parseFromString(await respuesta.text(), 'text/html');
    const contenido = pagina.querySelector('[data-dialogo]');
    if (!respuesta.ok || !contenido) throw new Error('sin contenido');
    abrirDialogo(contenido);
  } catch {
    location.href = enlace.href;
  }
});

function abrirDialogo(contenido) {
  document.querySelector('.dialogo')?.remove();
  const dialogo = document.createElement('dialog');
  dialogo.className = 'dialogo';
  dialogo.setAttribute('aria-label', contenido.querySelector('h2')?.textContent || 'Calendario');
  const cerrar = document.createElement('button');
  cerrar.type = 'button';
  cerrar.className = 'boton boton--texto dialogo__cerrar';
  cerrar.setAttribute('aria-label', 'Cerrar');
  cerrar.textContent = '×';
  cerrar.addEventListener('click', () => dialogo.close());
  // Se cierra tocando afuera solo si el toque empezó afuera: seleccionar un texto y soltar
  // fuera del cuadro no tiene que perder lo escrito.
  dialogo.addEventListener('mousedown', (e) => {
    if (e.target === dialogo && !dentroDe(dialogo, e)) dialogo.close();
  });
  dialogo.addEventListener('close', () => dialogo.remove());
  dialogo.append(contenido, cerrar);
  document.body.append(dialogo);
  dialogo.querySelectorAll('.cal-form').forEach(prepararFechas);
  dialogo.querySelectorAll('[data-personas]').forEach(prepararPersonas);
  dialogo.showModal();
}

function dentroDe(elemento, evento) {
  const r = elemento.getBoundingClientRect();
  return evento.clientX >= r.left && evento.clientX <= r.right && evento.clientY >= r.top && evento.clientY <= r.bottom;
}

document.querySelectorAll('.cal-form').forEach(prepararFechas);
document.querySelectorAll('[data-personas]').forEach(prepararPersonas);

// La competencia y la unidad van juntas, y el nombre alcanza para proponer la competencia.
function prepararCompetencia(formulario) {
  const { titulo, unidad, tipo, competencia_id: competencia } = formulario.elements;
  if (!competencia) return;
  const limpio = (texto) => texto.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  let tocada = Boolean(competencia.value);
  competencia.addEventListener('change', () => {
    tocada = true;
    const suya = competencia.selectedOptions[0].dataset.unidad;
    if (suya) unidad.value = suya;
  });
  unidad.addEventListener('change', () => {
    const suya = competencia.selectedOptions[0].dataset.unidad;
    if (suya && suya !== unidad.value) competencia.value = '';
  });
  titulo.addEventListener('input', () => {
    // Lo que eligió la persona no se pisa.
    if (tocada || tipo.value !== 'Competencia') return;
    const escrito = `${limpio(titulo.value)} `;
    const largo = (opcion) =>
      Math.max(0, ...(opcion.dataset.comienzos || '').split('|').filter((c) => c && escrito.startsWith(`${c} `)).map((c) => c.length));
    const mejor = [...competencia.options].sort((a, b) => largo(b) - largo(a))[0];
    competencia.value = largo(mejor) > 0 ? mejor.value : '';
    if (competencia.value) unidad.value = mejor.dataset.unidad;
  });
}

// Buscador sobre la lista de personas. Sin JavaScript no aparece y la lista se ve entera.
function prepararPersonas(grupo) {
  const buscar = grupo.querySelector('input[type="search"]');
  if (!buscar) return;
  const limpio = (texto) => texto.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
  buscar.hidden = false;
  buscar.addEventListener('input', () => {
    const pedido = limpio(buscar.value.trim());
    for (const opcion of grupo.querySelectorAll('.casilla')) {
      // Lo ya marcado queda siempre a la vista: si no, parecería que se perdió.
      opcion.hidden = !opcion.querySelector('input').checked && !limpio(opcion.textContent).includes(pedido);
    }
  });
  // Enter en el buscador mandaría el formulario a medio completar.
  buscar.addEventListener('keydown', (evento) => {
    if (evento.key === 'Enter') evento.preventDefault();
  });
}

// Avisa en el momento lo que el servidor rechazaría, para no perder lo escrito.
function prepararFechas(formulario) {
  const { desde, hasta, mes_desde: mesDesde, mes_hasta: mesHasta, estado } = formulario.elements;
  const revisar = () => {
    const conDia = formulario.elements.precision.value === 'dia';
    desde.required = conDia;
    desde.disabled = !conDia;
    hasta.disabled = !conDia;
    if (conDia) hasta.min = desde.value;
    else hasta.removeAttribute('min');
    mesHasta.setCustomValidity(!conDia && mesHasta.value < mesDesde.value ? 'Tiene que ser igual o posterior al mes de inicio.' : '');
    estado.setCustomValidity(!conDia && estado.value === 'Confirmada' ? 'Para confirmar hace falta el día exacto.' : '');
  };
  prepararCompetencia(formulario);
  let anterior = desde.value;
  desde.addEventListener('change', () => {
    // Correr el inicio más allá del fin arrastra el fin, que casi siempre es lo que se quiere.
    if (!hasta.value || hasta.value === anterior || hasta.value < desde.value) hasta.value = desde.value;
    anterior = desde.value;
  });
  formulario.addEventListener('change', revisar);
  revisar();
}

const calendario = document.querySelector('[data-calendario]');
const formularioMover = calendario?.querySelector('[data-mover]');
if (formularioMover) {
  let arrastre = null;
  const diaEn = (evento) =>
    document.elementsFromPoint(evento.clientX, evento.clientY).find((el) => el.dataset?.fecha) || null;
  const marcar = (dia) => {
    calendario.querySelector('.cal-dia--destino')?.classList.remove('cal-dia--destino');
    dia?.classList.add('cal-dia--destino');
  };
  const dias = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 86400000);

  calendario.addEventListener('dragstart', (evento) => {
    const barra = evento.target.closest?.('[data-mueve]');
    if (!barra) return;
    // De una barra de varios días se puede agarrar cualquiera: se mueve lo mismo que el puntero.
    arrastre = { barra, tomado: diaEn(evento)?.dataset.fecha || barra.dataset.desde };
    evento.dataTransfer.effectAllowed = 'move';
    evento.dataTransfer.setData('text/plain', barra.dataset.mueve);
    // En el mismo instante el navegador cancelaría el arrastre.
    setTimeout(() => calendario.classList.add('cal--arrastrando'));
  });
  calendario.addEventListener('dragover', (evento) => {
    if (!arrastre) return;
    const dia = diaEn(evento);
    marcar(dia);
    if (dia) evento.preventDefault();
  });
  calendario.addEventListener('drop', (evento) => {
    const dia = arrastre && diaEn(evento);
    if (!dia) return;
    evento.preventDefault();
    const { barra, tomado } = arrastre;
    const corrimiento = dias(tomado, dia.dataset.fecha);
    if (corrimiento === 0) return;
    const nueva = new Date(Date.parse(barra.dataset.desde) + corrimiento * 86400000).toISOString().slice(0, 10);
    formularioMover.action = `/calendario/eventos/${barra.dataset.mueve}/mover`;
    formularioMover.elements.desde.value = nueva;
    formularioMover.elements.version.value = barra.dataset.version;
    formularioMover.submit();
  });
  calendario.addEventListener('dragend', () => {
    arrastre = null;
    marcar(null);
    calendario.classList.remove('cal--arrastrando');
  });
}
