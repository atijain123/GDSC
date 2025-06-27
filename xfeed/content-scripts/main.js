// Initialize when Twitter/X loads
function isTwitterPage() {
  return /^(.*\.)?(twitter|x)\.com$/.test(window.location.hostname);
}

if (isTwitterPage()) {
  chrome.runtime.sendMessage({ type: "CONTENT_SCRIPT_LOADED" });
  
  // Initialize modules
  initExporter();
  initReadonly();
}