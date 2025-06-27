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
export function processTimeline(data) {
  if (data.error) return data;

  const tweets = Object.values(data?.globalObjects?.tweets || {});
  const users = data?.globalObjects?.users || {};

  return tweets
    .map(tweet => ({
      id: tweet.id_str,
      text: tweet.full_text,
      author: users[tweet.user_id_str]?.screen_name || "Unknown",
      avatar: users[tweet.user_id_str]?.profile_image_url_https || "",
      timestamp: new Date(tweet.created_at).getTime(),
      media: tweet.extended_entities?.media?.map(m => m.media_url_https) || [],
      likes: tweet.favorite_count,
      retweets: tweet.retweet_count
    }))
    .sort((a, b) => b.timestamp - a.timestamp);
}
