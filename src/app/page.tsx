"use client";
// Genie web app: login, food profile, chat with a live tool trace, cart, confirm and order tracking.
/* eslint-disable @typescript-eslint/no-explicit-any */
import { FormEvent, useCallback, useEffect, useRef, useState } from "react";

type Step = { name: string; args: unknown; ok?: boolean; summary?: string };
type Chat = { role: "user" | "assistant"; content: string; notes?: string; steps?: Step[]; error?: boolean };

async function api(path: string, method = "GET", body?: unknown) {
  const res = await fetch(path, { method, headers: body ? { "content-type": "application/json" } : undefined, body: body ? JSON.stringify(body) : undefined });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || "Something went wrong");
  return data;
}

export default function Home() {
  const [user, setUser] = useState<any>(undefined);
  useEffect(() => { api("/api/me").then((d) => setUser(d.user)).catch(() => setUser(null)); }, []);
  return (
    <main>
      <header>
        <h1>Twiggy Genie</h1>
        {user && <button className="ghost" onClick={async () => { await api("/api/auth/logout", "POST"); setUser(null); }}>Log out</button>}
      </header>
      {user === undefined ? <p>Loading…</p> : user === null ? <Login onDone={setUser} /> : <App user={user} onUser={setUser} />}
    </main>
  );
}

function Login({ onDone }: { onDone: (u: any) => void }) {
  const [signup, setSignup] = useState(false);
  const [message, setMessage] = useState("");
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.currentTarget));
    try { onDone((await api(`/api/auth/${signup ? "signup" : "login"}`, "POST", f)).user); }
    catch (err) { setMessage((err as Error).message); }
  }
  return (
    <form className="card narrow" onSubmit={submit}>
      <h2>{signup ? "Create account" : "Log in"}</h2>
      {signup && <input name="name" placeholder="Name" aria-label="Name" />}
      <input name="email" type="email" placeholder="Email" aria-label="Email" required />
      <input name="password" type="password" placeholder="Password (8+ characters)" aria-label="Password" minLength={signup ? 8 : 1} required />
      <button>{signup ? "Sign up" : "Log in"}</button>
      <button type="button" className="ghost" onClick={() => { setSignup(!signup); setMessage(""); }}>{signup ? "I have an account" : "New here? Sign up"}</button>
      {message && <p className="bad">{message}</p>}
    </form>
  );
}

function Profile({ user, onUser }: { user: any; onUser: (u: any) => void }) {
  const [message, setMessage] = useState("");
  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    try {
      const { user: u } = await api("/api/me", "PATCH", {
        city: String(f.get("city")), address: String(f.get("address")), diet: String(f.get("diet")),
        allergens: String(f.get("allergens")).split(",").map((s) => s.trim()).filter(Boolean),
        defaultBudget: Number(f.get("budget")),
      });
      onUser(u); setMessage("Saved");
    } catch (err) { setMessage((err as Error).message); }
  }
  return (
    <details className="card" open={!user.city}>
      <summary>Food profile: {user.city || "pick your city"} · {user.diet} · ₹{user.defaultBudget}</summary>
      <form onSubmit={save}>
        <label>City
          <select name="city" defaultValue={user.city} required>
            <option value="">Choose…</option>
            {["Bengaluru", "Mumbai", "Delhi", "Hyderabad", "Chennai", "Pune"].map((c) => <option key={c}>{c}</option>)}
          </select>
        </label>
        <label>Diet
          <select name="diet" defaultValue={user.diet}>{["veg", "jain", "eggetarian", "nonveg"].map((d) => <option key={d}>{d}</option>)}</select>
        </label>
        <label>Allergens (comma separated)<input name="allergens" defaultValue={user.allergens.join(", ")} placeholder="peanut, dairy" /></label>
        <label>Budget (₹)<input name="budget" type="number" min={50} defaultValue={user.defaultBudget} required /></label>
        <label>Address<input name="address" defaultValue={user.address} /></label>
        <button>Save</button> <span>{message}</span>
      </form>
    </details>
  );
}

function App({ user, onUser }: { user: any; onUser: (u: any) => void }) {
  const [chat, setChat] = useState<Chat[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [cart, setCart] = useState<any>(null);
  const [preview, setPreview] = useState<any>(null);
  const [order, setOrder] = useState<any>(null);
  const [highOk, setHighOk] = useState(false);
  const [problem, setProblem] = useState("");
  const end = useRef<HTMLDivElement>(null);

  const loadCart = useCallback(() => api("/api/cart").then(setCart).catch(() => {}), []);
  useEffect(() => { loadCart(); }, [loadCart]);
  useEffect(() => { end.current?.scrollIntoView({ block: "nearest" }); }, [chat]);

  // Live tracking: refresh until the order is finished.
  useEffect(() => {
    if (!order || ["DELIVERED", "CANCELLED"].includes(order.status)) return;
    const t = setInterval(() => api(`/api/orders/${order.order_id}`).then(setOrder).catch(() => {}), 5000);
    return () => clearInterval(t);
  }, [order]);

  async function send(e: FormEvent) {
    e.preventDefault();
    const text = input.trim();
    if (!text || busy) return;
    const history: Chat[] = [...chat, { role: "user", content: text }];
    const reply: Chat = { role: "assistant", content: "", steps: [] };
    setChat([...history, reply]); setInput(""); setBusy(true); setPreview(null); setProblem("");
    const paint = () => setChat([...history, { ...reply, steps: [...reply.steps!] }]);
    try {
      const res = await fetch("/api/chat", {
        method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify({ messages: history.filter((m) => !m.error && m.content).map(({ role, content, notes }) => ({ role, content: content.slice(0, 4000), notes: notes?.slice(0, 3000) })).slice(-8) }),
      });
      if (!res.ok || !res.body) throw new Error((await res.json().catch(() => ({}))).error || "Something went wrong");
      const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
      let buffer = "";
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        const lines = (buffer + value).split("\n");
        buffer = lines.pop()!;
        for (const line of lines) {
          const ev = JSON.parse(line);
          if (ev.type === "tool_start") reply.steps!.push({ name: ev.name, args: ev.args });
          if (ev.type === "tool_end") Object.assign(reply.steps![reply.steps!.length - 1] ?? {}, { ok: ev.ok, summary: ev.summary });
          if (ev.type === "cart_changed") loadCart();
          if (ev.type === "preview") { setPreview(ev.preview); setHighOk(false); }
          if (ev.type === "text") { reply.content = ev.text; reply.notes = ev.notes; }
          if (ev.type === "error") { reply.content = ev.message; reply.error = true; }
          paint();
        }
      }
    } catch (err) {
      reply.content = (err as Error).message; reply.error = true; paint();
    } finally {
      setBusy(false); loadCart();
    }
  }

  async function act(fn: () => Promise<void>) {
    setProblem("");
    try { await fn(); } catch (err) { setProblem((err as Error).message); }
    loadCart();
  }
  const confirm = () => act(async () => {
    const o = await api("/api/orders", "POST", { confirmation_id: preview.confirmation_id, confirm_high_value: highOk });
    setPreview(null); setOrder(o);
    setChat((c) => [...c, { role: "assistant", content: `Order placed. Total ₹${o.total}.`, notes: `order_id=${o.order_id}` }]);
  });

  return (
    <div className="grid">
      <section>
        <Profile user={user} onUser={onUser} />
        <div className="card chat" aria-live="polite">
          {!chat.length && <p className="muted">Try “something spicy under ₹300 that arrives in 30 minutes”.</p>}
          {chat.map((m, i) => (
            <div key={i} className={m.role}>
              {m.steps?.map((s, j) => (
                <details key={j} className="step">
                  <summary>{s.ok === undefined ? "…" : s.ok ? "✓" : "✗"} {s.name} <span className="muted">{s.summary}</span></summary>
                  <code>{JSON.stringify(s.args)}</code>
                </details>
              ))}
              {(m.content || (busy && i === chat.length - 1)) && <p className={m.error ? "bad" : "bubble"}>{m.content || "Thinking…"}</p>}
            </div>
          ))}
          <div ref={end} />
        </div>
        <form className="row" onSubmit={send}>
          <input value={input} onChange={(e) => setInput(e.target.value)} placeholder="What do you feel like eating?" aria-label="Message Genie" maxLength={1000} />
          <button disabled={busy}>Send</button>
        </form>
      </section>
      <aside>
        {preview && (
          <div className="card confirm">
            <h2>Confirm your order</h2>
            <p>{preview.cart.restaurant.name}</p>
            <Lines items={preview.cart.items} />
            <p><b>Total ₹{preview.cart.total}</b> incl. ₹{preview.cart.delivery_fee} delivery</p>
            {preview.warnings.map((w: string) => <p key={w} className="bad">{w.replace(/: place_order.*$/, "")}</p>)}
            {preview.requires_high_value_confirmation && (
              <label className="check"><input type="checkbox" checked={highOk} onChange={(e) => setHighOk(e.target.checked)} /> Yes, I really mean ₹{preview.cart.total}</label>
            )}
            <button onClick={confirm} disabled={preview.requires_high_value_confirmation && !highOk}>Confirm order</button>
            <button className="ghost" onClick={() => setPreview(null)}>Not now</button>
          </div>
        )}
        {problem && <p className="bad">{problem}</p>}
        {order && (
          <div className="card">
            <h2>Your order</h2>
            <p className="status">{order.status.replaceAll("_", " ")}</p>
            {order.minutes_left > 0 && order.status !== "CANCELLED" && <p>About {order.minutes_left} min left</p>}
            <Lines items={order.items} />
            {["PLACED", "ACCEPTED", "PREPARING"].includes(order.status) && (
              <button className="ghost" onClick={() => act(async () => setOrder(await api(`/api/orders/${order.order_id}/cancel`, "POST")))}>Cancel order</button>
            )}
          </div>
        )}
        <div className="card">
          <h2>Cart</h2>
          {cart?.items?.length ? (
            <>
              <p className="muted">{cart.restaurant?.name}</p>
              <Lines items={cart.items} />
              <p><b>₹{cart.total}</b></p>
              <button onClick={() => act(async () => { setPreview(await api("/api/orders/preview", "POST")); setHighOk(false); })}>Review order</button>
              <button className="ghost" onClick={() => act(async () => { await api("/api/cart", "DELETE"); setPreview(null); })}>Clear</button>
            </>
          ) : <p className="muted">Empty</p>}
        </div>
      </aside>
    </div>
  );
}

function Lines({ items }: { items: any[] }) {
  return <ul>{items.map((i, n) => <li key={n}>{i.quantity} × {i.name} <span className="muted">₹{i.unit_price * i.quantity}</span></li>)}</ul>;
}
