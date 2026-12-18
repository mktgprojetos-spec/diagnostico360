import type { Express, Request, Response } from "express";
import { SignJWT, jwtVerify } from "jose";
import { COOKIE_NAME, ONE_YEAR_MS } from "@shared/const";
import { getSessionCookieOptions } from "./_core/cookies";
import { ENV } from "./_core/env";
import { sdk } from "./_core/sdk";
import { accountHasProtectedData, createEmailUser, getUserById, getUsersByEmail, normalizeEmail, setEmailOptOut } from "./db";
import { appUrl, sendLoginLinkEmail, sendResumeLinkEmail } from "./email";

/*
 * Acesso por e-mail, sem login do Manus.
 * - E-mail novo: cria a conta e abre a sessão na hora (não há dados de ninguém a proteger).
 * - E-mail já cadastrado: envia um link de acesso para a caixa de entrada. Só quem tem
 *   acesso ao e-mail entra na conta e vê diagnósticos, relatórios ou pagamentos.
 */

const LINK_MINUTES = 30;
const RESEND_SECONDS = 60;
const lastSent = new Map<string, number>();

function secret() {
  if (!ENV.cookieSecret) throw new Error("MANUS_JWT_SECRET is unavailable");
  return new TextEncoder().encode(ENV.cookieSecret);
}

export function safeNext(next?: string | null) {
  return next && next.startsWith("/") && !next.startsWith("//") && !next.includes("\\") ? next : "/app";
}

async function setSession(res: Response, req: Request, openId: string, name?: string | null) {
  const token = await sdk.createSessionToken(openId, { name: name ?? "", expiresInMs: ONE_YEAR_MS });
  res.cookie(COOKIE_NAME, token, { ...getSessionCookieOptions(req), maxAge: ONE_YEAR_MS });
}

async function signLoginToken(userId: number, minutes: number = LINK_MINUTES) {
  return new SignJWT({ uid: userId, purpose: "email-login", appId: ENV.appId })
    .setProtectedHeader({ alg: "HS256", typ: "JWT" })
    .setExpirationTime(`${minutes}m`)
    .sign(secret());
}

async function readLoginToken(token: string) {
  const { payload } = await jwtVerify(token, secret(), { algorithms: ["HS256"] });
  if (payload.purpose !== "email-login" || payload.appId !== ENV.appId || typeof payload.uid !== "number") throw new Error("Link inválido.");
  return payload.uid;
}

export type StartResult = { status: "ready" } | { status: "check_email"; email: string } | { status: "wait"; seconds: number } | { status: "send_failed"; email: string };

/** Começa (ou retoma) o acesso de quem informou o e-mail. */
export async function startEmailAccess(req: Request, res: Response, currentUser: { id: number; email: string | null } | null, rawEmail: string, marketingConsent: boolean, next?: string): Promise<StartResult> {
  const email = normalizeEmail(rawEmail);
  if (currentUser?.email && normalizeEmail(currentUser.email) === email) return { status: "ready" };

  const existing = await getUsersByEmail(email);
  if (existing.length === 0) {
    const user = await createEmailUser(email, marketingConsent);
    await setSession(res, req, user.openId, user.name);
    return { status: "ready" };
  }

  // Conta criada só com o e-mail e ainda sem dados pessoais (ex.: a pessoa começou e saiu,
  // ou voltou por outro aparelho): segue direto, sem depender do link por e-mail.
  const emailOnly = existing.filter(user => user.loginMethod === "email" && user.role !== "admin");
  if (emailOnly.length === existing.length) {
    const flags = await Promise.all(existing.map(user => accountHasProtectedData(user.id)));
    if (!flags.some(Boolean)) {
      const target = existing[existing.length - 1];
      await setSession(res, req, target.openId, target.name);
      return { status: "ready" };
    }
  }

  const elapsed = (Date.now() - (lastSent.get(email) ?? 0)) / 1000;
  if (elapsed < RESEND_SECONDS) return { status: "wait", seconds: Math.ceil(RESEND_SECONDS - elapsed) };
  lastSent.set(email, Date.now());

  // Mais de uma conta com o mesmo e-mail (ex.: login antigo pelo Manus): entra na mais antiga.
  const target = existing[0];
  const token = await signLoginToken(target.id);
  const link = `${appUrl(req.get("origin"))}/api/auth/email?token=${encodeURIComponent(token)}&next=${encodeURIComponent(safeNext(next))}`;
  const sent = await sendLoginLinkEmail({ to: email, link, minutes: LINK_MINUTES });
  if (!sent) {
    lastSent.delete(email);
    return { status: "send_failed", email };
  }
  return { status: "check_email", email };
}

/** Link pessoal de acesso (entra direto na conta e abre `next`). */
export async function personalAccessLink(baseUrl: string, userId: number, next: string, days: number) {
  const token = await signLoginToken(userId, days * 24 * 60);
  return `${baseUrl}/api/auth/email?token=${encodeURIComponent(token)}&next=${encodeURIComponent(safeNext(next))}`;
}

/** Link "não quero mais receber estes e-mails" (sem prazo de validade). */
export async function optOutLink(baseUrl: string, userId: number) {
  const token = await new SignJWT({ uid: userId, purpose: "email-optout", appId: ENV.appId })
    .setProtectedHeader({ alg: "HS256", typ: "JWT" })
    .sign(secret());
  return `${baseUrl}/api/email/sair?token=${encodeURIComponent(token)}`;
}

export async function readOptOutToken(token: string) {
  const { payload } = await jwtVerify(token, secret(), { algorithms: ["HS256"] });
  if (payload.purpose !== "email-optout" || payload.appId !== ENV.appId || typeof payload.uid !== "number") throw new Error("Link inválido.");
  return payload.uid;
}

const optOutPage = (title: string, message: string) => `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${title}</title></head>
<body style="margin:0;background:#faf8f5;font-family:Arial,Helvetica,sans-serif;color:#2a2622"><div style="max-width:520px;margin:0 auto;padding:64px 24px;text-align:center">
<p style="font-family:Georgia,serif;font-size:20px;font-weight:bold;color:#a65e3f;margin:0 0 24px">Diagnóstico 360º</p>
<h1 style="font-family:Georgia,serif;font-size:28px;line-height:1.3;margin:0 0 16px">${title}</h1>
<p style="font-size:16px;line-height:1.6;color:#514943">${message}</p></div></body></html>`;

export function registerEmailAccessRoutes(app: Express) {
  // Descadastro: GET mostra a confirmação; POST atende o "cancelar inscrição" de um clique do Gmail/Outlook.
  const handleOptOut = async (req: Request, res: Response) => {
    try {
      const token = String((req.query.token ?? (req.body as { token?: string } | undefined)?.token) ?? "");
      const userId = await readOptOutToken(token);
      await setEmailOptOut(userId);
      if (req.method === "POST") return res.status(200).send("ok");
      res.status(200).type("html").send(optOutPage("Pronto, você não vai mais receber estes e-mails.", "Se mudar de ideia, o Diagnóstico Estratégico 360º continua disponível no site. Obrigada pelo seu tempo."));
    } catch (error) {
      console.warn("[EmailOptOut] Link inválido", String(error));
      if (req.method === "POST") return res.status(400).send("invalid");
      res.status(400).type("html").send(optOutPage("Não conseguimos confirmar este link.", "Responda o último e-mail que você recebeu pedindo para sair da lista, que retiramos o seu contato manualmente."));
    }
  };
  app.get("/api/email/sair", handleOptOut);
  app.post("/api/email/sair", handleOptOut);

  app.get("/api/auth/email", async (req, res) => {
    const next = safeNext(typeof req.query.next === "string" ? req.query.next : undefined);
    try {
      const userId = await readLoginToken(String(req.query.token ?? ""));
      const user = await getUserById(userId);
      if (!user) throw new Error("Conta não encontrada.");
      await setSession(res, req, user.openId, user.name);
      res.redirect(302, next);
    } catch (error) {
      console.warn("[EmailAccess] Link inválido ou expirado", String(error));
      res.redirect(302, `/entrar?expirado=1&next=${encodeURIComponent(next)}`);
    }
  });
}

/** Validade do link de "salvar e continuar depois": 7 dias. */
export const RESUME_LINK_DAYS = 7;

/** Envia para a própria pessoa um link que a leva de volta ao diagnóstico, de onde parou. */
export async function sendResumeLink(req: Request, user: { id: number; email: string | null; name?: string | null }, assessmentId: number) {
  if (!user.email) return { sent: false as const, email: null };
  const token = await signLoginToken(user.id, RESUME_LINK_DAYS * 24 * 60);
  const next = `/diagnostico?id=${assessmentId}`;
  const link = `${appUrl(req.get("origin"))}/api/auth/email?token=${encodeURIComponent(token)}&next=${encodeURIComponent(safeNext(next))}`;
  const sent = await sendResumeLinkEmail({ to: user.email, link, days: RESUME_LINK_DAYS, name: user.name });
  return { sent, email: user.email };
}
