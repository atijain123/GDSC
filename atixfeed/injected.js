// This script runs in the page context to access Twitter's internal APIs
(function() {
    'use strict';
    console.log('X Feed Viewer: Injected script loaded');

    // 🗄️ Store originals
    const originalXHR   = window.XMLHttpRequest;
    const originalFetch = window.fetch;

    // 🔐 State
    let isInterceptionActive = false;
    let currentTokens        = null;

    // 🛠️ One‑time forwarding guard
    let _xfeed_forwarded = false;

    // ──────────────────────────────────────────────────────────────────────────
    // 🌐 Setup network interception
    function setupNetworkInterception(tokenData) {
        console.log('🛰 Setting up network interception with tokens:', tokenData);

        // Restore originals before re-hooking
        window.XMLHttpRequest = originalXHR;
        window.fetch          = originalFetch;

        currentTokens = tokenData;
        isInterceptionActive = true;

        // ─── Override XMLHttpRequest ──────────────────────────────
        window.XMLHttpRequest = function() {
            const xhr = new originalXHR();
            let requestHeaders = {};
            const origOpen  = xhr.open;
            const origSend  = xhr.send;
            const origSet   = xhr.setRequestHeader;

            xhr.open = function(method, url, ...args) {
                this._url = url;
                return origOpen.apply(this, [method, url, ...args]);
            };

            xhr.setRequestHeader = function(header, value) {
                requestHeaders[header.toLowerCase()] = value;
                return origSet.apply(this, [header, value]);
            };

            xhr.send = function(data) {
                if (shouldModifyRequest(this._url)) {
                    injectXHRAuthHeaders(requestHeaders, this);
                }
                return origSend.apply(this, [data]);
            };

            return xhr;
        };

        // ─── Override fetch ───────────────────────────────────────
        window.fetch = function(url, options = {}) {
            if (shouldModifyRequest(url)) {
                const opts = { 
                    ...options, 
                    credentials: 'include',
                    headers: { ...options.headers }
                };
                injectFetchAuthHeaders(opts.headers);
                console.log('🛰 Modified fetch to:', url);
                return originalFetch.call(this, url, opts);
            }
            return originalFetch.call(this, url, options);
        };
    }

    // ─── Helpers to inject headers ───────────────────────────────────────────
    function injectXHRAuthHeaders(requestHeaders, xhrInstance) {
        if (currentTokens.bearerToken) {
            xhrInstance.setRequestHeader('Authorization', `Bearer ${currentTokens.bearerToken}`);
        }
        if (currentTokens.csrfToken) {
            xhrInstance.setRequestHeader('x-csrf-token', currentTokens.csrfToken);
        }
        if (currentTokens.authToken) {
            const cookieHeader = `auth_token=${currentTokens.authToken}; ct0=${currentTokens.csrfToken || ''}`;
            xhrInstance.setRequestHeader('Cookie', cookieHeader);
        }
        xhrInstance.setRequestHeader('x-twitter-auth-type', 'OAuth2Session');
        xhrInstance.setRequestHeader('x-twitter-active-user', 'yes');
    }

    function injectFetchAuthHeaders(headers) {
        if (currentTokens.bearerToken) {
            headers['Authorization'] = `Bearer ${currentTokens.bearerToken}`;
        }
        if (currentTokens.csrfToken) {
            headers['x-csrf-token'] = currentTokens.csrfToken;
        }
        if (currentTokens.authToken) {
            const existing = headers['Cookie'] || '';
            const add = `auth_token=${currentTokens.authToken}; ct0=${currentTokens.csrfToken || ''}`;
            headers['Cookie'] = existing ? `${existing}; ${add}` : add;
        }
        headers['x-twitter-auth-type']   = 'OAuth2Session';
        headers['x-twitter-active-user'] = 'yes';
    }

    // ──────────────────────────────────────────────────────────────────────────
    // 🕵️‍♂️ Decide which URLs to intercept
    function shouldModifyRequest(url) {
        if (!isInterceptionActive || !url) return false;
        const patterns = [
            /\/i\/api\/graphql/,
            /\/i\/api\/.*\/timeline/,
            /\/i\/api\/.*\/home/,
            /api\.twitter\.com/,
            /x\.com\/i\/api/
        ];
        return patterns.some(rx => rx.test(url));
    }

    // 🛑 Disable interception and restore originals
    function disableNetworkInterception() {
        console.log('🛑 Disabling network interception');
        isInterceptionActive = false;
        currentTokens = null;
        window.XMLHttpRequest = originalXHR;
        window.fetch          = originalFetch;
    }

    // ──────────────────────────────────────────────────────────────────────────
    // 🚧 Listen for messages from content.js
    window.addEventListener('message', function(event) {
        if (event.source !== window || !event.data || typeof event.data.type !== 'string') return;
        const { type, data } = event.data;

        switch (type) {
            case 'ENABLE_FEED_INTERCEPTION':
                console.log('reahcedddbdsd');
                if (!_xfeed_forwarded) {
                    _xfeed_forwarded = true;
                    console.log('📩 Received ENABLE_FEED_INTERCEPTION, forwarding to setup');
                    setupNetworkInterception(data.tokenData);
                }
                break;
            case 'DISABLE_FEED_INTERCEPTION':
                disableNetworkInterception();
                break;
        }
    });

    // ──────────────────────────────────────────────────────────────────────────
    // 🔍 Extraction helpers (if ever needed)
    function extractCurrentUserTokens() {
        try {
            const tokenData = { timestamp:Date.now(), userAgent:navigator.userAgent };
            // cookies
            document.cookie.split(';').forEach(c => {
                const [k,v] = c.trim().split('=');
                if (k==='auth_token') tokenData.authToken = v;
                if (k==='ct0')        tokenData.csrfToken = v;
            });
            // bearer from scripts
            document.querySelectorAll('script').forEach(s => {
                const m = s.textContent.match(/"([A-Za-z0-9%_-]{100,})"/);
                if (m && m[1].startsWith('AAAA')) tokenData.bearerToken = m[1];
            });
            const ui = getCurrentUserInfo();
            if (ui) tokenData.userInfo = ui;
            return tokenData;
        } catch (e) {
            console.error('Error extracting tokens:', e);
            return null;
        }
    }

    function getCurrentUserInfo() {
        try {
            const btn = document.querySelector('[data-testid="SideNav_AccountSwitcher_Button"]');
            if (btn) {
                const name   = btn.querySelector('[dir="ltr"]')?.textContent.trim();
                const handle = btn.querySelector('[dir="ltr"]+div')?.textContent.trim();
                if (name && handle) return { name, handle };
            }
            const meta = document.querySelector('meta[property="og:title"]');
            if (meta) {
                const m = meta.content.match(/^(.+?)\s*\((@[^)]+)\)/);
                if (m) return { name:m[1].trim(), handle:m[2].trim() };
            }
            const link = document.querySelector('a[href^="/"][data-testid="AppTabBar_Profile_Link"]');
            if (link) return { name:'User', handle:link.getAttribute('href') };
        } catch (e) {
            console.warn('Error getting user info:', e);
        }
        return null;
    }

    // Expose for debugging
    window.xFeedViewerInjected = {
        setupNetworkInterception,
        disableNetworkInterception,
        extractCurrentUserTokens,
        getCurrentUserInfo
    };

    console.log('X Feed Viewer: Injected script initialized');
})();
