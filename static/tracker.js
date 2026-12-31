// On every page: search, the definition beside a word, what a chart says on hover, and the phone's two buttons.
// The pages arrive with their numbers on them. Nothing in these scripts rounds or adds up.
const tracker = (() => {
  "use strict";
  const page = document.documentElement, root = document.body.dataset.root, stamp = document.body.dataset.stamp;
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
  // site/common.py compares names the same way
  const plain = text => text.toLowerCase().replace(/[’']/g, "").normalize("NFKD").replace(/\p{M}/gu, "")
    .replace(/[^\p{L}\p{N}]+/gu, " ").trim();

  // A definition opens under its word, or above it if there is more room. On a small screen with room for neither, it covers the word and ends at
  // the bottom of the screen. The browser opens and closes it (popover); this says where, and reads it out.
  let word = null;
  document.addEventListener("click", e => { word = e.target.closest("[popovertarget]") || word; }, true);
  for (const note of document.querySelectorAll(".word")) {
    note.addEventListener("beforetoggle", e => {
      if (e.newState !== "open" || !word) return;
      const at = word.getBoundingClientRect();
      const left = Math.max(16, Math.min(at.left, page.clientWidth - Math.min(340, page.clientWidth - 32) - 16));
      note.style.display = "block";                       // laid out for a moment, to see how tall it is
      const tall = note.offsetHeight + 16;
      note.style.display = "";
      const above = at.bottom + tall > page.clientHeight && at.top > tall;
      Object.assign(note.style, {
        position: "absolute", margin: 0, right: "auto", left: `${left + scrollX}px`,
        top: above ? "auto" : `${Math.max(8, Math.min(at.bottom + 8, page.clientHeight - tall + 8)) + scrollY}px`, bottom: above ? `${page.clientHeight - at.top - scrollY + 8}px` : "auto",
      });
    });
    note.addEventListener("toggle", e => { if (e.newState === "open") note.focus({ preventScroll: true }); });
    // with Tab the reader goes on: it closes, or it would hide what comes next
    note.addEventListener("focusout", e => { if (e.relatedTarget && !note.contains(e.relatedTarget)) note.hidePopover(); });
  }

  // What a piece of a chart stands for: on hover, on a touch, or when the keyboard reaches it. The page holds the same words
  // and numbers for a screen reader, in the piece itself or in the table under the chart.
  const tip = make("div", { class: "tip", "aria-hidden": "true", hidden: "" });
  document.body.append(tip);
  const tell = (piece, x, y) => {
    tip.hidden = !piece;
    if (!piece) return;
    const [first, ...rest] = piece.dataset.tip.split("|");
    tip.replaceChildren(make("b", {}, first), ...rest.map(line => make("span", {}, line)));
    tip.style.left = `${Math.max(8, Math.min(x + 12, page.clientWidth - tip.offsetWidth - 8))}px`;
    tip.style.top = `${y - tip.offsetHeight > 18 ? y - tip.offsetHeight - 12 : y + 22}px`;
  };
  const piece = e => e.target.closest?.("[data-tip]");
  document.addEventListener("pointermove", e => { if (e.pointerType === "mouse") tell(piece(e), e.clientX, e.clientY); });
  document.addEventListener("click", e => { if (e.pointerType !== "mouse") tell(piece(e)?.closest("a") ? null : piece(e), e.clientX, e.clientY); });
  document.addEventListener("focusin", e => {
    const link = e.target.closest?.("a[data-tip]");
    if (!link?.matches(":focus-visible")) return tell(null);
    const at = link.getBoundingClientRect();
    tell(link, at.left, at.top);
  });
  document.addEventListener("keydown", e => { if (e.key === "Escape") tell(null); });
  addEventListener("scroll", () => tell(null), { passive: true });

  // On a ribbon chart, a name lights up its own ribbons.
  for (const flow of document.querySelectorAll(".flow")) {
    const light = e => {
      const name = e?.target.closest("[data-side]");
      flow.classList.toggle("dim", !!name);
      for (const p of flow.querySelectorAll("path")) p.classList.toggle("hot", !!name && p.dataset[name.dataset.side] === name.dataset.at);
    };
    for (const event of ["pointerover", "focusin"]) flow.addEventListener(event, light);
    for (const event of ["pointerleave", "focusout"]) flow.addEventListener(event, () => light());
  }

  // Two views of one chart
  for (const group of document.querySelectorAll("[data-switch]")) {
    group.addEventListener("click", e => {
      const chosen = e.target.closest("[data-show]");
      if (!chosen) return;
      for (const b of group.children) {
        b.setAttribute("aria-pressed", b === chosen);
        find(`#${b.dataset.show}`).hidden = b !== chosen;
      }
    });
  }

  // Search. What people type stays on their own screen: it never reaches the address, a server or the analytics.
  const form = find("#search"), box = find("input", form), list = find("#found"), said = find("#found-count");
  const opener = find(".icon.find"), menu = find(".icon.menu"), full = () => page.classList.contains("searching");
  let names = null, options = [], at = -1;
  const words = list => list.flatMap(n => plain(n).split(" "));
  const known = () => names ??= load("search").then(all => all.map(e => ({ ...e, own: words([e.name, ...e.exact]), all: words([e.name, ...e.exact, ...e.also]) })),
    problem => { names = null; throw problem; });

  // An exact name, short name or code comes first, with its group. Then each group in turn, the most money or the newest
  // first. Other sources' names for the same thing count from three letters on.
  const grouped = found => {
    const order = ["Countries", "Accounts", "Partners", "Announcements", "Pages"], has = group => found.some(m => m.exact && m.e.group === group);
    const groups = order.filter(group => found.some(m => m.e.group === group)).sort((a, b) => has(b) - has(a));
    return groups.map(group => [group, found.filter(m => m.e.group === group).slice(0, groups.length > 1 ? 5 : 12)]);
  };
  const matches = (all, typed) => {
    const asked = typed.split(" "), from = typed.length > 2 ? "all" : "own";
    return grouped(all.map(e => ({ e, exact: e.exact.includes(typed) }))
      .filter(m => m.exact || asked.every(a => m.e[from].some(w => w.startsWith(a))))
      .sort((a, b) => b.exact - a.exact));
  };
  // Where nothing has every word typed: what one of the words names, and what has the most of them. "unicef money" finds UNICEF.
  const SMALL = new Set("the and for how what which who why did does was were has have are into with from that this".split(" "));
  const closest = (all, typed) => {
    const asked = typed.split(" ").filter(a => a.length > 2 && !SMALL.has(a));
    const near = all.map(e => ({ e, exact: asked.some(a => e.exact.includes(a)), n: asked.filter(a => e.all.some(w => w.startsWith(a))).length }));
    const most = Math.max(...near.map(m => m.n));
    return most ? grouped(near.filter(m => m.exact || m.n === most).sort((a, b) => b.exact - a.exact || b.n - a.n)) : [];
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
    let found, close = "";
    try {
      const all = await known();
      found = matches(all, typed);
      if (!found.length && (found = closest(all, typed)).length) close = "Nothing here has all of those words. The closest:";
    } catch { return say("Search isn’t available right now."); }
    if (typed !== plain(box.value)) return;      // they typed on while the names were loading
    if (!found.length) { box.setAttribute("aria-expanded", "false"); return say(`Nothing here is called “${box.value.trim()}”. Try a country, an account or a partner.`); }
    options = [];
    list.replaceChildren(...found.map(([group, ms], g) => {
      const rows = ms.map(({ e }) => {
        const row = make("a", { role: "option", id: `found-${options.length}`, href: root + e.url, tabindex: "-1" }, make("span", {}, e.name), make("small", {}, e.note || ""));
        options.push(row);
        return row;
      });
      return make("div", { role: "group", "aria-labelledby": `group-${g}` }, make("div", { class: "group", id: `group-${g}` }, group), ...rows);
    }));
    if (close) list.prepend(make("p", { class: "nothing", "aria-hidden": "true" }, close));
    list.hidden = false;
    list.scrollTop = 0;
    box.setAttribute("aria-expanded", "true");
    choose(0);
    said.textContent = `${close} ${options.length} ${options.length === 1 ? "match" : "matches"}`;
  };
  const screen = open => {               // on a phone, search takes the whole screen
    page.classList.toggle("searching", open);
    opener.setAttribute("aria-expanded", open);
    for (const e of document.querySelectorAll("main, footer, nav, .tnfa, .brand, .icon, .preview")) e.inert = open;
    if (open) box.focus(); else { box.value = ""; shut(); opener.focus(); }
  };
  box.addEventListener("focus", () => { known().catch(() => {}); if (box.value) look(); });
  box.addEventListener("input", look);
  box.addEventListener("keydown", e => {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      if (options.length) choose((at + (e.key === "ArrowDown" ? 1 : -1) + options.length) % options.length);
    } else if (e.key === "Escape") {
      if (full()) screen(false);
      else if (list.hidden) box.value = ""; else shut();
    }
  });
  form.addEventListener("submit", e => { e.preventDefault(); options[at]?.click(); });
  list.addEventListener("pointerdown", e => e.preventDefault());        // keep the cursor in the box
  list.addEventListener("click", e => {
    if (!e.target.closest("a") || e.ctrlKey || e.metaKey || e.shiftKey) return;
    if (full()) screen(false); else { box.value = ""; shut(); }         // the match may be on this same page
  });
  form.addEventListener("focusout", e => { if (!form.contains(e.relatedTarget) && !full()) shut(); });
  opener.addEventListener("click", () => screen(true));
  find(".close", form).addEventListener("click", () => screen(false));
  const views = find(".views > div"), current = find(".views [aria-current]");     // on a phone the row of views can be wider than the screen
  if (current) views.scrollLeft = current.offsetLeft - (views.clientWidth - current.offsetWidth) / 2;
  menu.addEventListener("click", () => menu.setAttribute("aria-expanded", menu.getAttribute("aria-expanded") !== "true"));
  find("header").addEventListener("keydown", e => {
    if (e.key !== "Escape" || menu.getAttribute("aria-expanded") !== "true") return;
    menu.setAttribute("aria-expanded", "false");
    menu.focus();
  });

  return { root, find, make, load };
})();
