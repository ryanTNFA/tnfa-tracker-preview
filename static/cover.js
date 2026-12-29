// The preview's light password. It covers the screen and nothing more: the pages are public to anyone who reads their code.
(() => {
  "use strict";
  const form = document.querySelector("#cover form"), box = form.elements.word, wrong = document.querySelector("#cover-wrong");
  form.addEventListener("submit", async e => {
    e.preventDefault();
    const typed = new TextEncoder().encode(box.value.trim().toLowerCase());
    const hash = [...new Uint8Array(await crypto.subtle.digest("SHA-256", typed))].map(b => b.toString(16).padStart(2, "0")).join("");
    if (hash !== form.dataset.hash) { wrong.textContent = "That isn’t the password."; box.select(); return; }
    try { localStorage.setItem("tracker-preview", hash); } catch { /* private window: it asks again on the next page */ }
    document.documentElement.classList.remove("covered");
    const page = document.querySelector("#main");
    page.tabIndex = -1;
    page.focus({ preventScroll: true });
  });
  if (document.documentElement.classList.contains("covered")) box.focus();
})();
