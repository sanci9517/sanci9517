import { mountMediaSavedViews } from "./admin-media-saved-views.js?v=20261215-creator-library-v1";
import { mountRetentionStatus } from "./admin-media-retention.js?v=20261123-d06-retention-refresh-cursor-v1";
import { mountRetentionRequest } from "./admin-media-retention-actions.js?v=20261208-library-usage-v1";
import { mountMediaIntegrity } from "./admin-media-integrity.js?v=20261226-dotlottie-v1";
import { appendAssetOrganization, mountMediaOrganization } from "./admin-media-organization.js?v=20261212-v3-organization";
const creatorScope=document.querySelector("main")?.dataset.creatorScope;
const scoped=typeof creatorScope==="string"&&/^\/creator\/[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/u.test(creatorScope)&&location.pathname===creatorScope+"/library";
if(location.pathname.startsWith("/creator/")&&!scoped)throw new Error("A saját médiatár nem igazolható.");
const mediaEndpoint=scoped?creatorScope+"/media":"/api/admin/media";
const editorEndpoint=scoped?creatorScope+"/editor":"/admin/editor";
let retentionStatus;
let mediaOrganization;
function refreshIfFiltered() {
  const filters = mediaOrganization?.filters();
  if (filters && Object.values(filters).some(Boolean)) return refresh(search.value.trim());
}
function refreshMediaList() { return refresh(search.value.trim()); }

const form = document.getElementById("uploadForm");
const input = document.getElementById("imageInput");
const button = document.getElementById("uploadButton");
const status = document.getElementById("uploadStatus");
const gallery = document.getElementById("gallery");
const search = document.getElementById("mediaSearch");
const searchClear = document.getElementById("mediaSearchClear");
const mediaState = document.getElementById("mediaState");
const mediaLoadMore = document.getElementById("mediaLoadMore");
const mediaListStatus = document.getElementById("mediaListStatus");
let currentListRequest = 0;
let nextMediaCursor = null;
let shownMediaCount = 0;
const quotaSummary = document.getElementById("mediaQuotaSummary");
const quotaDetails = document.getElementById("mediaQuotaDetails");
const quotaProgress = document.getElementById("mediaQuotaProgress");
const sizeFormat = new Intl.NumberFormat("hu-HU", { maximumFractionDigits: 1 });
let siteQuotaBytes = null;
function readableBytes(bytes) {
  if (!Number.isFinite(bytes) || bytes < 0) return "ismeretlen";
  return sizeFormat.format(bytes / (1024 * 1024)) + " MiB";
}
function renderQuota(data) {
  siteQuotaBytes = null;
  const quota = data?.quota;
  const limit = data?.siteQuotaBytes;
  if (!quota || !Number.isSafeInteger(limit) || limit <= 0 ||
      !["usedBytes","activeBytes","archivedBytes","remainingBytes"].every(key =>
        Number.isSafeInteger(quota[key]) && quota[key] >= 0)) {
    quotaSummary.textContent = "A tárhelyadatok nem érhetők el.";
    quotaDetails.textContent = "";
    quotaProgress.hidden = true;
    return;
  }
  quotaSummary.textContent = "Felhasznált: " + readableBytes(quota.usedBytes) +
    " / " + readableBytes(limit);
  quotaDetails.textContent = "Aktív: " + readableBytes(quota.activeBytes) +
    " · Archivált: " + readableBytes(quota.archivedBytes) +
    " · Szabad: " + readableBytes(quota.remainingBytes) +
    ". Az archivált médiafájlok is foglalják a tárhelyet.";
  // Reject internally inconsistent responses rather than displaying a false
  // reassuring figure when the database/API is partially unavailable.
  if (quota.activeBytes + quota.archivedBytes !== quota.usedBytes ||
      quota.remainingBytes !== Math.max(0, limit - quota.usedBytes)) {
    quotaSummary.textContent = "A tárhelyadatok nem egyeznek. Frissítsd az oldalt.";
    quotaDetails.textContent = "";
    quotaProgress.hidden = true;
    return;
  }
  siteQuotaBytes = limit;
  quotaProgress.value = Math.min(100, 100 * quota.usedBytes / limit);
  quotaProgress.hidden = false;
}
const supported = new Set(["image/png", "image/jpeg", "image/gif", "image/webp", "image/svg+xml", "audio/mpeg", "audio/ogg", "audio/wav", "video/webm", "font/woff2","application/json"]);
const maxBytes = 4 * 1024 * 1024;
const progress = document.getElementById("uploadProgress");
const cancel = document.getElementById("uploadCancel");
const retry = document.getElementById("uploadRetry");
let activeUpload = null;

function feedback(message, kind = "") {
  status.textContent = message;
  status.dataset.kind = kind;
}
function explain(code) {
  if (code === "MEDIA_QUOTA_EXCEEDED") {
    return Number.isSafeInteger(siteQuotaBytes) && siteQuotaBytes > 0
      ? "A webhely médiakerete (" + readableBytes(siteQuotaBytes) + ") megtelt."
      : "A webhely médiakerete megtelt. Frissítsd a Médiatárat.";
  }
  const messages = {
    UNAUTHORIZED: "A munkamenet lejárt. Jelentkezz be újra.",
    SITE_ACCESS_DENIED: "Nincs jogosultságod a médiatárhoz.",
    FORBIDDEN: "A feltöltés szerkesztői jogosultságot igényel.",
    MEDIA_TYPE_UNSUPPORTED: "Ez a fájlformátum nem támogatott.",
    MEDIA_TYPE_MISMATCH: "A fájl tartalma nem egyezik a megadott típussal.",
    MEDIA_SIZE_INVALID: "A médiafájl túl nagy vagy üres.",
    MEDIA_STORAGE_FAILED: "A tárhely jelenleg nem elérhető.",
    MEDIA_METADATA_FAILED: "A fájl adatainak mentése nem sikerült.",
    MEDIA_STORAGE_UNAVAILABLE: "A médiatároló nincs bekötve.",
    MEDIA_ARCHIVED_EXISTS: "Ez a médiafájl már archiválva van. Az Archivált nézetben állíthatod vissza.",
    MEDIA_ASSET_IN_USE: "A médiafájlra oldal vagy korábbi verzió hivatkozik, vagy könyvtári függőség védi. Nézd meg a Használati helyeket.",
    MEDIA_USAGE_INCOMPLETE: "A használati helyek ellenőrzése nem teljes, az archiválás biztonságból leállt.",
    MEDIA_ARCHIVE_CONFLICT: "A médiafájl állapota megváltozott. Frissítsd a listát.",
    MEDIA_OBJECT_MISSING: "A tárolt médiafájl hiányzik. Nem lehet visszaállítani.",
    RETENTION_MIGRATION_NOT_ACTIVE: "Az adatmegőrzési kérelmek jelenleg nem érhetők el. Próbáld újra később.",
    RETENTION_PRECONDITION_CHANGED: "Az előfeltételek megváltoztak. Friss ellenőrzés szükséges.",
    RETENTION_STATE_CONFLICT: "A kérelem állapota megváltozott. Frissítsd az állapotot.",
    RETENTION_REQUEST_NOT_FOUND: "A kérelem már nem érhető el ezen a webhelyen.",
    INVALID_TRANSITION: "Ez a kérelem ebben az állapotban nem vonható vissza.",
    INVALID_ORIGIN: "A művelet csak az eredeti adminoldalról indítható. Frissítsd az oldalt.",
    ASSET_IN_USE: "Oldal vagy korábbi verzió hivatkozik a fájlra, vagy könyvtári függőség védi. Nézd meg a Használati helyeket.",
    ASSET_NOT_ARCHIVED: "A fájl már nincs archiválva. Frissítsd a médiatárat.",
    USAGE_INCOMPLETE: "A használati helyek ellenőrzése nem teljes. Új ellenőrzés szükséges.",
    OBJECT_UNAVAILABLE: "A tárolt fájl nem érhető el.",
    INVALID_MEDIA_STATE: "Érvénytelen Médiatár nézet.",
    INVALID_MEDIA_ORGANIZATION: "Ellenőrizd a mappa, címke vagy gyűjtemény adatait.",
    MEDIA_ORGANIZATION_NOT_FOUND: "A rendezési elem már nem érhető el ezen a webhelyen.",
    MEDIA_ORGANIZATION_DUPLICATE: "Ezen a webhelyen már van ilyen nevű rendezési elem.",
    MEDIA_ORGANIZATION_UNAVAILABLE: "A rendezési adatok mentése átmenetileg nem sikerült.",
    INVALID_JSON: "A kérés adatai nem olvashatók. Frissítsd az oldalt.",
    INVALID_MEDIA_FILTER: "A kiválasztott szűrő már nem érhető el.",
    INVALID_MEDIA_RIGHTS_EXPIRES_ON: "Adj meg létező dátumot ÉÉÉÉ-HH-NN formátumban.",
    INVALID_MEDIA_RIGHTS_CONSENT_STATUS: "Válassz érvényes engedélyezési állapotot.",
    INVALID_MEDIA_CAPTION: "A képaláírás legfeljebb 500 karakter lehet."
  };
  return messages[code] || "A kérés sikertelen. Próbáld újra.";
}
async function api(url, options = {}) {
  const target=new URL(url,location.origin);
  // Shared subcomponents still address the canonical API. On a Creator path
  // translate only that exact same-origin path, never a fallback root request.
  if(scoped&&target.origin===location.origin&&target.pathname==="/api/admin/media")target.pathname=mediaEndpoint;
  if(scoped&&(target.origin!==location.origin||target.pathname!==mediaEndpoint))throw new Error("A kérés nem ehhez a médiatárhoz tartozik.");
  const response = await fetch(target.href, { credentials: "same-origin", cache: "no-store", ...options });
  let payload;
  try { payload = await response.json(); } catch { throw new Error("A szerver nem megfelelő választ adott."); }
  if (!response.ok || !payload.ok) throw new Error(explain(payload?.error?.code));
  return payload.data;
}
function empty(message) {
  const placeholder = document.createElement("p");
  placeholder.className = "empty";
  placeholder.textContent = message;
  gallery.replaceChildren(placeholder);
}
async function refresh(query = "", append = false) {
  if (append && !nextMediaCursor) return;
  const request = ++currentListRequest;
  const before = append ? nextMediaCursor : null;
  if (append) {
    mediaLoadMore.disabled = true;
    mediaListStatus.textContent = "További médiafájlok betöltése…";
  } else {
    nextMediaCursor = null;
    shownMediaCount = 0;
    mediaLoadMore.hidden = true;
    mediaLoadMore.disabled = false;
    mediaListStatus.textContent = "Médiafájlok betöltése…";
  }
  try {
    const url = new URL("/api/admin/media", location.origin); if (query) url.searchParams.set("q", query);
    url.searchParams.set("state",mediaState.value);
    for (const [key,value] of Object.entries(mediaOrganization?.filters() || {})) if (value) url.searchParams.set(key,value);
    url.searchParams.set("limit", "50");
    if (before) url.searchParams.set("before", before);
    const data = await api(url.toString());
    if (request !== currentListRequest) return;
    renderQuota(data);
    const assets = Array.isArray(data.assets) ? data.assets : [];
    const filters = mediaOrganization?.filters() || {};
    const filtered = Boolean(query || Object.values(filters).some(Boolean));
    if (!assets.length && !append) {
      empty(filtered
        ? "Nincs találat a megadott keresésre vagy szűrőkkel. Töröld a keresést, vagy használd a “Szűrők alaphelyzetbe” műveletet."
        : mediaState.value === "archived" ? "Nincs archivált médiafájl." : "Még nincs feltöltött médiafájl.");
    }
    const tiles = assets.map(asset => {
      const card = document.createElement("article"); card.className = "tile";
      const link = document.createElement("a");
      link.href = mediaEndpoint + "?id=" + encodeURIComponent(asset.id);
      link.target = "_blank"; link.rel = "noopener noreferrer";
      link.setAttribute("aria-label", asset.name + " megtekintése");
      if (scoped&&asset.archivedAt) {
        link.removeAttribute("href");link.removeAttribute("target");link.textContent="Archiválva · előnézet visszaállítás után";
      } else if (!asset.mimeType || asset.mimeType.startsWith("image/")) {
        const img = document.createElement("img");
        img.src = link.href; img.alt = asset.altText || asset.name; img.loading = "lazy"; link.append(img);
      } else {
        const icon = document.createElement("span"); icon.className = "media-icon";
        const isVideo=asset.mimeType?.startsWith("video/"),isFont=asset.mimeType?.startsWith("font/"),isLottie=asset.mimeType==="application/json";
        icon.textContent = isLottie ? "◇" : isVideo ? "🎬" : isFont ? "🔤" : "🔊";
        icon.setAttribute("aria-label", isLottie ? "Lottie animáció" : isVideo ? "Videófájl" : isFont ? "Betűtípus-fájl" : "Hangfájl"); link.append(icon);
      }
      const details = document.createElement("div"); details.className = "details";
      const name = document.createElement("span"); name.className = "name";
      name.textContent = asset.name;
      const size = document.createElement("small");
      size.textContent = (asset.sizeBytes / 1024).toFixed(1) + " KiB";
      const alt = document.createElement("input"); alt.type = "text"; alt.maxLength = 500; alt.value = asset.altText || ""; alt.placeholder = "Leírás vagy alternatív képleírás"; alt.setAttribute("aria-label", asset.name + " leírása");
      const caption = document.createElement("input"); caption.type = "text"; caption.maxLength = 500; caption.value = asset.caption || ""; caption.placeholder = "Alapértelmezett képaláírás (opcionális)"; caption.setAttribute("aria-label", asset.name + " képaláírása");
      const metadataWarnings = document.createElement("small"); metadataWarnings.className = "media-metadata-warnings"; metadataWarnings.setAttribute("role", "status"); metadataWarnings.setAttribute("aria-live", "polite");
      const rightsValues = { sourceUrl: asset.sourceUrl || "", license: asset.license || "", rightsHolder: asset.rightsHolder || "", rightsExpiresOn: asset.rightsExpiresOn || "", rightsConsentStatus: asset.rightsConsentStatus || "unknown" };
      const updateMetadataWarnings = () => {
        const warnings = [];
        if (asset.mimeType?.startsWith("image/") && !alt.value.trim()) warnings.push("Ellenőrizd az alternatív képleírást (díszítő képnél az üres érték helyes lehet).");
        if (!Object.values(rightsValues).every(value => value.trim())) warnings.push("A forrás, licenc és jogtulajdonos adatai közül van hiányzó mező.");
        if (["unknown", "pending"].includes(rightsValues.rightsConsentStatus)) warnings.push("A felhasználási engedély állapota nincs igazolva.");
        if (rightsValues.rightsConsentStatus === "revoked") warnings.push("A korábban rögzített engedély visszavont: új publikálás tiltva; a már publikált médiát a rendszer nem távolítja el automatikusan.");
        if (rightsValues.rightsExpiresOn) {
          const today = new Date().toISOString().slice(0, 10);
          const soon = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
          if (rightsValues.rightsExpiresOn < today) warnings.push("A felhasználási határidő lejárt: új publikálás tiltva; az élő oldal nem változik automatikusan.");
          else if (rightsValues.rightsExpiresOn <= soon) warnings.push("A felhasználási határidő 30 napon belül lejár.");
        }
        metadataWarnings.textContent = warnings.length ? "Ellenőrzendő metaadat: " + warnings.join(" ") : "A látható akadálymentességi és jogforrás-metaadatok ki vannak töltve.";
        metadataWarnings.dataset.state = warnings.length ? "warning" : "complete";
      };
      const saveAlt = document.createElement("button"); saveAlt.type = "button"; saveAlt.textContent = "Leírás mentése";
      const feedback = document.createElement("small"); feedback.setAttribute("role", "status");
      saveAlt.onclick = async () => { saveAlt.disabled = true; try { await api("/api/admin/media?id=" + encodeURIComponent(asset.id), { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ altText: alt.value }) }); asset.altText = alt.value; feedback.textContent = "Mentve"; feedback.dataset.kind = "ok"; updateMetadataWarnings(); } catch (error) { feedback.textContent = error.message; feedback.dataset.kind = "error"; } finally { saveAlt.disabled = false; } };
      const saveCaption = document.createElement("button"); saveCaption.type = "button"; saveCaption.textContent = "Képaláírás mentése";
      const captionFeedback = document.createElement("small"); captionFeedback.setAttribute("role", "status");
      saveCaption.onclick = async () => { saveCaption.disabled = true; try { const result = await api("/api/admin/media?id=" + encodeURIComponent(asset.id), { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ caption: caption.value }) }); asset.caption = result.caption ?? caption.value; captionFeedback.textContent = "Képaláírás mentve"; captionFeedback.dataset.kind = "ok"; } catch (error) { captionFeedback.textContent = error.message; captionFeedback.dataset.kind = "error"; } finally { saveCaption.disabled = false; } };
      const rights = document.createElement("details"); rights.className = "media-rights-metadata";
      const rightsSummary = document.createElement("summary"); rightsSummary.textContent = "Forrás, licenc és felhasználási jogok";
      const rightsFields = [
        ["sourceUrl", "Eredeti forrás HTTPS-címe", "url", 2048, asset.sourceUrl || ""],
        ["license", "Licenc vagy felhasználási feltétel", "text", 120, asset.license || ""],
        ["rightsHolder", "Jogtulajdonos vagy engedélyező", "text", 160, asset.rightsHolder || ""],
        ["rightsExpiresOn", "Felhasználási jog lejárata", "date", 10, asset.rightsExpiresOn || ""],
        ["rightsConsentStatus", "Engedélyezési állapot", "select", 16, asset.rightsConsentStatus || "unknown"]
      ];
      const rightsStatus = document.createElement("small"); rightsStatus.setAttribute("role", "status"); rightsStatus.setAttribute("aria-live", "polite");
      rights.append(rightsSummary);
      for (const [field, label, type, maxLength, initial] of rightsFields) {
        const row = document.createElement("div"); row.className = "media-rights-field";
        const input = type === "select" ? document.createElement("select") : document.createElement("input");
        if (type !== "select") { input.type = type; if (type !== "date") input.maxLength = maxLength; }
        else for (const [value, optionLabel] of [["unknown","Nincs ellenőrizve"],["pending","Engedélyezés folyamatban"],["granted","Engedély megadva"],["not_required","Nem szükséges külön engedély"],["revoked","Visszavont engedély"]]) { const option = document.createElement("option"); option.value = value; option.textContent = optionLabel; input.append(option); }
        input.value = initial;
        input.setAttribute("aria-label", asset.name + " · " + label);
        if (field === "sourceUrl") input.placeholder = "https://…";
        const save = document.createElement("button"); save.type = "button"; save.textContent = label + " mentése";
        save.addEventListener("click", async () => {
          save.disabled = true;
          try {
            const response = await api("/api/admin/media?id=" + encodeURIComponent(asset.id), { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ [field]: input.value }) });
            input.value = response[field] ?? input.value; rightsValues[field] = input.value; rightsStatus.textContent = label + " mentve."; rightsStatus.dataset.kind = "ok"; updateMetadataWarnings();
          } catch (error) { rightsStatus.textContent = error instanceof Error ? error.message : "A metaadat mentése sikertelen."; rightsStatus.dataset.kind = "error"; }
          finally { save.disabled = false; }
        });
        row.append(input, save); rights.append(row);
      }
      rights.append(rightsStatus);
      if (asset.mimeType === "font/woff2") {
        const fontFace = document.createElement("details"); fontFace.className = "media-font-face-metadata";
        const fontFaceSummary = document.createElement("summary"); fontFaceSummary.textContent = "Betűkészlet-változat"; fontFace.append(fontFaceSummary);
        const weight = document.createElement("input"); weight.type = "text"; weight.maxLength = 9; weight.value = asset.fontWeight || "400"; weight.placeholder = "400 vagy 100 900"; weight.setAttribute("aria-label", asset.name + " · betűvastagság-tartomány");
        const weightSave = document.createElement("button"); weightSave.type = "button"; weightSave.textContent = "Betűvastagság mentése";
        const style = document.createElement("select"); style.setAttribute("aria-label", asset.name + " · betűstílus");
        for (const [value, label] of [["normal", "Normál"], ["italic", "Dőlt"]]) { const option = document.createElement("option"); option.value = value; option.textContent = label; style.append(option); }
        style.value = asset.fontStyle || "normal";
        const styleSave = document.createElement("button"); styleSave.type = "button"; styleSave.textContent = "Betűstílus mentése";
        const fontFaceStatus = document.createElement("small"); fontFaceStatus.setAttribute("role", "status"); fontFaceStatus.setAttribute("aria-live", "polite");
        weightSave.addEventListener("click", async () => { weightSave.disabled = true; try { const result = await api("/api/admin/media?id=" + encodeURIComponent(asset.id), { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ fontWeight: weight.value }) }); asset.fontWeight = result.fontWeight ?? weight.value.trim(); weight.value = asset.fontWeight; fontFaceStatus.textContent = "Betűvastagság mentve."; fontFaceStatus.dataset.kind = "ok"; } catch (error) { fontFaceStatus.textContent = error instanceof Error ? error.message : "A betűmetaadat mentése sikertelen."; fontFaceStatus.dataset.kind = "error"; } finally { weightSave.disabled = false; } });
        styleSave.addEventListener("click", async () => { styleSave.disabled = true; try { const result = await api("/api/admin/media?id=" + encodeURIComponent(asset.id), { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ fontStyle: style.value }) }); asset.fontStyle = result.fontStyle ?? style.value; fontFaceStatus.textContent = "Betűstílus mentve."; fontFaceStatus.dataset.kind = "ok"; } catch (error) { fontFaceStatus.textContent = error instanceof Error ? error.message : "A betűmetaadat mentése sikertelen."; fontFaceStatus.dataset.kind = "error"; } finally { styleSave.disabled = false; } });
        fontFace.append(weight, weightSave, style, styleSave, fontFaceStatus); details.append(fontFace);
      }
      const rightsNotice = document.createElement("small"); rightsNotice.className = "media-rights-notice"; rightsNotice.textContent = "A rögzített állapot belső nyilvántartás, nem hitelesíti az engedélyt. A lejárt vagy visszavont jog új publikálást tilt, de nem módosítja automatikusan az élő oldalt.";
      rights.append(rightsNotice);
      updateMetadataWarnings();
      const usageButton = document.createElement("button"); usageButton.type = "button"; usageButton.textContent = "Használati helyek"; usageButton.setAttribute("aria-haspopup", "dialog");
      const usageDialog=document.createElement("dialog");usageDialog.className="v3-media-usage-dialog";usageDialog.setAttribute("aria-label","Média használati helyei");
      const usageHead=document.createElement("div");usageHead.className="v3-media-usage-head";
      const usageTitle=document.createElement("h2");usageTitle.textContent="Használati helyek";
      const usageClose=document.createElement("button");usageClose.type="button";usageClose.textContent="Bezárás";
      const filename=document.createElement("p");filename.className="v3-media-usage-filename";filename.textContent=asset.name;
      const usage = document.createElement("div"); usage.className = "media-usage"; usage.hidden = true; usage.setAttribute("role", "status");
      usageHead.append(usageTitle,usageClose);usageDialog.append(usageHead,filename,usage);
      let usageRequest=0;
      usageClose.addEventListener("click",()=>usageDialog.close());
      usageDialog.addEventListener("close",()=>{++usageRequest;usage.hidden=true;if(usageButton.isConnected)usageButton.focus();});
      usageButton.onclick = async () => {
        if(usageDialog.open)return;
        const generation=++usageRequest;
        usage.hidden = false; usage.textContent = "Használati helyek betöltése…";
        usageDialog.showModal();usageClose.focus();
        try {
          const data = await api("/api/admin/media?usage=" + encodeURIComponent(asset.id));
          if(generation!==usageRequest||!usageDialog.open)return;
          usage.replaceChildren();
          if (!data.complete) { const warning = document.createElement("p"); warning.textContent = "A vizsgálat nem teljes. Az asset használatban lehet; eltávolítás előtt további ellenőrzés szükséges."; usage.append(warning); }
          if (!data.references.length) { const empty = document.createElement("p"); empty.textContent = data.complete ? "Nincs hivatkozás az oldalakban, korábbi verziókban vagy a könyvtárban." : "Nem található biztos hivatkozás."; usage.append(empty); }
          else {
            const list = document.createElement("ul");
            for (const ref of data.references) {
              const item = document.createElement("li");
              const librarySource={template:"Mentett sablon",component:"Könyvtári komponens", "component-revision":"Korábbi komponensverzió"};
              if(ref.source==="protected-library") {
                item.textContent="Nem részletezhető könyvtári függőség – a fájl biztonságból nem archiválható.";
              } else if(Object.hasOwn(librarySource,ref.source)) {
                // The shared or own library row can be named, but this is a
                // conservative dependency candidate, not an exact page path.
                item.textContent=`${librarySource[ref.source]}${ref.version ? ` v${ref.version}` : ""}${ref.archived ? " · archivált" : ""}: ${ref.libraryName || "Könyvtári elem"} · lehetséges médiafüggőség`;
              } else {
                const source = scoped&&ref.pageId?.startsWith("schedule:") ? "Privát adásrend" : {draft:"Piszkozat",published:"Publikált",revision:"Korábbi verzió"}[ref.source] || ref.source;
                const label = `${source}${ref.version ? ` v${ref.version}` : ""}${ref.archived ? " · archivált" : ""}: ${ref.pageTitle || ref.slug || ref.pageId} / ${ref.nodeName} / ${ref.path}`;
                if (ref.archived || typeof ref.pageId!=="string" || ref.pageId.startsWith("schedule:")) item.textContent = label;
                else { const target = document.createElement("a"); target.href = editorEndpoint + "?pageId=" + encodeURIComponent(ref.pageId); target.textContent = label; item.append(target); }
              }
              list.append(item);
            }
            usage.append(list);
          }
        } catch (error) { if(generation===usageRequest&&usageDialog.open)usage.textContent = error.message || "A használati helyek nem tölthetők be."; }
      };
      const lifecycle=document.createElement("button");lifecycle.type="button";
      const lifecycleStatus=document.createElement("small");lifecycleStatus.className="archive-status";lifecycleStatus.setAttribute("role","status");
      const isArchived=Boolean(asset.archivedAt);
      lifecycle.textContent=isArchived?"Médiafájl visszaállítása":"Médiafájl archiválása";
      let armed=false;
      lifecycle.onclick=async()=>{
        if(!isArchived&&!armed){
          armed=true;lifecycle.textContent="Archiválás megerősítése";
          lifecycle.classList.add("archive-confirm");
          lifecycleStatus.textContent="Csak nem használt médiafájlt archiválhatsz. A fájl az R2-ben megmarad.";
          lifecycle.focus();return;
        }
        lifecycle.disabled=true;
        lifecycleStatus.textContent=isArchived?"Visszaállítás…":"Használat ellenőrzése és archiválás…";
        try{
          await api("/api/admin/media?id="+encodeURIComponent(asset.id),{
            method:"PATCH",headers:{"Content-Type":"application/json"},body:JSON.stringify({archived:!isArchived})
          });
          await refresh(search.value.trim());
        }catch(error){
          lifecycleStatus.textContent=error instanceof Error?error.message:"A művelet sikertelen.";
          lifecycleStatus.dataset.kind="error";
          if(!isArchived&&/hivatkozik|ellenőrzése nem teljes/.test(lifecycleStatus.textContent)&&usage.hidden)usageButton.click();
          armed=false;lifecycle.textContent=isArchived?"Médiafájl visszaállítása":"Médiafájl archiválása";
          lifecycle.classList.remove("archive-confirm");
          lifecycle.disabled=false;
        }
      };
      details.append(name,size,metadataWarnings,alt,saveAlt,feedback,caption,saveCaption,captionFeedback,rights,usageButton,usageDialog,lifecycle,lifecycleStatus);
      if (!scoped) mountRetentionRequest(details, asset, {
        api, onChanged: () => retentionStatus?.refresh(),
        setLifecycleBusy: busy => { lifecycle.disabled = busy; }
      });
      if (mediaOrganization) appendAssetOrganization(details, asset, mediaOrganization.state, api, refreshIfFiltered);
      card.append(link,details);return card;
    });
    if (append) gallery.append(...tiles);
    else if (assets.length) gallery.replaceChildren(...tiles);
    shownMediaCount += assets.length;
    nextMediaCursor = typeof data.nextCursor === "string" && data.nextCursor ? data.nextCursor : null;
    mediaLoadMore.hidden = !nextMediaCursor;
    mediaLoadMore.disabled = false;
    mediaListStatus.textContent = shownMediaCount
      ? shownMediaCount + " médiafájl betöltve" + (nextMediaCursor ? " · további médiafájlok elérhetők." : " · az összes találat betöltve.")
      : filtered ? "Nincs találat a megadott keresésre vagy szűrőkkel." : "Nincs találat.";
    // Appended cards precede the load-more button in the DOM. Restore
    // keyboard focus to the first new image link, including the last page.
    if (append) (tiles[0]?.querySelector("a") || mediaLoadMore).focus({preventScroll:false});
  } catch (e) {
    if (request !== currentListRequest) return;
    if (append) {
      mediaLoadMore.hidden = false;
      mediaLoadMore.disabled = false;
      mediaLoadMore.focus({preventScroll:true});
      mediaListStatus.textContent = e instanceof Error ? e.message : "A további képek nem tölthetők be.";
    } else {
      renderQuota(null);
      empty(e instanceof Error ? e.message : "A képek nem tölthetők be.");
      mediaListStatus.textContent = "A képek betöltése sikertelen.";
    }
  }
}
mediaLoadMore.addEventListener("click",()=>refresh(search.value.trim(),true));
mediaState.addEventListener("change",()=>refresh(search.value.trim()));
let searchTimer;search?.addEventListener("input",()=>{
  // Invalidate pending responses immediately rather than after debounce.
  currentListRequest++;
  nextMediaCursor = null;
  mediaLoadMore.hidden = true;
  clearTimeout(searchTimer);
  mediaListStatus.textContent = "Keresés…";
  searchTimer=setTimeout(()=>refresh(search.value.trim()),220);
});
searchClear?.addEventListener("click",()=>{search.value="";clearTimeout(searchTimer);refresh()});
const archiveMime="application/zip+dotlottie";
function uploadMime(file) {
  // The Windows picker may report a blank/generic or historical WOFF2 MIME.
  // Only an exact .woff2 filename with a non-conflicting type gets canonical
  // transport metadata. The Worker still validates the WOFF2 bytes and MIME;
  // the filename alone is never permission to store a font.
  if (/\.woff2$/i.test(file.name)) return ["","font/woff2","application/octet-stream","application/x-font-woff2","application/font-woff2","application/woff2","application/x-woff2"].includes(file.type)?"font/woff2":"";
  if (/\.lottie$/i.test(file.name)) return ["",archiveMime,"application/zip","application/x-zip-compressed","application/octet-stream"].includes(file.type)?archiveMime:"";
  if (/\.json$/i.test(file.name) && ["","application/octet-stream","text/plain"].includes(file.type)) return "application/json";
  return supported.has(file.type)?file.type:"";
}
function uploadMedia(file,mime) {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    let settled = false;
    const finish = (error, data) => { if (settled) return; settled = true; error ? reject(error) : resolve(data); };
    xhr.open("POST", mediaEndpoint + "?name=" + encodeURIComponent(file.name));
    xhr.responseType = "json";
    xhr.setRequestHeader("Content-Type", mime);
    xhr.timeout = 120000;
    // Bytes sent are not the same as bytes persisted in D1/R2.
    xhr.upload.onprogress = event => {
      if (activeUpload !== xhr || !event.lengthComputable || !event.total) return;
      if (event.loaded >= event.total) {
        progress.value = 99;
        feedback("Médiafájl elküldve; tárhely- és adatbázismentés ellenőrzése…");
      } else {
        const value = Math.min(99, Math.floor(event.loaded / event.total * 100));
        progress.value = value;
        if (value >= (xhr.lastAnnounced || 0) + 10) {
          xhr.lastAnnounced = value;
          feedback("Médiafájl küldése: " + value + "%");
        }
      }
    };
    xhr.onload = () => {
      const payload = xhr.response && typeof xhr.response === "object" ? xhr.response : null;
      if (xhr.status >= 200 && xhr.status < 300 && payload?.ok === true) {
        progress.value = 100;
        finish(null, payload.data);
      } else {
        const error = new Error(payload?.error?.code ? explain(payload.error.code) : "A szerver nem megfelelő választ adott.");
        error.canRetry = ![400,401,403,409,413,415].includes(xhr.status);
        finish(error);
      }
    };
    xhr.onerror = () => {
      const error = new Error("Hálózati hiba. Ellenőrizd a médiatárat újrapróbálás előtt: lehet, hogy a fájl már megérkezett.");
      error.canRetry = true;
      finish(error);
    };
    xhr.ontimeout = () => {
      const error = new Error("A feltöltés időtúllépés miatt megszakadt. Ellenőrizd a médiatárat újrapróbálás előtt.");
      error.canRetry = true;
      finish(error);
    };
    xhr.onabort = () => {
      const error = new Error("A feltöltést megszakítottad. Ha a fájl már megérkezett a szerverre, megjelenhet a médiatárban.");
      error.cancelled = true;
      finish(error);
    };
    activeUpload = xhr;
    button.disabled = true;
    input.disabled = true;
    cancel.hidden = false;
    retry.hidden = true;
    progress.hidden = false;
    progress.value = 0;
    feedback("Feltöltés indítása…");
    try { xhr.send(file); } catch (error) { finish(error); }
  });
}
async function startUpload(file) {
  if (activeUpload) return;
  if (!file) return feedback("Válassz ki egy médiafájlt.", "error");
  const mime=uploadMime(file);
  if (mime===archiveMime && file.size>131072) return feedback("A .lottie csomag legfeljebb 128 KiB lehet.","error");
  if (!mime || !file.size || file.size > maxBytes) {
    return feedback("Kép, hang, WebM, WOFF2 vagy támogatott Lottie JSON/.lottie v2 fájlt válassz, legfeljebb 4 MiB méretben.", "error");
  }
  try {
    const saved = await uploadMedia(file,mime);
    form.reset();
    feedback(saved?.duplicate ? "Ez a médiafájl már szerepel a Médiatárban. A meglévő fájlt használjuk, nem készült új másolat." : "A médiafájl sikeresen bekerült a privát médiatárba.", "ok");
    await refresh(search.value.trim());
  } catch (error) {
    feedback(error instanceof Error ? error.message : "Nem sikerült feltölteni a médiafájlt.", "error");
    // No silent retries: a lost response might still have persisted the image.
    retry.hidden = !error?.canRetry || Boolean(error?.cancelled);
  } finally {
    activeUpload = null;
    button.disabled = false;
    input.disabled = false;
    cancel.hidden = true;
  }
}
cancel.addEventListener("click", () => { if (activeUpload) activeUpload.abort(); });
retry.addEventListener("click", () => { if (!activeUpload) startUpload(input.files?.[0]); });
input.addEventListener("change", () => {
  if (activeUpload) return;
  retry.hidden = true;
  progress.hidden = true;
  progress.value = 0;
  feedback(input.files?.[0] ? "A médiafájl feltöltésre kész." : "Válassz ki egy médiafájlt.");
});
form.addEventListener("submit", event => {
  event.preventDefault();
  if (!activeUpload) startUpload(input.files?.[0]);
});
const retentionPanel = document.getElementById("mediaRetentionPanel");
if (retentionPanel) retentionStatus = mountRetentionStatus(retentionPanel, cursor => api("/api/admin/media?retentionStatus=1" + (cursor ? "&cursor=" + encodeURIComponent(cursor) : "")), {
  cancelRequest: id => api("/api/admin/media?retentionRequest=1&requestId=" + encodeURIComponent(id), { method: "DELETE" })
});
const integrityPanel = document.getElementById("mediaIntegrityPanel");
if (integrityPanel) mountMediaIntegrity(integrityPanel);
mediaOrganization = mountMediaOrganization({ api, onChanged: refreshMediaList });
try { await mediaOrganization.reload({ preserveFilters: false }); } catch {}
void mountMediaSavedViews({...(scoped?{sessionEndpoint:creatorScope+"/session",preferencesEndpoint:creatorScope+"/ui-preferences"}:{}),controls:{
  query:search, state:mediaState, folderId:document.getElementById("mediaFolderFilter"),
  tagId:document.getElementById("mediaTagFilter"), collectionId:document.getElementById("mediaCollectionFilter")
}, refresh:() => { clearTimeout(searchTimer); return refresh(search.value.trim()); }});
await refresh();
