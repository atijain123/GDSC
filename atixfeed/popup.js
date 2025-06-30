
class XFeedViewerPopup {
    constructor() {
        this.currentToken = null;
        this.savedAccounts = [];
        this.currentAccount = null;
        this.init();
    }

    async init() {
        await this.loadSavedData();
        this.setupEventListeners();
        this.updateUI();
        this.checkCurrentTab();
    }

    async loadSavedData() {
        try {
            const data = await chrome.storage.local.get(['savedAccounts', 'currentAccount']);
            this.savedAccounts = data.savedAccounts || [];
            this.currentAccount = data.currentAccount || null;
        } catch (error) {
            console.error('Error loading saved data:', error);
        }
    }

    async saveData() {
        try {
            await chrome.storage.local.set({
                savedAccounts: this.savedAccounts,
                currentAccount: this.currentAccount
            });
        } catch (error) {
            console.error('Error saving data:', error);
        }
    }

    setupEventListeners() {
        // Extract token button
        document.getElementById('extractToken').addEventListener('click', () => {
            this.extractToken();
        });

        // Copy token button
        document.getElementById('copyToken').addEventListener('click', () => {
            this.copyToken();
        });

        // Add friend button
        document.getElementById('addFriend').addEventListener('click', () => {
            this.addFriend();
        });

        // Refresh accounts button
        document.getElementById('refreshAccounts').addEventListener('click', () => {
            this.updateAccountList();
        });

        // Switch to own feed button
        document.getElementById('switchToOwn').addEventListener('click', () => {
            this.switchToOwnFeed();
        });
    }

    async checkCurrentTab() {
        try {
            const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
            if (tab && (tab.url.includes('x.com') || tab.url.includes('twitter.com'))) {
                this.showStatus('Connected to X.com', 'success');
            } else {
                this.showStatus('Navigate to X.com to use this extension', 'info');
            }
        } catch (error) {
            console.error('Error checking current tab:', error);
        }
    }

   async extractToken() {
    try {
        this.showStatus('🔄 Extracting tokens...', 'info');

        const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
        if (!tab || !tab.url.match(/(x|twitter)\.com/)) {
            this.showStatus('❌ Please open X.com in the current tab.', 'error');
            return;
        }

        // Inject script to get csrfToken
        const [injectedResult] = await chrome.scripting.executeScript({
            target: { tabId: tab.id },
            function: function () {
                const result = {
                    csrfToken: null,
                    userAgent: navigator.userAgent,
                    timestamp: Date.now()
                };
                const match = document.cookie.match(/ct0=([^;]+)/);
                if (match) result.csrfToken = match[1];
                return result;
            }
        });

        const {
            csrfToken = null,
            userAgent = navigator.userAgent,
            timestamp = Date.now()
        } = injectedResult?.result || {};

        // Get auth_token via cookies
        chrome.cookies.get({ url: "https://x.com", name: "auth_token" }, (cookie) => {
            const authToken = cookie ? cookie.value : null;

            // Ask background to watch for bearer token
            chrome.runtime.sendMessage({ action: "watchBearer" });

            // Give it a tiny delay (optional) to allow background to capture
            setTimeout(() => {
                chrome.storage.local.get("bearerToken", (data) => {
                    const bearerToken = data.bearerToken || null;

                    const tokens = {
                        authToken,
                        csrfToken,
                        bearerToken,
                        userAgent,
                        timestamp
                    };

                    this.displayExtractedToken(tokens);

                    if (authToken && csrfToken && bearerToken) {
                        this.showStatus("✅ All tokens extracted successfully!", "success");
                    } else {
                        this.showStatus("⚠️ Some tokens missing. Check X.com login status.", "warning");
                    }
                });
            }, 300); // give time for background to capture bearer
        });

    } catch (err) {
        console.error("❌ Token extraction failed:", err);
        this.showStatus("❌ Token extraction failed", "error");
    }
}



    

    getCurrentUserInfo() {
        // Try to extract current user info from the page
        try {
            const userMenuButton = document.querySelector('[data-testid="SideNav_AccountSwitcher_Button"]');
            if (userMenuButton) {
                const nameElement = userMenuButton.querySelector('[dir="ltr"]');
                const handleElement = userMenuButton.querySelector('[dir="ltr"] + div');
                
                return {
                    name: nameElement ? nameElement.textContent : 'Unknown',
                    handle: handleElement ? handleElement.textContent : '@unknown'
                };
            }
        } catch (e) {
            // Fallback methods
            try {
                const metaTag = document.querySelector('meta[name="twitter:title"]');
                if (metaTag) {
                    return { name: metaTag.content, handle: '@user' };
                }
            } catch (e) {
                // Final fallback
                return { name: 'X User', handle: '@user' };
            }
        }
        return null;
    }

    displayExtractedToken(tokenData) {
        const tokenString = JSON.stringify(tokenData, null, 2);
        document.getElementById('tokenDisplay').value = tokenString;
        document.getElementById('extractedToken').classList.remove('hidden');
    }

    async copyToken() {
        try {
            const tokenDisplay = document.getElementById('tokenDisplay');
            await navigator.clipboard.writeText(tokenDisplay.value);
            this.showStatus('Token copied to clipboard!', 'success');
        } catch (error) {
            console.error('Error copying token:', error);
            this.showStatus('Error copying token', 'error');
        }
    }

    async addFriend() {
        try {
            const friendTokenText = document.getElementById('friendToken').value.trim();
            const friendName = document.getElementById('friendName').value.trim() || 'Friend';

            if (!friendTokenText) {
                this.showStatus('Please paste a friend\'s token', 'error');
                return;
            }

            let tokenData;
            try {
                tokenData = JSON.parse(friendTokenText);
            } catch (e) {
                this.showStatus('Invalid token format', 'error');
                return;
            }

            // Validate token data
            if (!tokenData.authToken && !tokenData.bearerToken) {
                this.showStatus('Invalid token - missing authentication data', 'error');
                return;
            }

            // Add to saved accounts
            const newAccount = {
                id: Date.now().toString(),
                name: friendName,
                handle: tokenData.userInfo ? tokenData.userInfo.handle : '@friend',
                tokenData: tokenData,
                addedAt: Date.now()
            };

            this.savedAccounts.push(newAccount);
            await this.saveData();
            // After `await this.saveData();` in addFriend():

// Immediately set the friend’s cookies in the background


            // Clear inputs
            document.getElementById('friendToken').value = '';
            document.getElementById('friendName').value = '';

            this.updateAccountList();
            this.showStatus(`Added ${friendName} successfully!`, 'success');
        } catch (error) {
            console.error('Error adding friend:', error);
            this.showStatus('Error adding friend', 'error');
        }
    }

    updateAccountList() {
        const accountList = document.getElementById('accountList');
        
        if (this.savedAccounts.length === 0) {
            accountList.innerHTML = `
                <div style="text-align: center; color: #71767b; font-size: 14px; padding: 20px;">
                    No saved accounts yet
                </div>
            `;
            return;
        }

       accountList.innerHTML = this.savedAccounts.map(account => `
  <div class="account-item ${this.currentAccount?.id === account.id ? 'current-account' : ''}">
    <div class="account-info">
      <div class="account-name">${this.escapeHtml(account.name)}</div>
      <div class="account-handle">${this.escapeHtml(account.handle)}</div>
    </div>
    <div>
      <button class="switch-btn small-btn">
        ${this.currentAccount?.id === account.id ? 'Current' : 'Switch'}
      </button>
      <button class="remove-btn small-btn danger-btn">Remove</button>
    </div>
  </div>
`).join('');
  accountList.querySelectorAll('.switch-btn').forEach((btn, idx) => {
    btn.addEventListener('click', () => {
      const accountId = this.savedAccounts[idx].id;
      this.switchToAccount(accountId);
    });
  });

  accountList.querySelectorAll('.remove-btn').forEach((btn, idx) => {
    btn.addEventListener('click', () => {
      const accountId = this.savedAccounts[idx].id;
      this.removeAccount(accountId);
    });
  });
    }

    async switchToAccount(accountId) {
        try {
            const account = this.savedAccounts.find(acc => acc.id === accountId);
            if (!account) {
                this.showStatus('Account not found', 'error');
                return;
            }

            this.currentAccount = account;
            await this.saveData();

            // Send message to content script to switch account
            const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
            if (tab && (tab.url.includes('x.com') || tab.url.includes('twitter.com'))) {
                await chrome.tabs.sendMessage(tab.id, {
                    action: 'switchAccount',
                    accountData: account
                });
            }

            this.updateUI();
            this.showStatus(`Switched to ${account.name}'s feed`, 'success');
        } catch (error) {
            console.error('Error switching account:', error);
            this.showStatus('Error switching account', 'error');
        }
    }

    async removeAccount(accountId) {
        try {
            this.savedAccounts = this.savedAccounts.filter(acc => acc.id !== accountId);
            
            if (this.currentAccount && this.currentAccount.id === accountId) {
                this.currentAccount = null;
            }
            
            await this.saveData();
            this.updateAccountList();
            this.updateUI();
            this.showStatus('Account removed', 'success');
        } catch (error) {
            console.error('Error removing account:', error);
            this.showStatus('Error removing account', 'error');
        }
    }

async switchToOwnFeed() {
    try {
        this.currentAccount = null;
        await this.saveData();

        // Get active tab
        const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });

        if (tab && (tab.url.includes("x.com") || tab.url.includes("twitter.com"))) {
            // ✅ Call the method with `this.`
            await this.sendMessageToContentScript(tab.id, { action: "switchToOwn" });
        }

        this.updateUI();
        this.showStatus('Switched back to your own feed', 'success');
    } catch (error) {
        console.error('Error switching to own feed:', error);
        this.showStatus('Error switching to own feed', 'error');
    }
}

async sendMessageToContentScript(tabId, message) {
    try {
        // Step 1: Ping to check if content script is ready
        const response = await chrome.tabs.sendMessage(tabId, { action: "ping" });
        console.log("✅ Content script is ready:", response);

        // Step 2: Send your actual message
        await chrome.tabs.sendMessage(tabId, message);
    } catch (err) {
        console.warn("❌ Content script not ready, retrying...", err);

        // Step 3: Inject it manually as a fallback
        await chrome.scripting.executeScript({
            target: { tabId },
            files: ["content.js"]
        });

        // Step 4: Give the script a short time to load
        await new Promise(resolve => setTimeout(resolve, 1000));

        // Step 5: Retry the message
        await chrome.tabs.sendMessage(tabId, message);
    }
}


    updateUI() {
        this.updateAccountList();
        
        const currentSessionDiv = document.getElementById('currentSession');
        const switchToOwnBtn = document.getElementById('switchToOwn');
        
        if (this.currentAccount) {
            currentSessionDiv.textContent = `Viewing ${this.currentAccount.name}'s feed`;
            switchToOwnBtn.classList.remove('hidden');
        } else {
            currentSessionDiv.textContent = 'Using your own feed';
            switchToOwnBtn.classList.add('hidden');
        }
    }

    showStatus(message, type) {
        const statusDiv = document.getElementById('status');
        statusDiv.textContent = message;
        statusDiv.className = `status ${type}`;
        statusDiv.classList.remove('hidden');
        
        setTimeout(() => {
            statusDiv.classList.add('hidden');
        }, 3000);
    }

    escapeHtml(text) {
        const div = document.createElement('div');
        div.textContent = text;
        return div.innerHTML;
    }
}


// Initialise popup
const popup = new XFeedViewerPopup();

// Make popup globally accessible for inline event handlers
window.popup = popup;
