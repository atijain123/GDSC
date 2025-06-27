function initReadonly() {
  let readOnlyEnabled = false;

  chrome.runtime.onMessage.addListener(({ type, enable }) => {
    if (type === "SET_READONLY") {
      readOnlyEnabled = enable;
      updateReadOnlyState();
    }
  });

  function updateReadOnlyState() {
    if (readOnlyEnabled) {
      disableEngagement();
      injectReadOnlyBadge();
    } else {
      removeReadOnlyBadge();
    }
  }

  function disableEngagement() {
    // ... existing implementation ...
  }

  function injectReadOnlyBadge() {
    // ... existing implementation ...
  }

  function removeReadOnlyBadge() {
    // ... existing implementation ...
  }
}