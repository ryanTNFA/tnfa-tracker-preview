// The awards screen: the list of changes with its filters, and one award opened. Both live in the address, so any view can
// be sent to someone. Amounts arrive ready to show.
(() => {
  "use strict";
  const { root, find, make, load } = tracker, asked = new URLSearchParams(location.search);
  const tag = id => find(`#tags .${id}`).cloneNode(true);

  // One award. Its number says which of 64 small files carries it (site/common.py, part).
  const part = id => {
    let h = 0x811c9dc5;
    for (const byte of new TextEncoder().encode(id)) h = Math.imul(h ^ byte, 0x01000193) >>> 0;
    return String(h % 64).padStart(2, "0");
  };
  const value = (award, path) => path.split(".").reduce((v, k) => v?.[k], award);
  const together = links => links.flatMap((link, i) => [i ? (i === links.length - 1 ? " and " : ", ") : "", link]);
  const opened = award => {
    const page = find("#opened").content.cloneNode(true), { record, reported, older, agree } = award;
    const has = { record, reported: reported && !older && !agree, older: reported && older, norecord: !record, two: record && reported && !older && !agree, government: award.with_government, unnamed: award.unnamed, usaid: award.signed_by_usaid, ended: award.ended, dates: award.dates, numbers: award.numbers, elsewhere: award.elsewhere,
                  agree, differs: award.differs, account: award.account, others: award.others, below: award.below, silent: award.silent, moved: award.recorded, lasts: !award.stays, stays: award.stays, unsure: award.unsure, renumbered: award.renumbered, stops: award.stops, entries: award.entries.length, changes: award.changes.length, cancels: award.cancels };
    for (const e of page.querySelectorAll("[data-if]")) if (!has[e.dataset.if]) e.remove();
    for (const e of page.querySelectorAll("[data-text]")) e.textContent = value(award, e.dataset.text);
    for (const e of page.querySelectorAll("[data-amount]")) {
      e.value = award[e.dataset.amount].value;
      e.textContent = award[e.dataset.amount].text;
    }
    find(".tags", page).append(...award.tags.map(tag));
    const places = award.places.map(([name, url]) => url ? make("a", { href: root + url }, name) : name);
    find("[data-places]", page).append(...(places.length > 12 ? [`${places.length} countries`] : places.length ? together(places) : ["No country named"]));
    for (const k of ["renumbered", "elsewhere"]) if (award[k]) {        // a sentence with another award's number in it, as a link
      const { before, ids, after } = award[k];
      find(`[data-${k}]`, page).append(before, ...together(ids.map(id => make("a", { href: `${root}awards/?award=${encodeURIComponent(id)}` }, id))), after);
    }
    find("[data-entries]", page)?.append(...award.entries.map(([key, title, day]) => make("li", {}, make("time", {}, day), make("a", { href: `${root}announcements/#${key}` }, title))));
    find("[data-changes]", page)?.append(...award.changes.map(([day, amount, what]) => make("li", {}, make("time", {}, day), make("span", {}, what), make("b", {}, amount))));
    find("[data-link]", page).href = award.usaspending;
    if (award.ended) find("[data-ended]", page).href = award.ended.url;
    const partner = find("[data-partner]", page);
    if (award.partner_url) { partner.href = root + award.partner_url; partner.textContent = "More about this partner"; } else partner.remove();
    const copied = find("[role=status]", page);
    find("[data-copy]", page).addEventListener("click", () => navigator.clipboard.writeText(location.href)
      .then(() => { copied.textContent = "Copied"; }, () => { copied.textContent = "Copy the address at the top of your browser"; }));
    const text = find(".official p", page), more = find(".official .term", page), stops = find(".official .note", page);
    const whole = () => { text.classList.remove("short"); more.hidden = true; if (stops) stops.hidden = false; };
    if (!award.description) text.textContent = award.mask ? `The record says only “${award.mask}”.` : award.private ? "Not shown here: the description of a small award like this one can name a private person." : "The record gives no description.";
    text.classList.add("short");
    more.addEventListener("click", whole);
    document.fonts.ready.then(() => { if (text.scrollHeight > text.clientHeight + 1) more.hidden = false; else whole(); });     // by then it is on the page
    return page;
  };
  const number = (asked.get("award") || "").trim().toUpperCase();
  if (number) {
    const place = find("#award");
    const message = (title, text) => place.replaceChildren(make("section", { class: "top" }, make("h1", {}, title), make("p", { class: "then" }, text, " ",
      make("a", { href: "https://www.usaspending.gov/search" }, "Search on USAspending"), ".")));
    place.hidden = false;
    load(`award/${part(number)}`).then(awards => {
      const found = awards[number];
      if (!found) return message("This award isn’t here", `Either its total hasn’t changed since ${find("#count").dataset.since}, or we count ${number} under another number, or it is outside this tracker.`);
      place.replaceChildren(...found.map(opened));
      document.title = `${found[0].partner}${found[0].record ? `, ${found[0].record.text}` : ""} | Foreign assistance tracker`;
    }).catch(() => message("The award didn’t load", "Try again in a minute."));
    return;
  }

  // The list. The newest fifty rows of $1 million or more arrive on the page. Every other row comes from changes.json, and the
  // rows under $1 million from small.json, once someone asks for them.
  const form = find("#filters"), rows = find("#rows"), more = find("#more"), count = find("#count"), one = find("#partner"), clear = find("#clear");
  const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"], STEP = 50;
  const FLAGS = { new: "n", continuing: "c", taken_back: "b", moved_from_usaid: "m", replaced: "p", cancels_out: "o", cover_ended: "e", insurance: "i", not_reported: "r" };
  const choices = ["country", "account", "label"], order = form.elements.sort, number_of = n => n.toLocaleString("en-US");
  const heading = find("#changes h1"), whole = { heading: [...heading.childNodes], title: document.title };
  let names = null, every = null, partner = asked.get("partner") || "", all = asked.has("all"), wanted = [], drawn = 0, year = 0;

  const row = r => {
    const [y, m, d] = r[0].split("-").map(Number), fiscal = y + (m >= 10);
    const place = r[3].length === 1 ? names.places[r[3][0]][1] : `${r[3].length} countries`;
    const account = r[4].length === 1 ? names.accounts[r[4][0]][1] : r[4].length ? "several accounts" : names.agencies[r[5]];
    const [slug, called] = names.partners[r[2]];
    const [name, under] = partner ? [place, account] : [called, `${place}, ${account}`];       // one partner's awards: the heading names it
    const line = make("li", {}, make("time", { datetime: r[0] }, `${d} ${MONTHS[m - 1]} ${y}`), " ",
      make("span", { class: "name" }, make("a", { href: `${root}awards/?award=${encodeURIComponent(r[1])}`, ...partner || slug ? {} : { "aria-label": `${called}, award ${r[1]}` } }, name), make("small", {}, under)), " ",
      make("span", { class: "tags" }, ...Object.keys(FLAGS).filter(k => r[6].includes(FLAGS[k])).map(tag)), " ", make("b", {}, r[7]));
    if (order.value || fiscal === year) return [line];
    year = fiscal;
    return [make("li", { class: "year" }, `Fiscal ${fiscal}`), line];
  };
  const draw = () => {
    rows.append(...wanted.slice(drawn, drawn + STEP).flatMap(row));
    drawn = Math.min(wanted.length, drawn + STEP);
    more.hidden = drawn >= wanted.length;
    more.textContent = `Show ${Math.min(STEP, wanted.length - drawn)} more`;
    const size = all ? "" : " of $1 million or more", since = `since ${count.dataset.since}`, n = wanted.length;
    count.textContent = !n ? (all ? `No change here ${since}.` : `No change of $1 million or more here ${since}. “Every change” shows smaller ones, if there are any.`)
      : n === 1 ? `One change${size} ${since}.` : drawn < n ? `The ${order.value || "newest"} ${number_of(drawn)} of ${number_of(n)} changes${size} ${since}.` : `${number_of(n)} changes${size} ${since}.`;
  };
  // What the filters choose, in words. The heading, the tab and the totals above the list follow it, so an address always
  // opens the page it was copied from. The filters themselves stay where they are on the screen.
  const named = () => {
    const about = [partner && (names.partners.find(p => p[0] === partner)?.[1] ?? "A partner not on this list"), ...choices.map(k => form.elements[k].value && form.elements[k].selectedOptions[0].text)].filter(Boolean).join(", ");
    const from = form.getBoundingClientRect().top;
    document.documentElement.classList.toggle("filtered", !!about);
    if (about) heading.textContent = `${about}: what changed since ${count.dataset.since}`; else heading.replaceChildren(...whole.heading);
    document.title = about ? `${about}: what changed | Foreign assistance tracker` : whole.title;
    clear.hidden = !about;
    if (document.documentElement.classList.contains("ready") && scrollY) scrollBy(0, form.getBoundingClientRect().top - from);
  };
  const show = async () => {
    try {
      names ??= await load("changes");
      if (all && !every) every = [...names.rows, ...await load("small")].sort((a, b) => a[0] < b[0] ? 1 : a[0] > b[0] ? -1 : 0);
    } catch {
      count.textContent = "The list isn’t available right now. Try again in a minute.";
      return;
    }
    const index = (table, key) => names[table].findIndex(e => e[0] === key);
    const { country, account, label } = Object.fromEntries(choices.map(k => [k, form.elements[k].value]));
    const at = { country: index("places", country), account: index("accounts", account), partner: index("partners", partner) };
    wanted = (all ? every : names.rows).filter(r => (!country || r[3].includes(at.country)) && (!account || r[4].includes(at.account)) && (!partner || r[2] === at.partner)
      && (!label || r[6].includes(FLAGS[label])));
    if (order.value) wanted.sort((a, b) => a[8] - b[8]);       // every row carries its place by size
    find("#order").textContent = order.value || "newest";
    named();
    one.hidden = !partner;
    find("span", one).textContent = at.partner < 0 ? "Awards to a partner not on this list only." : "Awards to this partner only.";
    rows.replaceChildren();
    drawn = year = 0;
    draw();
  };
  const changed = () => {
    const now = new URLSearchParams();
    for (const k of choices) if (form.elements[k].value) now.set(k, form.elements[k].value);
    if (partner) now.set("partner", partner);
    if (order.value) now.set("sort", order.value);
    if (all) now.set("all", "1");
    history.replaceState(null, "", now.size ? `?${now}` : location.pathname);
    return show();
  };
  const size = () => { for (const b of form.querySelectorAll("[data-all]")) b.setAttribute("aria-pressed", !!b.dataset.all === all); };
  form.addEventListener("submit", e => e.preventDefault());
  form.addEventListener("change", changed);
  form.addEventListener("click", e => {
    const b = e.target.closest("[data-all]");
    if (b) { all = !!b.dataset.all; size(); changed(); }
  });
  find("button", one).addEventListener("click", () => { partner = ""; changed(); form.elements.country.focus(); });
  clear.addEventListener("click", () => {
    partner = "";
    for (const k of choices) form.elements[k].value = "";
    changed();
    form.elements.country.focus();
  });
  more.addEventListener("click", async () => {
    if (!names) await show();           // the first fifty again, now from the file, then the next
    if (!names) return;
    const before = rows.children.length;
    draw();
    find("a", [...rows.children].slice(before).find(li => li.className !== "year")).focus({ preventScroll: true });       // the keyboard goes on from the first new row
  });
  for (const k of choices) {
    const chosen = asked.get(k) || "";
    form.elements[k].value = [...form.elements[k].options].some(o => o.value === chosen) ? chosen : "";
  }
  if (asked.get("sort") === "largest") order.value = "largest";
  size();
  form.hidden = more.hidden = false;
  const ready = () => document.documentElement.classList.add("ready");
  if (partner || all || order.value || choices.some(k => form.elements[k].value)) show().finally(ready); else ready();
})();
