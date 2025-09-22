
# wwebjs-basic-check

Proyecto mínimo para comprobar rápidamente si **whatsapp-web.js** sigue funcionando en tu entorno.

## Requisitos
- Node.js 18 o superior
- WhatsApp en tu teléfono con sesión activa

## Instalación
```bash
npm install
```

## Ejecución
```bash
npm run start
```
Escanea el QR que aparece en la terminal desde **WhatsApp > Dispositivos vinculados**.

Si quieres hot-reload:
```bash
npm run dev
```

## Prueba rápida
1. En cualquier chat envía `!ping` y el bot responderá `pong`.
2. Para enviar un mensaje por HTTP:
   - Con la app corriendo, abre:
     - `http://localhost:3000/send?to=5917XXXXXXXX&text=hola%20desde%20wwebjs`
   - Reemplaza `5917XXXXXXXX` por tu número en formato internacional (para Bolivia usa **591** + número).
   - También puedes pasar un JID directamente: `###########@c.us`.

## Notas
- Se usa `LocalAuth` para persistir la sesión en `.wwebjs_auth`.
- En servidores Linux sin GUI, Puppeteer se lanza con `--no-sandbox`.
- Este proyecto es **solo de prueba**. Respeta los términos de servicio de WhatsApp y evita spam.

## Variables de entorno
Copia `.env.example` a `.env` si quieres personalizar:
```
PORT=3000
SESSION_ID=default
```
