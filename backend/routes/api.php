<?php

use App\Http\Controllers\Api\AuthController;
use App\Http\Controllers\Api\MantenimientoController;
use App\Http\Controllers\Api\SyncController;
use Illuminate\Support\Facades\Route;

/*
|--------------------------------------------------------------------------
| API - Gestion Biomedica
|--------------------------------------------------------------------------
| Todo exige token, salvo el login y el ping.
|
| El ping queda abierto a proposito: la PWA lo usa para distinguir "no hay
| servidor" de "el token vencio", y necesita poder preguntarlo antes de
| tener sesion. No revela ningun dato.
*/

Route::post('auth/login', [AuthController::class, 'login']);
Route::post('auth/codigo', [AuthController::class, 'pedirCodigo']);
Route::post('auth/codigo/verificar', [AuthController::class, 'verificarCodigo']);
Route::get('sync/ping', [SyncController::class, 'ping']);

Route::middleware('token')->group(function () {

    /* ---------- Sesion ---------- */
    Route::prefix('auth')->group(function () {
        Route::get('yo', [AuthController::class, 'yo']);
        Route::post('logout', [AuthController::class, 'logout']);
        Route::put('perfil', [AuthController::class, 'actualizarPerfil']);
        Route::put('contrasena', [AuthController::class, 'cambiarContrasena']);
    });

    /* ---------- Sincronizacion IndexedDB <-> PostgreSQL ---------- */
    Route::prefix('sync')->group(function () {
        Route::get('descargar', [SyncController::class, 'descargar']);
        Route::post('mantenimientos', [SyncController::class, 'mantenimientos']);
    });

    /* ---------- Consecutivo de reportes ---------- */
    Route::prefix('reportes')->group(function () {
        Route::get('siguiente', [MantenimientoController::class, 'siguienteReporte']);
        Route::get('previsualizar-insercion', [MantenimientoController::class, 'previsualizarInsercion']);
        Route::post('insertar', [MantenimientoController::class, 'insertarReporte']);
    });

    /* ---------- Mantenimientos ---------- */
    Route::delete('mantenimientos/{id}', [MantenimientoController::class, 'destroy']);
});
