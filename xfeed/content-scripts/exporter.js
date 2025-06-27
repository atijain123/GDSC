// content-scripts/exporter.js

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.type === "EXPORT_TOKEN") {
    const authToken = getCookie("auth_token");
    const csrf = getCookie("ct0");

    if (authToken && csrf) {
      sendResponse({
        success: true,
        tokenData: {
          authToken,
          csrf
        }
      });
    } else {
      sendResponse({
        success: false,
        error: "Missing auth_token or ct0 cookie"
      });
    }
  }
});

// Helper to safely get a cookie by name
function getCookie(name) {
  const match = document.cookie.match(new RegExp(`(^| )${name}=([^;]+)`));
  return match ? decodeURIComponent(match[2]) : null;
}
