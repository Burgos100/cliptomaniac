const APP = "io.github.burgos100.cliptomaniac";

async function enviar(url) {
  if (!/^https?:/.test(url || "")) return ayuda("pagina");
  try {
    const r = await chrome.runtime.sendNativeMessage(APP, { url });
    if (!r?.ok) throw new Error("La app no se ha podido abrir");
  } catch (e) {
    console.error(e);
    ayuda("app");
  }
}
const ayuda = motivo => chrome.tabs.create({ url: "ayuda.html#" + motivo });

chrome.runtime.onInstalled.addListener(() => chrome.contextMenus.create({
  id: "enviar", title: chrome.i18n.getMessage("descargar"), contexts: ["page", "link", "video", "audio"], documentUrlPatterns: ["http://*/*", "https://*/*"],
}));
chrome.contextMenus.onClicked.addListener(i => enviar(i.linkUrl || i.pageUrl));
chrome.action.onClicked.addListener(p => enviar(p.url));
