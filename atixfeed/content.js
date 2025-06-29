class XFeedViewerContent {
    constructor() {
        this.originalFetch = window.fetch;
        this.currentAccountData = null;
        this.isActive = false;
        this.init();
    }

    init() {
        console.log('X Feed Viewer: Content script loaded');
        this.setupMessageListener();
        this.checkStoredAccount();
        this.injectScript();
    }

    setupMessageListener() {
        chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
    console.log('Content script received message:', request);
    
    switch (request.action) {
        case 'ping':
            // confirm that the listener is active
            sendResponse({ success: true });
            break;

        case 'switchAccount':
            this.switchToAccount(request.accountData);
            sendResponse({ success: true });
            break;

        case 'switchToOwn':
            this.switchToOwnFeed();
            sendResponse({ success: true });
            break;

        case 'getStatus':
            sendResponse({ 
                isActive: this.isActive, 
                currentAccount: this.currentAccountData 
            });
            break;
            
        default:
            sendResponse({ success: false, error: 'Unknown action' });
    }
    
    return true; // Keep message channel open for async response
});

    }

    async checkStoredAccount() {
        try {
            const data = await chrome.storage.local.get(['currentAccount']);
            if (data.currentAccount) {
                this.switchToAccount(data.currentAccount);
            }
        } catch (error) {
            console.error('Error checking stored account:', error);
        }
    }

switchToAccount(accountData) {
    if (!accountData || !accountData.tokenData || !accountData.tokenData.bearerToken) {
        console.warn('Invalid account data, skipping switch');
        return;
    }

    console.log('Switching to account:', accountData);
    this.currentAccountData = accountData;
    this.isActive = true;
    this.setupRequestInterception();
    this.showNotification(`Now viewing ${accountData.name}'s feed`);

    // ✅ Force page reload so Twitter/X fetches the new feed with switched account tokens
    
}
    switchToOwnFeed() {
        console.log('Switching back to own feed');
        this.currentAccountData = null;
        this.isActive = false;
        this.removeRequestInterception();
        this.showNotification('Switched back to your own feed');
        
        // Refresh the page to show own feed
        setTimeout(() => {
            window.location.reload();
        }, 1000);
    }

    setupRequestInterception() {
        // Override fetch to intercept Twitter API calls
        const self = this;
        
        window.fetch = function(url, options = {}) {
            // Check if this is a Twitter API call that we need to modify
            if (self.shouldInterceptRequest(url)) {
                console.log('Intercepting request to:', url);
                return self.modifyRequest(url, options);
            }
            
            // For all other requests, use original fetch
            return self.originalFetch.call(this, url, options);
        };

        console.log('Request interception enabled');
    }

    removeRequestInterception() {
        // Restore original fetch
        window.fetch = this.originalFetch;
        console.log('Request interception disabled');
    }

    shouldInterceptRequest(url) {
        // Check if this is a Twitter API call we want to intercept
        const twitterApiPatterns = [
            /api\.twitter\.com/,
            /x\.com\/i\/api/,
            /twitter\.com\/i\/api/,
            /api\/.*\/timeline/,
            /api\/.*\/home_timeline/,
            /api\/.*\/user_timeline/
        ];

        return twitterApiPatterns.some(pattern => pattern.test(url));
    }

    async modifyRequest(url, options) {
        try {
            // Clone the original options
            const modifiedOptions = { ...options };
            
            // Modify headers to use the friend's authentication
            if (!modifiedOptions.headers) {
                modifiedOptions.headers = {};
            }

            // Add friend's authentication tokens
            if (this.currentAccountData && this.currentAccountData.tokenData) {
                const tokenData = this.currentAccountData.tokenData;
                
                // Add authorization header if we have bearer token
                if (tokenData.bearerToken) {
                    modifiedOptions.headers['Authorization'] = `Bearer ${tokenData.bearerToken}`;
                }
                
                // Add CSRF token if available
                if (tokenData.csrfToken) {
                    modifiedOptions.headers['x-csrf-token'] = tokenData.csrfToken;
                }
                
                // Add auth token as cookie if available
               if (tokenData.authToken) {
    const ct0 = tokenData.csrfToken || '';
    modifiedOptions.headers['Cookie'] = `auth_token=${tokenData.authToken}; ct0=${ct0};`;
}

                // Add user agent
                if (tokenData.userAgent) {
                    modifiedOptions.headers['User-Agent'] = tokenData.userAgent;
                }
            }

            console.log('Making modified request with friend\'s auth:', modifiedOptions.headers);
            
            // Make the request with modified authentication
            const response = await this.originalFetch.call(window, url, modifiedOptions);
            
            // Log the response for debugging
            console.log('Modified request response:', response.status, response.statusText);
            
            return response;
            
        } catch (error) {
            console.error('Error in modified request:', error);
            
            // Fallback to original request if modification fails
            return this.originalFetch.call(window, url, options);
        }
    }

    injectScript() {
        // Inject script into page context for deeper integration
        const script = document.createElement('script');
        script.src = chrome.runtime.getURL('injected.js');
        script.onload = function() {
            this.remove();
        };
        (document.head || document.documentElement).appendChild(script);
    }

    showNotification(message) {
        // Create and show a notification
        const notification = document.createElement('div');
        notification.style.cssText = `
            position: fixed;
            top: 20px;
            right: 20px;
            background: #1d9bf0;
            color: white;
            padding: 15px 20px;
            border-radius: 8px;
            font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
            font-size: 14px;
            font-weight: 500;
            z-index: 10000;
            box-shadow: 0 4px 12px rgba(0, 0, 0, 0.3);
            max-width: 300px;
            word-wrap: break-word;
        `;
        notification.textContent = message;
        
        document.body.appendChild(notification);
        
        // Remove notification after 3 seconds
        setTimeout(() => {
            if (notification.parentNode) {
                notification.parentNode.removeChild(notification);
            }
        }, 3000);
    }
}

// Initialize content script
const xFeedViewer = new XFeedViewerContent();

// Make it globally accessible
window.xFeedViewer = xFeedViewer;
