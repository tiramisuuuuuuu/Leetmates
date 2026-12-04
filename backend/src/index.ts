import 'dotenv/config';
import { serve } from '@hono/node-server';
import { WebSocket, WebSocketServer } from 'ws';
import app from './app';

const port = Number(process.env.PORT ?? 3000);
const websocketServer = new WebSocketServer({ noServer: true });
const websocketAlive = new WeakMap<WebSocket, boolean>();
websocketServer.on('connection', (client) => {
  websocketAlive.set(client, true);
  client.on('pong', () => websocketAlive.set(client, true));
});

const heartbeat = setInterval(() => {
  for (const client of websocketServer.clients) {
    if (client.readyState !== WebSocket.OPEN) continue;
    if (!websocketAlive.get(client)) {
      client.terminate();
      continue;
    }
    websocketAlive.set(client, false);
    client.ping();
  }
}, 30_000);

const server = serve({
  fetch: app.fetch,
  port,
  hostname: '0.0.0.0',
  websocket: { server: websocketServer },
});

console.log(`Backend listening on 0.0.0.0:${port}`);

let shuttingDown = false;
function shutdown(signal: NodeJS.Signals) {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log(`${signal} received; closing WebSocket connections`);
  clearInterval(heartbeat);

  for (const client of websocketServer.clients) {
    client.close(1001, 'Server shutting down');
  }

  server.close();
  websocketServer.close();

  const forceExit = setTimeout(() => {
    for (const client of websocketServer.clients) client.terminate();
    process.exit(1);
  }, 25_000);
  forceExit.unref();
}

process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
