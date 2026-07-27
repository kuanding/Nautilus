(() => {
  "use strict";

  const VIEW_KEY = "nautilus-side-panel-view";
  const STATE_KEY = "nautilus-static-v1";
  const supportedViews = new Set(["blocks", "spiral"]);
  const root = document.body;
  const tabs = Array.from(document.querySelectorAll("[data-panel-tab]"));
  const editorPanel = document.getElementById("block-editor-panel");
  const spiralPanel = document.getElementById("spiral-visual-panel");
  const agenda = document.getElementById("panel-agenda-list");
  const agendaTitle = document.getElementById("panel-agenda-title");
  const chromeLink = document.getElementById("chrome-edition-link");
  let locale = "en";
  let refreshQueued = false;

  function readLocale() {
    let selected = "system";
    try {
      const saved = JSON.parse(localStorage.getItem(STATE_KEY) || "null");
      selected = saved?.settings?.language || "system";
    } catch {
      selected = "system";
    }
    if (
      selected !== "system" &&
      globalThis.NAUTILUS_I18N?.supported?.includes(selected)
    ) {
      return selected;
    }
    return globalThis.NAUTILUS_I18N?.detectLocale(
      navigator.languages?.length ? navigator.languages : [navigator.language],
    ) || "en";
  }

  function t(key) {
    return globalThis.NAUTILUS_I18N?.translate(locale, key) || key;
  }

  function applyPanelTranslations(nextLocale = readLocale()) {
    locale = nextLocale;
    for (const tab of tabs) {
      tab.textContent = t(tab.dataset.i18n);
    }
    if (agendaTitle) agendaTitle.textContent = t("agendaTitle");
    const otherEditions = document.getElementById("other-editions-label");
    const logseqLink = document.getElementById("logseq-edition-link");
    if (otherEditions) otherEditions.textContent = t("otherEditions");
    if (logseqLink) logseqLink.textContent = t("logseqEdition");
    if (chromeLink) chromeLink.textContent = t("webAppEdition");
  }

  function selectView(view, persist = true) {
    const next = supportedViews.has(view) ? view : "blocks";
    root.dataset.panelView = next;
    for (const tab of tabs) {
      const active = tab.dataset.panelTab === next;
      tab.setAttribute("aria-selected", String(active));
      tab.tabIndex = active ? 0 : -1;
    }
    if (editorPanel) editorPanel.hidden = next !== "blocks";
    if (spiralPanel) spiralPanel.hidden = next !== "spiral";
    if (persist) localStorage.setItem(VIEW_KEY, next);
  }

  function agendaEntry(group) {
    const path = group.querySelector(".slice");
    const title = path?.querySelector("title")?.textContent?.trim();
    if (!path || !title) return null;
    const divider = title.lastIndexOf(" · ");
    const name = divider >= 0 ? title.slice(0, divider) : title;
    const time = divider >= 0 ? title.slice(divider + 3) : "";
    const classList = path.classList;
    const kind = classList.contains("event-slice")
      ? "event"
      : classList.contains("urgent-slice")
        ? "urgent"
        : classList.contains("done-slice")
          ? "done"
          : "task";
    return { path, name, time, kind, interactive: path.getAttribute("role") === "button" };
  }

  function renderAgenda() {
    refreshQueued = false;
    if (!agenda) return;
    const entries = Array.from(document.querySelectorAll("#spiral .event-group"))
      .map(agendaEntry)
      .filter(Boolean);
    const fragment = document.createDocumentFragment();
    for (const entry of entries) {
      const item = document.createElement(entry.interactive ? "button" : "div");
      item.className = `panel-agenda-item ${entry.kind}`;
      if (entry.interactive) {
        item.type = "button";
        item.title = entry.path.getAttribute("aria-label") || entry.name;
        item.addEventListener("click", () => entry.path.click());
      }
      const dot = document.createElement("span");
      dot.className = "panel-agenda-dot";
      dot.setAttribute("aria-hidden", "true");
      const name = document.createElement("span");
      name.className = "panel-agenda-name";
      name.textContent = entry.name;
      const time = document.createElement("span");
      time.className = "panel-agenda-time";
      time.textContent = entry.time;
      item.append(dot, name, time);
      fragment.append(item);
    }
    agenda.replaceChildren(fragment);
  }

  function queueAgendaRender() {
    if (refreshQueued) return;
    refreshQueued = true;
    requestAnimationFrame(renderAgenda);
  }

  if (chromeLink) {
    chromeLink.id = "web-edition-link";
    chromeLink.href = "https://kuanding.github.io/Nautilus/";
  }

  for (const tab of tabs) {
    tab.addEventListener("click", () => selectView(tab.dataset.panelTab));
    tab.addEventListener("keydown", (event) => {
      if (!["ArrowLeft", "ArrowRight"].includes(event.key)) return;
      event.preventDefault();
      const current = tabs.indexOf(tab);
      const offset = event.key === "ArrowRight" ? 1 : -1;
      const next = tabs[(current + offset + tabs.length) % tabs.length];
      selectView(next.dataset.panelTab);
      next.focus();
    });
  }

  document.addEventListener("nautilus:locale-changed", (event) => {
    applyPanelTranslations(event.detail?.locale || readLocale());
  });

  const spiral = document.getElementById("spiral");
  if (spiral) {
    new MutationObserver(queueAgendaRender).observe(spiral, {
      childList: true,
      subtree: true,
      characterData: true,
    });
  }

  const linkedView = location.hash.slice(1);
  selectView(
    supportedViews.has(linkedView)
      ? linkedView
      : localStorage.getItem(VIEW_KEY) || "blocks",
    false,
  );
  if (supportedViews.has(linkedView)) {
    window.addEventListener("load", () => window.scrollTo({ top: 0 }), { once: true });
  }
  applyPanelTranslations();
  queueAgendaRender();
})();
