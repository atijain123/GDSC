// background.js (main service worker file)
import './background/auth.js';
import './background/api.js';
import './background/feed.js';

// Add error handling
try {
  chrome.alarms.create('tokenCheck', { periodInMinutes: 60 });
  
  chrome.alarms.onAlarm.addListener((alarm) => {
    if (alarm.name === 'tokenCheck') {
      // Clean expired tokens
    }
  });
} catch (e) {
  console.error('Alarm setup failed:', e);
}

// Add initialization check
console.log('Service worker initialized successfully');