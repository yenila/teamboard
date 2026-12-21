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
  process.send?.(origin);
});
