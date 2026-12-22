// Relie la page à Supabase : connexion, lecture, enregistrement, mise à jour en direct.
(() => {
  const C = window.DT_CONFIG || {}, $ = i => document.getElementById(i);
  const sb = window.supabase && C.url && C.key ? window.supabase.createClient(C.url, C.key) : null;
  const rows = new Map(), subs = new Set();
  $("li").src = document.querySelector(".logo img").src;
  const snap = () => ({ metadata: { fromCache: false }, docs: [...rows].map(([id, data]) => ({ id, data: () => data })) });
  const fire = () => subs.forEach(s => s.ok(snap()));
  async function pull() {
    const all = [];
    for (let from = 0; ; from += 1000) {
      const { data, error } = await sb.from("items").select("id,data").order("id").range(from, from + 999);
      if (error) { subs.forEach(s => s.ko(error)); return; }
      all.push(...data); if (data.length < 1000) break;
    }
    rows.clear(); all.forEach(r => rows.set(r.id, r.data)); fire();
  }
  const db = {
    collection: () => { const q = { limit: () => q, onSnapshot: (ok, ko) => { const s = { ok, ko }; subs.add(s); pull(); return () => subs.delete(s); } }; return q; },
    doc: path => { const id = path.split("/")[1]; return {
      set: async data => { const { error } = await sb.from("items").upsert({ id, data, updated_at: new Date().toISOString() }, { onConflict: "owner,id" }); if (error) throw error; rows.set(id, data); fire(); },
      delete: async () => { const { error } = await sb.from("items").delete().eq("id", id); if (error) throw error; rows.delete(id); fire(); } }; }
  };
  let ready; const logged = new Promise(r => ready = r);
  const enter = () => { $("login").hidden = true; ready(db);
    sb.channel("items").on("postgres_changes", { event: "*", schema: "public", table: "items" }, pull).subscribe(); };
  $("lf").addEventListener("submit", async e => { e.preventDefault(); $("lm").textContent = "";
    if (!sb) { $("lm").textContent = "L'application n'est pas encore reliée à Supabase."; return; }
    const { error } = await sb.auth.signInWithPassword({ email: $("le").value.trim(), password: $("lp").value });
    $("lp").value = "";
    if (error) $("lm").textContent = error.status === 400 ? "E-mail ou mot de passe incorrect." : "Connexion impossible, réessaie."; else enter(); });
  $("out").addEventListener("click", async () => { if (sb) await sb.auth.signOut(); location.reload(); });
  document.addEventListener("visibilitychange", () => { if (sb && !document.hidden && $("login").hidden) pull(); });
  if (sb) sb.auth.getSession().then(({ data }) => data.session ? enter() : ($("login").hidden = false)); else $("login").hidden = false;
  // Shopify et Gmail passent par des fonctions Supabase, qui gardent les clés secrètes côté serveur.
  const ask = async (nom, corps) => {
    const { data: { session } } = await sb.auth.getSession();
    const r = await fetch(C.url + "/functions/v1/" + nom, { method: "POST", headers: { apikey: C.key, "Content-Type": "application/json", Authorization: "Bearer " + (session ? session.access_token : "") }, body: JSON.stringify(corps || {}) })
      .catch(() => { throw { code: "pas de connexion internet" }; });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw { code: j.code === "non_relie" ? "not_granted" : j.message || "erreur " + r.status };
    return { payload: j };
  };
  const call = (server, tool, input) => server === "Shopify" ? ask("shopify", tool === "commandes" ? { quoi: "commandes" } : tool === "client" ? { quoi: "client", nom: input.nom } : tool === "sav" ? { quoi: "sav", noms: input.noms } : {}) : ask("mails", tool === "get_thread" ? { fil: input.threadId } : tool === "colis" ? { quoi: "colis" } : {});
  const mcp = { callTool: call, watchTool: (server, _t, _i, handler, o) => {
    let stop = false;
    const go = () => call(server, _t, _i).then(result => stop || handler({ type: "data", result }), error => stop || handler({ type: "error", error }));
    go(); const t = setInterval(() => document.hidden || go(), (o && o.refetchInterval) || 600000);
    return () => { stop = true; clearInterval(t); }; } };
  window.claude = { use: async n => n === "db" ? logged : n === "mcp" ? logged.then(() => mcp) : null };
})();
