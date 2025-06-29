class XFeedViewerBackground {
    constructor() {
        this.init();
    }

    init() {
        console.log('X Feed Viewer: Background script loaded');
        this.setupEventListeners();
    }

    setupEventListeners() {
        // Handle extension installation
        chrome.runtime.onInstalled.addListener((details) => {
            console.log('Extension installed:', details);
            this.handleInstallation(details);
        });

        // Handle messages from content scripts and popup
        chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
            console.log('Background received message:', request);
            this.handleMessage(request, sender, sendResponse);
            return true; // Keep message channel open
        });

        // Handle tab updates to inject content script
        chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
            if (changeInfo.status === 'complete' && tab.url) {
                this.handleTabUpdate(tabId, tab);
            }
        });

        // Handle web request modifications
        this.setupWebRequestHandling();
    }

    handleInstallation(details) {
        if (details.reason === 'install') {
            // First time installation
            console.log('First time installation');
            this.showWelcomeNotification();
        } else if (details.reason === 'update') {
            // Extension update
            console.log('Extension updated');
        }
    }

    async handleMessage(request, sender, sendResponse) {
        try {
            switch (request.action) {
                
                case 'getActiveAccount':
                    const data = await chrome.storage.local.get(['currentAccount']);
                    sendResponse({ success: true, account: data.currentAccount || null });
                    break;

                case 'modifyRequest':
                    // Handle request modification
                    const result = await this.modifyNetworkRequest(request.data);
                    sendResponse({ success: true, result });
                    break;

               case 'watchBearer': {
                // Start listening for Bearer token
                watchBearerToken(); // we define this below
                sendResponse({ success: true, message: "Listening for Bearer token." });
                break;
            }

                default:
                    sendResponse({ success: false, error: 'Unknown action' });
            }
        } catch (error) {
            console.error('Error handling message:', error);
            sendResponse({ success: false, error: error.message });
        }
    }

    async handleTabUpdate(tabId, tab) {
        // Check if this is a Twitter/X tab
        if (tab.url && (tab.url.includes('x.com') || tab.url.includes('twitter.com'))) {
            try {
                // Check if we have an active account to apply
                const data = await chrome.storage.local.get(['currentAccount']);
                if (data.currentAccount) {
                    // Inject content script if not already injected
                    await this.ensureContentScriptInjected(tabId);
                    
                    // Send account data to content script
                    setTimeout(() => {
                        chrome.tabs.sendMessage(tabId, {
                            action: 'switchAccount',
                            accountData: data.currentAccount
                        }).catch(() => {
                            // Ignore errors if content script isn't ready yet
                        });
                    }, 1000);
                }
            } catch (error) {
                console.error('Error handling tab update:', error);
            }
        }
    }

    async ensureContentScriptInjected(tabId) {
        try {
            // Try to ping the content script
            await chrome.tabs.sendMessage(tabId, { action: 'ping' });
        } catch (error) {
            // Content script not loaded, inject it
            try {
                await chrome.scripting.executeScript({
                    target: { tabId: tabId },
                    files: ['content.js']
                });
                console.log('Content script injected into tab:', tabId);
            } catch (injectError) {
                console.error('Error injecting content script:', injectError);
            }
        }
    }

    setupWebRequestHandling() {
        // Handle web requests to modify headers for X/Twitter API calls
        if (chrome.webRequest) {
            chrome.webRequest.onBeforeSendHeaders.addListener(
                (details) => this.modifyRequestHeaders(details),
                {
                    urls: [
                        "*://api.twitter.com/*",
                        "*://x.com/i/api/*",
                        "*://twitter.com/i/api/*"
                    ]
                },
                ["requestHeaders", "extraHeaders"]
            );
        }
    }

    async modifyRequestHeaders(details) {
        try {
            // Get current account data
            const data = await chrome.storage.local.get(['currentAccount']);
            if (!data.currentAccount || !data.currentAccount.tokenData) {
                return { requestHeaders: details.requestHeaders };
            }

            const tokenData = data.currentAccount.tokenData;
            const headers = details.requestHeaders || [];

            // Remove existing auth headers
            const filteredHeaders = headers.filter(header => 
                !['authorization', 'cookie', 'x-csrf-token'].includes(header.name.toLowerCase())
            );

            // Add new auth headers
            if (tokenData.bearerToken) {
                filteredHeaders.push({
                    name: 'Authorization',
                    value: `Bearer ${tokenData.bearerToken}`
                });
            }

            if (tokenData.csrfToken) {
                filteredHeaders.push({
                    name: 'x-csrf-token',
                    value: tokenData.csrfToken
                });
            }

            if (tokenData.authToken) {
                const cookieValue = `auth_token=${tokenData.authToken}; ct0=${tokenData.csrfToken || ''}`;
                filteredHeaders.push({
                    name: 'Cookie',
                    value: cookieValue
                });
            }

            console.log('Modified request headers for:', details.url);
            return { requestHeaders: filteredHeaders };

        } catch (error) {
            console.error('Error modifying request headers:', error);
            return { requestHeaders: details.requestHeaders };
        }
    }

    // async extractTokensFromTab(tabId) {
    //     try {
    //         const results = await chrome.scripting.executeScript({
    //             target: { tabId: tabId },
    //             function: () => {
    //                 // This function runs in the page context
    //                 try {
    //                     const tokenData = {
    //                         timestamp: Date.now(),
    //                         userAgent: navigator.userAgent
    //                     };

    //                     // Extract cookies
    //                     const cookies = document.cookie.split(';');
    //                     for (let cookie of cookies) {
    //                         const [name, value] = cookie.trim().split('=');
    //                         if (name === 'auth_token') {
    //                             tokenData.authToken = value;
    //                         } else if (name === 'ct0') {
                                // tokenData.csrfToken = value;
    //                         }
    //                     }

    //                     // Try to get user info
    //                     const userButton = document.querySelector('[data-testid="SideNav_AccountSwitcher_Button"]');
    //                     if (userButton) {
    //                         const nameElement = userButton.querySelector('[dir="ltr"]');
    //                         const handleElement = userButton.querySelector('[dir="ltr"] + div');
                            
    //                         if (nameElement && handleElement) {
    //                             tokenData.userInfo = {
    //                                 name: nameElement.textContent.trim(),
    //                                 handle: handleElement.textContent.trim()
    //                             };
    //                         }
    //                     }

    //                     return tokenData;
    //                 } catch (error) {
    //                     console.error('Error extracting tokens:', error);
    //                     return null;
    //                 }
    //             }
    //         });

    //         return results && results[0] ? results[0].result : null;
    //     } catch (error) {
    //         console.error('Error extracting tokens from tab:', error);
    //         return null;
    //     }
    // }

    showWelcomeNotification() {
        if (chrome.notifications) {
            chrome.notifications.create({
                type: 'basic',
                iconUrl: 'icon48.png',
                title: 'X Feed Viewer Installed',
                message: 'Click the extension icon to start sharing feeds with friends!'
            });
        }
    }

    async modifyNetworkRequest(requestData) {
        // This method can be used to modify network requests
        // Implementation depends on specific requirement
        return requestData;
    }
}
let isWatching = false;

function watchBearerToken() {
    if (isWatching) return;
    isWatching = true;

    console.log("📡 Started listening for Bearer token...");

    chrome.webRequest.onBeforeSendHeaders.addListener(
        function (details) {
            const authHeader = details.requestHeaders.find(
                h => h.name.toLowerCase() === "authorization" && h.value.startsWith("Bearer ")
            );

            if (authHeader) {
                console.log("✅ Bearer token found:", authHeader.value);
                chrome.storage.local.set({ bearerToken: authHeader.value });
            }

            return { requestHeaders: details.requestHeaders };
        },
        {
            urls: ["*://*.x.com/*", "*://*.twitter.com/*", "*://api.twitter.com/*"]
        },
        ["requestHeaders", "extraHeaders"]
    );
}

// Initialize background script
const backgroundScript = new XFeedViewerBackground();
