const STORAGE_KEY = "windfall_client_key_v1";

export function getClientKey(): string {
  try {
    const existing = window.localStorage.getItem(STORAGE_KEY);
    if (existing && existing.length >= 8) return existing;
    const bytes = new Uint8Array(12);
    window.crypto.getRandomValues(bytes);
    const created = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
    window.localStorage.setItem(STORAGE_KEY, created);
    return created;
  } catch {
    return "ephemeral-client";
  }
}
