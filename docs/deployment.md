# Deployment guide

## Recommended design

Deploy the FastAPI app and its static frontend together as one Docker service. It keeps `GET /`, `/api/*`, and `/ws/*` on one origin, which is the simplest and safest setup for WebSockets.

The repository includes a `Dockerfile` and `render.yaml` for Render.

## Render

1. Push this repository to GitHub.
2. In Render, choose **New** → **Blueprint** and select the repository. Render reads `render.yaml`.
3. Create the service. It builds the Docker image and exposes the `PORT` provided by Render.
4. Open `https://your-service.onrender.com/api/health`; it should return status `ok`.
5. Open the root URL in two browser windows and follow the [manual testing guide](testing-guide.md).

No secret environment variables are required for the current project.

## Cloudflare custom domain

Cloudflare Pages is a static-hosting product and cannot directly run this standard FastAPI/Uvicorn WebSocket server. Use Cloudflare for the custom domain and proxy, with Render as the application origin:

1. Add the domain to Cloudflare.
2. In Render, add your custom domain to the web service.
3. Add the DNS record shown by Render in Cloudflare and leave Cloudflare proxying enabled if desired.
4. In Cloudflare SSL/TLS, use **Full (strict)** after the Render certificate is active.
5. Confirm that WebSockets are enabled in the Cloudflare network settings.

Because the client builds its WebSocket URL from `location.protocol` and `location.host`, it automatically uses `wss://your-domain/ws/...` over HTTPS.

## Docker locally (optional)

```bash
docker build -t synapse-relay .
docker run --rm -p 8000:8000 synapse-relay
```

Then open `http://localhost:8000`.

## Production limitations

The current room store is in memory. Run a single service instance for a demo. Scaling horizontally requires shared state (for example Redis) and WebSocket session routing; that is deliberately outside this three-day project’s scope.
