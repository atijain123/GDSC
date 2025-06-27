export const TOKEN_STORE = "x_tokens";
const CRYPTO_KEY = "aes_key";

export async function getCryptoKey() {
  let { [CRYPTO_KEY]: key } = await chrome.storage.local.get(CRYPTO_KEY);

  if (!key) {
    key = await crypto.subtle.generateKey(
      { name: "AES-GCM", length: 256 },
      true,
      ["encrypt", "decrypt"]
    );
    const exported = await crypto.subtle.exportKey("jwk", key);
    await chrome.storage.local.set({ [CRYPTO_KEY]: exported });
  } else {
    key = await crypto.subtle.importKey(
      "jwk",
      key,
      { name: "AES-GCM" },
      true,
      ["encrypt", "decrypt"]
    );
  }
  return key;
}

export async function saveToken(tokenData, accountName) {
  const key = await getCryptoKey();
  const encoder = new TextEncoder();
  const iv = crypto.getRandomValues(new Uint8Array(12));

  const encrypted = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv },
    key,
    encoder.encode(JSON.stringify(tokenData))
  );

  const tokenRecord = {
    id: `token_${Date.now()}`,
    name: accountName,
    iv: Array.from(iv),
    data: Array.from(new Uint8Array(encrypted)),
    created: Date.now(),
    expires: Date.now() + 30 * 24 * 60 * 60 * 1000
  };

  const tokens = await getTokenStore();
  tokens.push(tokenRecord);
  await chrome.storage.local.set({ [TOKEN_STORE]: tokens });

  return { id: tokenRecord.id, name: accountName };
}

export async function getValidTokens() {
  const tokens = await getTokenStore();
  const now = Date.now();

  return tokens.filter(token => token.expires > now)
               .map(({ id, name, created, expires }) => ({ id, name, created, expires }));
}

export async function exportCurrentToken() {
  return new Promise((resolve) => {
    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
      chrome.tabs.sendMessage(tabs[0].id, { type: "EXPORT_TOKEN" }, resolve);
    });
  });
}

async function getTokenStore() {
  const { [TOKEN_STORE]: tokens = [] } = await chrome.storage.local.get(TOKEN_STORE);
  return tokens;
}
