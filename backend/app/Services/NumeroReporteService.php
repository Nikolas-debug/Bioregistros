<?php

namespace App\Services;

use App\Models\Mantenimiento;
use Illuminate\Support\Facades\DB;

/**
 * Maneja el consecutivo del seguimiento (columna REPORTE).
 *
 * La regla del negocio es que el numero indica cuantos reportes hay antes:
 * el 3566 es el reporte numero 3566. Para que eso se sostenga, insertar un
 * reporte olvidado obliga a correr en uno todos los posteriores.
 *
 * Ese corrimiento NO ocurre solo. Un registro normal se va al final con el
 * siguiente numero libre. Renumerar reportes que quiza ya se imprimieron o
 * se enviaron es una decision de la persona, no del programa.
 */
class NumeroReporteService
{
    /** Llave del candado de PostgreSQL que protege el consecutivo. */
    private const CANDADO = 4851_0001;

    /**
     * Ejecuta $trabajo con el consecutivo bloqueado para los demas.
     *
     * Sin esto, dos celulares que sincronizan en el mismo segundo leen el
     * mismo MAX(numero_reporte) y se reparten los mismos numeros; el segundo
     * choca contra la restriccion unica y su lote entero falla. El candado
     * es de sesion: si el proceso muere, PostgreSQL lo suelta al cerrar la
     * conexion.
     */
    public function conCandado(callable $trabajo): mixed
    {
        if (DB::getDriverName() !== 'pgsql') {
            return $trabajo();
        }

        DB::select('select pg_advisory_lock(?)', [self::CANDADO]);

        try {
            return $trabajo();
        } finally {
            DB::select('select pg_advisory_unlock(?)', [self::CANDADO]);
        }
    }

    /** El siguiente numero libre: se usa al registrar trabajo del dia. */
    public function siguiente(): int
    {
        return ((int) Mantenimiento::max('numero_reporte')) + 1;
    }

    /** Cuantos reportes se moverian si se inserta en esta posicion. */
    public function cuantosSeMueven(int $numero): int
    {
        return Mantenimiento::where('numero_reporte', '>=', $numero)->count();
    }

    /**
     * Abre un hueco en la posicion indicada corriendo en uno todos los
     * reportes de ahi en adelante. Devuelve cuantos se movieron.
     *
     * Funciona gracias a que la restriccion de unicidad es DEFERRABLE: el
     * UPDATE pasa transitoriamente por estados con numeros repetidos y
     * PostgreSQL solo verifica al cerrar la transaccion.
     */
    public function abrirHueco(int $numero): int
    {
        return DB::transaction(function () use ($numero) {
            $movidos = $this->cuantosSeMueven($numero);

            if ($movidos > 0) {
                DB::update(
                    'UPDATE mantenimientos
                     SET numero_reporte = numero_reporte + 1, updated_at = ?
                     WHERE numero_reporte >= ?',
                    [now(), $numero]
                );
            }

            return $movidos;
        });
    }

    /**
     * Cierra el hueco que deja un reporte eliminado: corre en menos uno
     * todos los posteriores. Devuelve cuantos se movieron.
     */
    public function cerrarHueco(int $numero): int
    {
        return DB::transaction(function () use ($numero) {
            $movidos = Mantenimiento::where('numero_reporte', '>', $numero)->count();

            if ($movidos > 0) {
                DB::update(
                    'UPDATE mantenimientos
                     SET numero_reporte = numero_reporte - 1, updated_at = ?
                     WHERE numero_reporte > ?',
                    [now(), $numero]
                );
            }

            return $movidos;
        });
    }

    /** Los numeros que faltan dentro del rango existente. */
    public function huecos(): array
    {
        $numeros = Mantenimiento::whereNotNull('numero_reporte')
            ->orderBy('numero_reporte')
            ->pluck('numero_reporte')
            ->map(fn ($n) => (int) $n)
            ->all();

        if (count($numeros) < 2) {
            return [];
        }

        $faltantes = [];
        for ($n = $numeros[0]; $n <= end($numeros); $n++) {
            $faltantes[$n] = true;
        }
        foreach ($numeros as $n) {
            unset($faltantes[$n]);
        }

        return array_keys($faltantes);
    }
}
