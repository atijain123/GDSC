/* content.js */
class XFeedViewerContent {
    constructor() {
        // Save original fetch for restoration
        this.originalFetch = window.fetch;
        // Current account data & state
        this.currentAccountData = null;
        this.isActive = false;
        this.interceptionEnabled = false;

        this.init();
    }

    init() {
        console.log('📥 X Feed Viewer: Content script loaded');
        this.setupMessageListener();
        this.checkStoredAccount();
        this.injectPageScript();
        this.injectedListener();
    }

    // ──────────────────────────────────────────────────────────────────────────
    // Listen for messages from background/popup
    setupMessageListener() {
        chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
            console.log('📩 Content script received message:', request);

            switch (request.action) {
                case 'ping':
                    sendResponse({ success: true });
                    break;

                case 'switchAccount':
                    console.log('🔁 switchAccount message received');
                    this.handleSwitchAccount(request.accountData);
                    sendResponse({ success: true });
                    break;

                case 'switchToOwn':
                    console.log('🔄 switchToOwn message received');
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

            return true; // Keep channel open for async
        });
    }

    // ──────────────────────────────────────────────────────────────────────────
    // On load, check if we already have an account saved in this session
    async checkStoredAccount() {
        try {
            const { currentAccount } = await chrome.storage.local.get('currentAccount');

            // Prevent infinite switch
            if (sessionStorage.getItem('xfeed-switched') === 'true') {
                console.log('🔁 Already switched in this session, skipping...');
                return;
            }

            if (currentAccount) {
                sessionStorage.setItem('xfeed-switched', 'true');
                this.handleSwitchAccount(currentAccount);
            }
        } catch (err) {
            console.error('❌ Error checking stored account:', err);
        }
    }

    // ──────────────────────────────────────────────────────────────────────────
    // Core switch logic (friend’s feed)
    handleSwitchAccount(accountData) {
        if (!accountData || !accountData.tokenData || !accountData.tokenData.bearerToken) {
            console.warn('❌ Invalid accountData, skipping switch');
            return;
        }

        if (sessionStorage.getItem('xfeed-switched') === 'true') {
            console.log('🔁 Already switched in this session (inside handler), skipping...');
            return;
        }

        console.log('🔄 Switching to account:', accountData);

        this.currentAccountData = accountData;
        this.isActive = true;
        sessionStorage.setItem('xfeed-switched', 'true');

        // Notify user
        this.showNotification(`Now viewing ${accountData.name}'s feed`);
         this.waitForInjectedReady();
      setTimeout(() => {
    window.postMessage({
        type: 'ENABLE_FEED_INTERCEPTION',
        data: { tokenData: accountData.tokenData }
    }, '*');
}, 3000);
        // Optionally fetch JSON feed for custom rendering:
        // chrome.runtime.sendMessage({
        //     action: 'fetchFriendFeed',
        //     tokenData: accountData.tokenData
        // }, response => {
        //     if (response.success) {
        //         console.log('✅ Friend feed data:', response.data);
        //         // Optional: this.renderFriendFeed(response.data);
        //     } else {
        //         console.error('❌ Failed to fetch friend feed:', response.error);
        //     }
        // });
    }

    // ──────────────────────────────────────────────────────────────────────────
    // Switch back to your own feed
    switchToOwnFeed() {
        console.log('🔂 Switching back to your own feed');

        this.currentAccountData = null;
        this.isActive = false;
        sessionStorage.removeItem('xfeed-switched');

        // Disable interception
        this.disableInterception();

        this.showNotification('Switched back to your own feed');

        // Reload to reset Twitter’s frontend
        setTimeout(() => window.location.reload(), 500);
    }

    waitForInjectedReady() {
    return new Promise(resolve => {
        const handler = (event) => {
            if (event.source !== window || event.data?.type !== 'XFEED_INJECTED_READY') return;
            console.log('✅ Injected.js is ready');
            window.removeEventListener('message', handler);
            resolve();
        };
        window.addEventListener('message', handler);
    });
}


    // ──────────────────────────────────────────────────────────────────────────
    // Inject the page‑context script (injected.js)
    injectPageScript() {
        const script = document.createElement('script');
        script.src   = chrome.runtime.getURL('injected.js');
        script.onload = () => script.remove();
        (document.head || document.documentElement).appendChild(script);
    }

    // ──────────────────────────────────────────────────────────────────────────
    // Listen for the one‑time ENABLE_FEED_INTERCEPTION from injected.js
    enableInterceptionListener() {
        window.addEventListener('message', event => {
            if (event.source !== window || event.data?.type !== 'ENABLE_FEED_INTERCEPTION') return;
            if (this.interceptionEnabled) return;

            this.interceptionEnabled = true;
            const tokens = event.data.data.tokenData;
            console.log('🛰 Content got tokens, setting up interception:', tokens);

            this.setupRequestInterception(tokens);
        });
    }

    // Call at end of init
    injectedListener() {
        this.enableInterceptionListener();
    }

    // ──────────────────────────────────────────────────────────────────────────
    // Override window.fetch to inject auth headers
    setupRequestInterception(tokenData) {
        const self = this;

        window.fetch = function(url, options = {}) {
            if (self.shouldIntercept(url)) {
                const opts = { ...options, credentials: 'include' };
                opts.headers = { ...opts.headers };

                if (tokenData.bearerToken) opts.headers['Authorization'] = `Bearer ${tokenData.bearerToken}`;
                if (tokenData.csrfToken)   opts.headers['x-csrf-token'] = tokenData.csrfToken;

                console.log('🔧 Intercepted fetch:', url, opts.headers);
                return self.originalFetch.call(this, url, opts);
            }
            return self.originalFetch.call(this, url, options);
        };

        console.log('✅ Request interception enabled');
    }

    // ──────────────────────────────────────────────────────────────────────────
    // Turn off the fetch override
    disableInterception() {
        window.fetch = this.originalFetch;
        this.interceptionEnabled = false;
        console.log('✅ Request interception disabled');
    }

    // ──────────────────────────────────────────────────────────────────────────
    // Decide which URLs to intercept
    shouldIntercept(url) {
        if (!this.isActive) return false;
        return /\/i\/api\/.*timeline|home/.test(url);
    }

    // ──────────────────────────────────────────────────────────────────────────
    // Simple in‑page toast notification
    showNotification(message) {
        const d = document.createElement('div');
        d.textContent = message;
        Object.assign(d.style, {
            position: 'fixed', top: '20px', right: '20px',
            background: '#1da1f2', color: '#fff', padding: '10px',
            borderRadius: '6px', zIndex: 9999, fontFamily: 'sans-serif'
        });
        document.body.appendChild(d);
        setTimeout(() => d.remove(), 3000);
    }

    // ──────────────────────────────────────────────────────────────────────────
    // (Optional) Render the JSON feed into the page
//     renderFriendFeed(feedData) {
//         // Cleanup existing
//         document.querySelectorAll('.xfeed-rendered').forEach(el => el.remove());

//         const container = document.createElement('div');
//         container.className = 'xfeed-rendered';
//         Object.assign(container.style, {
//             position: 'fixed', top: '60px', left: '0',
//             right: '0', bottom: '0', overflowY: 'auto',
//             background: '#fff', zIndex: 9998, padding: '20px'
//         });

//         const tweets = feedData.globalObjects?.tweets || {};
//         for (const id in tweets) {
//             const t = tweets[id];
//             const div = document.createElement('div');
//             div.innerHTML = `<strong>@${t.user_id_str}</strong><p>${t.full_text || t.text}</p><hr>`;
//             container.appendChild(div);
//         }

//         document.body.appendChild(container);
//     }
 }

// Initialize content script
new XFeedViewerContent();
