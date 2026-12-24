// Baja la base completa de Cloudflare, con reintentos.
//
// El respaldo de las 23:30 que se perdió porque la computadora estaba suspendida arranca
// apenas despierta, cuando todavía no hay internet. Con un solo intento, ese día quedaba
// sin copia. Las esperas suman unos 20 minutos: la tarea de Windows corta a los 30.
export const ESPERAS = [30, 60, 120, 180, 240, 300, 300];

const LIMITE_POR_INTENTO = 30_000;

export async function bajarBase(
  { base, clave },
  { pedir = fetch, esperar = (s) => new Promise((r) => setTimeout(r, s * 1000)), avisar = () => {} } = {},
) {
  for (let intento = 0; ; intento++) {
    let motivo;
    try {
      const respuesta = await pedir(`${base}/_sistema/exportar`, {
        headers: { authorization: `Bearer ${clave}` },
        signal: AbortSignal.timeout(LIMITE_POR_INTENTO),
      });
      if (respuesta.ok) return JSON.parse(await respuesta.text());
      motivo = new Error(`la nube contestó ${respuesta.status}`);
      // Un 404 es la clave equivocada: insistir no lo arregla.
      if (respuesta.status < 500 && respuesta.status !== 429) motivo.definitivo = true;
    } catch (error) {
      motivo = error;
      if (error instanceof SyntaxError) motivo = Object.assign(new Error('la nube no devolvió un respaldo'), { definitivo: true });
    }
    if (motivo.definitivo) throw motivo;
    const detalle = motivo.cause?.code ? `${motivo.message} (${motivo.cause.code})` : motivo.message;
    if (intento >= ESPERAS.length) throw new Error(`${detalle}, después de ${intento + 1} intentos`);
    avisar(`${detalle}. Vuelvo a probar en ${ESPERAS[intento]} segundos.`);
    await esperar(ESPERAS[intento]);
  }
}
