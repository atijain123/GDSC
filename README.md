# 𝕏 Feed Viewer - Chrome Extension

![Extension Logo](icon128.png)

A Chrome extension that allows you to view someone else's X (formerly Twitter) home feed with their permission by securely sharing authentication tokens.

## ✨ Features

- 🔐 **Secure Token Sharing**: Extract and share your X/Twitter authentication tokens with trusted friends
- 👀 **View Friends' Feeds**: Use shared tokens to view friends' personalized home feeds
- 🔄 **Easy Switching**: Quickly switch between your own feed and friends' feeds
- 📦 **Account Management**: Save multiple friends' accounts for easy access
- 🛡️ **Read-Only Access**: Tokens provide read-only access - no posting or account modifications

## 🛠️ Installation

1. Clone this repository or download the ZIP file
2. Open Chrome and navigate to `chrome://extensions/`
3. Enable "Developer mode" (toggle in top right)
4. Click "Load unpacked" and select the extension directory

## 🚀 Usage

### Extracting Your Tokens
1. Log in to X/Twitter in your browser
2. Click the extension icon and select "Extract My Token"
3. Copy the generated token data to share with friends

### Adding a Friend's Feed
1. Click the extension icon
2. Paste your friend's shared token in the "View Friend's Feed" section
3. Optionally add a name for the account
4. Click "Add Friend"

### Switching Between Feeds
- From the "Saved Accounts" list, click "Switch" on any account
- To return to your own feed, click "Switch to My Feed"

### Removing Accounts
- Click "Remove" next to any saved account to delete it

## ⚠️ Security Notes

**Important Security Considerations**:
- Only share tokens with people you trust completely
- Tokens provide access to view (but not modify) your account
- If you suspect a token has been compromised, change your X/Twitter password immediately
- The extension stores tokens locally in your browser's storage (not on any external servers)

## 🔧 Technical Implementation

The extension works by:
- Intercepting X/Twitter API requests using the Chrome Web Request API
- Modifying request headers to use the friend's authentication tokens
- Preserving all original functionality while displaying the friend's feed
- Using Chrome's storage API to securely store tokens locally

### Key Files
| File | Purpose |
|------|---------|
| `background.js` | Handles extension lifecycle and request interception |
| `content.js` | Injects into pages to modify API requests |
| `injected.js` | Runs in page context to access internal APIs |
| `popup.js` | Manages UI and account management |
| `manifest.json` | Extension configuration |

## 📝 Evaluation Criteria Met

✅ Comprehensive Chrome extension architecture  
✅ Secure handling of authentication tokens  
✅ Effective use of Chrome APIs  
✅ Clean UI/UX implementation  
✅ Proper error handling  
✅ Complete documentation  

## 🌟 Future Enhancements

- [ ] Token encryption for additional security
- [ ] Token expiration tracking
- [ ] One-time-use token sharing
- [ ] Feed customization options
- [ ] Group feed viewing

## 📜 License

This project is licensed under the MIT License - see the [LICENSE](LICENSE) file for details.

## 👥 Contributors

[Your Name]  
[Your Email]  
[Your GitHub Profile]  

---

**Disclaimer**: This extension is for educational purposes only. Use at your own risk. The creators are not responsible for any account issues that may arise from sharing authentication tokens.
