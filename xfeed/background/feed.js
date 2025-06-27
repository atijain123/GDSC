import { saveToken, getValidTokens } from './auth.js';
import { fetchFeed } from './api.js';

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.type === 'SAVE_TOKEN') {
    saveToken(message.tokenData, message.accountName)
      .then((result) => {
        console.log(`[feed.js] Token saved for ${result.name}`);
        sendResponse({ success: true });
      })
      .catch((err) => {
        console.error('Error saving token:', err);
        sendResponse({ success: false, error: err.message });
      });
    return true;
  }

  if (message.type === 'GET_TOKENS') {
    getValidTokens()
      .then(tokens => sendResponse(tokens))
      .catch(err => {
        console.error('Error fetching tokens:', err);
        sendResponse([]);
      });
    return true;
  }

  if (message.type === 'GET_FEED') {
    fetchFeed(message.accountId)
      .then(data => sendResponse(data))
      .catch(err => {
        console.error('Feed fetch error:', err);
        sendResponse({ error: 'Failed to load feed' });
      });
    return true;
  }
});
