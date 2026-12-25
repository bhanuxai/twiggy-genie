"use client";
// Genie web app: login, food profile, chat with a live tool trace, cart, confirm and order tracking.
/* eslint-disable @typescript-eslint/no-explicit-any */
import { FormEvent, useCallback, useEffect, useRef, useState } from "react";
import {
  Bike, CakeSlice, Check, Clock, Coffee, CookingPot, CupSoda, Drumstick, Egg, Fish, Flame, House, IceCreamCone, LoaderCircle, LogOut, MapPin, Mic, Minus,
  PartyPopper, Pizza, Plus, ReceiptText, Salad, Sandwich, Search, Send, ShoppingBag, Soup, Sparkles, Square, Star, ThumbsUp, Utensils, Volume2, VolumeX, Wheat, X, XCircle,
} from "lucide-react";
import { ALLERGENS, canonicalAllergens } from "@/lib/commerce/guardrails";
import { useVoice } from "./voice";

type Step = { name: string; args: unknown; ok?: boolean; summary?: string };
type Chat = { role: "user" | "assistant"; content: string; notes?: string; steps?: Step[]; dishes?: any[]; error?: boolean };

const LABELS: Record<string, string> = {
  search_restaurants: "Searching restaurants", get_menu: "Reading the menu", add_to_cart: "Adding to cart", view_cart: "Checking your cart",
  preview_order: "Preparing your order", track_order: "Tracking your order", cancel_order: "Cancelling your order", place_order: "Placing order",
};
const IDEAS = [
  { text: "Something spicy under ₹300", Icon: Flame }, { text: "Dinner in 30 minutes", Icon: Clock }, { text: "Biryani for two", Icon: CookingPot },
  { text: "A dessert under ₹150", Icon: CakeSlice }, { text: "Something light for lunch", Icon: Salad },
];
const STAGES = ["PLACED", "ACCEPTED", "PREPARING", "OUT_FOR_DELIVERY", "DELIVERED"];
const STAGE_ICONS = [ReceiptText, ThumbsUp, CookingPot, Bike, PartyPopper];
const CATEGORIES = [
  { q: "", label: "All", Icon: Utensils }, { q: "biryani", label: "Biryani", Icon: CookingPot }, { q: "pizza", label: "Pizza", Icon: Pizza },
  { q: "burger", label: "Burgers", Icon: Sandwich }, { q: "chicken", label: "Chicken", Icon: Drumstick }, { q: "noodle", label: "Noodles", Icon: Soup },
  { q: "dosa", label: "Dosa", Icon: Wheat }, { q: "cake", label: "Cakes", Icon: CakeSlice },
];
const FOOD_ICONS: [RegExp, typeof Utensils][] = [
  [/biryani|curry|dal|paneer/, CookingPot], [/pizza/, Pizza], [/burger|sandwich|roll|wrap/, Sandwich], [/noodle|soup|ramen/, Soup], [/cake|brownie|pastry/, CakeSlice],
  [/ice|kulfi/, IceCreamCone], [/coffee|chai|tea/, Coffee], [/lassi|juice|shake|soda/, CupSoda], [/salad|bowl/, Salad], [/chicken|kebab|mutton/, Drumstick],
  [/fish|prawn/, Fish], [/egg|omelette/, Egg], [/dosa|idli|naan|roti|paratha|rice/, Wheat],
];

function FoodArt({ name }: { name: string }) {
  const Icon = FOOD_ICONS.find(([re]) => re.test(name.toLowerCase()))?.[1] ?? Utensils;
  const tone = [...name].reduce((n, c) => n + c.charCodeAt(0), 0) % 4;
  return <span className={`art tone${tone}`} aria-hidden><Icon size={26} /></span>;
}

function DishCard({ d, onAdd }: { d: any; onAdd: (d: any) => void }) {
  return (
    <article className="dish">
      <FoodArt name={d.name} />
      <b><span className={d.veg && !d.egg ? "mark veg" : "mark"} title={d.veg && !d.egg ? "Veg" : d.egg ? "Contains egg" : "Non-veg"} />{d.name}</b>
      <small className="muted">{d.restaurant}</small>
      <small className="meta">
        <Star size={13} /> {d.rating}
        {d.eta && <><Clock size={13} /> {d.eta} min</>}
        {d.spice > 2 && <><Flame size={13} /> Spicy</>}
      </small>
      <div className="row"><b>₹{d.price}</b><button onClick={() => onAdd(d)}><Plus size={15} /> Add</button></div>
    </article>
  );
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
  if (user === undefined) return <p className="boot"><LoaderCircle className="spin" size={32} aria-label="Loading" /></p>;
  if (user === null) return <Login onDone={setUser} />;
  return <App user={user} onUser={setUser} />;
}

const Brand = () => <a className="brand" href="#home"><img src="/3d/genie.webp" alt="" />Twiggy Genie</a>;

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
    <main className="login">
      <section>
        <Brand />
        <h1>Good food, one message away</h1>
        <p className="muted">Tell Genie what you feel like. It finds food that fits your diet, allergies and budget.</p>
        <div className="stage">
          <img className="p1" src="/3d/chef.webp" alt="3D chef holding a covered dish" />
          <img className="p2" src="/3d/rider.webp" alt="3D delivery rider on a scooter" />
          <img className="p3" src="/3d/diner.webp" alt="3D person holding a bowl of food" />
        </div>
      </section>
      <form className="card" onSubmit={submit}>
        <h2>{signup ? "Create your account" : "Log in"}</h2>
        {signup && <input name="name" placeholder="Name" aria-label="Name" />}
        <input name="email" type="email" placeholder="Email" aria-label="Email" required />
        <input name="password" type="password" placeholder="Password (8+ characters)" aria-label="Password" minLength={signup ? 8 : 1} required />
        <button>{signup ? "Sign up" : "Log in"}</button>
        <button type="button" className="ghost" onClick={() => { setSignup(!signup); setMessage(""); }}>{signup ? "I have an account" : "New here? Sign up"}</button>
        {message && <p className="bad">{message}</p>}
      </form>
    </main>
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
        allergens: f.getAll("allergens").map(String),
        defaultBudget: Number(f.get("budget")),
      });
      onUser(u); setMessage("Saved");
    } catch (err) { setMessage((err as Error).message); }
  }
  return (
    <details id="profile" className="card" open={!user.city}>
      <summary><MapPin size={16} /> {user.city || "Pick your city"} · {user.diet} · ₹{user.defaultBudget} budget</summary>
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
        <fieldset>
          <legend>Allergies</legend>
          {ALLERGENS.map((a) => (
            <label key={a} className="check"><input type="checkbox" name="allergens" value={a} defaultChecked={user.allergens.flatMap(canonicalAllergens).includes(a)} /> {a.replace("_", " ")}</label>
          ))}
        </fieldset>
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
  const [tab, setTab] = useState("home");
  const [query, setQuery] = useState("");
  const [places, setPlaces] = useState<any[] | null>(null);
  // Voice ordering: what is heard fills the box, then is sent like a typed message (so a spoken "yes" confirms
  // a preview exactly as a typed one does). Replies are read aloud when the speaker is on.
  const voice = useVoice(setInput, (text) => send(text));
  const say = useRef((_: string) => {});
  say.current = (text: string) => { if (voice.speakReplies) voice.speak(text); };

  // The address bar holds the page (#home or #genie), so the browser's back button works.
  useEffect(() => {
    const read = () => setTab(location.hash === "#genie" ? "genie" : "home");
    read(); window.addEventListener("hashchange", read);
    return () => window.removeEventListener("hashchange", read);
  }, []);

  useEffect(() => {
    let stale = false;
    setPlaces(null);
    const t = setTimeout(() => {
      api(`/api/restaurants?limit=12&query=${encodeURIComponent(query)}`)
        .then((d) => { if (!stale) setPlaces(d.restaurants); })
        .catch((err) => { if (!stale) { setPlaces([]); setProblem(err.message); } });
    }, 250);
    return () => { stale = true; clearTimeout(t); };
  }, [query, user]);

  const loadCart = useCallback(() => api("/api/cart").then(setCart).catch(() => {}), []);
  useEffect(() => { loadCart(); }, [loadCart]);
  useEffect(() => { end.current?.scrollIntoView({ block: "nearest" }); }, [chat, tab]);

  // Live tracking: the server pushes status changes, and each new status is also posted in the chat.
  const orderId = order?.order_id;
  useEffect(() => {
    if (!orderId) return;
    let last = "";
    const source = new EventSource(`/api/orders/${orderId}/events`);
    source.onmessage = (e) => {
      const next = JSON.parse(e.data);
      setOrder(next);
      if (last && next.status !== last) {
        const update = `Order update: ${next.status.replaceAll("_", " ").toLowerCase()}.`;
        setChat((c) => [...c, { role: "assistant", content: update, notes: `order_id=${orderId}` }]);
        say.current(update);
      }
      last = next.status;
      if (next.status === "DELIVERED" || next.status === "CANCELLED") source.close();
    };
    return () => source.close();
  }, [orderId]);

  async function send(raw: string) {
    const text = raw.trim();
    if (!text || busy) return;
    const history: Chat[] = [...chat, { role: "user", content: text }];
    const reply: Chat = { role: "assistant", content: "", steps: [] };
    const pending = preview?.confirmation_id;
    setChat([...history, reply]); setInput(""); setBusy(true); setPreview(null); setProblem(""); voice.stopSpeaking();
    const paint = () => setChat([...history, { ...reply, steps: [...reply.steps!] }]);
    try {
      const res = await fetch("/api/chat", {
        method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify({ pending_confirmation: pending, messages: history.filter((m) => !m.error && m.content).map(({ role, content, notes }) => ({ role, content: content.slice(0, 4000), notes: notes?.slice(0, 3000) })).slice(-8) }),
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
          if (ev.type === "delta") reply.content += ev.text;
          if (ev.type === "tool_start") reply.content = "";
          if (ev.type === "order") setOrder(ev.order);
          if (ev.type === "text") { reply.content = ev.text; reply.notes = ev.notes; }
          if (ev.type === "error") { reply.content = ev.message; reply.error = true; }
          paint();
        }
      }
    } catch (err) {
      reply.content = (err as Error).message; reply.error = true; paint();
    } finally {
      if (reply.content) say.current(reply.content);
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
    say.current(`Order placed. Total ₹${o.total}.`);
  });

  const count = cart?.items?.reduce((n: number, i: any) => n + i.quantity, 0) ?? 0;
  return (
    <>
      <nav>
        <Brand />
        <label className="search"><Search size={17} />
          <input value={query} onChange={(e) => { setQuery(e.target.value); location.hash = "home"; }} placeholder="Search dishes or restaurants" aria-label="Search dishes or restaurants" />
        </label>
        <a href="#home" className={tab === "home" ? "tab on" : "tab"}><House size={18} /><span>Home</span></a>
        <a href="#genie" className={tab === "genie" ? "tab on" : "tab"}><Sparkles size={18} /><span>Ask Genie</span></a>
        <button className="tab" onClick={() => document.getElementById("cart")?.scrollIntoView({ behavior: "smooth" })}>
          <ShoppingBag size={18} /><span>Cart</span>{count > 0 && <em key={count}>{count}</em>}
        </button>
        <button className="tab" aria-label="Log out" title="Log out" onClick={async () => { await api("/api/auth/logout", "POST"); onUser(null); }}><LogOut size={18} /></button>
      </nav>
    <main className="grid">
      <section>
        <Profile user={user} onUser={onUser} />
        {tab === "home" ? (
          <div className="page" key="home">
            <div className="banner">
              <div>
                <h1>Hungry, {user.name?.split(" ")[0] || "friend"}?</h1>
                <p>Browse below, or let Genie pick something that suits you.</p>
                <a className="cta" href="#genie"><Sparkles size={17} /> Ask Genie</a>
              </div>
              <img src="/3d/rider.webp" alt="3D delivery rider on a scooter" />
            </div>
            <div className="cats">
              {CATEGORIES.map(({ q, label, Icon }) => (
                <button key={label} className={query === q ? "cat on" : "cat"} onClick={() => setQuery(q)}><span><Icon size={24} /></span>{label}</button>
              ))}
            </div>
            {places === null ? <div className="dishgrid">{[0, 1, 2, 3, 4, 5].map((n) => <div key={n} className="skeleton" />)}</div>
              : !places.length ? <div className="empty"><img src="/3d/chef.webp" alt="" /><p>Nothing open matches that. Try another dish.</p></div>
              : places.map((r, n) => (
                <div key={r.id} className="place" style={{ animationDelay: `${Math.min(n, 6) * 70}ms` }}>
                  <h2>{r.name} <small className="meta muted"><Star size={13} /> {r.rating} · {r.cuisine}{r.travel_minutes != null && <> · <Bike size={13} /> {r.travel_minutes} min away</>}</small></h2>
                  <div className="dishes">
                    {r.matching_dishes.map((d: any) => (
                      <DishCard key={d.id} onAdd={addDish} d={{ id: d.id, name: d.name, price: d.price, spice: d.spice_level, veg: d.is_veg, egg: d.has_egg, eta: d.eta_minutes, restaurant: r.name, rating: d.rating }} />
                    ))}
                  </div>
                </div>
              ))}
          </div>
        ) : (
        <div className="page" key="genie">
        <div className="card chat" aria-live="polite">
          {!chat.length && (
            <div className="welcome">
              <img src="/3d/genie.webp" alt="3D genie" />
              <h2>What are you craving?</h2>
              <p className="muted">Tap an idea or type your own.</p>
            </div>
          )}
          {chat.map((m, i) => (
            <div key={i} className={`msg ${m.role}`}>
              {m.role === "assistant" && <img className="avatar" src="/3d/genie.webp" alt="Genie" />}
              {m.steps?.map((s, j) => (
                <details key={j} className={`step ${s.ok === undefined ? "running" : s.ok ? "done" : "failed"}`}>
                  <summary>{s.ok === undefined ? <LoaderCircle size={14} className="spin" /> : s.ok ? <Check size={14} /> : <X size={14} />} {LABELS[s.name] ?? s.name} <span className="muted">{s.summary}</span></summary>
                  <code>{s.name} {JSON.stringify(s.args)}</code>
                </details>
              ))}
              {m.content ? <p className={m.error ? "bubble bad" : "bubble"}>{m.content}</p>
                : busy && i === chat.length - 1 && <p className="bubble dots" aria-label="Genie is thinking"><i /><i /><i /></p>}
              {!!m.dishes?.length && (
                <div className="dishes">
                  {m.dishes.map((d) => (
                    <DishCard key={d.id} d={d} onAdd={addDish} />
                  ))}
                </div>
              )}
            </div>
          ))}
          <div ref={end} />
        </div>
        <div className="chips">
          {IDEAS.map(({ text, Icon }) => <button key={text} className="chip" disabled={busy} onClick={() => send(text)}><Icon size={15} /> {text}</button>)}
        </div>
        <form className="row composer" onSubmit={(e) => { e.preventDefault(); send(input); }}>
          <button type="button" className={voice.speakReplies ? "icon on" : "icon"} onClick={voice.toggleSpeak}
            aria-pressed={voice.speakReplies} aria-label={voice.speakReplies ? "Stop reading replies aloud" : "Read replies aloud"} title={voice.speakReplies ? "Replies are read aloud" : "Read replies aloud"}>
            {voice.speakReplies ? <Volume2 size={17} /> : <VolumeX size={17} />}
          </button>
          <input value={input} onChange={(e) => setInput(e.target.value)} placeholder={voice.listening ? "Listening…" : "What do you feel like eating?"} aria-label="Message Genie" maxLength={1000} />
          {voice.canListen && (
            <button type="button" className={voice.listening ? "icon mic live" : "icon mic"} onClick={voice.listen} disabled={busy}
              aria-pressed={voice.listening} aria-label={voice.listening ? "Stop listening" : "Speak your order"} title={voice.listening ? "Stop listening" : "Speak your order"}>
              {voice.listening ? <Square size={15} /> : <Mic size={17} />}
            </button>
          )}
          <button disabled={busy || !input.trim()}>Send <Send size={15} /></button>
        </form>
        </div>
        )}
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
            <img key={order.status} className="who" src={`/3d/${order.status === "OUT_FOR_DELIVERY" ? "rider" : order.status === "DELIVERED" ? "diner" : "chef"}.webp`} alt="" />
            <p className="status">{(() => { const Icon = STAGE_ICONS[STAGES.indexOf(order.status)] ?? XCircle; return <Icon size={20} />; })()} {order.status.replaceAll("_", " ")}</p>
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
        <div id="cart" className="card">
          <h2><ShoppingBag size={18} /> Cart</h2>
          {cart?.items?.length ? (
            <>
              <p className="muted">{cart.restaurant?.name}</p>
              <ul className="cart">
                {cart.items.map((i: any) => (
                  <li key={i.dish_id}>
                    <span>{i.name}<small className="muted"> ₹{i.line_total}</small></span>
                    <span className="qty">
                      <button className="ghost" aria-label={`Remove one ${i.name}`} onClick={() => setQuantity(i.dish_id, i.quantity - 1)}><Minus size={14} /></button>
                      {i.quantity}
                      <button className="ghost" aria-label={`Add one ${i.name}`} disabled={i.quantity >= 20} onClick={() => setQuantity(i.dish_id, i.quantity + 1)}><Plus size={14} /></button>
                    </span>
                  </li>
                ))}
              </ul>
              <p><b>₹{cart.total}</b> <small className="muted">incl. delivery{cart.eta_minutes ? ` · ${cart.eta_minutes} min` : ""}</small></p>
              <button onClick={() => act(async () => { setPreview(await api("/api/orders/preview", "POST")); setHighOk(false); })}>Review order</button>
              <button className="ghost" onClick={() => act(async () => { await api("/api/cart", "DELETE"); setPreview(null); })}>Clear</button>
            </>
          ) : <p className="muted">Nothing here yet</p>}
        </div>
      </aside>
    </main>
    </>
  );
}

function Lines({ items }: { items: any[] }) {
  return <ul>{items.map((i, n) => <li key={n}>{i.quantity} × {i.name} <span className="muted">₹{i.unit_price * i.quantity}</span></li>)}</ul>;
}
