# Instala el servidor de música de Liquid en esta laptop (Windows 10/11). Ejecutar como administrador:
#   powershell -ExecutionPolicy Bypass -File servidor\instalar.ps1
# Hace: Python + ffmpeg + dependencias, la contraseña (la escribes tú; solo se guarda su huella),
# arranque automático al encender (aunque nadie inicie sesión), que no se duerma, y Tailscale Funnel
# para que Liquid la alcance desde cualquier sitio por https sin abrir puertos del router.
$ErrorActionPreference = 'Stop'
$aqui = Split-Path -Parent $MyInvocation.MyCommand.Path

$admin = ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
if (-not $admin) { throw 'Abre PowerShell como administrador y vuelve a ejecutar este script.' }

function Paso($t) { Write-Host "`n== $t" -ForegroundColor Cyan }
function Refrescar-Path { $env:PATH = [Environment]::GetEnvironmentVariable('PATH', 'Machine') + ';' + [Environment]::GetEnvironmentVariable('PATH', 'User') }

Paso 'Python y ffmpeg'
if (-not (Get-Command python -ErrorAction SilentlyContinue) -or -not (python -c "import sys; print(sys.version_info >= (3, 10))" 2>$null | Select-String True)) {
  winget install -e --id Python.Python.3.12 --scope machine --accept-source-agreements --accept-package-agreements
  Refrescar-Path
}
if (-not (Get-Command ffmpeg -ErrorAction SilentlyContinue)) {
  winget install -e --id Gyan.FFmpeg --accept-source-agreements --accept-package-agreements
  Refrescar-Path
}

Paso 'Entorno de Python y dependencias'
$venv = Join-Path $aqui '.venv'
if (-not (Test-Path $venv)) { python -m venv $venv }
$py = Join-Path $venv 'Scripts\python.exe'
& $py -m pip install -q -U pip
& $py -m pip install -q -U -r (Join-Path $aqui 'requirements.txt')
if ($LASTEXITCODE -ne 0) { throw 'No se instalaron las dependencias de Python.' }

Paso 'Contraseña'
$cfg = Join-Path $env:USERPROFILE 'LiquidMusica\config.json'
if ((Test-Path $cfg) -and ((Get-Content $cfg -Raw) -match 'huella')) {
  Write-Host 'Ya hay contraseña. Para cambiarla:  servidor\.venv\Scripts\python servidor\servidor.py --clave'
} else {
  & $py (Join-Path $aqui 'servidor.py') --clave
  if ($LASTEXITCODE -ne 0) { throw 'No se guardó la contraseña.' }
}

Paso 'Arranque automático al encender'
$accion = New-ScheduledTaskAction -Execute 'powershell.exe' -Argument "-NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File `"$aqui\arrancar.ps1`""
$disparo = New-ScheduledTaskTrigger -AtStartup
# S4U: corre al encender aunque nadie inicie sesión, con tu usuario (tu carpeta LiquidMusica)
$quien = New-ScheduledTaskPrincipal -UserId "$env:USERDOMAIN\$env:USERNAME" -LogonType S4U -RunLevel Limited
$ajustes = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -StartWhenAvailable `
  -ExecutionTimeLimit ([TimeSpan]::Zero) -RestartCount 999 -RestartInterval (New-TimeSpan -Minutes 1)
Register-ScheduledTask -TaskName 'LiquidServidor' -Action $accion -Trigger $disparo -Principal $quien -Settings $ajustes -Force | Out-Null
Start-ScheduledTask -TaskName 'LiquidServidor'

Paso 'Que no se duerma (enchufada) y que cerrar la tapa no la apague'
powercfg /change standby-timeout-ac 0
powercfg /change hibernate-timeout-ac 0
powercfg /setacvalueindex SCHEME_CURRENT SUB_BUTTONS LIDACTION 0
powercfg /setactive SCHEME_CURRENT

Paso 'Comprobando el servidor'
$ok = $false
foreach ($i in 1..30) {
  try { if ((Invoke-RestMethod http://127.0.0.1:8787/api/hola -TimeoutSec 2).liquid) { $ok = $true; break } } catch { Start-Sleep 2 }
}
if (-not $ok) { throw "El servidor no responde. Mira $env:USERPROFILE\LiquidMusica\servidor.log" }
Write-Host 'Servidor en marcha en http://127.0.0.1:8787' -ForegroundColor Green

Paso 'Tailscale Funnel (acceso desde fuera, https, sin abrir puertos)'
if (-not (Get-Command tailscale -ErrorAction SilentlyContinue)) {
  winget install -e --id Tailscale.Tailscale --accept-source-agreements --accept-package-agreements
  Refrescar-Path
  $env:PATH += ';C:\Program Files\Tailscale'
}
$estado = tailscale status 2>&1 | Out-String
if ($estado -match 'Logged out|NeedsLogin|not running') {
  Write-Host 'Inicia sesión en Tailscale en la ventana del navegador que se abre (cuenta gratuita).' -ForegroundColor Yellow
  tailscale up
}
# Sin esto, en Windows Tailscale solo conecta cuando alguien inicia sesión
tailscale set --unattended
if ($LASTEXITCODE -ne 0) { throw 'No se pudo activar el modo desatendido de Tailscale.' }
# Si otra app (p. ej. el Motor de Liquid) ya publica en 443, no se la quita: usa otro puerto de Funnel
$web = (tailscale serve status --json | Out-String | ConvertFrom-Json).Web
$puerto = $null
foreach ($p in 443, 8443, 10000) {
  $sitio = $web.PSObject.Properties | Where-Object { $_.Name -like "*:$p" }
  if (-not $sitio -or $sitio.Value.Handlers.'/'.Proxy -eq 'http://127.0.0.1:8787') { $puerto = $p; break }
}
if (-not $puerto) { throw 'Los puertos de Funnel (443, 8443 y 10000) ya están ocupados.' }
# --bg: queda configurado y vuelve solo tras reiniciar. La primera vez puede pedir activar Funnel con un enlace.
tailscale funnel --bg --https=$puerto 8787
if ($LASTEXITCODE -ne 0) { throw 'Tailscale Funnel no se activó.' }
$dns = (tailscale status --json | ConvertFrom-Json).Self.DNSName.TrimEnd('.')
Write-Host "`nLISTO. Dirección para Liquid (Ajustes → Tu laptop):" -ForegroundColor Green
$sufijo = if ($puerto -eq 443) { '' } else { ":$puerto" }
Write-Host "  https://$dns$sufijo" -ForegroundColor Green
