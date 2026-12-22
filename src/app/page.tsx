"use client";
// Genie web app: login, food profile, chat with a live tool trace, cart, confirm and order tracking.
/* eslint-disable @typescript-eslint/no-explicit-any */
import { FormEvent, useCallback, useEffect, useRef, useState } from "react";

type Step = { name: string; args: unknown; ok?: boolean; summary?: string };
type Chat = { role: "user" | "assistant"; content: string; notes?: string; steps?: Step[]; dishes?: any[]; error?: boolean };

const LABELS: Record<string, string> = {
  search_restaurants: "Searching restaurants", get_menu: "Reading the menu", add_to_cart: "Adding to cart", view_cart: "Checking your cart",
  preview_order: "Preparing your order", track_order: "Tracking your order", cancel_order: "Cancelling your order", place_order: "Placing order",
};
const IDEAS = ["🌶️ Something spicy under ₹300", "⚡ Dinner in 30 minutes", "🍛 Biryani for two", "🍰 A dessert under ₹150", "🥗 Something light for lunch"];
const STAGES = ["PLACED", "ACCEPTED", "PREPARING", "OUT_FOR_DELIVERY", "DELIVERED"];
const STAGE_ICONS = ["🧾", "👍", "🍳", "🛵", "🎉"];

function emoji(name: string) {
  const n = name.toLowerCase();
  const found = [["biryani", "🍛"], ["pizza", "🍕"], ["burger", "🍔"], ["noodle", "🍜"], ["dosa", "🥞"], ["idli", "🍥"], ["cake", "🍰"], ["ice", "🍨"], ["jamun", "🍮"],
    ["rice", "🍚"], ["chicken", "🍗"], ["fish", "🐟"], ["prawn", "🍤"], ["egg", "🍳"], ["paneer", "🧀"], ["naan", "🫓"], ["roti", "🫓"], ["paratha", "🫓"],
    ["coffee", "☕"], ["chai", "🫖"], ["lassi", "🥤"], ["juice", "🧃"], ["salad", "🥗"], ["soup", "🥣"], ["roll", "🌯"], ["chaat", "🥙"]].find(([k]) => n.includes(k));
  return found?.[1] ?? "🍽️";
}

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
        <h1><span aria-hidden>🧞</span> Twiggy Genie</h1>
        {user && <button className="ghost" onClick={async () => { await api("/api/auth/logout", "POST"); setUser(null); }}>Log out</button>}
      </header>
      {user === undefined ? <p className="dots" aria-label="Loading"><i /><i /><i /></p> : user === null ? <Login onDone={setUser} /> : <App user={user} onUser={setUser} />}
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
      <div className="hero" aria-hidden>🍛🧞🍕</div>
      <h2>{signup ? "Create your account" : "Hungry? Log in"}</h2>
      <p className="muted">Tell Genie what you feel like. It finds food that fits your diet, allergies and budget.</p>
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

  async function send(raw: string) {
    const text = raw.trim();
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
          if (ev.type === "dishes") reply.dishes = ev.dishes;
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
  const setQuantity = (dish_id: string, quantity: number) => act(async () => {
    await api("/api/cart", "POST", { dish_id, quantity }); setPreview(null);
  });
  const addDish = (d: any) => act(async () => {
    try {
      await api("/api/cart", "POST", { dish_id: d.id, quantity: (cart?.items?.find((i: any) => i.dish_id === d.id)?.quantity ?? 0) + 1 });
    } catch (err) {
      if (!(err as Error).message.includes("another restaurant") || !window.confirm(`Start a new cart from ${d.restaurant}? Your current cart will be emptied.`)) throw err;
      await api("/api/cart", "POST", { dish_id: d.id, quantity: 1, replace_cart: true });
    }
    setPreview(null);
  });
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
          {!chat.length && (
            <div className="welcome">
              <div className="hero" aria-hidden>🧞</div>
              <h2>What are you craving?</h2>
              <p className="muted">Tap an idea or type your own.</p>
            </div>
          )}
          {chat.map((m, i) => (
            <div key={i} className={`msg ${m.role}`}>
              {m.steps?.map((s, j) => (
                <details key={j} className={`step ${s.ok === undefined ? "running" : s.ok ? "done" : "failed"}`}>
                  <summary>{s.ok === undefined ? "⏳" : s.ok ? "✓" : "✗"} {LABELS[s.name] ?? s.name} <span className="muted">{s.summary}</span></summary>
                  <code>{s.name} {JSON.stringify(s.args)}</code>
                </details>
              ))}
              {m.content ? <p className={m.error ? "bubble bad" : "bubble"}>{m.content}</p>
                : busy && i === chat.length - 1 && <p className="bubble dots" aria-label="Genie is thinking"><i /><i /><i /></p>}
              {!!m.dishes?.length && (
                <div className="dishes">
                  {m.dishes.map((d) => (
                    <article key={d.id} className="dish">
                      <span className="pic" aria-hidden>{emoji(d.name)}</span>
                      <b><span className={d.veg && !d.egg ? "mark veg" : "mark"} title={d.veg && !d.egg ? "Veg" : d.egg ? "Contains egg" : "Non-veg"} />{d.name}</b>
                      <small className="muted">{d.restaurant} · ★ {d.rating}</small>
                      <small className="muted">{d.eta ? `${d.eta} min` : ""} {"🌶️".repeat(Math.min(d.spice, 3))}</small>
                      <div className="row"><b>₹{d.price}</b><button onClick={() => addDish(d)}>+ Add</button></div>
                    </article>
                  ))}
                </div>
              )}
            </div>
          ))}
          <div ref={end} />
        </div>
        <div className="chips">
          {IDEAS.map((idea) => <button key={idea} className="chip" disabled={busy} onClick={() => send(idea.slice(idea.indexOf(" ") + 1))}>{idea}</button>)}
        </div>
        <form className="row composer" onSubmit={(e) => { e.preventDefault(); send(input); }}>
          <input value={input} onChange={(e) => setInput(e.target.value)} placeholder="What do you feel like eating?" aria-label="Message Genie" maxLength={1000} />
          <button disabled={busy || !input.trim()}>Send ➤</button>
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
            <p className="status">{order.status === "CANCELLED" ? "❌" : STAGE_ICONS[STAGES.indexOf(order.status)]} {order.status.replaceAll("_", " ")}</p>
            {order.status !== "CANCELLED" && (
              <div className="progress" role="progressbar" aria-valuemin={0} aria-valuemax={4} aria-valuenow={STAGES.indexOf(order.status)}>
                {STAGES.map((st, n) => <span key={st} className={n <= STAGES.indexOf(order.status) ? "on" : ""} />)}
              </div>
            )}
            {order.minutes_left > 0 && order.status !== "CANCELLED" && <p>About {order.minutes_left} min left</p>}
            <Lines items={order.items} />
            {["PLACED", "ACCEPTED", "PREPARING"].includes(order.status) && (
              <button className="ghost" onClick={() => act(async () => setOrder(await api(`/api/orders/${order.order_id}/cancel`, "POST")))}>Cancel order</button>
            )}
          </div>
        )}
        <div className="card">
          <h2>🛒 Cart</h2>
          {cart?.items?.length ? (
            <>
              <p className="muted">{cart.restaurant?.name}</p>
              <ul className="cart">
                {cart.items.map((i: any) => (
                  <li key={i.dish_id}>
                    <span>{emoji(i.name)} {i.name}<small className="muted"> ₹{i.line_total}</small></span>
                    <span className="qty">
                      <button className="ghost" aria-label={`Remove one ${i.name}`} onClick={() => setQuantity(i.dish_id, i.quantity - 1)}>−</button>
                      {i.quantity}
                      <button className="ghost" aria-label={`Add one ${i.name}`} disabled={i.quantity >= 20} onClick={() => setQuantity(i.dish_id, i.quantity + 1)}>+</button>
                    </span>
                  </li>
                ))}
              </ul>
              <p><b>₹{cart.total}</b> <small className="muted">incl. delivery{cart.eta_minutes ? ` · ${cart.eta_minutes} min` : ""}</small></p>
              <button onClick={() => act(async () => { setPreview(await api("/api/orders/preview", "POST")); setHighOk(false); })}>Review order</button>
              <button className="ghost" onClick={() => act(async () => { await api("/api/cart", "DELETE"); setPreview(null); })}>Clear</button>
            </>
          ) : <p className="muted">Nothing here yet 🍽️</p>}
        </div>
      </aside>
    </div>
  );
}

function Lines({ items }: { items: any[] }) {
  return <ul>{items.map((i, n) => <li key={n}>{i.quantity} × {i.name} <span className="muted">₹{i.unit_price * i.quantity}</span></li>)}</ul>;
}
