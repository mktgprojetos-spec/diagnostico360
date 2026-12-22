import { boolean, index, int, longtext, mysqlEnum, mysqlTable, text, timestamp, varchar, uniqueIndex } from "drizzle-orm/mysql-core";

export const users = mysqlTable("users", {
  id: int("id").autoincrement().primaryKey(),
  openId: varchar("openId", { length: 64 }).notNull().unique(),
  name: text("name"),
  email: varchar("email", { length: 320 }),
  loginMethod: varchar("loginMethod", { length: 64 }),
  role: mysqlEnum("role", ["user", "admin"]).default("user").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
  lastSignedIn: timestamp("lastSignedIn").defaultNow().notNull(),
  marketingConsent: boolean("marketingConsent").default(false).notNull(),
  marketingConsentAt: timestamp("marketingConsentAt"),
  /** Acompanhamento do lead pela administradora. */
  adminNote: text("adminNote"),
  lastContactAt: timestamp("lastContactAt"),
  /** Convite automático para fazer o diagnóstico (enviado uma única vez). */
  diagnosticInviteSentAt: timestamp("diagnosticInviteSentAt"),
  /** A pessoa pediu para não receber mais e-mails de relacionamento (link "não quero mais receber"). */
  emailOptOutAt: timestamp("emailOptOutAt"),
});

export const companies = mysqlTable("companies", {
  id: int("id").autoincrement().primaryKey(),
  userId: int("userId").notNull(),
  name: varchar("name", { length: 180 }).notNull(),
  responsibleName: varchar("responsibleName", { length: 180 }),
  email: varchar("email", { length: 320 }),
  phone: varchar("phone", { length: 32 }).notNull(),
  socialUrl: varchar("socialUrl", { length: 320 }),
  sector: varchar("sector", { length: 160 }).notNull(),
  size: varchar("size", { length: 80 }).notNull(),
  stage: varchar("stage", { length: 100 }),
  challenge: text("challenge"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

export const assessments = mysqlTable("assessments", {
  id: int("id").autoincrement().primaryKey(),
  userId: int("userId").notNull(),
  companyId: int("companyId").notNull(),
  version: varchar("version", { length: 24 }).notNull(),
  status: mysqlEnum("status", ["draft", "submitted", "in_review", "approved"]).default("draft").notNull(),
  paymentStatus: mysqlEnum("paymentStatus", ["pending", "paid", "failed"]).default("pending").notNull(),
  stripeCheckoutSessionId: varchar("stripeCheckoutSessionId", { length: 255 }),
  stripePaymentIntentId: varchar("stripePaymentIntentId", { length: 255 }),
  paidAt: timestamp("paidAt"),
  currentStep: int("currentStep").default(0).notNull(),
  overallScore: int("overallScore"),
  confidence: mysqlEnum("confidence", ["high", "moderate", "low"]),
  contextMoments: text("contextMoments"),
  contextChallenge: text("contextChallenge"),
  contextExpectation: text("contextExpectation"),
  /** Marcado manualmente no admin: fica fora das métricas do dashboard. */
  isTest: boolean("isTest").default(false).notNull(),
  reportEdits: text("reportEdits"),
  shareToken: varchar("shareToken", { length: 40 }).unique(),
  submittedAt: timestamp("submittedAt"),
  /** Jornada do lead: primeira vez que viu o resultado inicial, quando o e-mail do relatório saiu e quando abriu o relatório completo. */
  resultViewedAt: timestamp("resultViewedAt"),
  reportEmailSentAt: timestamp("reportEmailSentAt"),
  reportViewedAt: timestamp("reportViewedAt"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

export const assessmentAnswers = mysqlTable("assessment_answers", {
  id: int("id").autoincrement().primaryKey(),
  assessmentId: int("assessmentId").notNull(),
  questionId: varchar("questionId", { length: 8 }).notNull(),
  value: int("value"),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
}, table => ({
  assessmentQuestionUnique: uniqueIndex("assessment_question_unique").on(table.assessmentId, table.questionId),
}));

export const assessmentReviews = mysqlTable("assessment_reviews", {
  id: int("id").autoincrement().primaryKey(),
  assessmentId: int("assessmentId").notNull(),
  reviewerId: int("reviewerId").notNull(),
  status: mysqlEnum("status", ["needs_review", "approved"]).notNull(),
  note: text("note"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export const stripeEvents = mysqlTable("stripe_events", {
  id: varchar("id", { length: 255 }).primaryKey(),
  type: varchar("type", { length: 120 }).notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

/** Planejamento Estratégico Inteligente: um plano por diagnóstico aprovado. */
export const strategicPlans = mysqlTable("strategic_plans", {
  id: int("id").autoincrement().primaryKey(),
  assessmentId: int("assessmentId").notNull().unique(),
  companyId: int("companyId").notNull(),
  userId: int("userId").notNull(),
  status: mysqlEnum("status", ["draft", "published"]).default("draft").notNull(),
  /** JSON validado por planDataSchema (shared/planning.ts). */
  data: longtext("data").notNull(),
  /** Controle de edição concorrente: cada gravação incrementa. */
  revision: int("revision").default(0).notNull(),
  /**
   * Etapa. Fluxo atual: contratação paga (paymentStatus) → "sessao" (sessão de clareza) →
   * "contratacao" só enquanto há ajuste de prazo aguardando o cliente → "liberado".
   * Planos antigos podem estar em "contratacao" sem pagamento (sessão feita antes de pagar).
   */
  stage: mysqlEnum("stage", ["sessao", "contratacao", "liberado"]).default("sessao").notNull(),
  period: mysqlEnum("period", ["trimestral", "semestral", "anual"]),
  priceInCents: int("priceInCents"),
  paymentStatus: mysqlEnum("paymentStatus", ["pending", "paid"]).default("pending").notNull(),
  paymentId: varchar("paymentId", { length: 80 }),
  paidAt: timestamp("paidAt"),
  sessionValidatedAt: timestamp("sessionValidatedAt"),
  /** Data e hora da sessão de clareza informadas pelo cliente após agendar no Google Agenda. */
  sessionScheduledFor: timestamp("sessionScheduledFor"),
  sessionBookedAt: timestamp("sessionBookedAt"),
  /** Ajuste de prazo sugerido na sessão (JSON validado por planAdjustmentSchema). */
  adjustment: text("adjustment"),
  /** Quando o cliente aceitou as condições (arrependimento, sessão no 8º dia, ajuste de prazo). */
  termsAcceptedAt: timestamp("termsAcceptedAt"),
  publishedAt: timestamp("publishedAt"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

/** Materiais da sessão de clareza: transcrições, anotações soltas e documentos colados. */
export const planSources = mysqlTable("plan_sources", {
  id: int("id").autoincrement().primaryKey(),
  planId: int("planId").notNull(),
  kind: mysqlEnum("kind", ["transcript", "note", "document"]).notNull(),
  title: varchar("title", { length: 200 }).notNull(),
  content: longtext("content").notNull(),
  processedAt: timestamp("processedAt"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
}, table => ({
  planIdx: index("plan_sources_plan_idx").on(table.planId),
}));

/** Registro de uso da IA por plano, para estimar custo por entrega. */
export const planAiRuns = mysqlTable("plan_ai_runs", {
  id: int("id").autoincrement().primaryKey(),
  planId: int("planId").notNull(),
  task: varchar("task", { length: 40 }).notNull(),
  model: varchar("model", { length: 120 }),
  promptTokens: int("promptTokens").default(0).notNull(),
  completionTokens: int("completionTokens").default(0).notNull(),
  ok: boolean("ok").default(true).notNull(),
  error: text("error"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
}, table => ({
  planIdx: index("plan_ai_runs_plan_idx").on(table.planId),
}));

/** Jornada do cliente na plataforma: um registro por passo (ver shared/journey.ts). */
export const journeyEvents = mysqlTable("journey_events", {
  id: int("id").autoincrement().primaryKey(),
  userId: int("userId").notNull(),
  assessmentId: int("assessmentId"),
  planId: int("planId"),
  event: varchar("event", { length: 60 }).notNull(),
  source: varchar("source", { length: 60 }),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
}, table => ({
  eventIdx: index("journey_events_event_idx").on(table.event, table.createdAt),
  userIdx: index("journey_events_user_idx").on(table.userId),
}));

export type User = typeof users.$inferSelect;
export type InsertUser = typeof users.$inferInsert;
export type Company = typeof companies.$inferSelect;
export type Assessment = typeof assessments.$inferSelect;
export type AssessmentAnswer = typeof assessmentAnswers.$inferSelect;
export type StrategicPlan = typeof strategicPlans.$inferSelect;
export type PlanSource = typeof planSources.$inferSelect;

/** Histórico de contatos com cada lead: cada registro tem a própria data e anotação (nada é sobrescrito). */
export const leadContacts = mysqlTable("lead_contacts", {
  id: int("id").autoincrement().primaryKey(),
  userId: int("userId").notNull(),
  contactedAt: timestamp("contactedAt").notNull(),
  channel: varchar("channel", { length: 20 }).notNull().default("anotacao"),
  note: text("note"),
  nextFollowUpAt: timestamp("nextFollowUpAt"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
}, table => ({
  userIdx: index("lead_contacts_user_idx").on(table.userId, table.contactedAt),
}));

export type LeadContact = typeof leadContacts.$inferSelect;

/* E-mail marketing ------------------------------------------------------ */

export const mktContacts = mysqlTable("mkt_contacts", {
  id: int("id").autoincrement().primaryKey(),
  email: varchar("email", { length: 320 }).notNull().unique(),
  name: varchar("name", { length: 180 }),
  company: varchar("company", { length: 180 }),
  phone: varchar("phone", { length: 40 }),
  /** Etiquetas separadas por vírgula (ex.: "evento-dez,clientes-2025"). */
  tags: varchar("tags", { length: 500 }).notNull().default(""),
  /** clientes | inscritos | terceiros */
  origin: varchar("origin", { length: 20 }).notNull().default("clientes"),
  /** ativo | descadastrado | invalido */
  status: varchar("status", { length: 20 }).notNull().default("ativo"),
  unsubscribedAt: timestamp("unsubscribedAt"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

export const mktCampaigns = mysqlTable("mkt_campaigns", {
  id: int("id").autoincrement().primaryKey(),
  name: varchar("name", { length: 180 }).notNull(),
  subject: varchar("subject", { length: 200 }).notNull(),
  body: text("body").notNull(),
  /** JSON com o público: { tags?: string[]; origins?: string[]; notOpenedCampaignId?: number } */
  audience: text("audience"),
  /** rascunho | agendada | enviando | pausada | enviada */
  status: varchar("status", { length: 20 }).notNull().default("rascunho"),
  /** Quando a campanha agendada começa a sair. Fica gravado depois do início como registro do agendamento. */
  scheduledAt: timestamp("scheduledAt"),
  startedAt: timestamp("startedAt"),
  finishedAt: timestamp("finishedAt"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

export const mktSends = mysqlTable("mkt_sends", {
  id: int("id").autoincrement().primaryKey(),
  campaignId: int("campaignId").notNull(),
  contactId: int("contactId").notNull(),
  token: varchar("token", { length: 40 }).notNull().unique(),
  /** fila | enviando | enviado | erro */
  status: varchar("status", { length: 20 }).notNull().default("fila"),
  error: varchar("error", { length: 500 }),
  sentAt: timestamp("sentAt"),
  openedAt: timestamp("openedAt"),
  openCount: int("openCount").notNull().default(0),
  clickedAt: timestamp("clickedAt"),
  clickCount: int("clickCount").notNull().default(0),
  repliedAt: timestamp("repliedAt"),
  unsubscribedAt: timestamp("unsubscribedAt"),
  followUpNote: text("followUpNote"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
}, table => ({
  campaignContact: uniqueIndex("mkt_sends_campaign_contact_unique").on(table.campaignId, table.contactId),
  statusIdx: index("mkt_sends_status_idx").on(table.status, table.sentAt),
}));

/** Cupons de desconto do diagnóstico, gerenciados pela tela de Configurações. Datas em UTC (fim do dia em Brasília). */
export const coupons = mysqlTable("coupons", {
  id: int("id").autoincrement().primaryKey(),
  code: varchar("code", { length: 40 }).notNull().unique(),
  percentOff: int("percentOff").notNull(),
  expiresAt: timestamp("expiresAt"),
  maxUses: int("maxUses"),
  active: boolean("active").default(true).notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});
