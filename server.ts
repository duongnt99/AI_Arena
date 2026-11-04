import { createServer, type IncomingMessage } from "node:http";
import next from "next";
import { isAllowedAppHostname } from "@/config/allowed-app-hosts";
import { attachLiveScreenSignaling } from "@/server/live-screen/signaling";
import { startEmailWorker } from "@/server/email/email-worker";

function requestPathname(request: IncomingMessage): string {
  try {
    return new URL(request.url ?? "/", "http://127.0.0.1").pathname;
  } catch {
    return "/";
  }
}

function isLoopbackHost(hostHeader: string | undefined): boolean {
  if (!hostHeader) return true;
  const host = hostHeader.split(":")[0]?.toLowerCase() ?? "";
  return host === "127.0.0.1" || host === "localhost" || host === "::1";
}

async function main() {
  const dev = process.argv.includes("--dev") || process.env.NODE_ENV !== "production";
  const hostname = process.env.SERVER_HOST || "0.0.0.0";
  const port = Number.parseInt(process.env.PORT || "3000", 10);
  const app = next({ dev, hostname, port });
  const handle = app.getRequestHandler();

  await app.prepare();

  const server = createServer((request, response) => {
    const pathname = requestPathname(request);
    if (
      !dev &&
      request.headers.host &&
      !isAllowedAppHostname(request.headers.host) &&
      !(pathname === "/api/health" && isLoopbackHost(request.headers.host))
    ) {
      response.writeHead(400, { "content-type": "text/plain; charset=utf-8" });
      response.end("Invalid Host");
      return;
    }
    void handle(request, response).catch((error) => {
      console.error("Không xử lý được HTTP request", error);
      if (!response.headersSent) response.writeHead(500);
      response.end("Internal Server Error");
    });
  });

  attachLiveScreenSignaling({
    server,
    handleNextUpgrade: app.getUpgradeHandler(),
  });

  const stopEmailWorker = startEmailWorker();
  server.on("close", stopEmailWorker);

  server.listen(port, hostname, () => {
    console.info(`> AI Arena Viet Nam sẵn sàng tại http://${hostname}:${port}`);
  });
}

void main().catch((error) => {
  console.error("Không khởi động được máy chủ AI Arena Viet Nam", error);
  process.exitCode = 1;
});
