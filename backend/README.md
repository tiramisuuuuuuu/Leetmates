To install dependencies:

```sh
bun install
```

To run:

```sh
bun run dev
```

open http://localhost:3000

Account deletion uses the Supabase Admin API to remove profile images and the
Auth user. Configure `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` in the
backend environment; keep the service role key server side and never expose it
to the frontend.
