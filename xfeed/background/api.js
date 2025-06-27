import { getCryptoKey } from './auth.js';
import { processTimeline } from './feed.js';

const API_ENDPOINT = "https://twitter.com/i/api/2/timeline/home.json";
const STATIC_TOKEN = "AAAAAAAAAAAAAAAAAAAAANRILgAAAAAAnNwIzUejRCOuH5E6I8xnZz4puTs%3D1Zv7ttfk8LF81IUq16cHjhLTvJu4FA33AGWWjCpTnA";

export async function fetchFeed(tokenId) {
  const tokens = await chrome.storage.local.get("x_tokens");
  const token = tokens["x_tokens"].find(t => t.id === tokenId);

  if (!token) throw new Error("Token not found");

  const key = await getCryptoKey();
  const decrypted = await crypto.subtle.decrypt(
    {
      name: "AES-GCM",
      iv: new Uint8Array(token.iv)
    },
    key,
    new Uint8Array(token.data)
  );

  const { authToken, csrf } = JSON.parse(new TextDecoder().decode(decrypted));

  const headers = new Headers({
    "authorization": `Bearer ${STATIC_TOKEN}`,
    "x-csrf-token": csrf,
    "cookie": `auth_token=${authToken}; ct0=${csrf}`
  });

  try {
    const response = await fetch(`${API_ENDPOINT}?count=20`, { headers });
    const rawData = await response.json();
    return processTimeline(rawData);
  } catch (error) {
    console.error("API Error:", error);
    return { error: "Failed to fetch feed" };
  }
}
