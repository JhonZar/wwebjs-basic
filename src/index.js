require('dotenv').config();

const express = require('express');
const cors = require('cors');
const http = require('http');
const fs = require('fs');
const path = require('path');
const { Client, LocalAuth } = require('whatsapp-web.js');
const qrcode = require('qrcode');
const { Server: IOServer } = require('socket.io');

const app = express();
const port = process.env.PORT || 3001;
const frontendOrigin = process.env.FRONTEND_ORIGIN || 'http://localhost:5173';

app.use(cors({
  origin: frontendOrigin,
  methods: ['GET', 'POST'],
  credentials: true
}));
app.use(express.json());

const server = http.createServer(app);
const io = new IOServer(server, {
  cors: {
    origin: frontendOrigin,
    methods: ['GET', 'POST'],
    credentials: true
  }
});

// Estado global para nuevos clientes
let latestQr = null;
let latestConnected = false;
let latestStats = {};

// Cliente WhatsApp con sesión local persistente
const clientId = process.env.SESSION_ID || 'my-app';
const AUTH_DIR = path.join(process.cwd(), '.wwebjs_auth', clientId);

function createClient() {
  const c = new Client({
    authStrategy: new LocalAuth({ clientId }),
    puppeteer: {
      headless: true,
      args: ['--no-sandbox', '--disable-setuid-sandbox'],
    },
  });

  c.on('qr', async (qrString) => {
    try {
      latestQr = await qrcode.toDataURL(qrString);
    } catch (e) {
      latestQr = null;
      console.error('Error generando QR:', e.message);
    }
    latestConnected = false;
    latestStats = {};
    io.emit('qr', latestQr);
    io.emit('status', { connected: false, qr: latestQr, stats: {} });
    console.log('📡 QR listo para escanear');
  });

  c.on('authenticated', () => {
    console.log('🔑 Autenticado');
  });

  c.on('ready', () => {
    latestConnected = true;
    latestQr = null;
    io.emit('status', { connected: true, stats: latestStats });
    console.log('🚀 Cliente listo — sesión vinculada');
  });

  c.on('auth_failure', (err) => {
    latestConnected = false;
    io.emit('status', { connected: false, qr: latestQr, stats: {} });
    console.error('❌ Falla de autenticación:', err?.message || err);
  });

  c.on('disconnected', (reason) => {
    latestConnected = false;
    latestQr = null; // Limpiar QR si se desconecta
    io.emit('status', { connected: false, qr: null, stats: {} });
    console.log('🔌 Cliente desconectado:', reason);
  });

  // Utilidad básica para probar vida
  c.on('message', async (msg) => {
    if (msg.body === '!ping') {
      await msg.reply('pong');
    }
    if (msg.body && msg.body.startsWith('!echo ')) {
      await msg.reply(msg.body.slice(6));
    }
  });

  c.initialize();
  return c;
}

// Primera inicialización
let client = createClient();

// Nueva conexión Socket.IO: enviar estado actual
io.on('connection', (socket) => {
  socket.emit('status', {
    connected: latestConnected,
    qr: latestQr,
    stats: latestStats
  });
  if (!latestConnected && latestQr) {
    socket.emit('qr', latestQr);
  }
});

// --- Endpoint para enviar mensajes --- //
app.post('/api/whatsapp/send-message', async (req, res) => {
  const { to, message } = req.body || {};

  // Validaciones básicas
  if (!to || !message) {
    return res.status(400).json({ error: 'Se requieren "to" y "message".' });
  }

  // Verificar si el cliente de WhatsApp está listo
  if (!latestConnected) {
    return res.status(503).json({ error: 'Cliente de WhatsApp no conectado. Por favor, escanee el QR.' });
  }

  // Formatear el número (WhatsApp-web.js requiere el número con el código de país y sin '+')
  let formattedTo = to.startsWith('+') ? to.substring(1) : to; // Elimina el '+' si existe
  if (!formattedTo.endsWith('@c.us')) {
    formattedTo = `${formattedTo}@c.us`; // sufijo para número de usuario
  }

  try {
    // Opción directa
    await client.sendMessage(formattedTo, message);

    // Alternativa usando chat (si quisieras validar el chat existe):
    // const chat = await client.getChatById(formattedTo);
    // await chat.sendMessage(message);

    console.log(`✅ Mensaje enviado a ${to}`);
    res.json({ success: true, to: formattedTo });
  } catch (error) {
    console.error(`❌ Error al enviar a ${to}:`, error?.message || error);
    res.status(500).json({ error: `Fallo al enviar el mensaje: ${error?.message || error}` });
  }
});

// --- Endpoint para forzar logout y generar nuevo QR --- //
app.post('/api/whatsapp/logout', async (req, res) => {
  try {
    await client.logout();
    console.log('🔒 logout() ejecutado');
  } catch (err) {
    console.warn('⚠️ Error en logout():', err.message);
  }
  try {
    await client.destroy();
    console.log('🗑️ Cliente destruido');
  } catch (err) {
    console.warn('⚠️ Error en destroy():', err.message);
  }
  // Borra credenciales
  try {
    if (fs.existsSync(AUTH_DIR)) {
      fs.rmSync(AUTH_DIR, { recursive: true, force: true });
      console.log('🧹 Carpeta de auth eliminada');
    }
  } catch (err) {
    console.warn('⚠️ No se pudo borrar auth:', err.message);
  }
  // Reinicia el cliente
  client = createClient();
  console.log('🔄 Cliente reiniciado, esperando nuevo QR...');
  return res.json({ ok: true });
});

// Endpoint HTTP para status
app.get('/api/whatsapp/status', (req, res) => {
  res.json({ connected: latestConnected, qr: latestQr, stats: latestStats });
});

server.listen(port, () =>
  console.log(`🌐 WhatsApp-WS corriendo en http://localhost:${port} (frontend: ${frontendOrigin})`)
);
