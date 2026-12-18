import { and, desc, eq, isNotNull, isNull, sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/mysql2";
import { assessmentAnswers, assessmentReviews, assessments, companies, InsertUser, leadContacts, mktContacts, planAiRuns, planSources, strategicPlans, stripeEvents, users } from "../drizzle/schema";
import { ENV } from './_core/env';

let _db: ReturnType<typeof drizzle> | null = null;

export async function getDb() {
  if (!_db && process.env.DATABASE_URL) {
    try {
      _db = drizzle(process.env.DATABASE_URL);
    } catch (error) {
      console.warn("[Database] Failed to connect:", error);
      _db = null;
    }
  }
  return _db;
}

/** E-mails com acesso de administradora, definidos no secret ADMIN_EMAILS (separados por vírgula). */
export function isConfiguredAdminEmail(email: string | null | undefined) {
  if (!email) return false;
  const allowed = (process.env.ADMIN_EMAILS ?? "").split(",").map(item => item.trim().toLowerCase()).filter(Boolean);
  return allowed.includes(email.trim().toLowerCase());
}

export async function upsertUser(user: InsertUser): Promise<void> {
  if (!user.openId) throw new Error("User openId is required for upsert");
  const db = await getDb();
  if (!db) throw new Error("Database is not available");
  const values: InsertUser = { openId: user.openId };
  const updateSet: Record<string, unknown> = {};
  const textFields = ["name", "email", "loginMethod"] as const;
  for (const field of textFields) {
    if (user[field] !== undefined) {
      values[field] = user[field] ?? null;
      updateSet[field] = user[field] ?? null;
    }
  }
  if (user.lastSignedIn !== undefined) {
    values.lastSignedIn = user.lastSignedIn;
    updateSet.lastSignedIn = user.lastSignedIn;
  }
  if (user.role !== undefined) {
    values.role = user.role;
    updateSet.role = user.role;
  } else if (user.openId === ENV.ownerOpenId || isConfiguredAdminEmail(user.email)) {
    values.role = 'admin';
    updateSet.role = 'admin';
  }
  if (!values.lastSignedIn) values.lastSignedIn = new Date();
  if (Object.keys(updateSet).length === 0) updateSet.lastSignedIn = new Date();
  await db.insert(users).values(values).onDuplicateKeyUpdate({ set: updateSet });
}

export async function getUserByOpenId(openId: string) {
  const db = await getDb();
  if (!db) return undefined;
  const result = await db.select().from(users).where(eq(users.openId, openId)).limit(1);
  return result.length > 0 ? result[0] : undefined;
}

export async function getUserById(userId: number) {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");
  const result = await db.select().from(users).where(eq(users.id, userId)).limit(1);
  return result[0] ?? null;
}

export async function getCompanyForUser(userId: number) {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");
  const result = await db.select().from(companies).where(eq(companies.userId, userId)).orderBy(desc(companies.updatedAt)).limit(1);
  return result[0] ?? null;
}

export async function getCompanyById(companyId: number) {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");
  const result = await db.select().from(companies).where(eq(companies.id, companyId)).limit(1);
  return result[0] ?? null;
}

export async function saveCompany(userId: number, input: Omit<typeof companies.$inferInsert, "userId" | "id" | "createdAt" | "updatedAt">) {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");
  const existing = await getCompanyForUser(userId);
  if (existing) {
    await db.update(companies).set({ ...input, updatedAt: new Date() }).where(and(eq(companies.id, existing.id), eq(companies.userId, userId)));
    return { ...existing, ...input };
  }
  const result = await db.insert(companies).values({ ...input, userId });
  const insertedId = Number(result[0].insertId);
  const created = await db.select().from(companies).where(eq(companies.id, insertedId)).limit(1);
  return created[0];
}

export async function createAssessment(userId: number, companyId: number, version: string) {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");
  const result = await db.insert(assessments).values({ userId, companyId, version, status: "draft", currentStep: 0 });
  const id = Number(result[0].insertId);
  const created = await db.select().from(assessments).where(eq(assessments.id, id)).limit(1);
  return created[0];
}

export async function getAssessmentForUser(assessmentId: number, userId: number) {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");
  const result = await db.select().from(assessments).where(and(eq(assessments.id, assessmentId), eq(assessments.userId, userId))).limit(1);
  return result[0] ?? null;
}

export async function getAssessmentById(assessmentId: number) {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");
  const result = await db.select().from(assessments).where(eq(assessments.id, assessmentId)).limit(1);
  return result[0] ?? null;
}

export async function setCheckoutSession(assessmentId: number, sessionId: string) {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");
  await db.update(assessments).set({ stripeCheckoutSessionId: sessionId, updatedAt: new Date() }).where(eq(assessments.id, assessmentId));
}

/** Marca como pago uma única vez. Retorna true apenas na primeira confirmação. */
export async function markAssessmentPaid(assessmentId: number, paymentIntentId: string | null) {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");
  const current = await getAssessmentById(assessmentId);
  if (!current || current.paymentStatus === "paid") return false;
  await db.update(assessments).set({ paymentStatus: "paid", stripePaymentIntentId: paymentIntentId, paidAt: new Date(), updatedAt: new Date() }).where(eq(assessments.id, assessmentId));
  return true;
}

export async function recordStripeEvent(eventId: string, type: string) {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");
  const existing = await db.select({ id: stripeEvents.id }).from(stripeEvents).where(eq(stripeEvents.id, eventId)).limit(1);
  if (existing.length > 0) return false;
  await db.insert(stripeEvents).values({ id: eventId, type });
  return true;
}

export async function getAnswers(assessmentId: number) {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");
  return db.select().from(assessmentAnswers).where(eq(assessmentAnswers.assessmentId, assessmentId));
}

export async function saveAnswers(assessmentId: number, answers: Record<string, number | null>, currentStep: number, status: "draft" | "submitted", context?: { contextMoments: string[]; contextChallenge: string; contextExpectation: string }, version?: string) {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");
  await db.delete(assessmentAnswers).where(eq(assessmentAnswers.assessmentId, assessmentId));
  const rows = Object.entries(answers).map(([questionId, value]) => ({ assessmentId, questionId, value }));
  if (rows.length) await db.insert(assessmentAnswers).values(rows);
  const { calculateDiagnostic } = await import("./diagnostic");
  const result = calculateDiagnostic(answers, version);
  await db.update(assessments).set({
    currentStep,
    status,
    overallScore: result.overallScore,
    confidence: result.confidence,
    ...(context ? { contextMoments: JSON.stringify(context.contextMoments), contextChallenge: context.contextChallenge, contextExpectation: context.contextExpectation } : {}),
    submittedAt: status === "submitted" ? new Date() : undefined,
    updatedAt: new Date(),
  }).where(eq(assessments.id, assessmentId));
  return result;
}

export async function getAssessmentsForUser(userId: number) {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");
  return db.select().from(assessments).where(eq(assessments.userId, userId)).orderBy(desc(assessments.updatedAt));
}

export async function getLatestSubmittedAssessment(userId: number) {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");
  const result = await db.select().from(assessments).where(and(eq(assessments.userId, userId), isNotNull(assessments.submittedAt))).orderBy(desc(assessments.submittedAt)).limit(1);
  return result[0] ?? null;
}

export async function addReview(assessmentId: number, reviewerId: number, status: "needs_review" | "approved", note: string | null) {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");
  await db.insert(assessmentReviews).values({ assessmentId, reviewerId, status, note });
  await db.update(assessments).set({ status: status === "approved" ? "approved" : "in_review", updatedAt: new Date() }).where(eq(assessments.id, assessmentId));
}

export async function setAssessmentTest(assessmentId: number, isTest: boolean) {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");
  await db.update(assessments).set({ isTest }).where(eq(assessments.id, assessmentId));
}

export async function setReportEdits(assessmentId: number, edits: string | null) {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");
  await db.update(assessments).set({ reportEdits: edits }).where(eq(assessments.id, assessmentId));
}

/** Exclui definitivamente um diagnóstico (respostas, revisões e o próprio registro). */
export async function deleteAssessment(assessmentId: number) {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");
  await db.delete(assessmentAnswers).where(eq(assessmentAnswers.assessmentId, assessmentId));
  await db.delete(assessmentReviews).where(eq(assessmentReviews.assessmentId, assessmentId));
  await db.delete(assessments).where(eq(assessments.id, assessmentId));
}

export async function setAssessmentStatus(assessmentId: number, status: "submitted" | "in_review" | "approved") {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");
  await db.update(assessments).set({ status, updatedAt: new Date() }).where(eq(assessments.id, assessmentId));
}

export function normalizeEmail(email: string) {
  return email.trim().toLowerCase();
}

/** Usuários com o e-mail informado, do mais antigo para o mais recente. */
export async function getUsersByEmail(email: string) {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");
  return db.select().from(users).where(eq(users.email, normalizeEmail(email))).orderBy(users.id);
}

/**
 * Cria uma conta a partir só do e-mail (sem login do Manus). Sempre com papel "user":
 * o acesso de administradora nunca é concedido a um e-mail que não foi confirmado.
 */
export async function createEmailUser(email: string, marketingConsent: boolean) {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");
  const { randomUUID } = await import("node:crypto");
  const openId = `email_${randomUUID()}`;
  const now = new Date();
  await db.insert(users).values({ openId, email: normalizeEmail(email), loginMethod: "email", role: "user", lastSignedIn: now, marketingConsent, marketingConsentAt: marketingConsent ? now : null });
  const created = await getUserByOpenId(openId);
  if (!created) throw new Error("Falha ao criar a conta.");
  return created;
}

/**
 * A conta ainda não guarda nada pessoal a proteger: nenhum diagnóstico enviado ou pago
 * e nenhum telefone ou nome de empresa cadastrado. Nesse caso, quem informa o e-mail
 * pode continuar direto, como se fosse uma conta nova.
 */
export async function accountHasProtectedData(userId: number) {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");
  const owned = await db.select({ status: assessments.status, paymentStatus: assessments.paymentStatus }).from(assessments).where(eq(assessments.userId, userId));
  if (owned.some(row => row.status !== "draft" || row.paymentStatus !== "pending")) return true;
  const company = await getCompanyForUser(userId);
  return Boolean(company && (company.phone?.trim() || company.name?.trim()));
}

export async function setMarketingConsent(userId: number, consent: boolean) {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");
  await db.update(users).set({ marketingConsent: consent, marketingConsentAt: consent ? new Date() : null }).where(eq(users.id, userId));
}

/** Token do link público de resumo. Criado só quando a pessoa pede para compartilhar. */
export async function ensureShareToken(assessmentId: number) {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");
  const current = await db.select({ token: assessments.shareToken }).from(assessments).where(eq(assessments.id, assessmentId)).limit(1);
  if (current[0]?.token) return current[0].token;
  const { randomBytes } = await import("node:crypto");
  const token = randomBytes(12).toString("base64url");
  await db.update(assessments).set({ shareToken: token }).where(eq(assessments.id, assessmentId));
  return token;
}

export async function getAssessmentByShareToken(token: string) {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");
  const rows = await db.select().from(assessments).where(eq(assessments.shareToken, token)).limit(1);
  return rows[0] ?? null;
}

/* Jornada do lead ------------------------------------------------------- */

/** Marca a primeira vez que a cliente viu o resultado inicial ou o relatório completo. Não sobrescreve. */
export async function markAssessmentViewed(assessmentId: number, field: "resultViewedAt" | "reportViewedAt") {
  const db = await getDb();
  if (!db) return;
  const column = field === "resultViewedAt" ? assessments.resultViewedAt : assessments.reportViewedAt;
  const patch = field === "resultViewedAt" ? { resultViewedAt: new Date(), updatedAt: sql`${assessments.updatedAt}` } : { reportViewedAt: new Date(), updatedAt: sql`${assessments.updatedAt}` };
  await db.update(assessments).set(patch).where(and(eq(assessments.id, assessmentId), isNull(column)));
}

export async function markReportEmailSent(assessmentId: number) {
  const db = await getDb();
  if (!db) return;
  await db.update(assessments).set({ reportEmailSentAt: new Date(), updatedAt: sql`${assessments.updatedAt}` }).where(eq(assessments.id, assessmentId));
}

export async function setLeadFollowUp(userId: number, input: { note?: string | null; contacted?: boolean }) {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");
  const patch: Record<string, unknown> = {};
  if (input.note !== undefined) patch.adminNote = input.note?.trim() ? input.note.trim() : null;
  if (input.contacted) patch.lastContactAt = new Date();
  if (Object.keys(patch).length === 0) return;
  await db.update(users).set({ ...patch, updatedAt: sql`${users.updatedAt}` }).where(eq(users.id, userId));
}

export const CONTACT_CHANNELS = ["whatsapp", "email", "ligacao", "reuniao", "anotacao", "outro"] as const;

/** Registra um contato no histórico do lead (sem apagar os anteriores) e atualiza o "último contato". */
export async function addLeadContact(input: { userId: number; contactedAt: Date; channel: (typeof CONTACT_CHANNELS)[number]; note?: string | null; nextFollowUpAt?: Date | null }) {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");
  await db.insert(leadContacts).values({ userId: input.userId, contactedAt: input.contactedAt, channel: input.channel, note: input.note?.trim() || null, nextFollowUpAt: input.nextFollowUpAt ?? null });
  const [latest] = await db.select({ contactedAt: leadContacts.contactedAt }).from(leadContacts).where(eq(leadContacts.userId, input.userId)).orderBy(desc(leadContacts.contactedAt)).limit(1);
  await db.update(users).set({ lastContactAt: latest?.contactedAt ?? input.contactedAt, updatedAt: sql`${users.updatedAt}` }).where(eq(users.id, input.userId));
}

export async function listLeadContacts(userId: number) {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");
  return db.select().from(leadContacts).where(eq(leadContacts.userId, userId)).orderBy(desc(leadContacts.contactedAt), desc(leadContacts.id));
}

/** Tudo o que o painel precisa para montar a jornada de cada lead (contas de clientes, sem administradoras). */
export async function getLeadData() {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");
  const [userRows, companyRows, assessmentRows, planRows] = await Promise.all([
    db.select({ id: users.id, email: users.email, name: users.name, role: users.role, createdAt: users.createdAt, lastSignedIn: users.lastSignedIn, marketingConsent: users.marketingConsent, adminNote: users.adminNote, lastContactAt: users.lastContactAt, diagnosticInviteSentAt: users.diagnosticInviteSentAt, emailOptOutAt: users.emailOptOutAt }).from(users).where(eq(users.role, "user")),
    db.select().from(companies),
    db.select({ id: assessments.id, userId: assessments.userId, status: assessments.status, paymentStatus: assessments.paymentStatus, stripePaymentIntentId: assessments.stripePaymentIntentId, paidAt: assessments.paidAt, currentStep: assessments.currentStep, overallScore: assessments.overallScore, isTest: assessments.isTest, submittedAt: assessments.submittedAt, resultViewedAt: assessments.resultViewedAt, reportEmailSentAt: assessments.reportEmailSentAt, reportViewedAt: assessments.reportViewedAt, createdAt: assessments.createdAt, updatedAt: assessments.updatedAt }).from(assessments),
    db.select({ id: strategicPlans.id, assessmentId: strategicPlans.assessmentId, status: strategicPlans.status, sessionScheduledFor: strategicPlans.sessionScheduledFor, sessionBookedAt: strategicPlans.sessionBookedAt, paymentStatus: strategicPlans.paymentStatus, paidAt: strategicPlans.paidAt, period: strategicPlans.period }).from(strategicPlans),
  ]);
  const contactRows = await db.select().from(leadContacts).orderBy(desc(leadContacts.contactedAt), desc(leadContacts.id));
  return { userRows, companyRows, assessmentRows, planRows, contactRows };
}

/** Registra a cortesia num relatório já liberado sem pagamento: não dispara e-mail e usa a data de envio como data do "pagamento". */
export async function recordCourtesyOnReleased(assessmentId: number, paymentId: string) {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");
  const current = await getAssessmentById(assessmentId);
  if (!current || current.paymentStatus === "paid") return false;
  const paidAt = current.submittedAt ?? current.createdAt;
  await db.update(assessments).set({ paymentStatus: "paid", stripePaymentIntentId: paymentId, paidAt, updatedAt: sql`${assessments.updatedAt}` }).where(eq(assessments.id, assessmentId));
  return true;
}

/**
 * Exclui um lead de teste por completo: planejamentos, diagnósticos, respostas, empresa e a conta.
 * Recusa contas de administradora e quem tem pagamento real pelo Mercado Pago (cortesias por cupom podem ser excluídas).
 */
export async function deleteLeadCompletely(userId: number) {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");
  const [user] = await db.select().from(users).where(eq(users.id, userId)).limit(1);
  if (!user) return { deleted: false as const, reason: "Lead não encontrado." };
  if (user.role === "admin") return { deleted: false as const, reason: "Contas de administradora não podem ser excluídas por aqui." };
  const own = await db.select().from(assessments).where(eq(assessments.userId, userId));
  if (own.some(item => item.paymentStatus === "paid" && !(item.stripePaymentIntentId ?? "").startsWith("cupom:"))) return { deleted: false as const, reason: "Este lead tem um pagamento real e não pode ser excluído." };
  for (const assessment of own) {
    const plans = await db.select({ id: strategicPlans.id }).from(strategicPlans).where(eq(strategicPlans.assessmentId, assessment.id));
    for (const plan of plans) {
      await db.delete(planSources).where(eq(planSources.planId, plan.id));
      await db.delete(planAiRuns).where(eq(planAiRuns.planId, plan.id));
      await db.delete(strategicPlans).where(eq(strategicPlans.id, plan.id));
    }
    await deleteAssessment(assessment.id);
  }
  await db.delete(leadContacts).where(eq(leadContacts.userId, userId));
  await db.delete(companies).where(eq(companies.userId, userId));
  await db.delete(users).where(eq(users.id, userId));
  return { deleted: true as const, email: user.email };
}

/** Dados mínimos para escolher quem recebe o convite automático do diagnóstico. */
export async function getInviteData() {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");
  const [userRows, assessmentRows, companyRows] = await Promise.all([
    db.select({ id: users.id, email: users.email, name: users.name, role: users.role, createdAt: users.createdAt, diagnosticInviteSentAt: users.diagnosticInviteSentAt, emailOptOutAt: users.emailOptOutAt }).from(users).where(and(eq(users.role, "user"), isNull(users.diagnosticInviteSentAt), isNull(users.emailOptOutAt), isNotNull(users.email))),
    db.select({ id: assessments.id, userId: assessments.userId, status: assessments.status, paymentStatus: assessments.paymentStatus, isTest: assessments.isTest, createdAt: assessments.createdAt }).from(assessments),
    db.select({ userId: companies.userId, responsibleName: companies.responsibleName }).from(companies),
  ]);
  // Quem se descadastrou pelo e-mail marketing também fica fora do convite.
  const unsubscribed = await db.select({ email: mktContacts.email }).from(mktContacts).where(eq(mktContacts.status, "descadastrado"));
  const blocked = new Set(unsubscribed.map(row => row.email.toLowerCase()));
  return { userRows: userRows.filter(user => !blocked.has((user.email ?? "").toLowerCase())), assessmentRows, companyRows };
}

/** Marca o convite como enviado; devolve false se outro envio já tiver marcado (evita mandar duas vezes). */
export async function claimDiagnosticInvite(userId: number) {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");
  const result = await db.update(users).set({ diagnosticInviteSentAt: new Date(), updatedAt: sql`${users.updatedAt}` }).where(and(eq(users.id, userId), isNull(users.diagnosticInviteSentAt)));
  const header = Array.isArray(result) ? result[0] : result;
  return Number((header as { affectedRows?: number })?.affectedRows ?? 0) > 0;
}

/** Desfaz a marcação quando o envio falha, para tentar de novo na próxima rodada. */
export async function releaseDiagnosticInvite(userId: number) {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");
  await db.update(users).set({ diagnosticInviteSentAt: null, updatedAt: sql`${users.updatedAt}` }).where(eq(users.id, userId));
}

/** "Não quero mais receber estes e-mails". */
export async function setEmailOptOut(userId: number) {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");
  const now = new Date();
  await db.update(users).set({ emailOptOutAt: now, marketingConsent: false, marketingConsentAt: null, updatedAt: sql`${users.updatedAt}` }).where(and(eq(users.id, userId), isNull(users.emailOptOutAt)));
  // Um descadastro vale para tudo: também tira a pessoa da lista do e-mail marketing.
  const [user] = await db.select({ email: users.email }).from(users).where(eq(users.id, userId)).limit(1);
  if (user?.email) await db.update(mktContacts).set({ status: "descadastrado", unsubscribedAt: now }).where(eq(mktContacts.email, user.email.toLowerCase()));
}

/** O descadastro feito pelo e-mail marketing também vale para os e-mails de relacionamento da plataforma. */
export async function setEmailOptOutByEmail(email: string) {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");
  await db.update(users).set({ emailOptOutAt: new Date(), marketingConsent: false, marketingConsentAt: null, updatedAt: sql`${users.updatedAt}` }).where(and(eq(users.email, normalizeEmail(email)), isNull(users.emailOptOutAt)));
}
