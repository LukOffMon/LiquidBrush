# Clave de YouTube para buscar por nombre (v110)

Liquid ya busca en YouTube por nombre. Con la clave oficial encuentra casi todo; sin ella usa MusicBrainz, que solo conoce el vídeo de algunas canciones.

La clave es gratis y no lleva tarjeta. La app nunca la ve: vive en el Worker `liquid-cuentas` como secreto.

## 1. Crear la clave (unos 5 minutos)

1. Entra en <https://console.cloud.google.com/> con la cuenta de Liquid.
2. Arriba, **Seleccionar proyecto → Proyecto nuevo**, llámalo `liquid` y créalo.
3. Menú **APIs y servicios → Biblioteca**, busca **YouTube Data API v3** y pulsa **Habilitar**.
4. **APIs y servicios → Credenciales → Crear credenciales → Clave de API**. Copia la clave.
5. En esa clave, **Editar** → *Restricciones de API* → **Restringir clave** → marca solo **YouTube Data API v3** → Guardar.
   (No le pongas restricción por sitio web: la usa el Worker, no el navegador.)

## 2. Guardarla en el Worker y desplegar

```powershell
cd C:\Users\Offic\LiquidBrush\cuentas
npx wrangler secret put YT_CLAVE
```

Pega la clave cuando lo pida. Después despliega el Worker 1.7.0 (incluye lo de 1.5.0 y 1.6.0):

```powershell
npx wrangler d1 migrations apply liquid-cuentas-db --remote
npx wrangler deploy
```

Comprobación: abrir `https://liquid-cuentas.liquidbulletofficial.workers.dev/yt/buscar?q=despacito` debe devolver `{"canciones":[…]}`.

## Cupo

- Google da 10.000 unidades al día gratis. Cada búsqueda nueva gasta 101 (unas 99 búsquedas distintas al día entre todos).
- Lo ya buscado sale de la caché del Worker durante 7 días y no gasta nada.
- Si el cupo se acaba, la app pasa sola a MusicBrainz hasta el día siguiente.
- Si se queda corto, se puede pedir más cupo gratis en Google Cloud (*Cuotas → YouTube Data API v3 → Solicitar aumento*).
