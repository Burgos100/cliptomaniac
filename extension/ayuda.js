document.documentElement.lang = chrome.i18n.getUILanguage();
document.querySelectorAll("[data-t]").forEach(e => { e.textContent = chrome.i18n.getMessage(e.dataset.t); });
