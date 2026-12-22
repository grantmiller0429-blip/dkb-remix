import type { IncomingMessage, ServerResponse } from "node:http";
import { handleApiRequest } from "../server/api";

export default async function handler(req: IncomingMessage, res: ServerResponse): Promise<void> {
  try {
    await handleApiRequest(req, res);
  } catch (err) {
    console.error("API error:", err);
    if (!res.headersSent) {
      res.writeHead(500, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ error: "Interner Serverfehler im Demo-Backend." }));
    }
  }
}
