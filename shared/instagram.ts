/**
 * Aceita o Instagram do jeito que a pessoa digitar (@perfil, perfil, instagram.com/perfil ou o link completo)
 * e devolve o link https://instagram.com/perfil. Outros links começando com http(s) ficam como estão.
 */
export function normalizeInstagram(raw: string | null | undefined): string {
  const value = (raw ?? "").trim();
  if (!value) return "";
  if (/^https?:\/\//i.test(value) && !/instagram\.com/i.test(value)) return value;
  const handle = value
    .replace(/^https?:\/\//i, "")
    .replace(/^(www\.)?instagram\.com\//i, "")
    .replace(/^@/, "")
    .split(/[/?#\s]/)[0];
  return /^[A-Za-z0-9._]{1,30}$/.test(handle) ? `https://instagram.com/${handle}` : value;
}

export function instagramHandle(url: string | null | undefined) {
  const match = (url ?? "").match(/instagram\.com\/([A-Za-z0-9._]+)/i);
  return match ? `@${match[1]}` : (url ?? "");
}
