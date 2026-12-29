import { html, crudo, aTexto } from '../html.js';
import { fechaCorta, fechaHoraCorta, hoy } from '../../lib/fechas.js';
import { dibujo } from '../../lib/qr.js';

/** Las letras de cada disciplina con renglón propio para anotar la zona ofrecida. */
const EQUIPOS = ['A', 'B'];
const RENGLONES_DE_COMPROMISO = 3;

/**
 * Hoja de una carilla para llevar impresa a la reunión. Es una página aparte, sin
 * navegación, pensada para "Imprimir" o "Guardar como PDF" del navegador. El QR lleva al
 * acta de esa reunión. Los recuadros y las marcas de las esquinas son siempre iguales, para
 * que la misma hoja sirva si más adelante se lee con una foto.
 */
export function render({ datos }) {
  const { club, plan, detalles, reunion, ventana, codigo, qr } = datos;
  const vacia = !reunion;
  // Con muchas disciplinas o textos largos se achica la tabla antes que pasar a otra carilla.
  const largo = detalles.reduce((n, d) => n + Math.max(3, renglones(d)), 0);
  const densidad = largo > 34 || detalles.length > 5 ? 'muy-justa' : largo > 20 || detalles.length > 4 ? 'justa' : '';

  const cuerpo = html`<!doctype html>
<html lang="es-AR">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${club.nombre} · FUTSALA</title>
  <link rel="icon" href="/favicon.svg" type="image/svg+xml">
  <style>${ESTILOS}</style>
</head>
<body>
  <div class="acciones">
    <button type="button" onclick="window.print()">Imprimir o guardar PDF</button>
    <a class="boton" href="${reunion ? `/reuniones/${reunion.id}` : `/clubes/${club.id}`}">Volver</a>
  </div>
  <main class="hoja ${densidad}">
    <i class="marca" style="left:0;top:0"></i><i class="marca" style="right:0;top:0"></i>
    <i class="marca" style="left:0;bottom:0"></i><i class="marca" style="right:0;bottom:0"></i>

    <header>
      <div>
        <h1>${club.nombre}</h1>
        <p><strong>${reunion?.inicio ? `Reunión ${fechaHoraCorta(reunion.inicio)}` : 'Reunión ___ /___ /______'}</strong>
          ${reunion ? ` · ${[reunion.modalidad, reunion.lugar].filter(Boolean).join(', ')}` : ''}
          · Ciclo ${plan ? `${plan.anio_cierre}/${plan.anio_objetivo}` : '2026/2027'} · Prioridad ${club.prioridad}</p>
        <p>La tiene: ${[reunion?.director1_nombre, reunion?.director2_nombre].filter(Boolean).join(' y ') || '____________________'}
          · Toma nota: ${reunion?.acta_responsable_nombre || '____________________'}</p>
        <p>Contacto: ${[club.contacto_nombre, club.contacto_telefono || club.contacto_email].filter(Boolean).join(', ') || 'sin cargar'}${
          club.localidad ? ` · ${club.localidad}` : ''
        }</p>
        ${reunion?.nota ? html`<p class="previa"><strong>A tener en cuenta:</strong> ${reunion.nota}</p>` : ''}
        <p class="ayuda">Escribí en imprenta y dentro de los recuadros.${codigo ? ' Al terminar, escaneá el código para cargar el acta.' : ''}</p>
      </div>
      ${codigo ? html`<div class="qr">${crudo(dibujo(qr))}<b>${codigo}</b></div>` : ''}
    </header>
    ${vacia ? html`<p class="ayuda sin-codigo">Sin código: el club todavía no tiene una reunión agendada.</p>` : ''}

    ${recuadro('1. Quiénes participaron', 'participantes')}

    <table class="disciplinas">
      <thead>
        <tr><th>2. Disciplina</th><th>2026</th><th>Pretendido 2027</th><th class="acordado">Acordado</th><th class="zona">Zona de cada equipo</th></tr>
      </thead>
      <tbody>
        ${(detalles.length > 0 ? detalles : [{}, {}, {}, {}]).map(
          (d) => html`
            <tr>
              <td><b>${d.disciplina}</b></td>
              <td class="previo">${conCantidad(d.tiras_base, d.divisiones_2026)}</td>
              <td class="previo">${conCantidad(d.tiras_propuestas, d.intencion_2027)}</td>
              <td class="previo">${d.acordado_texto}</td>
              <td class="zona">${EQUIPOS.map(
                (letra) => html`<div><b>${letra}</b><u></u><span>☐ Ofrecida</span><span>☐ Aceptada</span></div>`,
              )}</td>
            </tr>`,
        )}
      </tbody>
    </table>

    ${recuadro('3. Qué se habló', 'hablado')}
    ${recuadro('4. Devolución del club', 'devolucion')}

    <table class="compromisos">
      <thead><tr><th>5. Compromisos</th><th>Quién</th><th>Para cuándo</th></tr></thead>
      <tbody>${Array.from({ length: RENGLONES_DE_COMPROMISO }, () => html`
        <tr><td></td><td>☐ Futsala &nbsp; ☐ Club</td><td>___ /___ /______</td></tr>`)}</tbody>
    </table>

    <div class="final">
      ${recuadro('6. Próximo paso')}
      <div class="recuadro"><b>7. Cuándo reconfirmamos</b><span>___ /___ /______</span>
        <small>Previsto: ${fechaCorta(ventana.inicio)} a ${fechaCorta(ventana.fin)}</small></div>
    </div>

    <footer>
      <span>Uso interno de FUTSALA. No anotar DNI ni datos de menores. Ofrecer o aceptar una zona no confirma la participación.</span>
      <span>Impreso el ${fechaCorta(hoy())}</span>
    </footer>
  </main>
</body>
</html>`;
  return aTexto(cuerpo);
}

function recuadro(titulo, clase = '') {
  return html`<div class="recuadro ${clase}"><b>${titulo}</b></div>`;
}

function conCantidad(cantidad, texto) {
  return html`${cantidad !== null && cantidad !== undefined ? html`<strong>${cantidad}</strong> ` : ''}${texto}`;
}

/** Cuántos renglones va a ocupar una disciplina, contando los que se cortan por ancho. */
function renglones(d) {
  const alto = (texto, ancho) =>
    String(texto ?? '').split('\n').reduce((n, linea) => n + Math.max(1, Math.ceil(linea.length / ancho)), 0);
  return Math.max(alto(d.divisiones_2026, 17), alto(d.intencion_2027, 17), alto(d.acordado_texto, 32));
}

const ESTILOS = crudo(`
  @font-face { font-family: "Archivo Expandida"; font-weight: 700; src: url("/fuentes/archivo-expandida-700.woff2") format("woff2"); }
  @font-face { font-family: "Barlow"; font-weight: 400; src: url("/fuentes/barlow-400.woff2") format("woff2"); }
  @font-face { font-family: "Barlow"; font-weight: 600; src: url("/fuentes/barlow-600.woff2") format("woff2"); }
  @font-face { font-family: "Barlow"; font-weight: 700; src: url("/fuentes/barlow-700.woff2") format("woff2"); }
  @page { size: A4 portrait; margin: 8mm; }
  * { box-sizing: border-box; }
  body { margin: 0; background: #e9ebee; color: #0d1b33; font: 10pt/1.3 "Barlow", Arial, sans-serif; }
  p { margin: 0 0 1mm; }
  .acciones { display: flex; gap: .5rem; justify-content: center; padding: 1rem; }
  button, a.boton {
    font: inherit; font-size: 12pt; font-weight: 600; cursor: pointer; text-decoration: none;
    padding: .5rem 1rem; border-radius: 4px; border: 1px solid #0072a3; background: #0072a3; color: #fff;
  }
  a.boton { background: #fff; color: #0072a3; }
  /* "Qué se habló" se queda con el alto que sobra. Si un texto es larguísimo, la hoja sigue en
     otra carilla antes que cortarlo. */
  .hoja {
    position: relative; width: 194mm; min-height: 280mm; margin: 0 auto 1rem; padding: 6mm;
    display: flex; flex-direction: column; gap: 2.4mm; background: #fff;
  }
  .marca { position: absolute; width: 5mm; height: 5mm; background: #000; print-color-adjust: exact; -webkit-print-color-adjust: exact; }
  header { display: flex; justify-content: space-between; gap: 5mm; }
  h1 { font: 700 15pt/1.15 "Archivo Expandida", "Barlow", sans-serif; margin: 0 0 1.5mm; overflow-wrap: anywhere; }
  .previa { white-space: pre-line; }
  .ayuda { font-size: 8.5pt; color: #46536a; }
  .qr { flex: none; width: 28mm; margin-right: 3mm; text-align: center; font-size: 12pt; letter-spacing: .08em; line-height: 1; }
  .qr svg { display: block; width: 28mm; height: 28mm; }
  .recuadro { border: 1.2px solid #56607a; padding: 1mm 2mm; font-size: 9pt; }
  .participantes { flex: none; height: 12mm; }
  .hablado { flex: 1 1 auto; min-height: 14mm; }
  .devolucion { flex: none; height: 19mm; }
  table { width: 100%; border-collapse: collapse; }
  th, td { border: 1.2px solid #56607a; padding: 1mm 1.6mm; text-align: left; vertical-align: top; }
  th { background: #eef1f5; font-size: 9pt; print-color-adjust: exact; -webkit-print-color-adjust: exact; }
  .disciplinas { table-layout: fixed; }
  .disciplinas th:first-child { width: 28mm; }
  .disciplinas th:nth-child(2), .disciplinas th:nth-child(3) { width: 29mm; }
  .disciplinas th.zona { width: 44mm; }
  .disciplinas tbody tr { height: 21mm; }
  .disciplinas td { overflow-wrap: anywhere; }
  /* Un renglón de la planilla de venta es un renglón en la hoja impresa. */
  .previo { white-space: pre-line; font-size: 9pt; line-height: 1.2; }
  .zona div { display: grid; grid-template-columns: 1fr 1fr; column-gap: 1mm; font-size: 8.5pt; position: relative; padding-top: 3.6mm; }
  .zona div + div { margin-top: 1mm; }
  .zona div b { position: absolute; left: 0; top: 0; }
  .zona div u { position: absolute; left: 4mm; right: 0; top: 0; height: 3.6mm; border-bottom: 1px solid #56607a; }
  .compromisos td { height: 8mm; font-size: 9pt; white-space: nowrap; vertical-align: middle; }
  .compromisos th:nth-child(2) { width: 38mm; }
  .compromisos th:nth-child(3) { width: 34mm; }
  .final { display: grid; grid-template-columns: 1fr 58mm; gap: 2.4mm; }
  .final .recuadro { height: 17mm; }
  .final span, .final small { display: block; margin-top: 1mm; }
  footer { display: flex; justify-content: space-between; gap: 4mm; font-size: 7.5pt; color: #46536a; padding: 0 3mm; }
  .justa .disciplinas tbody tr { height: 17mm; }
  .justa .previo { font-size: 7.5pt; line-height: 1.1; }
  .justa .devolucion { height: 14mm; }
  .muy-justa .disciplinas tbody tr { height: 13mm; }
  .muy-justa .previo { font-size: 6pt; line-height: 1.05; }
  .muy-justa .devolucion { height: 12mm; }
  .muy-justa .compromisos td { height: 6.5mm; padding-block: 0; }
  .muy-justa .zona div { padding-top: 3.2mm; font-size: 7.5pt; line-height: 1.1; }
  .muy-justa .zona div + div { margin-top: .4mm; }
  .muy-justa .zona div u { height: 3.2mm; }
  @media print {
    body { background: #fff; }
    .acciones { display: none; }
    .hoja { margin: 0; }
  }
`);
