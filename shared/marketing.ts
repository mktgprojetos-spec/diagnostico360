/**
 * E-mail marketing: leitura de listas (CSV) e montagem do e-mail.
 * Usado no servidor (envio) e no painel (pré-visualização).
 */

export const MKT_ORIGINS = ["clientes", "inscritos", "terceiros"] as const;
export type MktOrigin = (typeof MKT_ORIGINS)[number];
export const MKT_ORIGIN_LABEL: Record<MktOrigin, string> = {
  clientes: "Clientes e contatos",
  inscritos: "Inscritos (aceitaram receber)",
  terceiros: "Lista comprada ou de terceiros",
};

/** Envios de marketing por dia. A Brevo grátis permite 300 no total; 50 ficam para os e-mails da plataforma. */
export const DEFAULT_DAILY_LIMIT = 250;

export type ImportedContact = { email: string; name?: string; company?: string; phone?: string };

const EMAIL = /^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/;

function splitLine(line: string, separator: string) {
  const cells: string[] = [];
  let current = "";
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const char = line[i];
    if (char === '"') {
      if (quoted && line[i + 1] === '"') { current += '"'; i++; } else quoted = !quoted;
    } else if (char === separator && !quoted) { cells.push(current.trim()); current = ""; }
    else current += char;
  }
  cells.push(current.trim());
  return cells;
}

const HEADER: Record<string, keyof ImportedContact> = {
  email: "email", "e-mail": "email", mail: "email",
  nome: "name", name: "name", "nome completo": "name", responsavel: "name", "responsável": "name",
  empresa: "company", company: "company", negocio: "company", "negócio": "company",
  telefone: "phone", phone: "phone", celular: "phone", whatsapp: "phone", fone: "phone",
};

/**
 * Lê a lista colada ou exportada (CSV com vírgula, ponto e vírgula ou tabulação; ou um e-mail por linha).
 * Reconhece cabeçalhos como "nome", "email", "empresa", "telefone". Sem cabeçalho, procura o e-mail em cada linha.
 */
export function parseContactsCsv(raw: string): { contacts: ImportedContact[]; invalid: string[]; duplicates: number } {
  const lines = raw.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n").split("\n").filter(line => line.trim());
  if (lines.length === 0) return { contacts: [], invalid: [], duplicates: 0 };
  const first = lines[0];
  const separator = [";", "\t", ","].map(sep => ({ sep, count: first.split(sep).length })).sort((a, b) => b.count - a.count)[0].sep;
  const headerCells = splitLine(first, separator).map(cell => cell.toLowerCase().trim());
  const mapped = headerCells.map(cell => HEADER[cell]);
  const hasHeader = mapped.includes("email");
  const seen = new Set<string>();
  const contacts: ImportedContact[] = [];
  const invalid: string[] = [];
  let duplicates = 0;
  for (const line of hasHeader ? lines.slice(1) : lines) {
    const cells = splitLine(line, separator);
    const contact: ImportedContact = { email: "" };
    if (hasHeader) {
      mapped.forEach((key, index) => { if (key && cells[index]) contact[key] = cells[index]; });
    } else {
      const emailIndex = cells.findIndex(cell => EMAIL.test(cell));
      if (emailIndex >= 0) {
        contact.email = cells[emailIndex];
        const others = cells.filter((_, index) => index !== emailIndex && cells[index]);
        if (others[0]) contact.name = others[0];
        if (others[1]) contact.company = others[1];
        if (others[2]) contact.phone = others[2];
      }
    }
    const email = contact.email.trim().toLowerCase();
    if (!EMAIL.test(email)) { invalid.push(line.slice(0, 120)); continue; }
    if (seen.has(email)) { duplicates++; continue; }
    seen.add(email);
    contacts.push({ email, name: contact.name?.slice(0, 180), company: contact.company?.slice(0, 180), phone: contact.phone?.slice(0, 40) });
  }
  return { contacts, invalid, duplicates };
}

export function normalizeTags(raw: string | string[] | null | undefined) {
  const list = Array.isArray(raw) ? raw : (raw ?? "").split(",");
  return Array.from(new Set(list.map(tag => tag.trim().toLowerCase().replace(/\s+/g, "-")).filter(Boolean))).slice(0, 20);
}

const escapeHtml = (value: string) => value.replace(/[&<>"']/g, char => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[char]!));

export function firstNameFrom(name: string | null | undefined) {
  const first = (name ?? "").trim().split(/\s+/)[0] ?? "";
  return first ? first.charAt(0).toUpperCase() + first.slice(1).toLowerCase() : "";
}

/** Troca {{nome}} pelo primeiro nome (ou some com ele, sem deixar vírgula sobrando). */
export function personalize(text: string, name: string | null | undefined) {
  const first = firstNameFrom(name);
  return first ? text.replace(/\{\{\s*nome\s*\}\}/gi, first) : text.replace(/,?\s*\{\{\s*nome\s*\}\}/gi, "");
}

/**
 * Monta o e-mail a partir do texto escrito no painel: linha em branco separa parágrafos,
 * Enter quebra a linha, "-" no começo vira marcador e links viram clicáveis.
 */
export function renderCampaignEmail(input: {
  body: string;
  name?: string | null;
  trackLink?: (url: string) => string;
  pixelUrl?: string;
  unsubscribeUrl?: string;
}) {
  const text = personalize(input.body, input.name);
  const track = input.trackLink ?? (url => url);
  const linkify = (value: string) => escapeHtml(value).replace(/(https?:\/\/[^\s<]+[^\s<.,;:!?)])/g, url => `<a href="${escapeHtml(track(url.replace(/&amp;/g, "&")))}" style="color:#a65e3f">${url}</a>`);
  const blocks: string[] = [];
  let list: string[] = [];
  let paragraph: string[] = [];
  const flush = () => {
    if (paragraph.length) blocks.push(`<p style="margin:0 0 14px;line-height:1.6">${paragraph.map(linkify).join("<br>")}</p>`);
    if (list.length) blocks.push(`<ul style="margin:0 0 14px;padding-left:20px;line-height:1.6">${list.map(item => `<li>${linkify(item)}</li>`).join("")}</ul>`);
    paragraph = []; list = [];
  };
  for (const raw of text.split("\n")) {
    const line = raw.trimEnd();
    if (!line.trim()) { flush(); continue; }
    const bullet = line.match(/^\s*(?:[-•*–]|\d+[.)])\s+(.*)$/);
    if (bullet) { if (paragraph.length) { blocks.push(`<p style="margin:0 0 14px;line-height:1.6">${paragraph.map(linkify).join("<br>")}</p>`); paragraph = []; } list.push(bullet[1]); }
    else { if (list.length) { blocks.push(`<ul style="margin:0 0 14px;padding-left:20px;line-height:1.6">${list.map(item => `<li>${linkify(item)}</li>`).join("")}</ul>`); list = []; } paragraph.push(line); }
  }
  flush();
  const footer = input.unsubscribeUrl
    ? `<p style="margin:28px 0 0;font-size:12px;color:#8a817a;line-height:1.5">Você recebeu este e-mail de Taynara Campos · contato@taynaracampos.com.br.<br>Não quer mais receber? <a href="${escapeHtml(input.unsubscribeUrl)}" style="color:#8a817a">Descadastre-se aqui</a>.</p>`
    : "";
  const pixel = input.pixelUrl ? `<img src="${escapeHtml(input.pixelUrl)}" width="1" height="1" alt="" style="display:block;width:1px;height:1px;border:0">` : "";
  const html = `<!doctype html><html><body style="margin:0;background:#ffffff;font-family:Arial,Helvetica,sans-serif;color:#2a2622;font-size:15px"><div style="max-width:580px;margin:0 auto;padding:28px 20px">${blocks.join("")}${footer}${pixel}</div></body></html>`;
  const plain = `${text}${input.unsubscribeUrl ? `\n\n—\nNão quer mais receber? Descadastre-se: ${input.unsubscribeUrl}` : ""}`;
  return { html, text: plain };
}

/** Quantos dias o envio leva com o limite diário (o que já foi enviado hoje conta). */
export function sendingDays(total: number, dailyLimit: number, sentToday = 0) {
  if (total <= 0) return 0;
  const firstDay = Math.max(0, dailyLimit - sentToday);
  return 1 + Math.ceil(Math.max(0, total - firstDay) / dailyLimit);
}
