document.addEventListener('DOMContentLoaded', () => {
    // Query DOM Elements
    const accountsGrid = document.getElementById('accountsGrid');
    const addAccountBtn = document.getElementById('addAccountBtn');
    const addAccountModal = document.getElementById('addAccountModal');
    const closeModalBtn = document.getElementById('closeModal');
    const saveTokenBtn = document.getElementById('saveToken');
    const exportTokenBtn = document.getElementById('exportToken');
    const friendNameInput = document.getElementById('friend-name');
    const tokenDataInput = document.getElementById('token-data');
    const switchBtn = document.getElementById('switchAccount');

    if (!accountsGrid || !addAccountBtn || !addAccountModal || !closeModalBtn || !saveTokenBtn || !exportTokenBtn || !friendNameInput || !tokenDataInput || !switchBtn) {
        console.error('Popup: Missing one or more required DOM elements.');
        return;
    }

    // State
    let currentAccount = 'interactive';
    let friendAccounts = [];

    // Modal open/close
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
            showNotification('Please fill in all fields.', 'error');
            return;
        }

        try {
            const parsedToken = JSON.parse(tokenData);
            await chrome.runtime.sendMessage({
                type: 'SAVE_TOKEN',
                tokenData: parsedToken,
                accountName: friendName
            });

            // Reset form and hide modal
            friendNameInput.value = '';
            tokenDataInput.value = '';
            addAccountModal.classList.add('hidden');

            loadFriendAccounts();
            showNotification('Friend added successfully!');
        } catch (e) {
            showNotification('Invalid token format: ' + e.message, 'error');
        }
    });

    // Export current token
    exportTokenBtn.addEventListener('click', async () => {
        try {
            const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
            const response = await chrome.tabs.sendMessage(tab.id, { type: 'EXPORT_TOKEN' });

            if (response?.success) {
                tokenDataInput.value = JSON.stringify(response.tokenData, null, 2);
                showNotification('Token copied to form!');
            } else {
                showNotification('Failed to export token. Make sure you are on twitter.com or x.com.', 'error');
            }
        } catch (err) {
            console.error('Export token error:', err);
            showNotification('Error exporting token.', 'error');
        }
    });

    // Switch mode
    switchBtn.addEventListener('click', () => {
        currentAccount = currentAccount === 'interactive' ? 'readonly' : 'interactive';
        updateUI();
        showNotification(`Switched to ${currentAccount === 'interactive' ? 'Interactive' : 'Read-only'} mode`);

        chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
            if (tabs[0]?.id) {
                chrome.tabs.sendMessage(tabs[0].id, {
                    type: "SET_READONLY",
                    enable: currentAccount === 'readonly'
                });
            }
        });
    });

    // Load saved friend accounts
    async function loadFriendAccounts() {
        accountsGrid.innerHTML = '';
        try {
            friendAccounts = await chrome.runtime.sendMessage({ type: 'GET_TOKENS' }) || [];

            friendAccounts.forEach(account => {
                const card = document.createElement('div');
                card.className = 'account-card';
                card.innerHTML = `
                    <div class="card-avatar" style="background: linear-gradient(45deg, ${getRandomColor()}, ${getRandomColor()});">
                        <i class="fas fa-user-friends"></i>
                    </div>
                    <div class="card-name">${account.name}</div>
                    <div class="card-status status-readonly">View Only</div>
                `;

                card.addEventListener('click', () => {
                    currentAccount = 'readonly';
                    updateUI();
                    chrome.runtime.sendMessage(
                        { type: 'GET_FEED', accountId: account.id },
                        renderFeed
                    );
                    showNotification(`Viewing ${account.name}'s feed`);
                });

                accountsGrid.appendChild(card);
            });
        } catch (err) {
            console.error('Failed to load friend accounts:', err);
        }
    }

    // UI update for mode switch
    function updateUI() {
        const accountInfo = document.querySelector('.account-info');
        const statusBadge = document.querySelector('.status-badge');

        if (!accountInfo || !statusBadge) return;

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

    // Notification toast
    function showNotification(message, type = 'success') {
        const existing = document.querySelector('.notification');
        if (existing) existing.remove();

        const note = document.createElement('div');
        note.className = `notification ${type}`;
        note.textContent = message;
        document.body.appendChild(note);

        setTimeout(() => {
            note.classList.add('show');
            setTimeout(() => {
                note.classList.remove('show');
                setTimeout(() => note.remove(), 300);
            }, 3000);
        }, 10);
    }

    // Generate random colors for avatars
    function getRandomColor() {
        const palette = ['#9146FF', '#FF46B8', '#00C2FF', '#00FFA3', '#FFD166', '#EF476F'];
        return palette[Math.floor(Math.random() * palette.length)];
    }

    // Load on startup
    loadFriendAccounts();
    updateUI();

    // Dynamic notification styles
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
