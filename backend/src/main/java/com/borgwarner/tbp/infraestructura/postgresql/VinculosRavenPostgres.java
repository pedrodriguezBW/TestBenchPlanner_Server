package com.borgwarner.tbp.infraestructura.postgresql;

import com.borgwarner.tbp.aplicacion.puertos.VinculosRaven;
import com.borgwarner.tbp.dominio.comun.JsonJs;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.stereotype.Repository;

import java.util.LinkedHashMap;
import java.util.Map;
import java.util.Objects;
import java.util.UUID;
import java.util.function.Function;

@Repository
@ConditionalOnProperty(name = "planner.almacen", havingValue = "postgresql")
public class VinculosRavenPostgres implements VinculosRaven {
    private final BaseDatos bd;

    public VinculosRavenPostgres(BaseDatos bd) {
        this.bd = bd;
    }

    @Override
    public Map<String, Tarea> listar(String banco) {
        var salida = new LinkedHashMap<String, Tarea>();
        bd.jdbc().query("""
                SELECT e.uid, v.tarea_id, v.codigo, v.ruta
                FROM ensayo e JOIN ensayo_vinculo_raven v ON v.origen = e.raven_origen
                WHERE e.banco = ?
                """, (org.springframework.jdbc.core.RowCallbackHandler) rs ->
                salida.put(rs.getString(1), new Tarea(rs.getLong(2), rs.getString(3), rs.getString(4))), banco);
        return salida;
    }

    @Override
    public <T> T conEnsayo(String banco, String id, String textoLeido, Function<Ensayo, T> operacion) {
        return bd.enTransaccion(() -> {
            var filas = bd.jdbc().query("""
                    SELECT raven_origen, data_json FROM ensayo WHERE uid = ? AND banco = ? FOR UPDATE
                    """, (rs, n) -> new Datos(rs.getObject(1, UUID.class), rs.getString(2)), id, banco);
            if (filas.isEmpty() || !Objects.equals(textoLeido, filas.get(0).texto())) {
                throw new com.borgwarner.tbp.aplicacion.ServicioRaven.Fallo(409, "The trial moved or changed. Reload it before continuing.");
            }
            UUID origen = filas.get(0).origen();
            var tarea = bd.jdbc().query("SELECT tarea_id, codigo, ruta FROM ensayo_vinculo_raven WHERE origen = ?",
                    (rs, n) -> new Tarea(rs.getLong(1), rs.getString(2), rs.getString(3)), origen);
            return operacion.apply(new Ensayo(origen, tarea.isEmpty() ? null : tarea.get(0)));
        });
    }

    private record Datos(UUID origen, String texto) {}

    @Override
    public void guardar(UUID origen, String idEnsayo, Tarea tarea, boolean actualizacion) {
        int filas = bd.jdbc().update("""
                INSERT INTO ensayo_vinculo_raven(origen, tarea_id, codigo, ruta) VALUES (?, ?, ?, ?)
                ON CONFLICT (origen) DO UPDATE SET codigo = excluded.codigo, ruta = excluded.ruta
                WHERE ensayo_vinculo_raven.tarea_id = excluded.tarea_id
                """, origen, tarea.id(), tarea.codigo(), tarea.ruta());
        if (filas != 1) throw new com.borgwarner.tbp.aplicacion.ServicioRaven.Fallo(409, "The trial already has a different Raven task.");
        Auditoria.anotar(bd, bd.actor(), "raven", idEnsayo,
                actualizacion ? Auditoria.MODIFICACION : Auditoria.ALTA, null, JsonJs.mapper().valueToTree(tarea).toString());
    }
}
