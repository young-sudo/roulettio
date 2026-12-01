/* App state, list UI, persistence, wiring. */
(function () {
  "use strict";

  const { Sound, burst } = window.RouletteFx;
  const { Wheel, segmentColors } = window.RouletteWheel;

  const STORAGE_KEY = "roulettio:v1";
  const MAX_LEN = 60;
  const DEFAULT_ITEMS = ["Pizza", "Sushi", "Tacos", "Burger", "Ramen", "Salad"];

  const $ = (id) => document.getElementById(id);
  const el = {
    spin: $("spin"), hint: $("hint"), items: $("items"), empty: $("empty"),
    addForm: $("add-form"), addInput: $("add-input"),
    bulk: $("bulk"), bulkText: $("bulk-text"), bulkToggle: $("bulk-toggle"),
    bulkAppend: $("bulk-append"), bulkReplace: $("bulk-replace"), clear: $("clear"),
    removeWinner: $("remove-winner"), muted: $("muted"),
    result: $("result"), resultTitle: $("result-title"), resultClose: $("result-close"),
    live: $("live"), confetti: $("confetti"),
  };

  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

  // ---------- State ----------
  function load() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const s = JSON.parse(raw);
        return {
          items: Array.isArray(s.items) ? s.items.filter((x) => typeof x === "string").map(clean).filter(Boolean) : [],
          removeWinner: !!s.removeWinner,
          muted: !!s.muted,
        };
      }
    } catch (e) { /* storage unavailable or corrupt: fall through */ }
    return { items: DEFAULT_ITEMS.slice(), removeWinner: false, muted: false };
  }

  function save() {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch (e) { /* ignore */ }
  }

  function clean(s) { return s.replace(/\s+/g, " ").trim().slice(0, MAX_LEN); }

  function parseLines(text) { return text.split(/\r?\n/).map(clean).filter(Boolean); }

  const state = load();
  let pendingRemoval = -1;

  // ---------- Wheel ----------
  const wheel = new Wheel($("wheel"), { onTick: () => Sound.tick() });

  // ---------- Render ----------
  function render() {
    const colors = segmentColors(state.items.length);
    el.items.textContent = "";
    state.items.forEach((name, i) => {
      const li = document.createElement("li");
      const sw = document.createElement("span");
      sw.className = "swatch";
      sw.style.background = colors[i];
      const label = document.createElement("span");
      label.className = "name";
      label.textContent = name;
      label.title = name;
      const del = document.createElement("button");
      del.type = "button";
      del.className = "del";
      del.textContent = "×";
      del.setAttribute("aria-label", `Remove ${name}`);
      del.dataset.index = String(i);
      li.append(sw, label, del);
      el.items.append(li);
    });
    el.empty.hidden = state.items.length > 0;
    el.removeWinner.checked = state.removeWinner;
    el.muted.checked = state.muted;
    Sound.muted = state.muted;
    wheel.setItems(state.items);
    setBusy(wheel.spinning);
  }

  function setBusy(busy) {
    const tooFew = state.items.length < 2;
    el.spin.disabled = busy || tooFew;
    el.hint.textContent = tooFew ? "Add at least 2 items to spin." : busy ? "Spinning…" : "";
    for (const b of [el.addInput, el.bulkAppend, el.bulkReplace, el.clear, el.bulkToggle]) b.disabled = busy;
    el.items.querySelectorAll(".del").forEach((b) => (b.disabled = busy));
  }

  function update(mutator) {
    mutator();
    save();
    render();
  }

  // ---------- Actions ----------
  async function spin() {
    if (wheel.spinning || state.items.length < 2) return;
    Sound.unlock();
    setBusy(true);
    const idx = await wheel.spin(reducedMotion.matches);
    setBusy(false);
    if (idx < 0) return;
    const name = state.items[idx];
    pendingRemoval = state.removeWinner ? idx : -1;
    el.resultTitle.textContent = name;
    el.result.hidden = false;
    el.live.textContent = `Winner: ${name}`;
    Sound.win();
    if (!reducedMotion.matches) burst(el.confetti);
    el.resultClose.focus();
  }

  function closeResult() {
    if (el.result.hidden) return;
    el.result.hidden = true;
    if (pendingRemoval >= 0) {
      const i = pendingRemoval;
      pendingRemoval = -1;
      update(() => state.items.splice(i, 1));
    }
    el.spin.focus();
  }

  // ---------- Events ----------
  el.spin.addEventListener("click", spin);

  el.addForm.addEventListener("submit", (e) => {
    e.preventDefault();
    const v = clean(el.addInput.value);
    if (!v) return;
    update(() => state.items.push(v));
    el.addInput.value = "";
    el.addInput.focus();
  });

  el.items.addEventListener("click", (e) => {
    const btn = e.target.closest(".del");
    if (!btn || wheel.spinning) return;
    const i = Number(btn.dataset.index);
    update(() => state.items.splice(i, 1));
  });

  el.bulkToggle.addEventListener("click", () => {
    const open = el.bulk.hidden;
    el.bulk.hidden = !open;
    el.bulkToggle.setAttribute("aria-expanded", String(open));
    if (open) {
      el.bulkText.value = state.items.join("\n");
      el.bulkText.focus();
    }
  });

  el.bulkAppend.addEventListener("click", () => {
    const lines = parseLines(el.bulkText.value);
    if (!lines.length) return;
    update(() => state.items.push(...lines));
    el.bulkText.value = state.items.join("\n");
  });

  el.bulkReplace.addEventListener("click", () => {
    update(() => { state.items = parseLines(el.bulkText.value); });
    el.bulkText.value = state.items.join("\n");
  });

  el.clear.addEventListener("click", () => {
    if (!state.items.length) return;
    if (!confirm("Remove all items?")) return;
    update(() => { state.items = []; });
    if (!el.bulk.hidden) el.bulkText.value = "";
  });

  el.removeWinner.addEventListener("change", () => update(() => { state.removeWinner = el.removeWinner.checked; }));
  el.muted.addEventListener("change", () => update(() => { state.muted = el.muted.checked; }));

  el.resultClose.addEventListener("click", closeResult);
  el.result.addEventListener("click", (e) => { if (e.target === el.result) closeResult(); });
  document.addEventListener("keydown", (e) => {
    if (!el.result.hidden && (e.key === "Escape" || e.key === "Enter")) {
      e.preventDefault();
      closeResult();
    }
  });

  // ---------- Theme ----------
  const THEME_KEY = "roulettio:theme";
  const darkQuery = window.matchMedia("(prefers-color-scheme: dark)");
  const themeToggle = $("theme-toggle");
  const root = document.documentElement;

  function currentTheme() {
    return root.dataset.theme || (darkQuery.matches ? "dark" : "light");
  }

  function syncTheme() {
    const dark = currentTheme() === "dark";
    themeToggle.setAttribute("aria-pressed", String(dark));
    themeToggle.setAttribute("aria-label", dark ? "Light mode" : "Dark mode");
    wheel.draw();
  }

  themeToggle.addEventListener("click", () => {
    const next = currentTheme() === "dark" ? "light" : "dark";
    root.dataset.theme = next;
    try { localStorage.setItem(THEME_KEY, next); } catch (e) { /* ignore */ }
    syncTheme();
  });
  darkQuery.addEventListener("change", syncTheme);

  render();
  syncTheme();
})();
