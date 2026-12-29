// The announcements screen: its three tabs, the labels that filter, and the entry or country named in the address.
(() => {
  "use strict";
  const { find } = tracker, list = find("#list"), tabs = [...list.querySelectorAll("[role=tab]")];
  const panels = tabs.map(t => find(`#${t.getAttribute("aria-controls")}`)), entries = [...list.querySelectorAll(".entry")];

  const pick = tab => tabs.forEach((t, i) => {
    t.setAttribute("aria-selected", t === tab);
    t.tabIndex = t === tab ? 0 : -1;
    panels[i].hidden = t !== tab;
  });
  find(".tabs").addEventListener("click", e => { const tab = e.target.closest("[role=tab]"); if (tab) pick(tab); });
  find(".tabs").addEventListener("keydown", e => {
    const at = tabs.indexOf(e.target), to = { ArrowRight: at + 1, ArrowLeft: at - 1, Home: 0, End: tabs.length - 1 }[e.key];
    if (at < 0 || to === undefined) return;
    e.preventDefault();
    const tab = tabs[(to + tabs.length) % tabs.length];
    pick(tab);
    tab.focus();
  });

  const chips = [...list.querySelectorAll("[data-only]")];
  const only = label => {
    for (const c of chips) c.setAttribute("aria-pressed", c.dataset.only === label);
    for (const e of panels[0].querySelectorAll(".entry")) e.hidden = !!label && e.dataset.label !== label;
  };
  for (const c of chips) c.addEventListener("click", () => only(c.dataset.only));

  // An entry's address ends in its name. The link opens the entry, in its tab, and marks its dot on the timeline.
  const mark = id => { for (const dot of document.querySelectorAll(".lanes a")) dot.classList.toggle("on", dot.hash === `#${id}`); };
  const open = () => {
    const entry = document.getElementById(decodeURIComponent(location.hash.slice(1)));
    if (!entry?.matches(".entry")) return;
    pick(tabs[panels.indexOf(entry.closest("[role=tabpanel]"))]);
    if (entry.hidden) only("");
    entry.open = true;
    mark(entry.id);
    entry.scrollIntoView({ block: "start" });
    find("summary", entry).focus({ preventScroll: true });
  };
  for (const e of entries) {
    find("summary", e).addEventListener("click", () => {
      if (!e.open) { history.replaceState(null, "", `#${e.id}`); mark(e.id); }
    });
  }

  // ?country= lists the entries that name one country, from all three tabs
  const country = new URLSearchParams(location.search).get("country");
  if (country) {
    const chosen = find("#chosen"), name = JSON.parse(chosen.dataset.names)[country], mine = entries.filter(e => e.dataset.places.split(" ").includes(country));
    for (const e of entries) e.hidden = !mine.includes(e);
    panels.forEach(p => { p.hidden = !mine.some(e => p.contains(e)); });
    list.classList.add("one-country");
    find("#news h1").textContent = name ? `Announcements that name ${name}` : "No announcement names this place";
    find("span", chosen).textContent = `${mine.length} of ${entries.length} entries.`;
    chosen.hidden = false;
    document.documentElement.classList.add("ready");
  }
  addEventListener("hashchange", open);
  if (location.hash) open();
})();
