// Festivos de Colombia (Ley 51 de 1983 "Ley Emiliani").
// Se calculan por año; no requieren tabla ni servicio externo.

const cache = new Map<number, Set<string>>();

const iso = (d: Date) =>
  `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`;

const fecha = (anio: number, mes: number, dia: number) => new Date(Date.UTC(anio, mes - 1, dia));

const sumarDias = (d: Date, dias: number) => new Date(d.getTime() + dias * 86_400_000);

// Traslada al lunes siguiente si no cae lunes
const siguienteLunes = (d: Date) => {
  const dia = d.getUTCDay(); // 0 domingo … 6 sábado
  return dia === 1 ? d : sumarDias(d, (8 - dia) % 7);
};

// Domingo de Pascua (algoritmo anónimo gregoriano)
function domingoPascua(anio: number): Date {
  const a = anio % 19, b = Math.floor(anio / 100), c = anio % 100;
  const d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const mes = Math.floor((h + l - 7 * m + 114) / 31);
  const dia = ((h + l - 7 * m + 114) % 31) + 1;
  return fecha(anio, mes, dia);
}

export function festivosColombia(anio: number): Set<string> {
  const guardado = cache.get(anio);
  if (guardado) return guardado;

  const pascua = domingoPascua(anio);
  const dias: Date[] = [
    // Fijos
    fecha(anio, 1, 1), fecha(anio, 5, 1), fecha(anio, 7, 20), fecha(anio, 8, 7),
    fecha(anio, 12, 8), fecha(anio, 12, 25),
    // Trasladables al lunes
    ...[[1, 6], [3, 19], [6, 29], [8, 15], [10, 12], [11, 1], [11, 11]].map(([m, d]) => siguienteLunes(fecha(anio, m, d))),
    // Dependientes de la Pascua
    sumarDias(pascua, -3),  // Jueves Santo
    sumarDias(pascua, -2),  // Viernes Santo
    sumarDias(pascua, 43),  // Ascensión (lunes)
    sumarDias(pascua, 64),  // Corpus Christi (lunes)
    sumarDias(pascua, 71),  // Sagrado Corazón (lunes)
  ];

  const set = new Set(dias.map(iso));
  cache.set(anio, set);
  return set;
}

export const esFestivo = (fechaIso: string) => festivosColombia(Number(fechaIso.slice(0, 4))).has(fechaIso);
