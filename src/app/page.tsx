// Placeholder home page. Genie's chat, cart panel and login screens replace this on day 4.
export default function Home() {
  return (
    <main style={{ maxWidth: 640, margin: "64px auto", padding: 16 }}>
      <h1>Twiggy Genie</h1>
      <p>Order food from any AI assistant, over MCP.</p>
      <ul>
        <li>MCP endpoint: <code>/mcp</code> (bearer token per user)</li>
        <li>Test token: <code>POST /api/eval/token</code></li>
        <li>Health: <code>/api/health</code></li>
      </ul>
    </main>
  );
}
