select (select count(*) from mantenimientos)                          as mantenimientos,
       (select count(*) from mantenimientos where deleted_at is null) as vigentes,
       (select max(numero_reporte) from mantenimientos)               as ultimo_reporte,
       (select count(*) from dispositivos)                            as dispositivos,
       (select count(*) from users)                                   as usuarios;
