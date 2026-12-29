// Zuschauer-Seite: liest data.json (vom Overlay-Server alle paar Minuten hochgeladen) und zeigt
// Pokédex, Sammler-Rangliste, Kämpfe und Orden. Reines HTML/JS, keine Bibliotheken.
(function () {
  "use strict";
  const $ = (s) => document.querySelector(s);
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const TYPE_COLOR = {
    Normal: "#a8a29a", Feuer: "#f0803c", Wasser: "#4f8fe8", Pflanze: "#5cb84a", Elektro: "#f2c418", Eis: "#7fd4e0",
    Kampf: "#c4443a", Gift: "#a35bc4", Boden: "#c9a050", Flug: "#8f9fe8", Psycho: "#ec5b8c", Käfer: "#9cb320",
    Gestein: "#b39c48", Geist: "#6f5c9e", Drache: "#6c4ff0", Stahl: "#9aa6b8", Fee: "#ee99c8", Unlicht: "#5b4a42",
  };
  const sprite = (nr, shiny) => `creatures/${shiny ? "shiny/" : ""}${nr}.png`;
  const img = (nr, shiny, cls = "") => `<img class="${cls}" src="${sprite(nr, shiny)}" alt="" loading="lazy" onerror="this.style.visibility='hidden'">`;
  const date = (ts) => new Date(ts * 1000).toLocaleDateString("de-DE", { day: "2-digit", month: "2-digit", year: "numeric" });
  const when = (ts) => new Date(ts * 1000).toLocaleString("de-DE", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
  const userLink = (name) => `<a href="#u/${encodeURIComponent(name)}">${esc(name)}</a>`;
  const monHref = (nr) => `#p/${encodeURIComponent(nr)}`;
  const typeTag = (t) => `<span class="type" style="--c:${TYPE_COLOR[t] || "#999"}">${esc(t)}</span>`;

  let data = null, dexByNr = {}, filter = "all";

  async function load() {
    try {
      const r = await fetch("data.json?t=" + Date.now(), { cache: "no-store" });
      if (!r.ok) throw new Error(r.status);
      const fresh = await r.json();
      if (data && fresh.updated === data.updated) return;   // nichts Neues: Ansicht nicht neu aufbauen
      data = fresh;
      dexByNr = Object.fromEntries(data.dex.map((d) => [String(d.nr), d]));
      $("#names").innerHTML = Object.values(data.users).map((u) => `<option value="${esc(u.user)}">`).join("");
      $("#foot").textContent = `Stand: ${new Date(data.updated * 1000).toLocaleString("de-DE")} · aktualisiert sich während des Streams alle paar Minuten von selbst.`;
      render();
    } catch (e) {
      if (!data) $("#main").innerHTML = '<p class="muted">Die Daten konnten gerade nicht geladen werden. Bitte später nochmal versuchen.</p>';
    }
  }

  // --- Auswertungen ---------------------------------------------------------
  const total = () => data.dex.length;
  // Generationen (z. B. [151, 251, 386]): die nächste ist erst nach allen Pokémon der vorigen fangbar
  const gens = () => (data.gens && data.gens.length ? data.gens : [total()]);
  const genOf = (nr) => { const g = gens(); const i = g.findIndex((lim) => nr <= lim); return i < 0 ? g.length : i + 1; };
  const genStart = (i) => (i ? gens()[i - 1] + 1 : 1);
  function limitFor(u) {
    for (const lim of gens().slice(0, -1)) if (data.dex.some((d) => d.nr <= lim && !u.caught[String(d.nr)])) return lim;
    return gens()[gens().length - 1];
  }
  const totalFor = (u) => data.dex.filter((d) => d.nr <= limitFor(u)).length;
  const users = () => Object.values(data.users);
  const caughtCount = (u) => Object.keys(u.caught).length;
  const badgeCount = (u) => Object.keys(u.badges).length;
  const findUser = (name) => data.users[String(name).trim().toLowerCase()];
  function collectorRanking() {
    return users().filter((u) => caughtCount(u))
      .sort((a, b) => caughtCount(b) - caughtCount(a) || b.shinies.length - a.shinies.length || a.user.localeCompare(b.user));
  }
  function fighterRanking() {
    return users().filter((u) => u.battles.wins + u.battles.losses + u.battles.draws)
      .sort((a, b) => b.battles.wins - a.battles.wins || a.battles.losses - b.battles.losses || a.user.localeCompare(b.user));
  }
  const quote = (b) => { const n = b.wins + b.losses + b.draws; return n ? Math.round((b.wins / n) * 100) + " %" : "–"; };
  const team = (s) => `<span class="team">${String(s || "").split(",").filter(Boolean).map((n) =>
    `<a href="${monHref(n.trim())}" title="${esc((dexByNr[n.trim()] || {}).name || "#" + n)}">${img(n.trim(), false)}</a>`).join("")}</span>`;

  // --- Ansichten ------------------------------------------------------------
  function viewProfile(name) {
    const u = findUser(name);
    if (!u) {
      return `<section class="card"><h2>„${esc(name)}“ nicht gefunden</h2>
        <p class="muted">Noch nichts gefangen oder anders geschrieben? Der Name muss so sein wie bei Whatnot.
        Wer im Stream schreibt, bekommt ein Pokémon auf die Wiese – mit <b>!catch</b> fängst du es.</p></section>`;
    }
    const got = caughtCount(u), max = totalFor(u), pct = Math.min(100, Math.round((got / max) * 100));
    const rank = collectorRanking().indexOf(u) + 1;
    const b = u.battles, bt = b.wins + b.losses + b.draws;
    const stats = [
      [`${got} / ${max}`, "gefangen"], [u.shinies.length, "Shinys ✨"], [`${badgeCount(u)} / ${data.gyms.length}`, "Orden"],
      [rank ? `#${rank}` : "–", "Platz Sammler"], [bt ? `${b.wins}–${b.losses}${b.draws ? "–" + b.draws : ""}` : "–", "Kämpfe (S–N)"],
      [u.bets.total ? `${u.bets.right} / ${u.bets.total}` : "–", "Tipps richtig"],
    ].map(([v, l]) => `<div class="stat"><b>${esc(v)}</b><span>${l}</span></div>`).join("");

    const badges = data.gyms.map((g) => {
      const own = u.badges[String(g.stage)];
      return `<div class="badge ${own ? "" : "miss"}">${g.image ? `<img src="${esc(g.image)}" alt="">` : "🏅"}
        <b>${esc(g.badge)}</b><small>${own ? "seit " + date(own.ts) : esc(g.leader)}</small></div>`;
    }).join("");

    const shiny = new Set(u.shinies.map(String));
    const lim = limitFor(u);
    const tile = (d) => {
      const c = u.caught[String(d.nr)], sh = shiny.has(String(d.nr));
      return `<a href="${monHref(d.nr)}" class="mon ${c ? "got" : "miss"}" style="--c:${TYPE_COLOR[d.types[0]] || "#999"}" title="${esc(d.name)} · ${esc(d.types.join("/"))}${c ? ` · ${c.n}× gefangen, zuerst am ${date(c.first)}` : " · noch nicht gefangen"}">
        ${sh ? '<span class="sh">✨</span>' : ""}${c && c.n > 1 ? `<span class="cnt">${c.n}×</span>` : ""}
        ${img(d.nr, sh)}<div class="nr">#${d.nr}</div><div class="nm">${c ? esc(d.name) : "???"}</div></a>`;
    };
    const keep = (d) => {
      const c = u.caught[String(d.nr)];
      return filter === "all" || (filter === "got" && c) || (filter === "miss" && !c) || (filter === "shiny" && shiny.has(String(d.nr)));
    };
    // je Generation ein Abschnitt; noch gesperrte Generationen nur als Hinweis
    const dexHtml = gens().map((g, i) => {
      const list = data.dex.filter((d) => genOf(d.nr) === i + 1);
      if (!list.length) return "";
      const have = list.filter((d) => u.caught[String(d.nr)]).length;
      const head = gens().length > 1 ? `<h3 class="sub">${i + 1}. Generation <span class="muted small">· ${have} / ${list.length}</span></h3>` : "";
      if (genStart(i) > lim) {
        return `${head}<p class="locked">🔒 Wird freigeschaltet, sobald du alle ${gens()[i - 1] - genStart(i - 1) + 1} aus der ${i}. Generation gefangen hast.
          Dann spawnen bei dir auch #${genStart(i)}–${g}.</p>`;
      }
      const tiles = list.filter(keep).map(tile).join("");
      return `${head}<div class="dex">${tiles || '<p class="empty">Hier ist noch nichts.</p>'}</div>`;
    }).join("");
    const mons = data.dex.filter((d) => {
      const c = u.caught[String(d.nr)];
      return filter === "all" || (filter === "got" && c) || (filter === "miss" && !c) || (filter === "shiny" && shiny.has(String(d.nr)));
    }).map((d) => {
      const c = u.caught[String(d.nr)], sh = shiny.has(String(d.nr));
      return `<a href="${monHref(d.nr)}" class="mon ${c ? "got" : "miss"}" style="--c:${TYPE_COLOR[d.types[0]] || "#999"}" title="${esc(d.name)} · ${esc(d.types.join("/"))}${c ? ` · ${c.n}× gefangen, zuerst am ${date(c.first)}` : " · noch nicht gefangen"}">
        ${sh ? '<span class="sh">✨</span>' : ""}${c && c.n > 1 ? `<span class="cnt">${c.n}×</span>` : ""}
        ${img(d.nr, sh)}<div class="nr">#${d.nr}</div><div class="nm">${c ? esc(d.name) : "???"}</div></a>`;
    }).join("") || '<p class="empty">Hier ist noch nichts.</p>';

    const fights = data.battles.filter((x) => [x.a, x.b].some((n) => n.toLowerCase() === u.user.toLowerCase())).slice(0, 10);
    const ch = u.challenges.slice().reverse();
    const fb = (f) => [["all", "Alle"], ["got", "Gefangen"], ["miss", "Fehlen noch"], ["shiny", "Shinys"]]
      .map(([k, l]) => `<button type="button" data-filter="${k}" class="${f === k ? "on" : ""}">${l}</button>`).join("");

    return `<section class="card">
        <div class="profile-head"><h2>${esc(u.user)}</h2><span class="muted">${pct} % vom Pokédex</span></div>
        <div class="bar"><i style="width:${pct}%"></i></div>
        <div class="stats">${stats}</div>
      </section>
      <section class="card"><h2>Orden</h2><div class="badges">${badges}</div></section>
      <section class="card"><h2>Pokédex</h2><div class="filters">${fb(filter)}</div>${gens().length > 1 ? dexHtml : `<div class="dex">${mons}</div>`}</section>
      ${fights.length ? `<section class="card"><h2>Letzte Kämpfe</h2><div class="scroll">${battleTable(fights, u.user)}</div></section>` : ""}
      ${ch.length ? `<section class="card"><h2>Trainer-Herausforderung</h2><table><tr><th>Datum</th><th>Ergebnis</th><th class="num">Trainer besiegt</th></tr>
        ${ch.map((c) => `<tr><td>${date(c.ts)}</td><td>${challengeResult(c.result)}</td><td class="num">${c.beaten} / ${c.total}</td></tr>`).join("")}</table></section>` : ""}`;
  }

  const challengeResult = (r) => ({ won: '<span class="win">🏆 geschafft</span>', lost: '<span class="lose">verloren</span>',
    draw: "unentschieden", cancelled: '<span class="muted">abgebrochen</span>' }[r] || esc(r));

  function battleTable(list, me) {
    return `<table><tr><th class="hide-sm">Datum</th><th>Kampf</th><th>Sieger</th><th class="hide-sm">Teams</th></tr>
      ${list.map((x) => {
        const w = x.winner == null ? '<span class="muted">abgebrochen</span>' : x.winner === "" ? "unentschieden" : `<span class="${me ? (x.winner.toLowerCase() === me.toLowerCase() ? "win" : "lose") : "win"}">${esc(x.winner)}</span>`;
        return `<tr><td class="hide-sm">${when(x.ts)}</td><td>${userLink(x.a)} <span class="muted">vs</span> ${userLink(x.b)}</td><td>${w}</td>
          <td class="hide-sm">${team(x.teamA)} <span class="muted">·</span> ${team(x.teamB)}</td></tr>`;
      }).join("")}</table>`;
  }

  function viewCollectors() {
    const list = collectorRanking();
    return `<section class="card"><h2>🏆 Sammler-Rangliste</h2><div class="scroll"><table>
      <tr><th class="rank">#</th><th>Name</th><th class="num">Gefangen</th><th class="num">Shinys</th><th class="num hide-sm">Orden</th></tr>
      ${list.map((u, i) => `<tr><td class="rank">${["🥇", "🥈", "🥉"][i] || i + 1}</td><td>${userLink(u.user)}</td>
        <td class="num"><b>${caughtCount(u)}</b> / ${totalFor(u)}</td><td class="num">${u.shinies.length || ""}</td>
        <td class="num hide-sm">${badgeCount(u) || ""}</td></tr>`).join("")}
      </table></div></section>`;
  }

  function viewBattles() {
    const list = fighterRanking();
    return `<section class="card"><h2>⚔️ Beste Kämpfer</h2><div class="scroll"><table>
        <tr><th class="rank">#</th><th>Name</th><th class="num">Siege</th><th class="num">Niederl.</th><th class="num hide-sm">Unent.</th><th class="num">Quote</th></tr>
        ${list.map((u, i) => `<tr><td class="rank">${["🥇", "🥈", "🥉"][i] || i + 1}</td><td>${userLink(u.user)}</td>
          <td class="num"><b>${u.battles.wins}</b></td><td class="num">${u.battles.losses}</td><td class="num hide-sm">${u.battles.draws}</td>
          <td class="num">${quote(u.battles)}</td></tr>`).join("") || '<tr><td colspan="6" class="empty">Noch kein Kampf beendet.</td></tr>'}
      </table></div></section>
      <section class="card"><h2>Letzte Kämpfe</h2><div class="scroll">${data.battles.length ? battleTable(data.battles.slice(0, 25)) : '<p class="empty">Noch keine Kämpfe.</p>'}</div></section>
      ${data.challenges.length ? `<section class="card"><h2>Trainer-Herausforderung</h2><table><tr><th>Datum</th><th>Name</th><th>Ergebnis</th><th class="num">Besiegt</th></tr>
        ${data.challenges.map((c) => `<tr><td>${date(c.ts)}</td><td>${userLink(c.user)}</td><td>${challengeResult(c.result)}</td><td class="num">${c.beaten} / ${c.total}</td></tr>`).join("")}</table></section>` : ""}`;
  }

  function viewBadges() {
    const holders = users().filter((u) => badgeCount(u)).sort((a, b) => badgeCount(b) - badgeCount(a) || a.user.localeCompare(b.user));
    const per = data.gyms.map((g) => {
      const n = holders.filter((u) => u.badges[String(g.stage)]).length;
      return `<div class="badge">${g.image ? `<img src="${esc(g.image)}" alt="">` : "🏅"}<b>${esc(g.badge)}</b>
        <small>${esc(g.leader)} · ${n} ${n === 1 ? "Träger" : "Träger"}</small></div>`;
    }).join("");
    return `<section class="card"><h2>Die ${data.gyms.length} Orden</h2><div class="badges">${per}</div></section>
      <section class="card"><h2>🏅 Orden-Sammler</h2><div class="scroll"><table>
        <tr><th class="rank">#</th><th>Name</th><th class="num">Orden</th><th class="hide-sm">Welche</th></tr>
        ${holders.map((u, i) => `<tr><td class="rank">${i + 1}</td><td>${userLink(u.user)}</td><td class="num"><b>${badgeCount(u)}</b> / ${data.gyms.length}</td>
          <td class="hide-sm">${data.gyms.filter((g) => u.badges[String(g.stage)]).map((g) => g.image
            ? `<img src="${esc(g.image)}" alt="${esc(g.badge)}" title="${esc(g.badge)}" style="width:22px;height:22px;object-fit:contain;vertical-align:middle">` : "🏅").join(" ")}</td></tr>`).join("")
          || '<tr><td colspan="4" class="empty">Noch niemand hat einen Orden.</td></tr>'}
      </table></div></section>`;
  }

  function viewRecent() {
    return `<section class="card"><h2>Neu gefangen</h2><div class="feed">
      ${data.recent.map((r) => `<div><a href="${monHref(r.species)}">${img(r.species, r.shiny)}</a><span>${userLink(r.user)} fängt <a class="plain" href="${monHref(r.species)}"><b>${esc((dexByNr[r.species] || {}).name || "#" + r.species)}</b></a>${r.shiny ? " ✨" : ""}<br>
        <span class="muted small">${when(r.ts)}</span></span></div>`).join("") || '<p class="empty">Noch nichts gefangen.</p>'}
      </div></section>`;
  }

  // Pokédex für alle: jedes Pokémon mit Anzahl Besitzer, Klick öffnet den Eintrag
  function viewDex() {
    const owners = {};
    users().forEach((u) => Object.keys(u.caught).forEach((nr) => (owners[nr] = (owners[nr] || 0) + 1)));
    const tile = (d) => {
      const n = owners[String(d.nr)] || 0;
      return `<a href="${monHref(d.nr)}" class="mon ${n ? "got" : "miss"}" style="--c:${TYPE_COLOR[d.types[0]] || "#999"}" title="${esc(d.name)}${n ? ` · ${n} ${n === 1 ? "Zuschauer hat" : "Zuschauer haben"} es` : ""}">
        ${n ? `<span class="cnt">${n}👤</span>` : ""}${img(d.nr, false)}<div class="nr">#${d.nr}</div><div class="nm">${esc(d.name)}</div></a>`;
    };
    return gens().map((g, i) => {
      const list = data.dex.filter((d) => genOf(d.nr) === i + 1);
      if (!list.length) return "";
      const seen = list.filter((d) => owners[String(d.nr)]).length;
      const title = gens().length > 1 ? `📖 ${i + 1}. Generation <span class="muted small">#${genStart(i)}–${g}</span>` : "📖 Pokédex";
      const note = i === 0
        ? "Tipp auf ein Pokémon für seinen Eintrag: Kampfwerte, Attacken, Typen und wer es schon hat."
        : `🔒 Diese Pokémon spawnen erst für dich, wenn du alle ${gens()[i - 1] - genStart(i - 1) + 1} aus der ${i}. Generation gefangen hast.`;
      return `<section class="card"><h2>${title}</h2>
        <p class="muted small" style="margin-top:-4px">${note} Im Stream gefangen: <b>${seen} / ${list.length}</b> Arten.</p>
        <div class="dex">${list.map(tile).join("")}</div></section>`;
    }).join("");
  }

  // Wirksamkeit wie im Kampfsystem: stark ×1,5, schwach ×0,67 je Zieltyp
  function effectivenessAgainst(types) {
    const ch = data.chart || { strong: {}, weak: {} };
    return Object.keys(TYPE_COLOR).map((atk) => {
      let f = 1;
      types.forEach((t) => {
        if ((ch.strong[atk] || []).includes(t)) f *= 1.5;
        else if ((ch.weak[atk] || []).includes(t)) f *= 0.67;
      });
      return [atk, f];
    });
  }
  const factor = (f) => "×" + (Math.round(f * 100) / 100).toLocaleString("de-DE");

  function viewMon(nr) {
    const d = dexByNr[String(nr)];
    if (!d) return `<section class="card"><h2>Pokémon #${esc(nr)} gibt es hier nicht</h2><p><a href="#pokedex">← zum Pokédex</a></p></section>`;
    const key = String(d.nr), m = (data.mons || {})[key], s = (data.species || {})[key] || {};
    const idx = data.dex.indexOf(d), prev = data.dex[idx - 1], next = data.dex[idx + 1];
    const owners = users().filter((u) => u.caught[key]).map((u) => ({ u, c: u.caught[key], sh: u.shinies.map(String).includes(key) }))
      .sort((a, b) => b.c.n - a.c.n || a.c.first - b.c.first);
    const first = owners.slice().sort((a, b) => a.c.first - b.c.first)[0];
    const caught = owners.reduce((n, o) => n + o.c.n, 0), shinies = owners.filter((o) => o.sh).length;

    const nav = `<div class="mon-nav">${prev ? `<a href="${monHref(prev.nr)}">← #${prev.nr} ${esc(prev.name)}</a>` : "<span></span>"}
      <a href="#pokedex">Pokédex</a>${next ? `<a href="${monHref(next.nr)}">#${next.nr} ${esc(next.name)} →</a>` : "<span></span>"}</div>`;

    const maxOf = (k) => Math.max(...Object.values(data.mons || {}).map((x) => x[k] || 0), 1);
    const statRows = m ? [["KP", "hp"], ["Angriff", "atk"], ["Verteidigung", "def"], ["Initiative", "spe"]].map(([l, k]) =>
      `<div class="sbar"><span>${l}</span><b>${m[k]}</b><i><u style="width:${Math.round((m[k] / maxOf(k)) * 100)}%"></u></i></div>`).join("") : "";

    const moves = m ? m.moves.map((n) => {
      const mv = (data.moves || {})[n] || {};
      return `<tr><td><b>${esc(n)}</b>${mv.fx ? `<div class="muted small">${esc(mv.fx)}</div>` : ""}</td><td>${typeTag(mv.type || "Normal")}</td>
        <td class="hide-sm">${esc(mv.cat || "")}</td><td class="num">${esc(mv.power === "Status" ? "–" : mv.power || "–")}</td>
        <td class="num">${mv.acc ? mv.acc + " %" : "–"}</td><td class="num hide-sm">${mv.pp || "∞"}</td></tr>`;
    }).join("") : "";

    const eff = effectivenessAgainst(d.types);
    const weak = eff.filter(([, f]) => f > 1.01).sort((a, b) => b[1] - a[1]);
    const res = eff.filter(([, f]) => f < 0.99).sort((a, b) => a[1] - b[1]);
    const strongVs = [...new Set(d.types.flatMap((t) => ((data.chart || {}).strong || {})[t] || []))];
    const tagList = (list) => list.length ? list.map(([t, f]) => `<span class="tf">${typeTag(t)}<small class="muted">${factor(f)}</small></span>`).join(" ") : '<span class="muted">–</span>';

    const bt = s.battles || 0;
    const streamStats = [
      [caught, "mal gefangen"], [owners.length, owners.length === 1 ? "Zuschauer hat es" : "Zuschauer haben es"],
      [shinies, "Shinys ✨"], [s.tries ? Math.round((s.ok / s.tries) * 100) + " %" : "–", "Fangquote"],
      [bt, "Kämpfe"], [bt ? Math.round((s.wins / bt) * 100) + " %" : "–", "Siegquote"],
    ].map(([v, l]) => `<div class="stat"><b>${esc(v)}</b><span>${l}</span></div>`).join("");

    return `${nav}
      <section class="card mon-head" style="--c:${TYPE_COLOR[d.types[0]] || "#999"}">
        <div class="mon-pics">${img(d.nr, false, "big")}${img(d.nr, true, "big shiny")}</div>
        <div><div class="muted">#${d.nr}${m ? ` · Stufe ${m.tier}` : ""}</div><h2>${esc(d.name)}</h2>
          <div class="types">${d.types.map(typeTag).join(" ")}</div>
          ${first ? `<p class="small muted">Zuerst gefangen von ${userLink(first.u.user)} am ${date(first.c.first)}</p>` : '<p class="small muted">Noch von niemandem gefangen.</p>'}</div>
      </section>
      ${m ? `<section class="card"><h2>Kampfwerte</h2><p class="muted small" style="margin-top:-4px">So stark ist es in den Stream-Kämpfen (alle auf Level 50).</p>${statRows}</section>` : ""}
      ${m ? `<section class="card"><h2>Attacken</h2><div class="scroll"><table>
        <tr><th>Attacke</th><th>Typ</th><th class="hide-sm">Art</th><th class="num">Stärke</th><th class="num">Genauigk.</th><th class="num hide-sm">AP</th></tr>${moves}</table></div></section>` : ""}
      <section class="card"><h2>Typen im Kampf</h2>
        <div class="eff"><b>Attacken ${d.types.length > 1 ? "seiner Typen" : "seines Typs"} sind stark gegen</b><div>${strongVs.length ? strongVs.map(typeTag).join(" ") : '<span class="muted">–</span>'}</div></div>
        <div class="eff"><b>Nimmt mehr Schaden von</b><div>${tagList(weak)}</div></div>
        <div class="eff"><b>Nimmt weniger Schaden von</b><div>${tagList(res)}</div></div>
      </section>
      <section class="card"><h2>Im Stream</h2><div class="stats">${streamStats}</div>
        ${owners.length ? `<h3 class="sub">Wer hat ${esc(d.name)}?</h3><div class="owners">${owners.map((o) =>
          `<span>${userLink(o.u.user)}${o.c.n > 1 ? ` <small class="muted">${o.c.n}×</small>` : ""}${o.sh ? " ✨" : ""}</span>`).join("")}</div>` : ""}
      </section>`;
  }

  // --- Navigation -----------------------------------------------------------
  function route() {
    const h = decodeURIComponent(location.hash.slice(1));
    if (h.startsWith("u/")) return { view: "user", name: h.slice(2) };
    if (h.startsWith("p/")) return { view: "mon", nr: h.slice(2), tab: "pokedex" };
    return { view: ["sammler", "pokedex", "kaempfe", "orden", "neu"].includes(h) ? h : "sammler" };
  }
  function render() {
    if (!data) return;
    const r = route();
    document.querySelectorAll("#tabs a").forEach((a) => a.classList.toggle("on", a.dataset.view === (r.tab || r.view)));
    $("#main").innerHTML = r.view === "user" ? viewProfile(r.name) : r.view === "mon" ? viewMon(r.nr) : r.view === "pokedex" ? viewDex()
      : r.view === "kaempfe" ? viewBattles() : r.view === "orden" ? viewBadges() : r.view === "neu" ? viewRecent() : viewCollectors();
    if (r.view === "user") {
      document.title = `${r.name} · Guru Cards Pokédex`;
      document.querySelectorAll("[data-filter]").forEach((b) => (b.onclick = () => { filter = b.dataset.filter; render(); }));
    } else if (r.view === "mon") {
      document.title = `${(dexByNr[r.nr] || {}).name || "#" + r.nr} · Guru Cards Pokédex`;
    } else document.title = "Guru Cards Pokédex";
  }
  $("#search").onsubmit = (e) => {
    e.preventDefault();
    const q = $("#q").value.trim();
    if (q) { filter = "all"; location.hash = "u/" + encodeURIComponent(q); }
  };
  window.addEventListener("hashchange", () => { render(); window.scrollTo(0, 0); });
  load();
  setInterval(load, 60000);   // neue Daten holen, solange die Seite offen ist
})();
