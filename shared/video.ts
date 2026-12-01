/**
 * Converte o link do vídeo da especialista (YouTube, Google Drive, Loom ou Vimeo)
 * no endereço que pode ser exibido dentro do relatório. Retorna null se o link
 * não for de um desses serviços; nesse caso o relatório mostra um botão para abrir o vídeo.
 */
export function videoEmbedUrl(raw?: string | null): string | null {
  if (!raw) return null;
  let url: URL;
  try { url = new URL(raw.trim()); } catch { return null; }
  if (url.protocol !== "https:") return null;
  const host = url.hostname.replace(/^www\.|^m\./, "");
  if (host === "youtu.be") return youtube(url.pathname.slice(1));
  if (host === "youtube.com" || host === "youtube-nocookie.com") {
    const id = url.searchParams.get("v") ?? url.pathname.match(/^\/(?:shorts|embed|live)\/([\w-]{6,})/)?.[1];
    return youtube(id);
  }
  if (host === "drive.google.com") {
    const id = url.pathname.match(/\/file\/d\/([\w-]{10,})/)?.[1] ?? url.searchParams.get("id");
    return id && /^[\w-]+$/.test(id) ? `https://drive.google.com/file/d/${id}/preview` : null;
  }
  if (host === "loom.com") {
    const id = url.pathname.match(/^\/(?:share|embed)\/([\w]{10,})/)?.[1];
    return id ? `https://www.loom.com/embed/${id}` : null;
  }
  if (host === "vimeo.com" || host === "player.vimeo.com") {
    const id = url.pathname.match(/(\d{6,})/)?.[1];
    return id ? `https://player.vimeo.com/video/${id}` : null;
  }
  return null;
}

function youtube(id?: string | null) {
  return id && /^[\w-]{6,20}$/.test(id) ? `https://www.youtube-nocookie.com/embed/${id}?rel=0` : null;
}

export function isHttpsUrl(raw?: string | null) {
  if (!raw) return false;
  try { return new URL(raw.trim()).protocol === "https:"; } catch { return false; }
}
