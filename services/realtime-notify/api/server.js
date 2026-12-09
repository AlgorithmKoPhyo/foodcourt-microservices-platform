require('dotenv').config();
const http = require('http');
const { Server } = require('socket.io');
const { createAdapter } = require('@socket.io/redis-adapter');
const app = require('./app');
const { pubClient, subClient } = require('./config/redis');
const { startBroadcastConsumer } = require('./events/broadcastConsumer');

const PORT = Number(process.env.PORT || 4005);

const httpServer = http.createServer(app);
const io = new Server(httpServer, {
  cors: {
    origin: '*',
    methods: ['GET', 'POST'],
  },
});

io.adapter(createAdapter(pubClient, subClient));

io.on('connection', (socket) => {
  // Client can join rooms via query params or 'join' event:
  // e.g. socket.emit('join', { room: 'queue:court' }) or ['stall:123', 'table:T01']
  const initialRooms = socket.handshake.query?.rooms;
  if (typeof initialRooms === 'string' && initialRooms.trim()) {
    for (const r of initialRooms.split(',')) {
      const clean = r.trim();
      if (clean) socket.join(clean);
    }
  }

  socket.on('join', (payload) => {
    const roomsToJoin = Array.isArray(payload)
      ? payload
      : payload?.rooms
      ? payload.rooms
      : payload?.room
      ? [payload.room]
      : [];

    for (const r of roomsToJoin) {
      if (typeof r === 'string' && r.trim()) {
        socket.join(r.trim());
      }
    }
  });

  socket.on('leave', (room) => {
    if (typeof room === 'string' && room.trim()) {
      socket.leave(room.trim());
    }
  });
});

const start = async () => {
  try {
    await Promise.all([
      pubClient.status === 'ready' ? Promise.resolve() : pubClient.connect().catch(() => {}),
      subClient.status === 'ready' ? Promise.resolve() : subClient.connect().catch(() => {}),
    ]);
    await startBroadcastConsumer(io);

    httpServer.listen(PORT, () => {
      console.log(`[realtime-notify] Listening on port ${PORT}`);
    });
  } catch (err) {
    console.error('[realtime-notify] Startup failed:', err);
    process.exit(1);
  }
};

start();
