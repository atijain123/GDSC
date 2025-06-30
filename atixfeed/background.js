/* background.js */
class XFeedViewerBackground {
    constructor() {
        this.init();
    }

    init() {
        console.log('🔧 X Feed Viewer: Background script loaded');
        this.setupEventListeners();
    }

    setupEventListeners() {
        // Extension install/update
        chrome.runtime.onInstalled.addListener(details => {
            if (details.reason === 'install') {
                this.showWelcomeNotification();
            } else if (details.reason === 'update') {
                console.log('🔄 Extension updated');
            }
        });

        // Messages from popup/content
        chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
            console.log('📩 Background received:', request);
            this.handleMessage(request, sender, sendResponse);
            return true; // keep async
        });

        // Tab updates for content injection & cookie apply
        chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
            if (changeInfo.status === 'complete' && tab.url) {
                this.handleTabUpdate(tabId, tab);
            }
        });

        // Intercept outgoing headers (for CSRF/etc)
        this.setupWebRequestHandling();
    }

    // Dispatch incoming messages
    async handleMessage(request, sender, sendResponse) {
        try {
            switch (request.action) {
                case 'getActiveAccount': {
                    const { currentAccount } = await chrome.storage.local.get('currentAccount');
                    sendResponse({ success: true, account: currentAccount || null });
                    break;
                }
                case 'watchBearer':
                    this.watchBearerToken();
                    sendResponse({ success: true, message: 'Bearer watcher started' });
                    break;
                case 'setFriendCookies':
                    await this.setTwitterCookies(request.tokenData);
                    sendResponse({ success: true });
                    break;
                case 'fetchFriendFeed':
                    await this.fetchFriendFeed(request.tokenData, sendResponse);
                    break;
                default:
                    sendResponse({ success: false, error: 'Unknown action' });
            }
        } catch (err) {
            console.error('❌ handleMessage error:', err);
            sendResponse({ success: false, error: err.message });
        }
    }

    // ───────────────────────────────────
    // Fetch friend’s feed JSON
    async fetchFriendFeed(tokenData, sendResponse) {
        try {
            const resp = await fetch('https://twitter.com/i/api/2/timeline/home.json', {
                method: 'GET',
                headers: {
                    'Authorization': `Bearer ${tokenData.bearerToken}`,
                    'x-csrf-token': tokenData.csrfToken,
                    'User-Agent': tokenData.userAgent || navigator.userAgent
                },
                credentials: 'include'
            });
            const data = await resp.json();
            if (data.errors) {
                console.error('❌ Twitter errors:', data.errors);
                sendResponse({ success: false, error: data.errors });
            } else {
                sendResponse({ success: true, data });
            }
        } catch (err) {
            console.error('❌ fetchFriendFeed failed:', err);
            sendResponse({ success: false, error: err.message });
        }
    }

    // ───────────────────────────────────
    // Programmatically set auth_token & ct0 cookies
    async setTwitterCookies(tokenData) {
        if (!tokenData.authToken || !tokenData.csrfToken) {
            console.warn('❌ Missing tokens for cookie set');
            return;
        }
        const domains = [
            { url: 'https://twitter.com', domain: '.twitter.com' },
            { url: 'https://x.com',       domain: '.x.com'       }
        ];
        for (const { url, domain } of domains) {
            await chrome.cookies.set({
                url,
                name: 'auth_token',
                value: tokenData.authToken,
                domain,
                path: '/',
                httpOnly: true,
                secure: true,
                sameSite: 'no_restriction'
            });
            await chrome.cookies.set({
                url,
                name: 'ct0',
                value: tokenData.csrfToken,
                domain,
                path: '/',
                httpOnly: false,
                secure: true,
                sameSite: 'no_restriction'
            });
        }
        console.log('✅ Cookies set for Twitter/X domains');
    }

    // ───────────────────────────────────
    // On every Twitter/X tab update: set cookies & inject content
    async handleTabUpdate(tabId, tab) {
        if (!tab.url.match(/twitter\.com|x\.com/)) return;

        try {
            const { currentAccount } = await chrome.storage.local.get('currentAccount');
            if (currentAccount?.tokenData) {
                // 1) Set cookies (friend’s session)
                await this.setTwitterCookies(currentAccount.tokenData);

                // 2) Inject content.js if missing
                await this.ensureContentScriptInjected(tabId);

                // 3) Switch account if not active
                chrome.tabs.sendMessage(tabId, { action: 'getStatus' }, response => {
                    if (!response?.isActive) {
                        chrome.tabs.sendMessage(tabId, {
                            action: 'switchAccount',
                            accountData: currentAccount
                        }).catch(console.warn);
                    }
                });
            }
        } catch (err) {
            console.error('❌ handleTabUpdate error:', err);
        }
    }

    // Inject content script if it isn’t already present
    async ensureContentScriptInjected(tabId) {
        try {
            await chrome.tabs.sendMessage(tabId, { action: 'ping' });
        } catch {
            await chrome.scripting.executeScript({
                target: { tabId },
                files: ['content.js']
            });
            console.log('✅ content.js injected into tab', tabId);
        }
    }

    // ───────────────────────────────────
    // Watch outgoing requests to capture bearer token
    watchBearerToken() {
        if (this._watching) return;
        this._watching = true;

        chrome.webRequest.onBeforeSendHeaders.addListener(
            details => {
                const authHdr = details.requestHeaders.find(h =>
                    h.name.toLowerCase() === 'authorization' && h.value.startsWith('Bearer ')
                );
                if (authHdr) {
                    chrome.storage.local.set({ bearerToken: authHdr.value });
                    console.log('📡 Captured Bearer token:', authHdr.value);
                }
                return { requestHeaders: details.requestHeaders };
            },
            { urls: ['*://*.twitter.com/*','*://*.x.com/*','*://api.twitter.com/*'] },
            ['requestHeaders','extraHeaders']
        );
    }

    // ───────────────────────────────────
    // Intercept header-setting on API calls (fallback)
    setupWebRequestHandling() {
        chrome.webRequest.onBeforeSendHeaders.addListener(
            details => this.modifyRequestHeaders(details),
            {
                urls: [
                    '*://api.twitter.com/*',
                    '*://x.com/i/api/*',
                    '*://twitter.com/i/api/*'
                ]
            },
            ['requestHeaders','extraHeaders']
        );
    }

    // Rewrite outgoing headers with friend’s tokens
    async modifyRequestHeaders(details) {
        try {
            const { currentAccount } = await chrome.storage.local.get('currentAccount');
            const headers = (details.requestHeaders || []).filter(h =>
                !['authorization','cookie','x-csrf-token'].includes(h.name.toLowerCase())
            );

            if (currentAccount?.tokenData) {
                const td = currentAccount.tokenData;
                if (td.bearerToken) headers.push({ name:'Authorization', value:`Bearer ${td.bearerToken}` });
                if (td.csrfToken)   headers.push({ name:'x-csrf-token', value:td.csrfToken });
                if (td.authToken) {
                    const cookieVal = `auth_token=${td.authToken}; ct0=${td.csrfToken}`;
                    headers.push({ name:'Cookie', value:cookieVal });
                }
            }

            return { requestHeaders: headers };
        } catch (err) {
            console.error('❌ modifyRequestHeaders error:', err);
            return { requestHeaders: details.requestHeaders };
        }
    }

    // ───────────────────────────────────
    // Show a welcome notification on install
    showWelcomeNotification() {
        chrome.notifications?.create({
            type:'basic',
            iconUrl:'icon48.png',
            title:'X Feed Viewer Installed',
            message:'Open X.com to start.'
        });
    }
}

// Start the background
new XFeedViewerBackground();
