function initExporter() {
  function getCookie(name) {
    const match = document.cookie.match(new RegExp(`${name}=([^;]+)`));
    return match ? match[1] : null;
  }

  chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
    if (request.type === "EXPORT_TOKEN") {
      const tokenData = {
        authToken: getCookie("auth_token"),
        csrf: getCookie("ct0")
      };
      
      if (tokenData.authToken && tokenData.csrf) {
        sendResponse({ success: true, tokenData });
      } else {
        sendResponse({ success: false, error: "Tokens not found" });
      }
    }
  });
}