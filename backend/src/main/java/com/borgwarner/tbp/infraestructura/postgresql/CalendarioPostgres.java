package com.borgwarner.tbp.infraestructura.postgresql;

import com.borgwarner.tbp.aplicacion.puertos.AlmacenCalendario;
import com.borgwarner.tbp.dominio.calendario.ArchivoFestivos;
import com.borgwarner.tbp.dominio.calendario.Calendario;
import com.borgwarner.tbp.dominio.calendario.Fechas;
import com.borgwarner.tbp.dominio.calendario.Festivo;
import com.borgwarner.tbp.dominio.comun.JsonJs;
import com.borgwarner.tbp.infraestructura.comun.CalendarioJson;
import com.fasterxml.jackson.databind.node.ObjectNode;

import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.TreeMap;
import java.util.function.UnaryOperator;

/** Calendario operativo y archivo anual comunes. Escrituras serializadas y auditadas. */
public class CalendarioPostgres implements AlmacenCalendario {
    private static final String CERROJO = "calendario";
    private static final String LECTURA = """
            SELECT anio, saltar_festivos,
                   COALESCE((SELECT jsonb_agg(jsonb_build_object('date', to_char(fecha, 'YYYY-MM-DD'), 'name', nombre)
                                              ORDER BY fecha) FROM festivo), '[]'::jsonb)::text AS festivos
            """;
    private final BaseDatos bd;

    public CalendarioPostgres(BaseDatos bd) {
        this.bd = bd;
    }

    @Override
    public boolean compartido() {
        return true;
    }

    @Override
    public Calendario leer(LocalDate hoy) {
        List<Calendario> filas = bd.jdbc().query(LECTURA + " FROM calendario WHERE id = 1", (rs, i) -> leerActivo(rs));
        if (!filas.isEmpty()) return filas.get(0);
        return modificar(guardado -> guardado == null ? ArchivoFestivos.legado(Calendario.porDefecto(hoy)) : guardado).activo();
    }

    @Override
    public ArchivoFestivos leerArchivo(LocalDate hoy) {
        ArchivoFestivos guardado = leerGuardado();
        return guardado == null ? ArchivoFestivos.legado(Calendario.porDefecto(hoy)) : guardado;
    }

    @Override
    public void guardar(Calendario calendario) {
        modificar(anterior -> anterior == null ? ArchivoFestivos.legado(calendario) : anterior.conActivo(calendario));
    }

    @Override
    public ArchivoFestivos aplicarAnio(LocalDate hoy, int anio, ArchivoFestivos.Cambio cambio) {
        return modificar(anterior -> (anterior == null ? ArchivoFestivos.legado(Calendario.porDefecto(hoy)) : anterior)
                .aplicar(anio, cambio));
    }

    private ArchivoFestivos modificar(UnaryOperator<ArchivoFestivos> cambios) {
        return bd.enTransaccion(() -> {
            bd.bloquear(CERROJO);
            ArchivoFestivos anterior = leerGuardado();
            ArchivoFestivos nuevo = cambios.apply(anterior);
            if (nuevo != anterior) escribir(nuevo, anterior);
            return nuevo;
        });
    }

    private ArchivoFestivos leerGuardado() {
        List<ArchivoFestivos> filas = bd.jdbc().query(LECTURA + ", festivos_por_anio::text AS archivo FROM calendario WHERE id = 1",
                (rs, i) -> new ArchivoFestivos(leerActivo(rs), CalendarioJson.leerArchivo(JsonJs.leer(rs.getString("archivo")))));
        return filas.isEmpty() ? null : filas.get(0);
    }

    private static Calendario leerActivo(java.sql.ResultSet rs) throws java.sql.SQLException {
        return new Calendario(rs.getInt("anio"), rs.getBoolean("saltar_festivos"),
                CalendarioJson.leerFestivos(JsonJs.leer(rs.getString("festivos"))));
    }

    private void escribir(ArchivoFestivos archivo, ArchivoFestivos anterior) {
        Calendario calendario = archivo.activo();
        var actor = bd.actor();
        bd.jdbc().update("""
                INSERT INTO calendario (id, anio, saltar_festivos, actualizado_en, actualizado_por, festivos_por_anio)
                VALUES (1, ?, ?, now(), ?, CAST(? AS jsonb))
                ON CONFLICT (id) DO UPDATE SET anio = EXCLUDED.anio, saltar_festivos = EXCLUDED.saltar_festivos,
                    actualizado_en = now(), actualizado_por = EXCLUDED.actualizado_por, festivos_por_anio = EXCLUDED.festivos_por_anio
                """, calendario.anio(), calendario.saltarFestivos(), actor.email(),
                JsonJs.escribir(CalendarioJson.escribirArchivo(JsonJs.objetoVacio(), archivo)));
        Map<LocalDate, String> festivos = normalizar(calendario.festivos());
        if (anterior == null || !normalizar(anterior.activo().festivos()).equals(festivos)) {
            bd.jdbc().update("DELETE FROM festivo");
            List<Object[]> filas = new ArrayList<>();
            festivos.forEach((dia, nombre) -> filas.add(new Object[]{dia, nombre}));
            if (!filas.isEmpty()) {
                bd.jdbc().batchUpdate("INSERT INTO festivo (fecha, nombre) VALUES (?, ?)", filas);
            }
        }
        Auditoria.anotar(bd, actor, "calendario", "1", anterior == null ? Auditoria.ALTA : Auditoria.MODIFICACION,
                anterior == null ? null : describir(anterior), describir(archivo));
    }

    private static Map<LocalDate, String> normalizar(List<Festivo> lista) {
        Map<LocalDate, String> fechas = new TreeMap<>();
        for (Festivo f : lista) {
            LocalDate dia = Fechas.dia(f.date());
            if (dia != null) fechas.putIfAbsent(dia, f.name() == null ? "" : f.name());
        }
        return fechas;
    }

    private static String describir(ArchivoFestivos archivo) {
        Calendario c = archivo.activo();
        ObjectNode raiz = JsonJs.objetoVacio().put("year", c.anio()).put("skipHolidays", c.saltarFestivos());
        CalendarioJson.escribirFestivos(raiz.putArray("holidays"), c.festivos());
        CalendarioJson.escribirArchivo(raiz.putObject("holidaysByYear"), archivo);
        return JsonJs.escribir(raiz);
    }
}
