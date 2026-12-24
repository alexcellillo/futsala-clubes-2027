// Las ligas que se le pueden ofrecer a un club. La base repite esta lista en club_liga.
export const LIGAS = [
  { id: 'liga', nombre: 'Futsala' },
  { id: 'bafi', nombre: 'BAFI' },
  { id: 'afa', nombre: 'Ingreso AFA' },
];

export function nombreLiga(id) {
  return LIGAS.find((l) => l.id === id)?.nombre || id;
}
