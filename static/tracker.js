// Search, the definition beside a word, an opened award, and the phone's two buttons. The pages arrive with their numbers
// on them; an award's amounts arrive ready to show. Nothing here rounds or adds up.
(() => {
  "use strict";
  const root = document.body.dataset.root, stamp = document.body.dataset.stamp;
  const find = (selector, from = document) => from.querySelector(selector);
  const make = (tag, set = {}, ...inside) => {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(set)) if (v !== null && v !== undefined) e.setAttribute(k, v);
    e.append(...inside);
    return e;
  };
  const load = async name => {
    const answer = await fetch(`${root}data/${name}.json?v=${stamp}`);
    if (!answer.ok) throw new Error(`${name}: ${answer.status}`);
    return answer.json();
  };
  // site/export.py compares names the same way
  const plain = text => text.toLowerCase().replace(/[’']/g, "").normalize("NFKD").replace(/\p{M}/gu, "")
    .replace(/[^\p{L}\p{N}]+/gu, " ").trim();

  // A definition opens beside its word. The browser opens and closes it (popover); this says where, and reads it out.
  let word = null;
  document.addEventListener("click", e => { word = e.target.closest("[popovertarget]") || word; }, true);
  for (const note of document.querySelectorAll(".word")) {
    note.addEventListener("beforetoggle", e => {
      if (e.newState !== "open" || !word) return;
      const at = word.getBoundingClientRect(), page = document.documentElement;
      const left = Math.max(16, Math.min(at.left, page.clientWidth - Math.min(340, page.clientWidth - 32) - 16));
      const above = at.bottom + 200 > page.clientHeight && at.top > 200;
      Object.assign(note.style, {
        position: "absolute", margin: 0, right: "auto", left: `${left + scrollX}px`,
        top: above ? "auto" : `${at.bottom + scrollY + 8}px`, bottom: above ? `${page.clientHeight - at.top - scrollY + 8}px` : "auto",
      });
    });
    note.addEventListener("toggle", e => { if (e.newState === "open") note.focus({ preventScroll: true }); });
  }

  // The amount behind a colored piece of a bar, on hover. The same words are in the page for a screen reader.
  const tip = make("div", { class: "tip", "aria-hidden": "true", hidden: "" });
  document.body.append(tip);
  document.addEventListener("pointermove", e => {
    const piece = e.pointerType === "mouse" ? e.target.closest?.("[data-tip]") : null;
    tip.hidden = !piece;
    if (!piece) return;
    tip.textContent = piece.dataset.tip;
    tip.style.left = `${Math.max(8, Math.min(e.clientX + 12, document.documentElement.clientWidth - tip.offsetWidth - 8))}px`;
    tip.style.top = `${e.clientY - tip.offsetHeight - 12}px`;
  });

  // Search. What people type stays on their own screen: it never reaches the address, a server or the analytics.
  const form = find("#search"), box = find("input", form), list = find("#found"), said = find("#found-count");
  const opener = find(".icon.find"), menu = find(".icon.menu");
  let names = null, options = [], at = -1;
  const words = list => list.flatMap(n => plain(n).split(" "));
  const known = () => names ??= load("search").then(all => all.map(e => ({ ...e, own: words([e.name, ...e.exact]), all: words([e.name, ...e.exact, ...e.also]) })),
    problem => { names = null; throw problem; });

  // An exact name, short name or code comes first, with its group. Then countries before accounts, most money first.
  // Other sources' names for the same thing count from three letters on.
  const matches = (all, typed) => {
    const asked = typed.split(" "), from = typed.length > 2 ? "all" : "own", order = ["Countries", "Accounts"];
    const found = all.map(e => ({ e, exact: e.exact.includes(typed) }))
      .filter(m => m.exact || asked.every(a => m.e[from].some(w => w.startsWith(a))))
      .sort((a, b) => b.exact - a.exact || a.e.order - b.e.order);
    const has = group => found.some(m => m.exact && m.e.group === group);
    return order.sort((a, b) => has(b) - has(a)).map(group => [group, found.filter(m => m.e.group === group).slice(0, 7)]).filter(g => g[1].length);
  };
  const choose = n => {
    at = n;
    options.forEach((o, i) => o.setAttribute("aria-selected", i === n));
    if (options[n]) { box.setAttribute("aria-activedescendant", options[n].id); options[n].scrollIntoView({ block: "nearest" }); }
    else box.removeAttribute("aria-activedescendant");
  };
  const shut = () => { list.hidden = true; box.setAttribute("aria-expanded", "false"); options = []; choose(-1); };
  const say = text => { list.replaceChildren(make("p", { class: "nothing" }, text)); list.hidden = false; options = []; choose(-1); said.textContent = text; };
  const look = async () => {
    const typed = plain(box.value);
    if (!typed) { said.textContent = ""; return shut(); }
    let found;
    try { found = matches(await known(), typed); } catch { return say("Search isn’t available right now."); }
    if (typed !== plain(box.value)) return;      // they typed on while the names were loading
    if (!found.length) { box.setAttribute("aria-expanded", "false"); return say(`Nothing here is called “${box.value.trim()}”. Try a country or an account.`); }
    options = [];
    list.replaceChildren(...found.map(([group, ms], g) => {
      const rows = ms.map(({ e }) => {
        const row = make(e.url ? "a" : "div", { role: "option", id: `found-${options.length}`, href: e.url && root + e.url, tabindex: e.url && "-1", "aria-disabled": e.url ? null : "true" },
          make("span", {}, e.name), make("small", {}, [e.note, e.url ? null : "not built yet"].filter(Boolean).join(", ")));
        options.push(row);
        return row;
      });
      return make("div", { role: "group", "aria-labelledby": `group-${g}` }, make("div", { class: "group", id: `group-${g}` }, group), ...rows);
    }));
    list.hidden = false;
    box.setAttribute("aria-expanded", "true");
    choose(0);
    said.textContent = `${options.length} ${options.length === 1 ? "match" : "matches"}`;
  };
  const screen = open => {               // on a phone, search takes the whole screen
    document.documentElement.classList.toggle("searching", open);
    opener.setAttribute("aria-expanded", open);
    for (const e of document.querySelectorAll("main, footer, nav, .brand, .icon, .preview")) e.inert = open;
    if (open) box.focus(); else { box.value = ""; shut(); opener.focus(); }
  };
  box.addEventListener("focus", () => { known().catch(() => {}); if (box.value) look(); });
  box.addEventListener("input", look);
  box.addEventListener("keydown", e => {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      if (options.length) choose((at + (e.key === "ArrowDown" ? 1 : -1) + options.length) % options.length);
    } else if (e.key === "Escape") {
      if (document.documentElement.classList.contains("searching")) screen(false);
      else if (list.hidden) box.value = ""; else shut();
    }
  });
  form.addEventListener("submit", e => { e.preventDefault(); if (options[at]?.href) location.href = options[at].href; });
  list.addEventListener("pointerdown", e => e.preventDefault());        // keep the cursor in the box
  form.addEventListener("focusout", e => {
    if (!form.contains(e.relatedTarget) && !document.documentElement.classList.contains("searching")) shut();
  });
  opener.addEventListener("click", () => screen(true));
  find(".close", form).addEventListener("click", () => screen(false));
  menu.addEventListener("click", () => menu.setAttribute("aria-expanded", menu.getAttribute("aria-expanded") !== "true"));

  // An opened award. The address carries its number; one of 64 small files carries the award (site/export.py, part).
  const place = find("#award");
  if (!place) return;
  const part = id => {
    let h = 0x811c9dc5;
    for (const byte of new TextEncoder().encode(id)) h = Math.imul(h ^ byte, 0x01000193) >>> 0;
    return String(h % 64).padStart(2, "0");
  };
  const show = (...inside) => { place.replaceChildren(...inside); place.setAttribute("aria-busy", "false"); };
  const message = (title, text) => show(make("section", { class: "top" }, make("h1", {}, title), make("p", { class: "then" }, text, " ",
    make("a", { href: "https://www.usaspending.gov/search" }, "Search on USAspending"), ".")));
  const value = (award, path) => path.split(".").reduce((v, k) => v?.[k], award);
  const opened = award => {
    const page = find("#opened").content.cloneNode(true);
    const has = { reported: award.reported && !award.agree, two: award.reported && !award.agree, agree: award.agree, stops: award.stops };
    for (const e of page.querySelectorAll("[data-if]")) if (!has[e.dataset.if]) e.remove();
    for (const e of page.querySelectorAll("[data-text]")) e.textContent = value(award, e.dataset.text);
    for (const e of page.querySelectorAll("[data-amount]")) {
      e.value = award[e.dataset.amount].value;
      e.textContent = award[e.dataset.amount].text;
    }
    find(".tags", page).append(...award.tags.map(t => find(`#tags .${t}`).cloneNode(true)));
    const where = find("[data-place]", page);
    if (award.place_address) { where.href = `${root}country/${award.place_address}/`; where.textContent = award.place; }
    else where.replaceWith(award.place);
    find("[data-link]", page).href = award.usaspending;
    const copied = find("[role=status]", page);
    find("[data-copy]", page).addEventListener("click", () => navigator.clipboard.writeText(location.href)
      .then(() => { copied.textContent = "Copied"; }, () => { copied.textContent = "Copy the address at the top of your browser"; }));
    const text = find(".official p", page), more = find(".official .term", page), stops = find(".official .note", page);
    const whole = () => { text.classList.remove("short"); more.hidden = true; if (stops) stops.hidden = false; };
    text.classList.add("short");
    more.addEventListener("click", whole);
    requestAnimationFrame(() => { if (text.scrollHeight > text.clientHeight + 1) more.hidden = false; else whole(); });
    return page;
  };
  const number = (new URLSearchParams(location.search).get("award") || "").trim().toUpperCase();
  if (!number) message("No award chosen", "Open one from a country’s page.");
  else load(`award/${part(number)}`).then(awards => {
    const found = awards[number];
    if (!found) return message("This award isn’t here yet", `${number} isn’t one of the awards this version holds.`);
    show(...found.map(opened));
    document.title = `${found[0].partner}, ${found[0].record.text} | Foreign assistance tracker`;
  }).catch(() => message("The award didn’t load", "Try again in a minute."));
})();
