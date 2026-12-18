import nodemailer from "nodemailer";
import { REVIEW_SLA_HOURS } from "@shared/product";
import { firstNameOf } from "@shared/names";

/**
 * Envio de e-mail independente da plataforma de hospedagem.
 * Funciona com qualquer provedor SMTP (Gmail/Google Workspace, Hostinger, Zoho, Resend, Brevo…).
 *
 * Variáveis de ambiente:
 *   SMTP_HOST, SMTP_PORT (465 = SSL, 587 = STARTTLS), SMTP_USER, SMTP_PASS
 *   EMAIL_FROM                 ex.: "Taynara Campos <contato@seudominio.com.br>"
 *   OWNER_NOTIFICATION_EMAIL   e-mail que recebe os avisos internos (pagamentos)
 *   PUBLIC_APP_URL             ex.: https://diagnostico360.com.br (usado nos links dos e-mails)
 */
const env = {
  get host() { return process.env.SMTP_HOST ?? ""; },
  get port() { return Number(process.env.SMTP_PORT ?? 587); },
  get user() { return process.env.SMTP_USER ?? ""; },
  get pass() { return process.env.SMTP_PASS ?? ""; },
  get from() { return process.env.EMAIL_FROM ?? process.env.SMTP_USER ?? ""; },
  get ownerEmail() { return process.env.OWNER_NOTIFICATION_EMAIL ?? ""; },
  get appUrl() { return (process.env.PUBLIC_APP_URL ?? "").replace(/\/$/, ""); },
};

export function isEmailConfigured() {
  return Boolean(env.host && env.user && env.pass && env.from);
}

let transporter: nodemailer.Transporter | null = null;
function getTransporter() {
  if (!transporter) {
    transporter = nodemailer.createTransport({
      host: env.host,
      port: env.port,
      secure: env.port === 465,
      auth: { user: env.user, pass: env.pass.replace(/\s+/g, "") },
      connectionTimeout: 15000,
      greetingTimeout: 15000,
      socketTimeout: 20000,
    });
  }
  return transporter;
}

let lastError: string | null = null;
/** Motivo da última falha de envio (sem dados sensíveis), para diagnóstico no painel admin. */
export function lastEmailError() { return lastError; }

function describeError(error: unknown) {
  const e = error as { code?: string; responseCode?: number; command?: string; message?: string };
  const parts = [e.code, e.responseCode ? `SMTP ${e.responseCode}` : null, e.command, e.message].filter(Boolean);
  return parts.join(" · ").replace(env.pass, "***").slice(0, 400) || "erro desconhecido";
}

/** Envia um e-mail. Nunca lança erro: retorna false se não estiver configurado ou se falhar. */
export async function sendEmail(to: string, subject: string, html: string, text: string, options: { headers?: Record<string, string> } = {}) {
  if (!isEmailConfigured()) {
    lastError = "SMTP não configurado (faltam SMTP_HOST, SMTP_USER, SMTP_PASS ou EMAIL_FROM).";
    console.warn("[Email] SMTP não configurado; e-mail não enviado:", subject);
    return false;
  }
  try {
    await getTransporter().sendMail({ from: env.from, to, subject, html, text, headers: options.headers });
    lastError = null;
    return true;
  } catch (error) {
    lastError = describeError(error);
    transporter = null;
    console.error("[Email] Falha ao enviar:", subject, error);
    return false;
  }
}

/** Diagnóstico do envio: tenta mandar uma mensagem de teste e devolve o motivo se falhar. */
export async function sendTestEmail(to: string) {
  const config = { host: env.host || null, port: env.port, user: env.user || null, from: env.from || null, hasPassword: Boolean(env.pass), appUrl: env.appUrl || null };
  const ok = await sendEmail(to, "Teste de e-mail · Diagnóstico Estratégico 360º", "<p>Se você recebeu esta mensagem, o envio automático de e-mails está funcionando.</p>", "Se você recebeu esta mensagem, o envio automático de e-mails está funcionando.");
  return { ok, error: ok ? null : lastError, config };
}

export function appUrl(fallbackOrigin?: string | null) {
  return env.appUrl || (fallbackOrigin ?? "").replace(/\/$/, "");
}

const escape = (value: string) => value.replace(/[&<>"']/g, char => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[char]!));

function layout(title: string, body: string, cta?: { label: string; url: string }) {
  return `<!doctype html><html><body style="margin:0;background:#faf8f5;font-family:Arial,Helvetica,sans-serif;color:#2a2622">
<div style="max-width:560px;margin:0 auto;padding:32px 20px">
<p style="font-size:11px;font-weight:bold;letter-spacing:2px;text-transform:uppercase;color:#a65e3f">Diagnóstico Estratégico 360º</p>
<h1 style="font-family:Georgia,serif;font-weight:normal;font-size:26px;line-height:1.25">${escape(title)}</h1>
<div style="font-size:15px;line-height:1.7;color:#514943">${body}</div>
${cta ? `<p style="margin:28px 0"><a href="${cta.url}" style="background:#a65e3f;color:#fff;text-decoration:none;padding:12px 22px;border-radius:999px;font-weight:bold;font-size:14px">${escape(cta.label)}</a></p>` : ""}
<p style="font-size:12px;color:#776e68;border-top:1px solid #e8e3de;padding-top:16px;margin-top:32px">Este é um e-mail automático do Diagnóstico Estratégico 360º.</p>
</div></body></html>`;
}

/** E-mail de acompanhamento escrito pela administradora no painel (texto simples; links viram clicáveis). */
export function sendFollowUpEmail(input: { to: string; subject: string; text: string }) {
  const body = input.text.split(/\n{2,}/).map(paragraph => `<p>${escape(paragraph).replace(/\n/g, "<br>").replace(/(https?:\/\/[^\s<]+)/g, url => `<a href="${url}" style="color:#a65e3f">${url}</a>`)}</p>`).join("");
  const html = layout(input.subject, body).replace("Este é um e-mail automático do Diagnóstico Estratégico 360º.", "Taynara Campos · Diagnóstico Estratégico 360º · Responda este e-mail se quiser falar comigo.");
  return sendEmail(input.to, input.subject, html, input.text);
}

/** E-mail para o cliente quando o relatório é aprovado. */
export function sendReportReleasedEmail(input: { to: string; responsibleName?: string | null; assessmentId: number; baseUrl: string; hasVideo?: boolean }) {
  const reportUrl = `${input.baseUrl}/relatorio/${input.assessmentId}`;
  const firstName = firstNameOf(input.responsibleName);
  const greeting = firstName ? `Olá, ${escape(firstName)}!` : "Olá!";
  const subject = "Relatório Diagnóstico 360º";
  const html = layout("Seu relatório final está liberado.", `
<p>${greeting}</p>
<p>A revisão do seu Diagnóstico Estratégico 360º foi concluída. Conferimos a coerência entre suas respostas, o contexto informado e as prioridades sugeridas, e o relatório final já está disponível na sua área.</p>
${input.hasVideo ? "<p><strong>Gravei a leitura especializada do seu diagnóstico em vídeo.</strong> Ela está logo no início do relatório e fica salva na sua área para você rever quando quiser.</p>" : ""}
<p>Uma sugestão: leia o relatório com calma e reserve um momento para discutir as perguntas estratégicas do final com quem participa das decisões do negócio. É ali que a análise começa a virar decisão.</p>`, { label: "Ver meu relatório", url: reportUrl });
  const text = `${greeting}\n\nA revisão do seu Diagnóstico Estratégico 360º foi concluída e o relatório final já está liberado:\n${reportUrl}\n${input.hasVideo ? "\nGravei a leitura especializada do seu diagnóstico em vídeo. Ela está no início do relatório.\n" : ""}`;
  return sendEmail(input.to, subject, html, text);
}

/** Aviso interno para a responsável quando um pagamento (ou cupom) é confirmado. */
export function sendPaymentReceivedOwnerEmail(input: {
  assessmentId?: number;
  companyName?: string | null;
  responsibleName?: string | null;
  sector?: string | null;
  paymentId?: string | null;
  baseUrl: string;
}) {
  if (!env.ownerEmail) {
    console.warn("[Email] OWNER_NOTIFICATION_EMAIL não configurado; aviso interno não enviado.");
    return Promise.resolve(false);
  }
  const deadline = new Date(Date.now() + REVIEW_SLA_HOURS * 3600000).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
  // Título fixo para deixar clara a origem; o prazo evita que o Gmail agrupe clientes diferentes na mesma conversa.
  const subject = `Relatório Diagnóstico para aprovação · aprovar até ${deadline}`;
  const origin = input.paymentId?.startsWith("cupom:") ? `Cupom ${input.paymentId.slice(6)}` : "Pagamento confirmado pelo Mercado Pago";
  const rows: [string, string][] = [
    ["Empresa (como o cliente digitou)", input.companyName?.trim() || "não informado"],
    ["Responsável", input.responsibleName?.trim() || "não informado"],
    ["Setor", input.sector?.trim() || "não informado"],
    ["Liberação", origin],
    ["Prazo para aprovar", `${deadline} (${REVIEW_SLA_HOURS}h)`],
  ];
  const table = `<table style="width:100%;border-collapse:collapse;margin:8px 0 4px">${rows.map(([k, v]) => `<tr><td style="padding:6px 12px 6px 0;color:#776e68;font-size:14px;vertical-align:top;white-space:nowrap">${escape(k)}</td><td style="padding:6px 0;font-size:14px;font-weight:600">${escape(v)}</td></tr>`).join("")}</table>`;
  const reviewUrl = input.baseUrl && input.assessmentId ? `${input.baseUrl}/relatorio/${input.assessmentId}?revisao=1` : input.baseUrl ? `${input.baseUrl}/admin` : "";
  const html = layout("Relatório Diagnóstico para aprovação", `
<p>Um novo diagnóstico está pronto para sua análise. O cliente está vendo a tela de revisão final até você aprovar.</p>
${table}
${input.baseUrl ? `<p style="font-size:13px;color:#776e68">Também disponível no <a href="${input.baseUrl}/admin" style="color:#a65e3f">painel administrativo</a>.</p>` : ""}`, reviewUrl ? { label: "Abrir relatório para análise", url: reviewUrl } : undefined);
  const text = `Relatório Diagnóstico para aprovação\n\n${rows.map(([k, v]) => `${k}: ${v}`).join("\n")}\n\nAbrir relatório: ${reviewUrl}`;
  return sendEmail(env.ownerEmail, subject, html, text);
}

/** Aviso interno: um Planejamento Estratégico Inteligente foi contratado e liberado. */
export function sendPlanPaidOwnerEmail(input: { planId: number; companyName?: string | null; periodLabel: string; priceLabel: string; paymentId?: string | null; baseUrl: string; next?: string }) {
  if (!env.ownerEmail) return Promise.resolve(false);
  const subject = `Planejamento ${input.periodLabel} contratado · ${input.companyName?.trim() || "cliente"}`;
  const rows: [string, string][] = [
    ["Empresa", input.companyName?.trim() || "não informado"],
    ["Prazo contratado", input.periodLabel],
    ["Valor", input.priceLabel],
    ["Pagamento", input.paymentId ? `Mercado Pago nº ${input.paymentId}` : "registrado"],
  ];
  const table = `<table style="width:100%;border-collapse:collapse;margin:8px 0 4px">${rows.map(([k, v]) => `<tr><td style="padding:6px 12px 6px 0;color:#776e68;font-size:14px;white-space:nowrap">${escape(k)}</td><td style="padding:6px 0;font-size:14px;font-weight:600">${escape(v)}</td></tr>`).join("")}</table>`;
  const url = input.baseUrl ? `${input.baseUrl}/admin/planejamento/${input.planId}` : "";
  const next = input.next ?? "O planejamento já está liberado para você construir.";
  const html = layout("Planejamento contratado", `<p>O pagamento foi confirmado. ${escape(next)}</p>${table}${url ? `<p><a href="${url}">Abrir o planejamento</a></p>` : ""}`);
  const text = `Planejamento ${input.periodLabel} contratado. ${next}\n${rows.map(([k, v]) => `${k}: ${v}`).join("\n")}\n${url}`;
  return sendEmail(env.ownerEmail, subject, html, text);
}

/** Aviso interno: o cliente respondeu à sugestão de ajuste de prazo (ou pagou o upgrade). */
export function sendPlanAdjustmentOwnerEmail(input: { planId: number; companyName?: string | null; title: string; summary: string; baseUrl: string }) {
  if (!env.ownerEmail) return Promise.resolve(false);
  const subject = `${input.title} · ${input.companyName?.trim() || "cliente"}`;
  const url = input.baseUrl ? `${input.baseUrl}/admin/planejamento/${input.planId}#contratacao` : "";
  const html = layout(input.title, `<p>${escape(input.summary)}</p>${url ? `<p><a href="${url}">Abrir a contratação do planejamento</a></p>` : ""}`);
  return sendEmail(env.ownerEmail, subject, html, `${input.title}\n${input.summary}\n${url}`);
}

/** Aviso interno: pagamento aprovado no Mercado Pago, mas não liberado (cupom do Mercado Pago ou valor abaixo do preço). */
export function sendPaymentHeldOwnerEmail(input: { product: string; reference: string; paymentId: string; reason: string; amountLabel: string; baseUrl: string; adminPath: string }) {
  if (!env.ownerEmail) return Promise.resolve(false);
  const subject = `Pagamento não liberado · ${input.product} · Mercado Pago nº ${input.paymentId}`;
  const rows: [string, string][] = [
    ["Produto", input.product],
    ["Referência", input.reference],
    ["Pagamento", `Mercado Pago nº ${input.paymentId}`],
    ["Valores", input.amountLabel],
    ["Motivo", input.reason],
  ];
  const table = `<table style="width:100%;border-collapse:collapse;margin:8px 0 4px">${rows.map(([k, v]) => `<tr><td style="padding:6px 12px 6px 0;color:#776e68;font-size:14px;white-space:nowrap;vertical-align:top">${escape(k)}</td><td style="padding:6px 0;font-size:14px;font-weight:600">${escape(v)}</td></tr>`).join("")}</table>`;
  const url = input.baseUrl ? `${input.baseUrl}${input.adminPath}` : "";
  const html = layout("Pagamento não liberado automaticamente", `<p>O Mercado Pago aprovou um pagamento, mas a plataforma não liberou o acesso porque ele não segue as suas regras de preço. Confira no Mercado Pago e decida: liberar manualmente pelo painel ou devolver o valor.</p>${table}${url ? `<p><a href="${url}">Abrir no painel</a></p>` : ""}`);
  const text = `Pagamento não liberado automaticamente.\n${rows.map(([k, v]) => `${k}: ${v}`).join("\n")}\n${url}`;
  return sendEmail(env.ownerEmail, subject, html, text);
}

/** Link de acesso para quem já tem cadastro e voltou pelo e-mail. */
export function sendResumeLinkEmail(input: { to: string; link: string; days: number; name?: string | null }) {
  const first = firstNameOf(input.name);
  const html = layout("Continue de onde parou", `
<p>Olá${first ? `, ${escape(first)}` : ""}!</p>
<p>Suas respostas do Diagnóstico Estratégico 360º estão salvas. Quando quiser continuar, é só clicar no botão abaixo: você volta direto para a etapa em que parou. O link vale por ${input.days} dias.</p>
<p style="font-size:13px;color:#776e68">Depois desse prazo, entre pelo site com este mesmo e-mail que enviamos um novo link.</p>`, { label: "Continuar meu diagnóstico", url: input.link });
  const text = `Olá${first ? `, ${first}` : ""}!\n\nSuas respostas do Diagnóstico Estratégico 360º estão salvas. Para continuar de onde parou, abra este link (vale por ${input.days} dias):\n${input.link}`;
  return sendEmail(input.to, "Continue seu Diagnóstico Estratégico 360º", html, text);
}

export function sendLoginLinkEmail(input: { to: string; link: string; minutes: number }) {
  const html = layout("Seu link de acesso", `
<p>Olá!</p>
<p>Recebemos um pedido para acessar o seu Diagnóstico Estratégico 360º com este e-mail. Clique no botão abaixo para entrar. O link vale por ${input.minutes} minutos.</p>
<p style="font-size:13px;color:#776e68">Se não foi você, é só ignorar esta mensagem. Ninguém entra na sua conta sem este link.</p>`, { label: "Acessar meu diagnóstico", url: input.link });
  const text = `Olá!\n\nPara acessar o seu Diagnóstico Estratégico 360º, abra este link (vale por ${input.minutes} minutos):\n${input.link}\n\nSe não foi você, ignore esta mensagem.`;
  return sendEmail(input.to, "Seu acesso ao Diagnóstico Estratégico 360º", html, text);
}
