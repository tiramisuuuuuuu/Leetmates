## Local development

Install dependencies with Node.js and npm:

```sh
npm install
```

Start the backend in watch mode:

```sh
npm run dev
```

The API and WebSocket endpoint are available at `http://localhost:3000` and
`ws://localhost:3000/ws`.

## Deploy on Render

The repository includes a root `render.yaml` Blueprint for a Node web service.
It sets the backend root directory, binds the HTTP and WebSocket server to
Render's `PORT` on `0.0.0.0`, runs Drizzle migrations during the build, and
uses `/healthz` for the health check. The service is set to one instance
because live presence is currently held in process memory; multiple instances
would not share presence state.

Set these secret environment variables in Render when prompted by the
Blueprint:

- `DATABASE_URL`
- `SUPABASE_URL`
- `SUPABASE_SERVICE_ROLE_KEY`
- `VAPID_PUBLIC_KEY`
- `VAPID_PRIVATE_KEY`
- `VAPID_SUBJECT`

After deployment, set the frontend's `VITE_BACKEND_URL` to the Render HTTPS
service URL. The extension converts that URL to `wss://` for `/ws`. Clients
already reconnect with backoff; the backend also sends WebSocket ping frames
and closes open sockets gracefully when Render sends `SIGTERM` during deploys.

Account deletion uses the Supabase Admin API to remove profile images and the
Auth user. Configure `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` in the
backend environment; keep the service role key server side and never expose it
to the frontend.
