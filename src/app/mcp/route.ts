// Remote MCP server, Streamable HTTP, stateless (one server per request suits serverless).
// Auth: Authorization: Bearer <token> from /api/auth/login or POST /api/eval/token.
import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { userFromRequest } from "@/lib/auth";
import { buildServer } from "@/lib/mcp/server";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

function unauthorized() {
  return new Response(JSON.stringify({ jsonrpc: "2.0", error: { code: -32001, message: "Missing or invalid bearer token. Get one from POST /api/eval/token or /api/auth/login." }, id: null }), {
    status: 401, headers: { "content-type": "application/json", "www-authenticate": 'Bearer realm="twiggy"' },
  });
}

async function handle(req: Request) {
  const user = await userFromRequest(req);
  if (!user) return unauthorized();

  // Some clients send only one Accept type; the transport wants both.
  const headers = new Headers(req.headers);
  headers.set("accept", "application/json, text/event-stream");
  const request = new Request(req.url, { method: req.method, headers, body: req.method === "POST" ? await req.text() : undefined });

  const transport = new WebStandardStreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
  const server = buildServer(user);
  await server.connect(transport);
  try {
    return await transport.handleRequest(request);
  } finally {
    void server.close();
  }
}

export const POST = handle;

// Stateless server: no standalone SSE stream and no sessions to delete. The spec allows 405 here,
// and clients then just use POST.
const notAllowed = () => new Response(null, { status: 405, headers: { allow: "POST" } });
export const GET = notAllowed;
export const DELETE = notAllowed;
