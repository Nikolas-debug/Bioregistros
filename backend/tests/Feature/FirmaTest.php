<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class FirmaTest extends TestCase
{
    use RefreshDatabase;

    public function test_la_firma_se_guarda_se_valida_y_se_quita(): void
    {
        $this->withToken(User::factory()->create(['activo' => true])->generarToken());

        // Cabecera minima de un JPEG de 1x1.
        $jpeg = "\xFF\xD8\xFF\xC0\x00\x11\x08\x00\x01\x00\x01\x03\x01\x11\x00\x02\x11\x00\x03\x11\x00\xFF\xD9";
        $firma = 'data:image/jpeg;base64,'.base64_encode($jpeg);

        $this->putJson('/api/auth/perfil', ['firma' => $firma])->assertOk()->assertJsonPath('usuario.firma', $firma);

        // Cambiar otro dato no la borra, y nada que no sea un JPEG la reemplaza.
        $this->putJson('/api/auth/perfil', ['cargo' => 'Ingeniero'])->assertOk();
        foreach (['hola', 'data:image/svg+xml;base64,PHN2Zz4=', 'data:image/jpeg;base64,'.base64_encode('<svg>')] as $mala) {
            $this->putJson('/api/auth/perfil', ['firma' => $mala])->assertStatus(422);
        }
        $this->getJson('/api/auth/yo')->assertOk()->assertJsonPath('usuario.firma', $firma);

        $this->putJson('/api/auth/perfil', ['firma' => null])->assertOk()->assertJsonPath('usuario.firma', null);
    }
}
