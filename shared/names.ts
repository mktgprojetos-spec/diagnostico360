/**
 * Primeiro nome para saudações, tolerante a preenchimentos como
 * "Eu - Lívia Eduarda", "Sou a Maria", "Dra. Ana Souza" ou "  joão  ".
 */
const SKIP = new Set(["eu", "sou", "me", "chamo", "meu", "nome", "é", "e", "a", "o", "da", "de", "do", "dra", "dr", "sr", "sra", "prof", "profa"]);

export function firstNameOf(raw?: string | null) {
  if (!raw) return "";
  const words = raw.replace(/[-–—:,;|/()._]+/g, " ").split(/\s+/).map(word => word.trim()).filter(Boolean);
  const word = words.find(candidate => /\p{L}{2,}/u.test(candidate) && !SKIP.has(candidate.toLowerCase()));
  if (!word) return "";
  return word.charAt(0).toLocaleUpperCase("pt-BR") + word.slice(1).toLocaleLowerCase("pt-BR");
}
