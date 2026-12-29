import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import cors from 'cors';
import express from 'express';
import { Server } from 'socket.io';
import { RoomManager } from './roomManager.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

function resolveClientDistDir(): string | null {
  const candidates = [
    // Compiled server at dist/server/server/index.js -> dist/client
    path.resolve(__dirname, '../../client'),
    // Dev server at server/index.ts -> dist/client
    path.resolve(__dirname, '../dist/client'),
  ];
  for (const dir of candidates) {
    if (fs.existsSync(path.join(dir, 'index.html'))) {
      return dir;
    }
  }
  return null;
}

export function createPokerServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(cors());
  app.use(express.json());

  const httpServer = http.createServer(app);
  const io = new Server(httpServer, {
    cors: {
      origin: '*',
      methods: ['GET', 'POST'],
    },
    pingInterval: 15000,
    pingTimeout: 25000,
  });

  const roomManager = new RoomManager(io);

  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'ok',
      rooms: roomManager.getRoomCount(),
      uptimeSec: Math.floor(process.uptime()),
    });
  });

  app.get('/api/rooms/:code', (req, res) => {
    res.json(roomManager.getRoomSummary(req.params.code));
  });

  io.on('connection', (socket) => {
    roomManager.registerSocketHandlers(socket);
  });

  // Serve built Vite SPA in production (single-port deployment)
  const clientDistDir = resolveClientDistDir();
  if (clientDistDir) {
    app.use(express.static(clientDistDir));
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api') || req.path.startsWith('/socket.io')) {
        return next();
      }
      res.sendFile(path.join(clientDistDir, 'index.html'));
    });
  }

  return { app, httpServer, io, roomManager };
}

// Start server when run directly
const isMainModule =
  process.argv[1] &&
  path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));

if (isMainModule) {
  const port = Number(process.env.PORT || 3000);
  const { httpServer } = createPokerServer();
  httpServer.listen(port, '0.0.0.0', () => {
    console.log(`[Joker Hold'em] Server listening on http://0.0.0.0:${port}`);
  });
}
