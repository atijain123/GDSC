document.addEventListener('DOMContentLoaded', () => {
    // Elements
    const accountsGrid = document.getElementById('accountsGrid');
    const addAccountBtn = document.getElementById('addAccountBtn');
    const addAccountModal = document.getElementById('addAccountModal');
    const closeModalBtn = document.getElementById('closeModal');
    const saveTokenBtn = document.getElementById('saveToken');
    const exportTokenBtn = document.getElementById('exportToken');
    const friendNameInput = document.getElementById('friend-name');
    const tokenDataInput = document.getElementById('token-data');
    const switchBtn = document.getElementById('switchAccount');
    
    // State
    let currentAccount = 'interactive';
    let friendAccounts = [];
    
    // Toggle modal
    addAccountBtn.addEventListener('click', () => {
        addAccountModal.classList.remove('hidden');
    });
    
    closeModalBtn.addEventListener('click', () => {
        addAccountModal.classList.add('hidden');
    });
    
    // Save friend token
    saveTokenBtn.addEventListener('click', async () => {
        const friendName = friendNameInput.value.trim();
        const tokenData = tokenDataInput.value.trim();
        
        if (!friendName || !tokenData) {
            alert('Please fill in all fields');
            return;
        }
        
        try {
            const parsedToken = JSON.parse(tokenData);
            await chrome.runtime.sendMessage({
                type: 'SAVE_TOKEN',
                tokenData: parsedToken,
                accountName: friendName
            });
            
            // Clear form and close modal
            friendNameInput.value = '';
            tokenDataInput.value = '';
            addAccountModal.classList.add('hidden');
            
            // Refresh accounts list
            loadFriendAccounts();
            showNotification('Friend added successfully!');
        } catch (e) {
            alert('Invalid token format: ' + e.message);
        }
    });
    
    // Export current token
    exportTokenBtn.addEventListener('click', async () => {
        const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
        const response = await chrome.tabs.sendMessage(tab.id, { type: 'EXPORT_TOKEN' });
        
        if (response && response.success) {
            tokenDataInput.value = JSON.stringify(response.tokenData, null, 2);
            showNotification('Token copied to form!');
        } else {
            showNotification('Failed to export token. Make sure you are on twitter.com or x.com', 'error');
        }
    });
    
    // Switch between interactive and read-only modes
    switchBtn.addEventListener('click', () => {
        currentAccount = currentAccount === 'interactive' ? 'readonly' : 'interactive';
        updateUI();
        showNotification(`Switched to ${currentAccount === 'interactive' ? 'Interactive' : 'Read-only'} mode`);
        
        // Send message to content script to toggle read-only mode
        chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
            chrome.tabs.sendMessage(tabs[0].id, { 
                type: "SET_READONLY", 
                enable: currentAccount === 'readonly' 
            });
        });
    });
    
    // Load friend accounts from storage
    async function loadFriendAccounts() {
        accountsGrid.innerHTML = '';
        friendAccounts = await chrome.runtime.sendMessage({ type: 'GET_TOKENS' });
        
        friendAccounts.forEach(account => {
            const accountCard = document.createElement('div');
            accountCard.className = 'account-card';
            accountCard.innerHTML = `
                <div class="card-avatar" style="background: linear-gradient(45deg, ${getRandomColor()}, ${getRandomColor()});">
                    <i class="fas fa-user-friends"></i>
                </div>
                <div class="card-name">${account.name}</div>
                <div class="card-status status-readonly">View Only</div>
            `;
            
            accountCard.addEventListener('click', () => {
                // Switch to this friend's feed
                currentAccount = 'readonly';
                updateUI();
                
                chrome.runtime.sendMessage(
                    { type: 'GET_FEED', accountId: account.id },
                    renderFeed
                );
                
                showNotification(`Viewing ${account.name}'s feed`);
            });
            
            accountsGrid.appendChild(accountCard);
        });
    }
    
    // Update UI based on current state
    function updateUI() {
        const accountInfo = document.querySelector('.account-info');
        const statusBadge = document.querySelector('.status-badge');
        
        if (currentAccount === 'interactive') {
            accountInfo.querySelector('.account-name').textContent = 'Your Interactive Account';
            statusBadge.textContent = 'Interactive Mode';
            statusBadge.className = 'status-badge status-interactive';
            switchBtn.textContent = 'Switch to Read-only';
        } else {
            accountInfo.querySelector('.account-name').textContent = 'Viewing Friend Feed';
            statusBadge.textContent = 'Read-only Mode';
            statusBadge.className = 'status-badge status-readonly';
            switchBtn.textContent = 'Switch to Interactive';
        }
    }
    
    // Show notification
    function showNotification(message, type = 'success') {
        // Remove existing notification
        const existingNotification = document.querySelector('.notification');
        if (existingNotification) existingNotification.remove();
        
        const notification = document.createElement('div');
        notification.className = `notification ${type}`;
        notification.textContent = message;
        document.body.appendChild(notification);
        
        setTimeout(() => {
            notification.classList.add('show');
            setTimeout(() => {
                notification.classList.remove('show');
                setTimeout(() => notification.remove(), 300);
            }, 3000);
        }, 10);
    }
    
    // Helper to generate random colors
    function getRandomColor() {
        const colors = ['#9146FF', '#FF46B8', '#00C2FF', '#00FFA3', '#FFD166', '#EF476F'];
        return colors[Math.floor(Math.random() * colors.length)];
    }
    
    // Initial load
    loadFriendAccounts();
    updateUI();
    
    // Add notification styles dynamically
    const style = document.createElement('style');
    style.textContent = `
        .notification {
            position: fixed;
            bottom: 20px;
            left: 50%;
            transform: translateX(-50%) translateY(100px);
            background: var(--card-bg);
            color: white;
            padding: 12px 24px;
            border-radius: 8px;
            box-shadow: 0 4px 12px rgba(0,0,0,0.2);
            z-index: 1000;
            transition: transform 0.3s ease-out;
        }
        
        .notification.show {
            transform: translateX(-50%) translateY(0);
        }
        
        .notification.success {
            border-left: 4px solid var(--success);
        }
        
        .notification.error {
            border-left: 4px solid var(--danger);
        }
    `;
    document.head.appendChild(style);
});