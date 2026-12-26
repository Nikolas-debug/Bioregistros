<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Mantenimiento;
use App\Services\NumeroReporteService;
use App\Services\RegistroSyncService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class MantenimientoController extends Controller
{
    public function __construct(
        private RegistroSyncService $servicio,
        private NumeroReporteService $reportes,
    ) {}

    /**
     * DELETE /api/mantenimientos/{id}?cerrar_hueco=1
     *
     * Por defecto el numero eliminado queda como hueco. Con cerrar_hueco=1
     * los reportes posteriores bajan en uno para que la secuencia siga
     * indicando cuantos hay antes.
     */
    public function destroy(Request $request, int $id): JsonResponse
    {
        $mantenimiento = Mantenimiento::findOrFail($id);
        $numero = $mantenimiento->numero_reporte;

        return $this->reportes->conCandado(fn () => DB::transaction(function () use ($mantenimiento, $numero, $request) {
            // Queda como lapida para la bajada, pero suelta su numero: el
            // consecutivo no debe contar un reporte que ya no existe.
            $mantenimiento->numero_reporte = null;
            $mantenimiento->save();
            $mantenimiento->delete();

            $movidos = 0;
            if ($numero && $request->boolean('cerrar_hueco')) {
                $movidos = $this->reportes->cerrarHueco($numero);
            }

            return response()->json([
                'eliminado'       => $numero,
                'reportes_movidos' => $movidos,
            ]);
        }));
    }

    /* ------------------------------------------------------------------ */
    /* Consecutivo de reportes                                             */
    /* ------------------------------------------------------------------ */

    /**
     * GET /api/reportes/siguiente
     * Que numero le tocaria a un registro nuevo.
     */
    public function siguienteReporte(): JsonResponse
    {
        return response()->json([
            'siguiente' => $this->reportes->siguiente(),
            'huecos'    => $this->reportes->huecos(),
        ]);
    }

    /**
     * GET /api/reportes/previsualizar-insercion?numero=3570
     * Cuantos reportes se moverian antes de decidir.
     */
    public function previsualizarInsercion(Request $request): JsonResponse
    {
        $numero = $request->integer('numero');

        if ($numero < 1) {
            return response()->json(['mensaje' => 'Indique un numero de reporte valido.'], 422);
        }

        return response()->json([
            'numero'      => $numero,
            'se_mueven'   => $this->reportes->cuantosSeMueven($numero),
            'ultimo'      => Mantenimiento::max('numero_reporte'),
        ]);
    }

    /**
     * POST /api/reportes/insertar
     * Body: el registro completo + numero_reporte deseado.
     *
     * Este es el unico camino que renumera reportes existentes, y solo
     * porque alguien lo pidio expresamente.
     */
    public function insertarReporte(Request $request): JsonResponse
    {
        $numero = $request->integer('numero_reporte');

        if ($numero < 1) {
            return response()->json([
                'mensaje' => 'Indique en que numero debe quedar el reporte.',
            ], 422);
        }

        return $this->reportes->conCandado(fn () => DB::transaction(function () use ($request, $numero) {
            $movidos = $this->reportes->abrirHueco($numero);

            $datos = $request->all();
            $datos['numero_reporte'] = $numero;

            $mantenimiento = $this->servicio->guardar($datos, 'manual');

            return response()->json([
                'mantenimiento'    => $mantenimiento->load('dispositivo'),
                'reportes_movidos' => $movidos,
                'mensaje'          => $movidos > 0
                    ? "Se insertó como reporte {$numero} y se corrieron {$movidos} reporte(s) posteriores."
                    : "Se insertó como reporte {$numero}.",
            ], 201);
        }));
    }
}
