// Unidades de negocio de la marca. El color identifica a la unidad en todas las vistas y
// está en public/estilos.css (.u-<id>).
export const UNIDADES = [
  { id: 'afa', nombre: 'AFA' },
  { id: 'liga', nombre: 'Futsala Liga' },
  { id: 'bafi', nombre: 'BAFI Liga' },
  { id: 'cefa', nombre: 'CEFA' },
  { id: 'eventos', nombre: 'Eventos' },
  { id: 'viajes', nombre: 'Viajes' },
];

export const IDS_UNIDADES = UNIDADES.map((u) => u.id);

export function nombreUnidad(id) {
  return UNIDADES.find((u) => u.id === id)?.nombre || id;
}
