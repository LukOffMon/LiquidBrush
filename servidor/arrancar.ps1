# Arranca el servidor de música de Liquid. Lo lanza la tarea programada «LiquidServidor» al encender la laptop.
# Antes de arrancar pone al día yt-dlp (YouTube cambia a menudo y las versiones viejas dejan de bajar).
$ErrorActionPreference = 'Continue'
$aqui = Split-Path -Parent $MyInvocation.MyCommand.Path
$py = Join-Path $aqui '.venv\Scripts\python.exe'
$log = Join-Path $env:USERPROFILE 'LiquidMusica\servidor.log'
New-Item -ItemType Directory -Force (Split-Path $log) | Out-Null

# ffmpeg instalado con winget puede no estar aún en el PATH de esta sesión
$ff = Get-ChildItem "$env:LOCALAPPDATA\Microsoft\WinGet\Packages" -Recurse -Filter ffmpeg.exe -ErrorAction SilentlyContinue | Select-Object -First 1
if ($ff) { $env:PATH = "$($ff.DirectoryName);$env:PATH" }

& $py -m pip install -q -U yt-dlp *>> $log
while ($true) {
  "[$(Get-Date -Format s)] arrancando" | Out-File -Append $log -Encoding utf8
  & $py (Join-Path $aqui 'servidor.py') *>> $log
  # Si se cae, vuelve a arrancar a los 10 s
  Start-Sleep -Seconds 10
}
