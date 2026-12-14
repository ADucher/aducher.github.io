// GM Engine bridge. Every GM tool loads this file.
// On its own page it does nothing. Inside the GM Engine it switches the tool to a compact
// layout, sends links between tools to the right Engine section, and reloads the tool
// when another section changes data it reads (keys listed in data-watch on the script tag).
(() => {
  const script = document.currentScript;
  let host = null;
  try { if (window.parent !== window && window.parent.kosEngine) host = window.parent.kosEngine; } catch { /* not same-origin */ }
  window.kosHost = host;
  window.kosGo = url => {
    if (!host || !host.open(new URL(url, location.href).href, window)) location.href = url;
  };
  if (!host) return;

  document.documentElement.classList.add("in-engine");
  const style = document.createElement("style");
  style.textContent = `
html.in-engine,html.in-engine body{background:transparent!important}
html.in-engine body{min-height:0!important}
html.in-engine .homebtn,html.in-engine .sitebk,html.in-engine .wrap>header,html.in-engine body>footer,
html.in-engine main>header,html.in-engine main>h1,html.in-engine main>a[href="../"],
html.in-engine main>section>h1,html.in-engine #back,html.in-engine header a[href$="travel/"]{display:none!important}
html.in-engine body>main,html.in-engine body>.wrap{padding-top:4px!important;padding-bottom:12px!important;max-width:none!important}
html.in-engine .toast{display:none!important}`;
  document.head.append(style);

  // Links: other GM tools open in their Engine section; anything else (lore, player pages) in a new tab.
  document.addEventListener("click", event => {
    const link = event.target.closest?.("a[href]");
    if (!link || event.defaultPrevented || event.button || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    if (link.hasAttribute("download")) return;
    const url = new URL(link.href, location.href);
    if (!/^https?:$/.test(url.protocol)) return;
    if (url.pathname === location.pathname && url.hash && url.search === location.search) return;
    if (host.sectionFor(url.href) === host.sectionFor(location.href) && link.target !== "_blank") return;
    event.preventDefault();
    if (!host.open(url.href, window)) window.open(url.href, "_blank", "noopener");
  }, true);

  // Pages that show a toast message: show it in the Engine instead (fixed elements sit off-screen here).
  addEventListener("DOMContentLoaded", () => {
    for (const el of document.querySelectorAll(".engine-only")) el.hidden = false;
    const toast = document.querySelector(".toast");
    if (toast) new MutationObserver(() => { if (toast.classList.contains("show") && toast.textContent.trim()) host.toast(toast.textContent.trim()); })
      .observe(toast, {attributes:true, childList:true, characterData:true, subtree:true});
  });

  // Reload when another section changes data this tool reads.
  const watched = (script?.dataset.watch || "").split(/\s+/).filter(Boolean);
  if (watched.length) addEventListener("storage", event => {
    if (!event.key || !watched.some(key => key.endsWith("*") ? event.key.startsWith(key.slice(0, -1)) : event.key === key)) return;
    clearTimeout(window.__kosReload);
    window.__kosReload = setTimeout(() => host.reloadFrame(window), 150);
  });
})();
