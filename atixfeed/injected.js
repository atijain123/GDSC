// This script runs in the page context to access Twitter's internal APIs
(function() {
    'use strict';
    
    console.log('X Feed Viewer: Injected script loaded');
    
    // Store original XMLHttpRequest and fetch
    const originalXHR = window.XMLHttpRequest;
    const originalFetch = window.fetch;
    
    // Keep track of intercepted requests
    let isInterceptionActive = false;
    let currentTokens = null;
    
    // Function to intercept and modify network requests
    function setupNetworkInterception(tokenData) {
        console.log('Setting up network interception with tokens:', tokenData);
        currentTokens = tokenData;
        isInterceptionActive = true;
        
        // Override XMLHttpRequest
        window.XMLHttpRequest = function() {
            const xhr = new originalXHR();
            const originalOpen = xhr.open;
            const originalSetRequestHeader = xhr.setRequestHeader;
            const originalSend = xhr.send;
            
            let requestHeaders = {};
            
            xhr.open = function(method, url, ...args) {
                this._url = url;
                this._method = method;
                return originalOpen.apply(this, [method, url, ...args]);
            };
            
            xhr.setRequestHeader = function(header, value) {
                requestHeaders[header.toLowerCase()] = value;
                return originalSetRequestHeader.apply(this, [header, value]);
            };
            
            xhr.send = function(data) {
                // Modify headers for Twitter API requests
                if (shouldModifyRequest(this._url)) {
                    console.log('Modifying XHR request to:', this._url);
                    
                    // Add authentication headers
                    if (currentTokens.bearerToken) {
                        this.setRequestHeader('Authorization', `Bearer ${currentTokens.bearerToken}`);
                    }
                    
                    if (currentTokens.csrfToken) {
                        this.setRequestHeader('x-csrf-token', currentTokens.csrfToken);
                    }
                    
                    // Modify cookies
                    if (currentTokens.authToken) {
                        const cookieHeader = `auth_token=${currentTokens.authToken}; ct0=${currentTokens.csrfToken || ''}`;
                        this.setRequestHeader('Cookie', cookieHeader);
                    }
                }
                
                return originalSend.apply(this, [data]);
            };
            
            return xhr;
        };
        
        // Override fetch
        window.fetch = function(url, options = {}) {
            if (shouldModifyRequest(url)) {
                console.log('Modifying fetch request to:', url);
                
                const modifiedOptions = { ...options };
                if (!modifiedOptions.headers) {
                    modifiedOptions.headers = {};
                }
                
                // Add authentication headers
                if (currentTokens.bearerToken) {
                    modifiedOptions.headers['Authorization'] = `Bearer ${currentTokens.bearerToken}`;
                }
                
                if (currentTokens.csrfToken) {
                    modifiedOptions.headers['x-csrf-token'] = currentTokens.csrfToken;
                }
                
                // Add cookies
                if (currentTokens.authToken) {
                    const existingCookie = modifiedOptions.headers['Cookie'] || '';
                    const authCookie = `auth_token=${currentTokens.authToken}; ct0=${currentTokens.csrfToken || ''}`;
                    modifiedOptions.headers['Cookie'] = existingCookie ? `${existingCookie}; ${authCookie}` : authCookie;
                }
                
                return originalFetch.call(this, url, modifiedOptions);
            }
            
            return originalFetch.call(this, url, options);
        };
    }
    
    function shouldModifyRequest(url) {
        if (!isInterceptionActive || !url) return false;
        
        const patterns = [
            /\/i\/api\/graphql/,
            /\/i\/api\/.*\/timeline/,
            /\/i\/api\/.*\/home/,
            /api\.twitter\.com/,
            /x\.com\/i\/api/
        ];
        
        return patterns.some(pattern => pattern.test(url));
    }
    
    function disableNetworkInterception() {
        console.log('Disabling network interception');
        isInterceptionActive = false;
        currentTokens = null;
        
        // Restore original functions
        window.XMLHttpRequest = originalXHR;
        window.fetch = originalFetch;
    }
    
    // Listen for messages from content script
    window.addEventListener('message', function(event) {
        if (event.source !== window) return;
        
        const { type, data } = event.data;
        
        switch (type) {
            case 'ENABLE_FEED_INTERCEPTION':
                setupNetworkInterception(data.tokenData);
                break;
                
            case 'DISABLE_FEED_INTERCEPTION':
                disableNetworkInterception();
                break;
                
            case 'GET_CURRENT_USER_TOKEN':
                // Extract current user's token data
                const tokenData = extractCurrentUserTokens();
                window.postMessage({
                    type: 'CURRENT_USER_TOKEN_RESPONSE',
                    data: tokenData
                }, '*');
                break;
        }
    });
    
    function extractCurrentUserTokens() {
        try {
            // Try to extract tokens from various sources
            const tokenData = {
                timestamp: Date.now(),
                userAgent: navigator.userAgent
            };
            
            // Get cookies
            const cookies = document.cookie.split(';');
            for (let cookie of cookies) {
                const [name, value] = cookie.trim().split('=');
                if (name === 'auth_token') {
                    tokenData.authToken = value;
                } else if (name === 'ct0') {
                    tokenData.csrfToken = value;
                }
            }
            
            // Try to get bearer token from page scripts
            const scripts = document.querySelectorAll('script');
            for (let script of scripts) {
                const content = script.textContent || script.innerText || '';
                
                // Look for bearer token patterns
                const bearerMatch = content.match(/["']([A-Za-z0-9%_-]{100,})["']/);
                if (bearerMatch && bearerMatch[1].startsWith('AAAA')) {
                    tokenData.bearerToken = bearerMatch[1];
                    break;
                }
            }
            
            // Try to get user info
            try {
                const userInfo = getCurrentUserInfo();
                if (userInfo) {
                    tokenData.userInfo = userInfo;
                }
            } catch (e) {
                console.warn('Could not extract user info:', e);
            }
            
            return tokenData;
            
        } catch (error) {
            console.error('Error extracting tokens:', error);
            return null;
        }
    }
    
    function getCurrentUserInfo() {
        // Try to get current user information from the page
        try {
            // Method 1: Try to get from navigation menu
            const userButton = document.querySelector('[data-testid="SideNav_AccountSwitcher_Button"]');
            if (userButton) {
                const nameElement = userButton.querySelector('[dir="ltr"]');
                const handleElement = userButton.querySelector('[dir="ltr"] + div');
                
                if (nameElement && handleElement) {
                    return {
                        name: nameElement.textContent.trim(),
                        handle: handleElement.textContent.trim()
                    };
                }
            }
            
            // Method 2: Try to get from page title or meta tags
            const titleMeta = document.querySelector('meta[property="og:title"]');
            if (titleMeta && titleMeta.content.includes('(')) {
                const match = titleMeta.content.match(/^(.+?)\s*\((@[^)]+)\)/);
                if (match) {
                    return {
                        name: match[1].trim(),
                        handle: match[2].trim()
                    };
                }
            }
            
            // Method 3: Try to get from profile link
            const profileLink = document.querySelector('a[href^="/"][data-testid="AppTabBar_Profile_Link"]');
            if (profileLink) {
                const href = profileLink.getAttribute('href');
                return {
                    name: 'Current User',
                    handle: href
                };
            }
            
            return null;
            
        } catch (error) {
            console.error('Error getting current user info:', error);
            return null;
        }
    }
    
    // Expose functions to the global scope for debugging
    window.xFeedViewerInjected = {
        setupNetworkInterception,
        disableNetworkInterception,
        extractCurrentUserTokens,
        getCurrentUserInfo
    };
    
    console.log('X Feed Viewer: Injected script initialized');
    
})();