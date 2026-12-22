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

/**
 * Endereço com a marca para os links que a cliente recebe (e-mails, convites, campanhas).
 * diagnostico.taynaracampos.com.br redireciona (302) para a hospedagem mantendo caminho e parâmetros.
 * Webhooks e retornos de pagamento continuam no endereço direto, porque o redirecionamento transforma POST em GET.
 */
export function linkUrl() {
  return (process.env.PUBLIC_LINK_URL || "https://diagnostico.taynaracampos.com.br").replace(/\/$/, "");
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

/**
 * Convite para fazer (ou terminar) o diagnóstico inicial gratuito.
 * Enviado uma única vez, automaticamente, para quem se cadastrou e ainda não enviou o diagnóstico.
 * Regras de texto: sem preço, sem prometer vídeo, rodapé só com o link para deixar de receber.
 */
export function diagnosticInviteContent(input: { name?: string | null; link: string; unsubscribeUrl: string; hasDraft: boolean }) {
  const first = firstNameOf(input.name);
  const hello = `Olá${first ? `, ${escape(first)}` : ""}!`;
  const subject = input.hasDraft ? "Seu diagnóstico está esperando por você" : "Seu negócio está travado? Descubra por onde começar";
  const preheader = input.hasDraft
    ? "Suas respostas estão salvas. Faltam poucos minutos para ver a sua prioridade nº 1."
    : "Em cerca de 5 minutos, veja como está o seu negócio em 8 dimensões e qual é a sua prioridade nº 1.";
  const cta = input.hasDraft ? "Continuar meu diagnóstico" : "Fazer meu diagnóstico inicial gratuito";
  const font = "font-family:Arial,Helvetica,sans-serif";
  const serif = "font-family:Georgia,'Times New Roman',serif";
  const p = (html: string, extra = "") => `<tr><td style="padding:16px 40px 0 40px;${font};font-size:16px;line-height:26px;color:#3b3631;${extra}">${html}</td></tr>`;
  const pains = [
    "O dia termina cheio de tarefas feitas, mas sem a sensação de ter avançado.",
    "Tudo passa por você, e qualquer pausa sua faz o negócio parar junto.",
    "Você aparece nas redes e investe em divulgação, mas os resultados não acompanham.",
    "As vendas dependem do improviso e fica difícil prever o próximo mês.",
    "As decisões são tomadas na intuição, sem números que mostrem o que está funcionando.",
  ];
  const steps: [string, string, string][] = [
    ["01", "Você responde", "24 perguntas objetivas sobre o momento real do seu negócio, em cerca de 5 minutos."],
    ["02", "Você entende", "como está o seu negócio em 8 dimensões, da clareza estratégica aos indicadores, com uma nota de 0 a 100."],
    ["03", "Você sabe por onde começar,", "com a dimensão que merece atenção primeiro e um próximo passo possível."],
  ];
  const intro = input.hasDraft
    ? `<p style="margin:0 0 14px 0">Você começou o Diagnóstico Estratégico 360º e as suas respostas estão salvas. Faltam poucos minutos para ver o resultado.</p>
<p style="margin:0 0 6px 0">Quem empreende costuma fazer de tudo um pouco, e o que faria o negócio crescer acaba ficando para depois. Talvez você se reconheça em algumas destas situações:</p>`
    : `<p style="margin:0 0 14px 0">Quem empreende costuma fazer de tudo um pouco: atende, vende, resolve, cuida das redes e ainda tenta planejar. No meio de tantas demandas, o que faria o negócio crescer acaba ficando para depois.</p>
<p style="margin:0 0 6px 0">Talvez você se reconheça em algumas destas situações:</p>`;
  const html = `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${escape(subject)}</title></head>
<body style="margin:0;padding:0;background:#faf8f5">
<div style="display:none;max-height:0;overflow:hidden">${escape(preheader)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#faf8f5"><tr><td align="center" style="padding:28px 10px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:#ffffff;border:1px solid #e8e2dc;border-radius:20px">
<tr><td style="padding:34px 40px 0 40px;${serif};font-size:20px;font-weight:bold;color:#a65e3f">Diagnóstico 360º</td></tr>
<tr><td style="padding:18px 40px 0 40px;${serif};font-size:32px;line-height:40px;font-weight:bold;color:#2a2622">Você trabalha muito, mas sente que o seu negócio <span style="color:#a65e3f">não sai do lugar?</span></td></tr>
${p(`<p style="margin:0 0 14px 0">${hello}</p>${intro}`, "padding-top:20px;")}
<tr><td style="padding:8px 40px 0 40px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0">${pains.map(item => `<tr><td style="padding:12px 16px;background:#f8f4f0;border-radius:12px;${font};font-size:15px;line-height:22px;color:#2a2622"><span style="color:#a65e3f;font-weight:bold">&#9679;&nbsp;</span>${escape(item)}</td></tr><tr><td style="height:8px;font-size:0;line-height:0">&nbsp;</td></tr>`).join("")}</table></td></tr>
${p(`<p style="margin:0 0 14px 0">Na maioria das vezes, o que falta é clareza sobre onde concentrar tempo, energia e investimento. Antes de contratar, investir em divulgação ou mudar tudo de uma vez, vale entender onde está o verdadeiro gargalo.</p><p style="margin:0">Foi para isso que criei o <strong style="color:#2a2622">Diagnóstico Estratégico 360º</strong>.</p>`)}
<tr><td style="padding:22px 40px 0 40px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f1e8e1;border-radius:16px">
<tr><td colspan="2" style="padding:20px 22px 4px 22px;${font};font-size:12px;letter-spacing:3px;font-weight:bold;color:#a65e3f">COMO A FERRAMENTA AJUDA</td></tr>
${steps.map(([n, strong, rest], i) => `<tr><td width="52" valign="top" style="padding:8px 0 ${i === 2 ? 18 : 8}px 22px;${serif};font-size:26px;font-weight:bold;color:#a65e3f">${n}</td><td valign="top" style="padding:10px 22px ${i === 2 ? 18 : 8}px 0;${font};font-size:15px;line-height:23px;color:#2a2622"><strong>${escape(strong)}</strong> ${escape(rest)}</td></tr>`).join("")}
</table></td></tr>
${p(`O resultado inicial sai na hora e é gratuito: você recebe o seu perfil, a nota geral, o mapa das 8 dimensões e a prioridade que merece a sua atenção agora.`, "padding-top:20px;")}
<tr><td align="center" style="padding:28px 40px 6px 40px"><table role="presentation" cellpadding="0" cellspacing="0"><tr><td align="center" bgcolor="#a65e3f" style="border-radius:40px"><a href="${input.link}" target="_blank" style="display:inline-block;padding:16px 34px;${font};font-size:17px;font-weight:bold;color:#ffffff;text-decoration:none;border-radius:40px">${escape(cta)} &rarr;</a></td></tr></table></td></tr>
<tr><td align="center" style="padding:4px 40px 0 40px;${font};font-size:13px;color:#706862">24 perguntas &middot; cerca de 5 minutos &middot; resultado na hora</td></tr>
${p(`Se quiser aprofundar, o relatório completo traz a matriz de prioridades, recomendações por dimensão e a minha leitura do seu resultado, explicando por onde começar. Mas o primeiro passo é simples: entender onde o seu negócio está hoje.`, "padding-top:26px;font-size:15px;")}
<tr><td style="padding:24px 40px 0 40px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#211e1b;border-radius:16px"><tr><td align="center" style="padding:24px 20px;${serif};font-size:22px;line-height:30px;font-weight:bold;color:#ffffff">Clareza para decidir,<br><span style="color:#d6967a">prioridade para agir.</span></td></tr></table></td></tr>
<tr><td style="padding:24px 40px 32px 40px;${font};font-size:15px;line-height:24px;color:#3b3631"><p style="margin:0 0 12px 0">Um abraço,</p><p style="margin:0;${serif};font-size:19px;font-weight:bold;color:#2a2622">Taynara Campos</p><p style="margin:0;font-size:13px;color:#706862">Consultora em planejamento e gestão estratégica</p><p style="margin:10px 0 0 0;font-size:13px;color:#706862">Dúvidas? É só responder este e-mail.</p></td></tr>
</table>
<p style="${font};font-size:12px;color:#8c847d;margin:18px 0 0 0"><a href="${input.unsubscribeUrl}" style="color:#8c847d">Não quero mais receber estes e-mails</a></p>
</td></tr></table></body></html>`;
  const text = `${first ? `Olá, ${first}!` : "Olá!"}

${input.hasDraft ? "Você começou o Diagnóstico Estratégico 360º e as suas respostas estão salvas. Faltam poucos minutos para ver o resultado.\n\n" : ""}Quem empreende costuma fazer de tudo um pouco, e o que faria o negócio crescer acaba ficando para depois. Talvez você se reconheça em algumas destas situações:

${pains.map(item => `- ${item}`).join("\n")}

Na maioria das vezes, o que falta é clareza sobre onde concentrar tempo, energia e investimento. Foi para isso que criei o Diagnóstico Estratégico 360º: 24 perguntas, cerca de 5 minutos e o resultado na hora, com a sua prioridade nº 1. O resultado inicial é gratuito.

${cta}: ${input.link}

Um abraço,
Taynara Campos
Consultora em planejamento e gestão estratégica

Não quero mais receber estes e-mails: ${input.unsubscribeUrl}`;
  return { subject, html, text };
}

export function sendDiagnosticInviteEmail(input: { to: string; name?: string | null; link: string; unsubscribeUrl: string; hasDraft: boolean }) {
  const { subject, html, text } = diagnosticInviteContent(input);
  return sendEmail(input.to, subject, html, text, { headers: {
    "List-Unsubscribe": `<${input.unsubscribeUrl}>`,
    "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
  } });
}
