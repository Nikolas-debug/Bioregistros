import React, { useEffect, useState } from 'react';
import { Download } from 'lucide-react';
import { Sheet } from './ui';
import { MaintenanceRecord, etiquetaReporte } from '../types';
import { dibujarReporte, lienzoAPdf } from '../utils/reportePdf';

/** Vista previa del reporte de servicio técnico, con descarga en PDF. */
export const ReportePdfModal: React.FC<{
  record: MaintenanceRecord;
  firma?: string | null;
  onClose: () => void;
}> = ({ record, firma, onClose }) => {
  const [listo, setListo] = useState<{ imagen: string; pdf: string } | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let vigente = true;
    let pdf = '';

    (async () => {
      const lienzo = await dibujarReporte(record, firma);
      const archivo = await lienzoAPdf(lienzo);
      if (!vigente) return;
      pdf = URL.createObjectURL(archivo);
      setListo({ imagen: lienzo.toDataURL('image/jpeg', 0.92), pdf });
    })().catch((e) => {
      console.error(e);
      if (vigente) setError('No se pudo generar el reporte. Conéctese una vez a internet e intente de nuevo.');
    });

    return () => {
      vigente = false;
      if (pdf) URL.revokeObjectURL(pdf);
    };
  }, [record, firma]);

  const nombre = `Reporte_${record.numeroReporte ?? `${record.equipment}_${record.date}`}`.replace(/[^\p{L}\p{N}_-]+/gu, '_');

  return (
    <Sheet
      titulo="Reporte de servicio técnico"
      subtitulo={`${etiquetaReporte(record)} · ${record.equipment}`}
      onClose={onClose}
      ancho="xl"
      pie={
        <>
          <button type="button" onClick={onClose} className="btn btn-ghost flex-1">
            Volver
          </button>
          {listo && (
            <a href={listo.pdf} download={`${nombre}.pdf`} className="btn btn-ink flex-1">
              <Download className="size-4" /> Descargar PDF
            </a>
          )}
        </>
      }
    >
      {error ? (
        <p role="alert" className="text-[15px] text-rose-700">{error}</p>
      ) : listo ? (
        <img
          src={listo.imagen}
          alt={`Vista previa del reporte ${etiquetaReporte(record)} de ${record.equipment}`}
          className="w-full border border-slate-200"
        />
      ) : (
        <p role="status" className="text-[15px] text-slate-500">Generando vista previa…</p>
      )}
    </Sheet>
  );
};
