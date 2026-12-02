# =============================================================================
#  TestBenchPlanner - ACTUALIZACIÓN DELEGADA (la lanza cada 2 minutos la tarea
#  programada «TestBenchPlanner - actualizacion delegada», como SYSTEM).
#
#  Permite actualizar SIN permisos de administrador: una cuenta autorizada deja
#  el programa nuevo en  <instalación>\entrada\testbenchplanner.jar  y esta tarea
#  hace lo mismo que actualizar-servidor.cmd, sin preguntar:
#    1. Espera a que el fichero esté copiado del todo y se lo lleva a app\
#       (la cuenta autorizada ya no puede tocarlo).
#    2. Comprueba que es un programa de TestBenchPlanner con la interfaz.
#    3. Copia de seguridad «antes-de-actualizar» (si falla, no se toca nada).
#    4. Cambia el programa (el actual queda como testbenchplanner.anterior.jar),
#       arranca y espera a que responda.
#    5. Si no responde, VUELVE SOLA al programa anterior.
#  El resultado se escribe en entrada\resultado.txt y en logs\scripts.log.
#
#  Solo se acepta el .jar: nunca se ejecuta nada de entrada\ como SYSTEM. El
#  programa corre como LocalService, igual que siempre.
#  Activación: activar-actualizacion-delegada.cmd. Guía: docs\13, apartado 7.1.
# =============================================================================
param(
    [string]$Instalacion = ''
)
. "$PSScriptRoot\comun.ps1"

$inst = $Instalacion
if (-not $inst) { $inst = Carpeta-Instalacion $PSScriptRoot }
$entrada = Join-Path $inst 'entrada'
$recibido = Join-Path $entrada 'testbenchplanner.jar'
$resultado = Join-Path $entrada 'resultado.txt'
$pendiente = Join-Path $inst 'app\testbenchplanner.pendiente.jar'
$actual = Join-Path $inst 'app\testbenchplanner.jar'
$anterior = Join-Path $inst 'app\testbenchplanner.anterior.jar'

function Resultado([string]$texto, [string]$version = '') {
    Anotar $inst "Actualización delegada: $texto"
    try {
        $lineas = @(('{0:dd/MM/yyyy HH:mm:ss}  {1}' -f (Get-Date), $texto))
        if ($version) { $lineas += "Version: $version" }
        Add-Content -Path $resultado -Value $lineas -Encoding UTF8
    } catch {
        # el resultado también queda en logs\scripts.log
    }
}

function Jar-TieneInterfaz([string]$jar) {
    Add-Type -AssemblyName System.IO.Compression.FileSystem
    $zip = [IO.Compression.ZipFile]::OpenRead($jar)
    try {
        $entradas = @($zip.Entries | ForEach-Object { $_.FullName })
        return ($entradas -contains 'BOOT-INF/classes/static/index.html') -and
            ($entradas -contains 'BOOT-INF/classes/com/borgwarner/tbp/TestBenchPlannerApplication.class')
    } finally { $zip.Dispose() }
}

function Version-JarConfirmada($salud) {
    try {
        if (-not $salud -or $salud.Codigo -ne 200 -or -not $salud.Datos -or $salud.Datos.estado -ne 'ok') { return }
        $zip = [IO.Compression.ZipFile]::OpenRead($actual)
        try {
            $manifiesto = $zip.GetEntry('META-INF/MANIFEST.MF')
            if (-not $manifiesto) { return }
            $lector = [IO.StreamReader]::new($manifiesto.Open())
            try {
                # Leer solo los atributos principales, no las secciones por entrada.
                while ($null -ne ($linea = $lector.ReadLine()) -and $linea -ne '') {
                    if ($linea -match '^Implementation-Version: ([0-9]+(?:\.[0-9]+){2}(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?)$') {
                        if ($Matches[1] -ceq [string]$salud.Datos.version) { return $Matches[1] }
                        return
                    }
                }
            } finally { $lector.Dispose() }
        } finally { $zip.Dispose() }
    } catch {
        # No poder acreditar la versión no cambia el resultado ni provoca rollback.
    }
}

function Version-Ahora {
    $s = Consultar-Salud $inst 5
    if ($s.Datos) { return [string]$s.Datos.version }
    return '?'
}

if (-not (Test-Path $recibido)) { exit 0 }
try {
    # 1. ¿Copiado del todo? (sin cambios en el último minuto y sin nadie escribiéndolo)
    if (((Get-Date) - (Get-Item $recibido).LastWriteTime).TotalSeconds -lt 60) { exit 0 }
    try { $f = [IO.File]::Open($recibido, 'Open', 'Read', 'None'); $f.Dispose() } catch { exit 0 }
    # Copiar (no mover): la copia hereda los permisos de app\, que la cuenta autorizada no puede cambiar.
    Copy-Item $recibido $pendiente -Force
    Remove-Item $recibido -Force
    $mb = [math]::Round((Get-Item $pendiente).Length / 1MB, 1)

    # 2. ¿Es un programa de TestBenchPlanner con interfaz?
    $valido = $false
    try { $valido = Jar-TieneInterfaz $pendiente } catch { $valido = $false }
    if (-not $valido) {
        Remove-Item $pendiente -Force
        Resultado 'RECHAZADO: el fichero no es un programa de TestBenchPlanner con la interfaz (compila con frontend\dist y deja backend\target\testbenchplanner.jar). No se ha cambiado nada.'
        exit 1
    }
    if ((Test-Path $actual) -and ((Get-FileHash $actual).Hash -eq (Get-FileHash $pendiente).Hash)) {
        Remove-Item $pendiente -Force
        Resultado 'Nada que actualizar: el servidor ya tiene exactamente este programa.'
        exit 0
    }
    $versionAntes = Version-Ahora
    Resultado "Recibido un programa nuevo ($mb MB). Versión actual: $versionAntes. Haciendo copia de seguridad..."

    # 3. Copia previa
    & (Join-Path $inst 'herramientas\copia-seguridad.ps1') -Motivo 'antes-de-actualizar' -Instalacion $inst
    if ($LASTEXITCODE -eq 1) {
        Remove-Item $pendiente -Force
        Resultado 'FALLO: la copia de seguridad previa ha fallado. No se ha cambiado nada.'
        exit 1
    }

    # 4. Cambio y arranque
    Parar-Servicio
    if (Test-Path $actual) { Copy-Item $actual $anterior -Force }
    Copy-Item $pendiente $actual -Force
    Remove-Item $pendiente -Force
    Arrancar-Servicio
    if (Esperar-Salud $inst 240) {
        $salud = Consultar-Salud $inst 5
        $versionAhora = if ($salud.Datos) { [string]$salud.Datos.version } else { '?' }
        Resultado "OK: actualizado de la versión $versionAntes a la $versionAhora. Los usuarios tienen que volver a entrar." (Version-JarConfirmada $salud)
        exit 0
    }

    # 5. Vuelta atrás automática
    Resultado 'FALLO: el programa nuevo no responde (ver logs\testbenchplanner.log). Volviendo al anterior...'
    Parar-Servicio
    Copy-Item $actual (Join-Path $inst 'app\testbenchplanner.fallido.jar') -Force
    if (Test-Path $anterior) { Copy-Item $anterior $actual -Force }
    Arrancar-Servicio
    if (Esperar-Salud $inst 240) {
        Resultado "De vuelta en el programa anterior (versión $(Version-Ahora)): el servidor sigue funcionando. El programa que falló queda como app\testbenchplanner.fallido.jar."
        exit 2
    }
    Resultado ('FALLO GRAVE: tampoco responde el programa anterior (probablemente una migración nueva ya cambió la base). ' +
        'Hace falta un administrador: herramientas\restaurar-copia.cmd con la copia «antes-de-actualizar».')
    exit 1
} catch {
    Resultado "FALLO: $($_.Exception.Message)"
    try {
        $svc = Get-Service -Name $NombreServicio -ErrorAction SilentlyContinue
        if ($svc -and $svc.Status -eq 'Stopped') { Arrancar-Servicio }
    } catch {
        # nada más que hacer sin un administrador
    }
    exit 1
}
