import { MaintenanceRecord, grupoEstado } from '../types';

/**
 * Reporte de servicio técnico: el formato en papel de la clínica, lleno con
 * los datos del registro.
 *
 * El formato en blanco es una imagen (public/reporte-tecnico.webp) y aquí
 * solo se escribe encima. La vista previa y el PDF salen del mismo lienzo,
 * así que lo que se ve es lo que se descarga. Las coordenadas son las del
 * papel escaneado: 1151 × 1500.
 */
const ANCHO = 1151;
const ALTO = 1500;
const FUENTE = 'Arial, Helvetica, Roboto, sans-serif';

function cargarImagen(src: string): Promise<HTMLImageElement> {
  return new Promise((resolver, rechazar) => {
    const img = new Image();
    img.onload = () => resolver(img);
    img.onerror = () => rechazar(new Error('No se pudo cargar la imagen.'));
    img.src = src;
  });
}

/** Foto o escaneo de la firma → JPEG liviano (máx. 800 px) sobre fondo blanco. */
export async function leerFirma(archivo: File): Promise<string> {
  const url = URL.createObjectURL(archivo);
  try {
    const img = await cargarImagen(url);
    const escala = Math.min(1, 800 / Math.max(img.width, img.height));
    const lienzo = document.createElement('canvas');
    lienzo.width = Math.round(img.width * escala);
    lienzo.height = Math.round(img.height * escala);
    const g = lienzo.getContext('2d')!;
    g.fillStyle = '#fff'; // un PNG transparente saldría negro en JPEG
    g.fillRect(0, 0, lienzo.width, lienzo.height);
    g.drawImage(img, 0, 0, lienzo.width, lienzo.height);
    return lienzo.toDataURL('image/jpeg', 0.85);
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Una línea que se achica hasta caber; el ancho máximo la condensa si aún sobra. */
function linea(g: CanvasRenderingContext2D, texto: string | undefined, x: number, y: number, ancho: number, tam = 16) {
  const t = (texto ?? '').replace(/\s+/g, ' ').trim();
  if (!t) return;
  do g.font = `${tam}px ${FUENTE}`;
  while (g.measureText(t).width > ancho && --tam > 12);
  g.fillText(t, x, y, ancho);
}

/** Parte el texto en renglones; una palabra más ancha que la casilla se corta. */
function renglones(g: CanvasRenderingContext2D, texto: string, ancho: number): string[] {
  const salida: string[] = [];
  for (const parrafo of texto.split('\n')) {
    let actual = '';
    for (let palabra of parrafo.split(/\s+/)) {
      if (actual && g.measureText(`${actual} ${palabra}`).width > ancho) {
        salida.push(actual);
        actual = '';
      }
      while (g.measureText(palabra).width > ancho) {
        let n = palabra.length - 1;
        while (n > 1 && g.measureText(palabra.slice(0, n)).width > ancho) n--;
        salida.push(palabra.slice(0, n));
        palabra = palabra.slice(n);
      }
      actual = actual ? `${actual} ${palabra}` : palabra;
    }
    salida.push(actual);
  }
  return salida;
}

/** Texto largo dentro de una casilla: baja el tamaño hasta que quepa completo. */
function parrafo(g: CanvasRenderingContext2D, texto: string | undefined, x: number, y: number, ancho: number, alto: number) {
  const t = (texto ?? '').trim();
  if (!t) return;
  let tam = 16;
  let filas: string[];
  do {
    g.font = `${tam}px ${FUENTE}`;
    filas = renglones(g, t, ancho);
  } while (filas.length * tam * 1.2 > alto && --tam >= 4);
  tam = Math.max(tam, 4);
  // Una sola fila queda centrada en la casilla; varias arrancan desde arriba.
  const inicio = y + (filas.length === 1 ? Math.min(alto, 32) / 2 + tam * 0.36 : tam);
  filas.forEach((f, i) => g.fillText(f, x, inicio + i * tam * 1.2));
}

function marcar(g: CanvasRenderingContext2D, x: number, y: number) {
  g.beginPath();
  g.moveTo(x - 5, y - 5);
  g.lineTo(x + 5, y + 5);
  g.moveTo(x + 5, y - 5);
  g.lineTo(x - 5, y + 5);
  g.stroke();
}

/** Casilla de ESTADO FINAL DEL EQUIPO, o null si el registro no trae estado. */
function casillaEstado(estado: string): [number, number] | null {
  if (/proceso/i.test(estado)) return [76, 1344];
  if (/baja/i.test(estado)) return [434, 1344];
  if (/rango/i.test(estado)) return [792, 1345.5];
  switch (grupoEstado(estado)) {
    case 'funcional': return [76, 1317];
    case 'espera': return [434, 1317.5];
    case 'fuera': return [792, 1319];
    default: return null;
  }
}

export async function dibujarReporte(r: MaintenanceRecord, firma?: string | null): Promise<HTMLCanvasElement> {
  const formato = await cargarImagen('/reporte-tecnico.webp');
  const lienzo = document.createElement('canvas');
  lienzo.width = ANCHO * 2;
  lienzo.height = ALTO * 2;
  const g = lienzo.getContext('2d')!;
  g.drawImage(formato, 0, 0, lienzo.width, lienzo.height);
  g.scale(2, 2);

  // N° de reporte, en rojo y con los dígitos separados como el numerador del papel.
  g.fillStyle = '#a8323a';
  g.font = `33px ${FUENTE}`;
  [...String(r.numeroReporte ?? '')].forEach((d, i) => g.fillText(d, 966 + i * 19.7, 120, 15));

  g.fillStyle = '#101820';
  linea(g, r.equipment, 111, 302.5, 274);
  linea(g, r.brand, 457, 300.5, 288);
  linea(g, r.model, 827, 303.5, 270);
  linea(g, r.serialNumber, 94, 329.5, 291);
  linea(g, r.inventoryCode, 492, 327.5, 253);
  linea(g, [r.service, r.specificLocation].filter((v) => v?.trim()).join(' - '), 848, 330, 250);

  const [anio, mes, dia] = (r.date || '').split('-');
  linea(g, dia, 129, 356, 44);
  linea(g, mes, 212, 354.5, 50);
  linea(g, anio, 301, 354.5, 50);
  linea(g, r.time?.slice(0, 5), 396, 354.5, 170);

  g.strokeStyle = '#101820';
  g.lineWidth = 2.2;
  if (r.preventivo) marcar(g, 54.6, 399.2);
  if (r.correctivo) marcar(g, 54.6, 418.5);
  if (r.otro) marcar(g, 616.5, 418);

  parrafo(g, r.failureComments, 221, 453, 874, 31);
  parrafo(g, r.additionalObservations, 53, 1096, 1040, 60);

  // Seis casillas de materiales. Si vienen más, lo que sobra va en la última.
  const partes = (r.spareParts || '').split(/\s*[;\n]\s*|,\s+/).filter((p) => p.trim());
  if (partes.length > 6) partes.splice(5, partes.length, partes.slice(5).join(', '));
  partes.forEach((p, i) => linea(g, p, [152, 507, 861][i % 3], i < 3 ? 1237 : 1264, 236));

  const estado = r.finalStatus || '';
  const casilla = casillaEstado(estado);
  if (casilla) {
    marcar(g, ...casilla);
    // "SENSOR SPO2" en el estado significa que se espera esa pieza: se nombra.
    if (casilla[0] === 434 && casilla[1] < 1330 && !/repuesto|espera/i.test(estado)) linea(g, estado, 671, 1323, 78, 13);
  }

  linea(g, r.technicianName, 53, 1446, 505, 14);

  // Sobre la raya, a la derecha del rótulo. Multiplicar deja pasar el
  // formato por el blanco de la firma. Sin firma, se pone a mano.
  if (firma) {
    const img = await cargarImagen(firma);
    const escala = Math.min(310 / img.width, 74 / img.height);
    g.globalCompositeOperation = 'multiply';
    g.drawImage(img, 245, 1361, img.width * escala, img.height * escala);
  }

  return lienzo;
}

/** PDF tamaño carta de una página con el lienzo como imagen. */
export async function lienzoAPdf(lienzo: HTMLCanvasElement): Promise<Blob> {
  const jpeg = await new Promise<Blob>((resolver, rechazar) =>
    lienzo.toBlob((b) => (b ? resolver(b) : rechazar(new Error('No se pudo generar el PDF.'))), 'image/jpeg', 0.92),
  );

  const ancho = (792 * ANCHO) / ALTO;
  const dibujo = `q ${ancho.toFixed(2)} 0 0 792 ${((612 - ancho) / 2).toFixed(2)} 0 cm /R Do Q`;
  const partes: BlobPart[] = [];
  const posiciones: number[] = [];
  let largo = 0;
  const poner = (p: string | Blob) => {
    partes.push(p);
    largo += typeof p === 'string' ? p.length : p.size; // todo el texto es ASCII
  };
  const objeto = (...cuerpo: (string | Blob)[]) => {
    posiciones.push(largo);
    poner(`${posiciones.length} 0 obj\n`);
    cuerpo.forEach(poner);
    poner('\nendobj\n');
  };

  poner('%PDF-1.4\n');
  objeto('<</Type/Catalog/Pages 2 0 R>>');
  objeto('<</Type/Pages/Kids[3 0 R]/Count 1>>');
  objeto('<</Type/Page/Parent 2 0 R/MediaBox[0 0 612 792]/Resources<</XObject<</R 5 0 R>>>>/Contents 4 0 R>>');
  objeto(`<</Length ${dibujo.length}>>\nstream\n${dibujo}\nendstream`);
  objeto(
    `<</Type/XObject/Subtype/Image/Width ${lienzo.width}/Height ${lienzo.height}/ColorSpace/DeviceRGB/BitsPerComponent 8/Filter/DCTDecode/Length ${jpeg.size}>>\nstream\n`,
    jpeg,
    '\nendstream',
  );
  const xref = largo;
  poner(`xref\n0 6\n0000000000 65535 f \n${posiciones.map((p) => `${String(p).padStart(10, '0')} 00000 n \n`).join('')}`);
  poner(`trailer\n<</Size 6/Root 1 0 R>>\nstartxref\n${xref}\n%%EOF\n`);

  return new Blob(partes, { type: 'application/pdf' });
}
