// Qué cambió en cada evento del historial: campo por campo, lo que decía y lo que dice.
import { html } from './html.js';
import * as ui from './ui.js';
import { fechaCorta, fechaHoraCorta } from '../lib/fechas.js';

const CAMPOS = {
  nombre: 'Nombre',
  localidad: 'Localidad',
  contacto_nombre: 'Contacto',
  contacto_email: 'Correo',
  contacto_telefono: 'Teléfono',
  responsable_id: 'Responsable',
  prioridad: 'Prioridad',
  analisis_url: 'Análisis 2026',
  notas: 'Notas',
  activo: 'Activo',
  contacto_directo: 'Contacto de Dirección',
  inicio: 'Inicio',
  fin: 'Fin',
  lugar: 'Lugar',
  modalidad: 'Dónde',
  director1_id: 'Quién la tiene',
  director2_id: 'Quién acompaña',
  acta_responsable_id: 'Quién toma nota',
  nota: 'Observaciones',
  delegados_presentes: 'Participantes',
  acta: 'Acta',
  devolucion_club: 'Devolución del club',
  proximo_paso: 'Próximo paso',
  fecha_recontacto: 'Cuándo volvemos a hablar',
  motivo_cancelacion: 'Motivo de cancelación',
  acordado_texto: 'Lo acordado',
  divisiones_2026: 'Divisiones 2026',
  intencion_2027: 'Qué pretendemos en 2027',
  tiras_base: 'Tiras 2026',
  tiras_propuestas: 'Tiras pretendidas 2027',
  tiras_reconfirmadas: 'Final reconfirmado',
  observaciones: 'Observaciones',
  descripcion: 'Descripción',
  fecha_limite: 'Vence',
  fecha_prevista: 'Fecha para reconfirmar',
  motivo_excepcion: 'Motivo de excepción',
  medio: 'Por dónde fue el contacto',
  resultado: 'Cómo salió',
  respuesta: 'Qué respondió el club',
  proxima_accion: 'Próxima acción',
  proxima_fecha: 'Para cuándo',
  proximo_contacto: 'Próximo contacto',
  rol: 'Rol',
  alcance: 'Alcance',
  titulo: 'Título',
  desde: 'Desde',
  hasta: 'Hasta',
  hora: 'Hora',
  estado: 'Estado',
  sede: 'Sede',
  responsable: 'Responsable',
  color: 'Color',
};

function leer(texto) {
  try {
    const valor = JSON.parse(texto);
    return valor && typeof valor === 'object' && !Array.isArray(valor) ? valor : null;
  } catch {
    return null;
  }
}

function mostrar(campo, valor, personas) {
  if (valor === null || valor === undefined || valor === '') return 'vacío';
  if (campo === 'activo' || campo === 'contacto_directo') return Number(valor) === 1 ? 'sí' : 'no';
  if (campo.endsWith('_id')) return personas.get(valor) || String(valor);
  if (/^\d{4}-\d{2}-\d{2}T/.test(valor)) return fechaHoraCorta(valor);
  if (/^\d{4}-\d{2}-\d{2}$/.test(valor)) return fechaCorta(valor);
  return String(valor);
}

/** Los campos que están antes y después con distinto valor. Las copias íntegras no entran. */
export function cambiosDe(evento, personas = new Map()) {
  const antes = leer(evento.datos_anteriores);
  const despues = leer(evento.datos_posteriores);
  if (!antes || !despues) return [];
  return Object.keys(antes)
    .filter((c) => c !== 'version' && c in despues && typeof (antes[c] ?? '') !== 'object' && typeof (despues[c] ?? '') !== 'object')
    .filter((c) => String(antes[c] ?? '') !== String(despues[c] ?? ''))
    .map((c) => ({
      campo: CAMPOS[c] || c,
      antes: mostrar(c, antes[c], personas),
      despues: mostrar(c, despues[c], personas),
    }));
}

/** Se apretó guardar y quedó todo igual. */
export function sinCambios(evento) {
  const antes = leer(evento.datos_anteriores);
  const despues = leer(evento.datos_posteriores);
  if (!antes || !despues || evento.estado_anterior !== evento.estado_posterior) return false;
  return Object.keys(despues).every((c) => c === 'version' || (c in antes && JSON.stringify(antes[c]) === JSON.stringify(despues[c])));
}

export function detalleDeCambios(cambios) {
  if (cambios.length === 0) return '';
  return ui.detalleAbrible({
    titulo: `Qué cambió: ${cambios.map((c) => c.campo).join(', ')}`,
    cuerpo: html`<ul class="cambios">
      ${cambios.map(
        (c) => html`<li><strong>${c.campo}</strong><br>
          <span class="menor">Antes:</span> <span class="texto-largo">${c.antes}</span><br>
          <span class="menor">Ahora:</span> <span class="texto-largo">${c.despues}</span></li>`,
      )}
    </ul>`,
  });
}
