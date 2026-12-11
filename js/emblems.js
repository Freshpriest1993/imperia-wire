// ROTWORKS Software — IMPERIA WIRE
// IW-018A: Global Emblem Library (local assets only)
(() => {
    "use strict";
    const byId = id => document.getElementById(id);
    const upload = byId("emblem-file");
    if (!upload || !window.wireEmblem || byId("emblem-library")) return;
    const base = new URL("assets/emblems/", document.baseURI);
    const box = document.createElement("div");
    box.id = "emblem-library";
    box.style.cssText = "border:1px solid #35513b;padding:12px;margin:12px 0;min-width:0;";
    box.innerHTML = `
      <p style="font-weight:bold">GLOBAL HISTORICAL EMBLEM LIBRARY</p>
      <label for="emblem-library-region">GEOGRAPHICAL REGION</label>
      <select id="emblem-library-region"><option value="">ALL REGIONS</option></select>
      <label for="emblem-library-search">SEARCH NATIONS OR EMBLEMS</label>
      <input id="emblem-library-search" type="search" placeholder="Uganda, USSR, Iraq..." maxlength="100">
      <label for="emblem-library-choice">HISTORICAL EMBLEM</label>
      <select id="emblem-library-choice"><option value="">LOADING CATALOG...</option></select>
      <p id="emblem-library-credit" style="font-size:11px;overflow-wrap:anywhere" aria-live="polite"></p>
      <a id="emblem-library-source" target="_blank" rel="noopener noreferrer" hidden>ARTWORK SOURCE / LICENSE</a>
      <button type="button" id="emblem-library-apply" disabled>LOAD SELECTED EMBLEM</button>
      <p id="emblem-library-status" role="status" style="font-size:11px;overflow-wrap:anywhere"></p>
      <p style="font-size:11px">Historical roleplay only. Check local insignia rules and artwork credits before sharing. Custom uploads remain available below.</p>`;
    const uploadLabel = document.querySelector('label[for="emblem-file"]');
    (uploadLabel || upload).before(box);
    const region = byId("emblem-library-region"), search = byId("emblem-library-search");
    const choice = byId("emblem-library-choice"), apply = byId("emblem-library-apply");
    const credit = byId("emblem-library-credit"), source = byId("emblem-library-source");
    const status = byId("emblem-library-status");
    // IW-026 community integration
    let entries = [], officialEntries = [], communityEntries = [], request = 0, loading = false;
    function rebuild() {
        const prior = region.value;
        entries = [...officialEntries, ...communityEntries];
        entries.sort((a,b) => a.nation.localeCompare(b.nation));
        region.replaceChildren(new Option("ALL REGIONS", ""));
        [...new Set(entries.map(e => e.region))].sort().forEach(r => region.add(new Option(r, r)));
        if ([...region.options].some(o=>o.value===prior)) region.value=prior;
        filter();
    }
    window.wireEmblemLibrary = {setCommunityEntries(list) {
        cancel(); communityEntries = list.filter(e => e.community && e.id.startsWith('community-'));
        rebuild(); status.textContent = `${officialEntries.length} historical / ${communityEntries.length} community emblems.`;
    }};
    const selected = () => entries.find(e => e.id === choice.value);
    const safeFile = file => typeof file === "string" && /^(?:[a-z0-9-]+\/)*[a-z0-9-]+\.png$/.test(file);
    function cancel() { request++; loading = false; }
    function update() {
        const e = selected();
        credit.textContent = e ? `${e.years} | ${e.author} | ${e.license}` : "";
        source.hidden = true;
        if (e && !e.community) {
            try {
                const url = new URL(e.source);
                if (url.protocol === "https:" && url.hostname === "commons.wikimedia.org") {
                    source.href = url.href;
                    source.hidden = false;
                }
            } catch (_) { /* omit invalid source link */ }
        }
        apply.disabled = loading || !e || Boolean(e.reviewRequired);
        if (e?.reviewRequired) status.textContent = "REFERENCE ONLY — redistribution review pending. Custom upload remains available.";
    }
    function filter() {
        const prior = choice.value;
        const term = search.value.trim().toLowerCase();
        const matches = entries.filter(e => (!region.value || e.region === region.value) &&
            `${e.nation} ${e.name} ${e.aliases || ""} ${e.years}`.toLowerCase().includes(term));
        choice.replaceChildren(new Option(matches.length ? "SELECT EMBLEM" : "NO MATCHES", ""));
        matches.forEach(e => choice.add(new Option(`${e.nation} — ${e.name}${e.reviewRequired ? " [REVIEW]" : ""}`, e.id)));
        if (matches.some(e => e.id === prior)) choice.value = prior;
        else if (matches.length === 1) choice.value = matches[0].id;
        update();
    }
    async function init() {
        try {
            const response = await fetch(new URL("catalog.json", base));
            if (!response.ok) throw new Error(`HTTP ${response.status}`);
            const catalog = await response.json();
            if (catalog.version !== 1 || !Array.isArray(catalog.entries)) throw new Error("Invalid catalog");
            const seen = new Set();
            officialEntries = catalog.entries.filter(e => e && typeof e.id === "string" && !e.id.startsWith("community-") && typeof e.region === "string" &&
                typeof e.nation === "string" && typeof e.name === "string" && safeFile(e.file) && !seen.has(e.id) && seen.add(e.id));
            rebuild();
            status.textContent = `${officialEntries.length} historical / ${communityEntries.length} community emblems.`;
        } catch (error) {
            status.textContent = `CATALOG UNAVAILABLE: ${error.message}. Use the localhost server or custom upload.`;
            rebuild(); // Community packs remain available without the official catalog.
        }
    }
    region.addEventListener("change", () => { cancel(); status.textContent = ""; filter(); });
    search.addEventListener("input", () => { cancel(); status.textContent = ""; filter(); });
    choice.addEventListener("change", () => { cancel(); status.textContent = ""; update(); });
    // Cancel pending network reads if another emblem operation or export starts.
    upload.addEventListener("change", () => { cancel(); update(); });
    ["remove-emblem", "preset-load", "record-video", "download-png", "transmit"].forEach(id => {
        byId(id)?.addEventListener("click", () => { if (loading) { cancel(); status.textContent = "Pending library load cancelled."; update(); } }, true);
    });
    apply.addEventListener("click", async () => {
        const e = selected();
        if (!e || e.reviewRequired || loading) return;
        const token = ++request;
        loading = true; update();
        status.textContent = "LOADING LOCAL EMBLEM...";
        try {
            let blob;
            if (e.community) {
                const data = atob(e.data.slice("data:image/png;base64,".length));
                blob = new Blob([Uint8Array.from(data,c=>c.charCodeAt(0))],{type:"image/png"});
            } else {
                const response = await fetch(new URL(e.file, base));
                if (!response.ok) throw new Error("Local image not installed");
                blob = await response.blob();
            }
            if (blob.type !== "image/png" || blob.size > 5 * 1024 * 1024) throw new Error("Invalid PNG asset");
            if (request !== token) return;
            // Route through the original validated upload pipeline; no changes to exports or template format.
            const transfer = new DataTransfer();
            transfer.items.add(new File([blob], `${e.id}.png`, {type: "image/png"}));
            upload.files = transfer.files;
            loading = false;
            upload.dispatchEvent(new Event("change", {bubbles: true}));
            status.textContent = "Sent to emblem renderer. Check EMBLEM LOADED status below. Retain artwork credits when sharing.";
        } catch (error) {
            if (request !== token) return;
            status.textContent = `${error.message}. Run the asset fetch command or use a PNG from the source link.`;
        } finally {
            if (request === token) { loading = false; update(); }
        }
    });
    init();
})();
