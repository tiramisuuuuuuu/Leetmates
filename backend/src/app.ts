import { Hono } from 'hono';
import { cors } from 'hono/cors';
import userRoutes from './routes/users';
import friendRoutes from './routes/friends';
import home from './routes/home';
import ws from './routes/ws';
import { authMiddleware } from './middleware';
import pushRoutes from './routes/push';

const app = new Hono();
console.log('Started backend server.');

app.use('*', cors());

app.use('*', async (c, next) => {
  console.log(c.req.method, c.req.path);
  await next();
});

// Skip auth middleware for the /ws route (handled separately in ws.ts)
app.use('*', (c, next) =>
  c.req.path === '/ws' ? next() : authMiddleware(c, next)
);

app.get('/', (c) => {
  return c.text('Hello Hono!');
});

app.route('/users', userRoutes);

app.route('/friends', friendRoutes);

app.route('/push', pushRoutes);

app.route('/', home);

app.route('/ws', ws);

export default app;
