import { createServer } from "node:http";
import next from "next";

const server = createServer();
server.listen(0, "127.0.0.1", async () => {
  const address = server.address();
  if (!address || typeof address === "string") throw new Error("Missing test server port");
  const { port } = address;
  const origin = `http://127.0.0.1:${port}`;
  process.env.AUTH_URL = origin;
  const app = next({ dev: true, hostname: "127.0.0.1", port });
  await app.prepare();
  server.on("request", app.getRequestHandler());
  const now = Date.now;
  process.on("message", (message) => {
    if (message !== "expire" && message !== "reset") return;
    Date.now = message === "expire" ? () => now() + 8 * 60 * 60 * 1000 : now;
    process.send?.(message);
  });
  process.send?.(origin);
});
