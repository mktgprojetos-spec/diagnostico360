import { COMPANY_SIZES, SECTORS, getDiagnosticDimensions, labelForScore, workModeFromSize } from "@shared/diagnostic";
import { bandFor, contentFor, parseReportEdits } from "@shared/reportContent";
import { isHttpsUrl } from "@shared/video";
import { TRPCError } from "@trpc/server";
import { z } from "zod";
import { COOKIE_NAME } from "@shared/const";
import { DIAGNOSTIC_VERSION } from "@shared/diagnostic";
import { TEST_CONTEXT, testAnswers } from "@shared/testFixture";
import { markAssessmentPaid as markAssessmentPaidInDb } from "./db";
import { sendResumeLink } from "./emailAccess";
import { normalizeInstagram } from "@shared/instagram";
import { marketingRouter } from "./marketing";
import { checkCouponNow, settingsRouter } from "./couponStore";
import { FREE_USED_MESSAGE, newAssessmentRule } from "@shared/reassessment";
import { addLeadContact, CONTACT_CHANNELS, listLeadContacts } from "./db";
import { deleteLeadCompletely, getLeadData, markAssessmentViewed, markReportEmailSent, recordCourtesyOnReleased, setLeadFollowUp } from "./db";
import { leadStageOf } from "@shared/leadStage";
import { CLIENT_JOURNEY_EVENTS, INTEREST_SOURCES } from "@shared/journey";
import { journeyOfUser, journeySummary, recordJourneyEvent } from "./journey";
import { adjustmentAmount, adjustmentKind } from "@shared/planAdjustment";
import { addReview, createAssessment, getAnswers, getAssessmentById, getAssessmentForUser, getAssessmentsForUser, getCompanyById, getCompanyForUser, getUserById, setAssessmentTest, setReportEdits, deleteAssessment, setAssessmentStatus, getDb, getLatestSubmittedAssessment, saveAnswers, saveCompany, setCheckoutSession, setMarketingConsent, ensureShareToken, getAssessmentByShareToken } from "./db";
import { adminProcedure, protectedProcedure, publicProcedure, router } from "./_core/trpc";
import { getSessionCookieOptions } from "./_core/cookies";
import { assessments, companies, users } from "../drizzle/schema";
import { desc, eq } from "drizzle-orm";
import { confirmAssessmentCheckout, confirmPlanCheckout, createAdjustmentCheckout, createAssessmentCheckout, createPlanCheckout, markAssessmentPaid } from "./mercadopago";
import { couponPaymentId, courtesyCode } from "./coupons";
import { calculateDiagnostic } from "./diagnostic";
import { startEmailAccess } from "./emailAccess";
import { runDiagnosticInvites } from "./diagnosticInvite";
import { appUrl, linkUrl, lastEmailError, sendFollowUpEmail, sendReportReleasedEmail, sendTestEmail } from "./email";
import { ADMIN_COOKIE_NAME, ADMIN_COOKIE_OPTIONS, createAdminSession, verifyAdminCredentials } from "./adminAuth";
import { PLAN_PERIODS, PLAN_TIERS, clientSafePlan, parsePlanData, planDataSchema, tierViolations, type PlanPeriod } from "@shared/planning";
import { bookableFrom, clarityBookingUrl, clientJourney, concludeSession, markAdjustmentPaid, openUpgrade, recordTermsAccepted, respondAdjustment, settleAdjustment, reviewItemsFor, planQuote, planQuotes, recordBooking, getPlanByAssessment, isTestPlan, markPlanPaid, reopenSession, planningClientEnabled, addSource, aiUsage, deleteSource, draftExecutiveSummary, getPlanById, listPlans, listPublishedPlansForUser, listSources, loadDiagnostic, openOrCreatePlan, organizeSources, savePlanData, setPlanStatus, updateActionStatus, suggestQuestions, toClientPlan } from "./planning";

const companyInput = z.object({
  name: z.string().min(2).max(180),
  responsibleName: z.string().min(2).max(180),
  email: z.union([z.string().email().max(320), z.literal("")]).optional().transform(value => value || null),
  phone: z.string().min(8).max(32),
  socialUrl: z.string().trim().min(2, "Informe o Instagram do seu negócio.").max(320).transform(value => normalizeInstagram(value)),
  sector: z.string().min(2).max(160),
  size: z.string().min(1).max(80),
});

const answersInput = z.record(z.string(), z.number().int().min(0).max(4).nullable());

async function requirePlan(planId: number) {
  const plan = await getPlanById(planId);
  if (!plan) throw new TRPCError({ code: "NOT_FOUND", message: "Planejamento não encontrado." });
  return plan;
}

function requireAssessmentOwner(userId: number, assessmentId: number) {
  return getAssessmentForUser(assessmentId, userId).then(assessment => {
    if (!assessment) throw new TRPCError({ code: "NOT_FOUND", message: "Avaliação não encontrada." });
    return assessment;
  });
}

export const appRouter = router({
  marketing: marketingRouter,
  settings: settingsRouter,
  system: router({
    health: publicProcedure.query(() => ({ status: "ok" as const })),
  }),
  auth: router({
    me: publicProcedure.query(opts => opts.ctx.user),
    adminLogin: publicProcedure.input(z.object({ username: z.string().min(1).max(64), password: z.string().min(1).max(200) })).mutation(({ ctx, input }) => {
      if (!verifyAdminCredentials(input.username, input.password)) throw new TRPCError({ code: "UNAUTHORIZED", message: "Usuário ou senha administrativa inválidos." });
      ctx.res.cookie(ADMIN_COOKIE_NAME, createAdminSession(), ADMIN_COOKIE_OPTIONS);
      return { success: true as const };
    }),
    adminLogout: publicProcedure.mutation(({ ctx }) => {
      ctx.res.clearCookie(ADMIN_COOKIE_NAME, { ...ADMIN_COOKIE_OPTIONS, maxAge: 0 });
      return { success: true as const };
    }),
    logout: publicProcedure.mutation(({ ctx }) => {
      const cookieOptions = getSessionCookieOptions(ctx.req);
      ctx.res.clearCookie(COOKIE_NAME, { ...cookieOptions, maxAge: -1 });
      return { success: true } as const;
    }),
  }),
  share: router({
    /** Resumo público: perfil, nota geral e dimensões. Sem respostas, nomes ou contexto. */
    get: publicProcedure.input(z.object({ token: z.string().min(10).max(40) })).query(async ({ input }) => {
      const assessment = await getAssessmentByShareToken(input.token);
      if (!assessment || assessment.status === "draft") throw new TRPCError({ code: "NOT_FOUND", message: "Resultado não encontrado." });
      const answers = await getAnswers(assessment.id);
      const answerMap = Object.fromEntries(answers.map(answer => [answer.questionId, answer.value]));
      const result = calculateDiagnostic(answerMap, assessment.version);
      const company = await getCompanyById(assessment.companyId);
      return { overallScore: result.overallScore, sector: company?.sector ?? null, dimensions: result.dimensions.map(dimension => ({ id: dimension.id, title: dimension.title, score: dimension.score })) };
    }),
  }),
  access: router({
    /** Começa pelo e-mail, sem login do Manus. E-mail novo entra direto; e-mail já cadastrado recebe um link de acesso. */
    start: publicProcedure.input(z.object({ email: z.string().trim().email().max(320), marketingConsent: z.boolean().default(false), next: z.string().max(300).optional() })).mutation(({ ctx, input }) =>
      startEmailAccess(ctx.req, ctx.res, ctx.user ? { id: ctx.user.id, email: ctx.user.email } : null, input.email, input.marketingConsent, input.next)),
  }),
  company: router({
    current: protectedProcedure.query(({ ctx }) => getCompanyForUser(ctx.user.id)),
    /** Cadastro mínimo para começar: como trabalha e setor. O restante é pedido depois. */
    quickStart: protectedProcedure.input(z.object({ size: z.enum(COMPANY_SIZES), sector: z.enum(SECTORS), responsibleName: z.string().trim().max(180).optional(), businessName: z.string().trim().max(180).optional() })).mutation(async ({ ctx, input }) => {
      const existing = await getCompanyForUser(ctx.user.id);
      const responsibleName = input.responsibleName || existing?.responsibleName || ctx.user.name || null;
      const name = input.businessName || existing?.name || "";
      if (existing) return saveCompany(ctx.user.id, { name, responsibleName, email: existing.email, phone: existing.phone, socialUrl: existing.socialUrl, size: input.size, sector: input.sector });
      return saveCompany(ctx.user.id, { name, responsibleName, email: ctx.user.email ?? null, phone: "", socialUrl: null, size: input.size, sector: input.sector });
    }),
    /** WhatsApp opcional (aviso do relatório) e consentimento de comunicação. */
    contact: protectedProcedure.input(z.object({ responsibleName: z.string().trim().max(180).optional(), phone: z.string().trim().max(32).optional(), marketingConsent: z.boolean().optional() })).mutation(async ({ ctx, input }) => {
      const company = await getCompanyForUser(ctx.user.id);
      if (!company) throw new TRPCError({ code: "PRECONDITION_FAILED", message: "Comece o diagnóstico antes." });
      const digits = (input.phone ?? "").replace(/\D/g, "");
      if (input.phone && (digits.length < 10 || digits.length > 13)) throw new TRPCError({ code: "BAD_REQUEST", message: "Informe o WhatsApp com DDD." });
      await saveCompany(ctx.user.id, { name: company.name, responsibleName: input.responsibleName || company.responsibleName, email: company.email, phone: input.phone ? input.phone : company.phone, socialUrl: company.socialUrl, size: company.size, sector: company.sector });
      if (input.marketingConsent !== undefined) await setMarketingConsent(ctx.user.id, input.marketingConsent);
      return { saved: true };
    }),
    save: protectedProcedure.input(companyInput).mutation(({ ctx, input }) => saveCompany(ctx.user.id, input)),
  }),
  assessment: router({
    latest: protectedProcedure.query(async ({ ctx }) => {
      const list = await getAssessmentsForUser(ctx.user.id);
      const assessment = list[0] ?? null;
      if (!assessment) return null;
      const answers = await getAnswers(assessment.id);
      return { assessment, answers };
    }),
    list: protectedProcedure.query(async ({ ctx }) => {
      const rows = await getAssessmentsForUser(ctx.user.id);
      // Edições da especialista (incluindo o vídeo) só chegam ao cliente depois da liberação.
      return rows.map(({ reportEdits, ...row }) => ({ ...row, hasVideo: row.status === "approved" && row.paymentStatus === "paid" && Boolean(parseReportEdits(reportEdits).videoUrl) }));
    }),
    create: protectedProcedure.mutation(async ({ ctx }) => {
      const company = await getCompanyForUser(ctx.user.id);
      if (!company) throw new TRPCError({ code: "PRECONDITION_FAILED", message: "Cadastre a empresa antes de iniciar." });
      // Administradoras podem criar diagnósticos de teste a qualquer momento.
      if (ctx.user.role !== "admin") {
        const rule = newAssessmentRule(await getAssessmentsForUser(ctx.user.id));
        if (!rule.allowed && rule.reason === "free_used") throw new TRPCError({ code: "PRECONDITION_FAILED", message: FREE_USED_MESSAGE });
        if (!rule.allowed && rule.reason === "maturation") throw new TRPCError({ code: "PRECONDITION_FAILED", message: `Uma nova avaliação estará disponível a partir de ${rule.availableAt.toLocaleDateString("pt-BR")}. Para revisar cenários antes disso, agende o Planejamento Estratégico Inteligente.` });
      }
      const created = await createAssessment(ctx.user.id, company.id, DIAGNOSTIC_VERSION);
      await recordJourneyEvent(ctx.user.id, "questionario_iniciado", { assessmentId: created.id, role: ctx.user.role });
      return created;
    }),
    get: protectedProcedure.input(z.object({ id: z.number().int().positive() })).query(async ({ ctx, input }) => {
      const assessment = await requireAssessmentOwner(ctx.user.id, input.id);
      const answers = await getAnswers(assessment.id);
      const company = await getCompanyById(assessment.companyId);
      return { assessment, answers, workMode: workModeFromSize(company?.size) };
    }),
    /** "Salvar e continuar depois": manda para a própria pessoa um link de volta ao diagnóstico. */
    sendResumeLink: protectedProcedure.input(z.object({ assessmentId: z.number().int().positive() })).mutation(async ({ ctx, input }) => {
      const assessment = await requireAssessmentOwner(ctx.user.id, input.assessmentId);
      if (assessment.status !== "draft") throw new TRPCError({ code: "BAD_REQUEST", message: "Este diagnóstico já foi concluído." });
      const company = await getCompanyForUser(ctx.user.id);
      return sendResumeLink(ctx.req, { id: ctx.user.id, email: ctx.user.email, name: company?.responsibleName || ctx.user.name }, assessment.id);
    }),
    save: protectedProcedure.input(z.object({ assessmentId: z.number().int().positive(), answers: answersInput, currentStep: z.number().int().min(0).max(9), contextMoments: z.array(z.string().min(1).max(120)).max(3), contextChallenge: z.string().max(2000), contextExpectation: z.string().max(1000) })).mutation(async ({ ctx, input }) => {
      const assessment = await requireAssessmentOwner(ctx.user.id, input.assessmentId);
      if (assessment.status !== "draft") throw new TRPCError({ code: "PRECONDITION_FAILED", message: "Este diagnóstico já foi finalizado. Para corrigir uma informação, envie uma solicitação administrativa." });
      const result = await saveAnswers(input.assessmentId, input.answers, input.currentStep, "draft", input, assessment.version);
      return { saved: true, result };
    }),
    submit: protectedProcedure.input(z.object({ assessmentId: z.number().int().positive(), answers: answersInput, contextMoments: z.array(z.string().min(1).max(120)).max(3), contextChallenge: z.string().min(10).max(2000), contextExpectation: z.string().min(10).max(1000) })).mutation(async ({ ctx, input }) => {
      const assessment = await requireAssessmentOwner(ctx.user.id, input.assessmentId);
      if (assessment.status !== "draft") throw new TRPCError({ code: "PRECONDITION_FAILED", message: "Este diagnóstico já foi finalizado." });
      const validationResult = calculateDiagnostic(input.answers, assessment.version);
      const scoredAnswers = Object.values(input.answers).filter(value => typeof value === "number").length;
      if (scoredAnswers < 18 || validationResult.overallScore === null) throw new TRPCError({ code: "PRECONDITION_FAILED", message: "Responda pelo menos 18 perguntas e complete 6 dimensões para enviar o diagnóstico." });
      const result = await saveAnswers(input.assessmentId, input.answers, 9, "submitted", input, assessment.version);
      await recordJourneyEvent(ctx.user.id, "questionario_concluido", { assessmentId: assessment.id, role: ctx.user.role });
      return { submitted: true, result };
    }),
    paymentStatus: protectedProcedure.input(z.object({ id: z.number().int().positive() })).query(async ({ ctx, input }) => {
      const assessment = await requireAssessmentOwner(ctx.user.id, input.id);
      const coupon = assessment.stripePaymentIntentId?.startsWith("cupom:") ? assessment.stripePaymentIntentId.slice(6) : null;
      return { paymentStatus: assessment.paymentStatus, status: assessment.status, paidAt: assessment.paidAt, releasedByCoupon: coupon };
    }),
    confirmPayment: protectedProcedure.input(z.object({ assessmentId: z.number().int().positive(), paymentId: z.string().regex(/^\d{1,30}$/) })).mutation(async ({ ctx, input }) => {
      await requireAssessmentOwner(ctx.user.id, input.assessmentId);
      const paid = await confirmAssessmentCheckout(input.paymentId, input.assessmentId);
      return { paid };
    }),
    applyCoupon: protectedProcedure.input(z.object({ assessmentId: z.number().int().positive(), code: z.string().min(2).max(40), confirm: z.boolean().optional() })).mutation(async ({ ctx, input }) => {
      const assessment = await requireAssessmentOwner(ctx.user.id, input.assessmentId);
      if (assessment.status === "draft") throw new TRPCError({ code: "PRECONDITION_FAILED", message: "Finalize o preenchimento do diagnóstico antes de usar o cupom." });
      const check = await checkCouponNow(input.code);
      if (!check.ok) throw new TRPCError({ code: "BAD_REQUEST", message: check.message });
      if (assessment.paymentStatus === "paid") return { paid: true as const, percentOff: check.coupon.percentOff, priceInCents: 0 };
      if (check.priceInCents === 0) {
        // Cupom de 100%: primeiro mostramos o total zerado; só libera quando a cliente confirma.
        if (!input.confirm) return { paid: false as const, needsConfirm: true as const, percentOff: check.coupon.percentOff, priceInCents: 0 };
        await markAssessmentPaid(assessment.id, couponPaymentId(check.coupon));
        return { paid: true as const, percentOff: check.coupon.percentOff, priceInCents: 0 };
      }
      return { paid: false as const, percentOff: check.coupon.percentOff, priceInCents: check.priceInCents };
    }),
    checkout: protectedProcedure.input(z.object({ assessmentId: z.number().int().positive(), couponCode: z.string().max(40).optional() })).mutation(async ({ ctx, input }) => {
      const assessment = await requireAssessmentOwner(ctx.user.id, input.assessmentId);
      if (assessment.status === "draft") throw new TRPCError({ code: "PRECONDITION_FAILED", message: "Finalize o preenchimento do diagnóstico antes de realizar o pagamento." });
      if (assessment.paymentStatus === "paid") return { paid: true as const, url: null };
      let priceInCents: number | undefined;
      if (input.couponCode) {
        const check = await checkCouponNow(input.couponCode);
        if (!check.ok) throw new TRPCError({ code: "BAD_REQUEST", message: check.message });
        if (check.priceInCents === 0) throw new TRPCError({ code: "BAD_REQUEST", message: "Este cupom zera o valor: use o botão Aplicar cupom." });
        priceInCents = check.priceInCents;
      }
      const session = await createAssessmentCheckout(ctx.req, ctx.user, assessment.id, priceInCents);
      await setCheckoutSession(assessment.id, session.id);
      return { paid: false as const, url: session.url };
    }),
    result: protectedProcedure.input(z.object({ id: z.number().int().positive() })).query(async ({ ctx, input }) => {
      const assessment = await requireAssessmentOwner(ctx.user.id, input.id);
      if (assessment.paymentStatus !== "paid") throw new TRPCError({ code: "FORBIDDEN", message: "Conclua o pagamento para acessar o resultado completo." });
      if (assessment.status !== "approved") throw new TRPCError({ code: "FORBIDDEN", message: "O relatório está em revisão e será liberado após a aprovação." });
      if (ctx.user.role !== "admin" && !assessment.reportViewedAt) await markAssessmentViewed(assessment.id, "reportViewedAt");
      await recordJourneyEvent(ctx.user.id, "relatorio_visto", { assessmentId: assessment.id, role: ctx.user.role });
      const answers = await getAnswers(assessment.id);
      const { calculateDiagnostic } = await import("./diagnostic");
      const answerMap = Object.fromEntries(answers.map(answer => [answer.questionId, answer.value]));
      const company = await getCompanyById(assessment.companyId);
      return { assessment, answers, companyName: company?.name ?? null, workMode: workModeFromSize(company?.size), result: calculateDiagnostic(answerMap, assessment.version) };
    }),
    /** Gera (ou reaproveita) o link público com o resumo do resultado. */
    share: protectedProcedure.input(z.object({ id: z.number().int().positive() })).mutation(async ({ ctx, input }) => {
      const assessment = await requireAssessmentOwner(ctx.user.id, input.id);
      if (assessment.status === "draft") throw new TRPCError({ code: "PRECONDITION_FAILED", message: "Finalize o questionário para compartilhar." });
      return { token: await ensureShareToken(assessment.id) };
    }),
    /** Resultado inicial gratuito: nota geral, gráfico das dimensões e a prioridade nº 1. O restante fica no relatório pago. */
    preview: protectedProcedure.input(z.object({ id: z.number().int().positive() })).query(async ({ ctx, input }) => {
      const assessment = await requireAssessmentOwner(ctx.user.id, input.id);
      if (assessment.status === "draft") throw new TRPCError({ code: "PRECONDITION_FAILED", message: "Finalize o questionário para ver seu resultado inicial." });
      if (ctx.user.role !== "admin" && !assessment.resultViewedAt) await markAssessmentViewed(assessment.id, "resultViewedAt");
      await recordJourneyEvent(ctx.user.id, "resultado_visto", { assessmentId: assessment.id, role: ctx.user.role });
      const answers = await getAnswers(assessment.id);
      const { calculateDiagnostic } = await import("./diagnostic");
      const answerMap = Object.fromEntries(answers.map(answer => [answer.questionId, answer.value]));
      const result = calculateDiagnostic(answerMap, assessment.version);
      const company = await getCompanyById(assessment.companyId);
      const mode = workModeFromSize(company?.size);
      const top = result.priorities[0];
      const topDimension = top ? result.dimensions.find(dimension => dimension.id === top.dimensionId) : undefined;
      const content = topDimension ? contentFor(topDimension.id, bandFor(topDimension.score), mode) : null;
      const questions = topDimension ? getDiagnosticDimensions(assessment.version).find(item => item.id === topDimension.id)?.questions ?? [] : [];
      const weakPoints = questions.filter(question => { const value = answerMap[question.id]; return typeof value === "number" && value <= 1; }).map(question => content?.weakPoints[question.id] ?? question.text);
      return {
        overallScore: result.overallScore,
        overallLabel: labelForScore(result.overallScore),
        confidenceLabel: result.confidenceLabel,
        notInformed: result.dimensions.reduce((sum, dimension) => sum + (dimension.total - dimension.answered), 0),
        dimensions: result.dimensions.map(dimension => ({ id: dimension.id, title: dimension.title, score: dimension.score, label: dimension.label })),
        topPriority: topDimension && content ? { title: topDimension.title, score: topDimension.score, label: topDimension.label, reading: content.reading, firstStep: content.firstStep, weakPoints } : null,
        lockedPriorities: Math.max(0, result.priorities.length - 1),
      };
    }),
  }),
  admin: router({
    list: adminProcedure.query(async () => {
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "Banco indisponível." });
      const rows = await db.select({ assessment: assessments, companyName: companies.name, responsibleName: companies.responsibleName, phone: companies.phone, ownerRole: users.role, ownerEmail: users.email }).from(assessments).leftJoin(companies, eq(assessments.companyId, companies.id)).leftJoin(users, eq(assessments.userId, users.id)).orderBy(desc(assessments.updatedAt));
      // Diagnósticos feitos por contas administradoras são testes e ficam fora das métricas.
      return rows.map(row => ({ ...row.assessment, companyName: row.companyName, responsibleName: row.responsibleName, ownerEmail: row.ownerEmail, phone: row.phone, isTest: row.assessment.isTest || row.ownerRole === "admin", fromAdminAccount: row.ownerRole === "admin" }));
    }),
    detail: adminProcedure.input(z.object({ assessmentId: z.number().int().positive() })).query(async ({ input }) => {
      const assessment = await getAssessmentById(input.assessmentId);
      if (!assessment) throw new TRPCError({ code: "NOT_FOUND", message: "Avaliação não encontrada." });
      const answers = await getAnswers(assessment.id);
      const company = await getCompanyById(assessment.companyId);
      const { calculateDiagnostic } = await import("./diagnostic");
      const answerMap = Object.fromEntries(answers.map(answer => [answer.questionId, answer.value]));
      const owner = await getUserById(assessment.userId);
      return { assessment, answers, company, workMode: workModeFromSize(company?.size), owner: owner ? { name: owner.name, email: owner.email } : null, result: calculateDiagnostic(answerMap, assessment.version) };
    }),
    /** Libera sem custo, em nome da cliente, com um cupom de 100%. A administradora pode usar mesmo depois do prazo do cupom. */
    grantCoupon: adminProcedure.input(z.object({ assessmentId: z.number().int().positive(), code: z.string().min(2).max(40) })).mutation(async ({ input }) => {
      const assessment = await getAssessmentById(input.assessmentId);
      if (!assessment) throw new TRPCError({ code: "NOT_FOUND", message: "Avaliação não encontrada." });
      const checked = courtesyCode(input.code);
      if (!checked.ok) throw new TRPCError({ code: "BAD_REQUEST", message: checked.message });
      if (assessment.paymentStatus === "paid") return { paid: true as const, alreadyPaid: true, draft: assessment.status === "draft" };
      const paymentId = `cupom:${checked.code}`;
      if (assessment.status === "approved") await recordCourtesyOnReleased(assessment.id, paymentId);
      else await markAssessmentPaid(assessment.id, paymentId);
      return { paid: true as const, alreadyPaid: false, draft: assessment.status === "draft" };
    }),
    /** Jornada de cada lead: do e-mail deixado até a sessão de clareza, com último contato e anotação. */
    leads: adminProcedure.query(async () => {
      const { userRows, companyRows, assessmentRows, planRows, contactRows } = await getLeadData();
      const { lastByUser } = await journeySummary(null);
      const ms = (value: Date | string | null | undefined) => (value ? new Date(value).getTime() : 0);
      // Contas de clientes viram um lead cada. Diagnósticos feitos pela administradora (testes) entram um por linha,
      // marcados como teste, para que todo relatório em revisão possa ser aprovado pela fila.
      const entries = userRows.flatMap(user => {
        const all = assessmentRows.filter(item => item.userId === user.id).sort((a, b) => ms(b.createdAt) - ms(a.createdAt) || b.id - a.id);
        if (user.role === "admin") return all.filter(item => item.status !== "draft").map(item => ({ user, own: [item], forceTest: true }));
        return [{ user, own: all, forceTest: false }];
      });
      return entries.map(({ user, own, forceTest }) => {
        const company = companyRows.filter(item => item.userId === user.id).sort((a, b) => ms(b.updatedAt) - ms(a.updatedAt))[0] ?? null;
        // O diagnóstico que representa o lead: o mais avançado entre os mais recentes (um rascunho novo não esconde um relatório já liberado).
        const rank = (item: (typeof own)[number]) => item.status === "approved" ? 3 : item.paymentStatus === "paid" ? 2 : item.status !== "draft" ? 1 : 0;
        const assessment = [...own].sort((a, b) => rank(b) - rank(a) || ms(b.createdAt) - ms(a.createdAt))[0] ?? null;
        const plan = assessment ? planRows.find(item => item.assessmentId === assessment.id) ?? null : null;
        const journey = lastByUser[user.id] ?? {};
        const planInterestAt = journey.planejamento_interesse ?? journey.planejamento_prazo_escolhido ?? null;
        const planCheckoutAt = journey.planejamento_pagamento_aberto ?? null;
        const stage = leadStageOf({ hasCompany: Boolean(company), assessment, sessionBooked: Boolean(plan?.sessionBookedAt), planPaid: plan?.paymentStatus === "paid", planInterest: Boolean(planInterestAt), planCheckout: Boolean(planCheckoutAt) });
        const lastActivity = Math.max(ms(user.createdAt), ms(user.lastSignedIn), ms(company?.updatedAt), ms(assessment?.updatedAt), ms(assessment?.resultViewedAt), ms(assessment?.reportViewedAt), ms(plan?.sessionBookedAt), ms(planInterestAt), ms(planCheckoutAt));
        return {
          key: forceTest && assessment ? `${user.id}-${assessment.id}` : String(user.id),
          isAdminAccount: user.role === "admin",
          userId: user.id,
          email: user.email,
          name: company?.responsibleName?.trim() || user.name?.trim() || null,
          companyName: company?.name?.trim() || null,
          phone: company?.phone?.trim() || null,
          sector: company?.sector ?? null,
          size: company?.size ?? null,
          marketingConsent: user.marketingConsent,
          diagnosticInviteSentAt: user.diagnosticInviteSentAt,
          emailOptOutAt: user.emailOptOutAt,
          createdAt: user.createdAt,
          lastActivityAt: lastActivity ? new Date(lastActivity) : null,
          adminNote: user.adminNote,
          lastContactAt: user.lastContactAt,
          ...(() => {
            const own = contactRows.filter(item => item.userId === user.id);
            const last = own[0] ?? null;
            const next = own.find(item => item.nextFollowUpAt)?.nextFollowUpAt ?? null;
            return { contactCount: own.length, lastContact: last && { contactedAt: last.contactedAt, channel: last.channel, note: last.note }, nextFollowUpAt: next };
          })(),
          stage,
          isTest: forceTest || (own.length > 0 && own.every(item => item.isTest)),
          assessmentCount: own.length,
          assessment: assessment && {
            id: assessment.id, status: assessment.status, paymentStatus: assessment.paymentStatus, courtesy: assessment.stripePaymentIntentId?.startsWith("cupom:") ? assessment.stripePaymentIntentId.slice(6) : null,
            paidAt: assessment.paidAt, currentStep: assessment.currentStep, overallScore: assessment.overallScore, submittedAt: assessment.submittedAt,
            resultViewedAt: assessment.resultViewedAt, reportEmailSentAt: assessment.reportEmailSentAt, reportViewedAt: assessment.reportViewedAt, isTest: assessment.isTest,
          },
          planInterestAt, planCheckoutAt,
          plan: plan && { id: plan.id, status: plan.status, sessionScheduledFor: plan.sessionScheduledFor, sessionBookedAt: plan.sessionBookedAt, paymentStatus: plan.paymentStatus, paidAt: plan.paidAt, period: plan.period },
        };
      }).sort((a, b) => ms(b.lastActivityAt) - ms(a.lastActivityAt));
    }),
    deleteLead: adminProcedure.input(z.object({ userId: z.number().int().positive(), confirm: z.literal("EXCLUIR") })).mutation(async ({ input }) => {
      const result = await deleteLeadCompletely(input.userId);
      if (!result.deleted) throw new TRPCError({ code: "BAD_REQUEST", message: result.reason });
      return result;
    }),
    /** Envia o e-mail de acompanhamento direto pela plataforma (contato@), sem abrir programa de e-mail. */
    sendLeadEmail: adminProcedure.input(z.object({ userId: z.number().int().positive(), subject: z.string().trim().min(3).max(160), text: z.string().trim().min(10).max(6000) })).mutation(async ({ input }) => {
      const { userRows } = await getLeadData();
      const lead = userRows.find(user => user.id === input.userId);
      if (!lead?.email) throw new TRPCError({ code: "BAD_REQUEST", message: "Este lead não tem e-mail cadastrado." });
      const sent = await sendFollowUpEmail({ to: lead.email, subject: input.subject, text: input.text });
      if (!sent) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: `O e-mail não foi enviado: ${lastEmailError() ?? "erro desconhecido"}. Tente pelo Gmail ou WhatsApp.` });
      await addLeadContact({ userId: input.userId, contactedAt: new Date(), channel: "email", note: `E-mail enviado pela plataforma: “${input.subject}”` });
      return { sent: true, to: lead.email };
    }),
    leadFollowUp: adminProcedure.input(z.object({ userId: z.number().int().positive(), note: z.string().max(4000).nullable().optional(), contacted: z.boolean().optional() })).mutation(async ({ input }) => {
      await setLeadFollowUp(input.userId, { note: input.note, contacted: input.contacted });
      return { saved: true };
    }),
    /** Histórico de contatos do lead, do mais recente ao mais antigo. */
    leadContacts: adminProcedure.input(z.object({ userId: z.number().int().positive() })).query(({ input }) => listLeadContacts(input.userId)),
    /** Novo registro de contato com data própria; nunca sobrescreve os anteriores. */
    addLeadContact: adminProcedure.input(z.object({
      userId: z.number().int().positive(),
      date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
      channel: z.enum(CONTACT_CHANNELS),
      note: z.string().trim().max(4000).optional(),
      nextFollowUpDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
    })).mutation(async ({ input }) => {
      // Datas do calendário ao meio-dia de Brasília, para não mudar de dia por fuso.
      const atNoon = (date: string) => new Date(`${date}T12:00:00-03:00`);
      const today = new Date();
      const contactedAt = input.date === today.toLocaleDateString("sv-SE", { timeZone: "America/Sao_Paulo" }) ? today : atNoon(input.date);
      await addLeadContact({ userId: input.userId, contactedAt, channel: input.channel, note: input.note, nextFollowUpAt: input.nextFollowUpDate ? atNoon(input.nextFollowUpDate) : null });
      return { saved: true };
    }),
    /** Envia agora os convites automáticos pendentes (o servidor também faz isso sozinho a cada hora). */
    runDiagnosticInvites: adminProcedure.mutation(() => runDiagnosticInvites({ baseUrl: linkUrl() })),
    testEmail: adminProcedure.input(z.object({ to: z.string().email().max(320) })).mutation(async ({ input }) => sendTestEmail(input.to)),
    saveReportEdits: adminProcedure.input(z.object({
      assessmentId: z.number().int().positive(),
      edits: z.object({
        centralPattern: z.string().max(3000).optional(),
        dimensions: z.record(z.string().max(40), z.object({
          reading: z.string().max(3000).optional(),
          firstStep: z.string().max(1500).optional(),
          actions: z.string().max(4000).optional(),
          signal: z.string().max(1000).optional(),
        })).optional(),
        questions: z.string().max(4000).optional(),
        specialistNote: z.string().max(6000).optional(),
        videoUrl: z.string().max(500).refine(value => value.trim() === "" || isHttpsUrl(value), "Cole um link que comece com https://").optional(),
        texts: z.record(z.string().max(80), z.string().max(6000)).refine(value => Object.keys(value).length <= 120, "Edições demais.").optional(),
      }),
    })).mutation(async ({ input }) => {
      const assessment = await getAssessmentById(input.assessmentId);
      if (!assessment) throw new TRPCError({ code: "NOT_FOUND", message: "Avaliação não encontrada." });
      const clean = JSON.parse(JSON.stringify(input.edits, (_key, value) => typeof value === "string" && value.trim() === "" ? undefined : value));
      const cleanJson = JSON.stringify(clean).replace(/,?"(dimensions|texts)":\{\}/g, "").replace("{,", "{");
      const hasContent = cleanJson !== "{}";
      await setReportEdits(input.assessmentId, hasContent ? JSON.stringify(clean) : null);
      return { saved: true };
    }),
    deleteTest: adminProcedure.input(z.object({ assessmentId: z.number().int().positive(), confirm: z.literal("EXCLUIR") })).mutation(async ({ input }) => {
      const assessment = await getAssessmentById(input.assessmentId);
      if (!assessment) throw new TRPCError({ code: "NOT_FOUND", message: "Avaliação não encontrada." });
      const owner = await getUserById(assessment.userId);
      // Só diagnósticos de teste podem ser excluídos, para proteger registros de clientes reais.
      if (!assessment.isTest && owner?.role !== "admin") throw new TRPCError({ code: "FORBIDDEN", message: "Só é possível excluir diagnósticos marcados como teste." });
      await deleteAssessment(input.assessmentId);
      return { deleted: true };
    }),
    setStatus: adminProcedure.input(z.object({ assessmentId: z.number().int().positive(), status: z.enum(["submitted", "in_review"]) })).mutation(async ({ ctx, input }) => {
      const assessment = await getAssessmentById(input.assessmentId);
      if (!assessment) throw new TRPCError({ code: "NOT_FOUND", message: "Avaliação não encontrada." });
      if (assessment.status === "draft") throw new TRPCError({ code: "PRECONDITION_FAILED", message: "O questionário ainda não foi enviado pelo cliente." });
      await addReview(input.assessmentId, ctx.user.id, "needs_review", input.status === "in_review" ? "Colocado em revisão no painel." : "Devolvido para a fila no painel.");
      if (input.status === "submitted") await setAssessmentStatus(input.assessmentId, "submitted");
      return { status: input.status };
    }),
    setTest: adminProcedure.input(z.object({ assessmentId: z.number().int().positive(), isTest: z.boolean() })).mutation(async ({ input }) => {
      const assessment = await getAssessmentById(input.assessmentId);
      if (!assessment) throw new TRPCError({ code: "NOT_FOUND", message: "Avaliação não encontrada." });
      await setAssessmentTest(input.assessmentId, input.isTest);
      return { isTest: input.isTest };
    }),
    /**
     * Teste completo: cria, na conta da administradora, um diagnóstico de teste já respondido,
     * pago sem cobrança e aprovado sem enviar e-mail, e abre o planejamento dele.
     */
    createFullTest: adminProcedure.input(z.object({ profile: z.enum(["fragil", "intermediario", "maduro"]).default("intermediario") })).mutation(async ({ ctx, input }) => {
      const company = await getCompanyForUser(ctx.user.id);
      if (!company) throw new TRPCError({ code: "PRECONDITION_FAILED", message: "Cadastre os dados da empresa na sua conta (Minha área) antes de criar um teste." });
      const created = await createAssessment(ctx.user.id, company.id, DIAGNOSTIC_VERSION);
      await saveAnswers(created.id, testAnswers(input.profile, DIAGNOSTIC_VERSION), 9, "submitted", TEST_CONTEXT, DIAGNOSTIC_VERSION);
      await setAssessmentTest(created.id, true);
      await markAssessmentPaidInDb(created.id, "teste-admin");
      await addReview(created.id, ctx.user.id, "approved", "Teste completo criado pelo painel (sem cobrança e sem e-mail ao cliente).");
      const plan = await openOrCreatePlan(created.id);
      return { assessmentId: created.id, planId: plan.id };
    }),
    approve: adminProcedure.input(z.object({ assessmentId: z.number().int().positive(), status: z.enum(["needs_review", "approved"]), note: z.string().max(2000).nullable() })).mutation(async ({ ctx, input }) => {
      const before = await getAssessmentById(input.assessmentId);
      if (!before) throw new TRPCError({ code: "NOT_FOUND", message: "Avaliação não encontrada." });
      await addReview(input.assessmentId, ctx.user.id, input.status, input.note);
      if (input.status === "approved" && before.status !== "approved" && !before.isTest) await recordJourneyEvent(before.userId, "relatorio_liberado", { assessmentId: before.id });
      if (input.status !== "approved" || before.status === "approved") return { approved: input.status === "approved", emailSent: false, emailTo: null, emailError: null };
      const company = await getCompanyById(before.companyId);
      const owner = await getUserById(before.userId);
      const emailTo = company?.email || owner?.email || null;
      const emailSent = emailTo ? await sendReportReleasedEmail({ to: emailTo, responsibleName: company?.responsibleName ?? owner?.name, assessmentId: before.id, hasVideo: Boolean(parseReportEdits(before.reportEdits).videoUrl), baseUrl: linkUrl() }) : false;
      if (emailSent) await markReportEmailSent(before.id);
      return { approved: true, emailSent, emailTo, emailError: emailSent ? null : lastEmailError() };
    }),
  }),
  /** Rastreamento da jornada: cliques e escolhas feitos na tela (os demais passos são gravados no servidor). */
  journey: router({
    track: protectedProcedure.input(z.object({ event: z.enum(CLIENT_JOURNEY_EVENTS), source: z.string().max(60).optional(), assessmentId: z.number().int().positive().optional(), planId: z.number().int().positive().optional() })).mutation(async ({ ctx, input }) => {
      const source = input.event === "planejamento_interesse" && input.source && !(input.source in INTEREST_SOURCES) ? "outro" : input.source;
      await recordJourneyEvent(ctx.user.id, input.event, { assessmentId: input.assessmentId, planId: input.planId, source, role: ctx.user.role });
      return { ok: true as const };
    }),
    summary: adminProcedure.input(z.object({ days: z.number().int().positive().max(3650).nullable() })).query(({ input }) => journeySummary(input.days)),
    ofUser: adminProcedure.input(z.object({ userId: z.number().int().positive() })).query(({ input }) => journeyOfUser(input.userId)),
  }),
  /** Planejamento Estratégico Inteligente (Produto 2). Edição só pela administradora; o cliente vê o plano publicado. */
  planning: router({
    list: adminProcedure.query(() => listPlans()),
    open: adminProcedure.input(z.object({ assessmentId: z.number().int().positive() })).mutation(async ({ input }) => {
      const plan = await openOrCreatePlan(input.assessmentId);
      return { planId: plan.id };
    }),
    get: adminProcedure.input(z.object({ planId: z.number().int().positive() })).query(async ({ input }) => {
      const plan = await requirePlan(input.planId);
      const loaded = await loadDiagnostic(plan.assessmentId);
      const { assessment, result, company } = loaded;
      const [sources, usage] = await Promise.all([listSources(plan.id), aiUsage(plan.id)]);
      const adjustmentPreview = plan.paymentStatus === "paid" && plan.period
        ? Object.fromEntries(await Promise.all(PLAN_PERIODS.map(async period => [period, adjustmentAmount(plan.priceInCents ?? 0, (await planQuote(plan, period, plan.paidAt ?? new Date())).priceInCents, adjustmentKind(plan.period!, period))] as const))) as Record<PlanPeriod, number>
        : null;
      return { clientEnabled: planningClientEnabled(), bookingConfigured: Boolean(clarityBookingUrl()), bookableFrom: await bookableFrom(plan), adjustmentPreview, isTest: await isTestPlan(plan), quotes: await planQuotes(plan), reviewItems: reviewItemsFor(loaded), plan: toClientPlan(plan), diagnostic: result, assessment: { id: assessment.id, contextChallenge: assessment.contextChallenge, contextExpectation: assessment.contextExpectation, submittedAt: assessment.submittedAt }, company, sources: sources.map(source => ({ ...source, size: source.content.length, preview: source.content.slice(0, 600) })), usage };
    }),
    source: adminProcedure.input(z.object({ planId: z.number().int().positive(), sourceId: z.number().int().positive() })).query(async ({ input }) => {
      const source = (await listSources(input.planId)).find(item => item.id === input.sourceId);
      if (!source) throw new TRPCError({ code: "NOT_FOUND", message: "Material não encontrado." });
      return source;
    }),
    save: adminProcedure.input(z.object({ planId: z.number().int().positive(), revision: z.number().int().min(0), data: planDataSchema })).mutation(async ({ input }) => {
      const plan = await requirePlan(input.planId);
      return savePlanData(input.planId, input.data, input.revision, plan.period);
    }),
    addSource: adminProcedure.input(z.object({ planId: z.number().int().positive(), kind: z.enum(["transcript", "note", "document"]), title: z.string().min(1).max(200), content: z.string().min(1).max(600_000) })).mutation(async ({ input }) => {
      await requirePlan(input.planId);
      await addSource(input.planId, input);
      return { ok: true as const };
    }),
    deleteSource: adminProcedure.input(z.object({ planId: z.number().int().positive(), sourceId: z.number().int().positive() })).mutation(async ({ input }) => {
      await deleteSource(input.planId, input.sourceId);
      return { ok: true as const };
    }),
    organize: adminProcedure.input(z.object({ planId: z.number().int().positive(), sourceIds: z.array(z.number().int().positive()).min(1).max(10) })).mutation(({ input }) => organizeSources(input.planId, input.sourceIds)),
    suggestQuestions: adminProcedure.input(z.object({ planId: z.number().int().positive() })).mutation(({ input }) => suggestQuestions(input.planId)),
    draftSummary: adminProcedure.input(z.object({ planId: z.number().int().positive() })).mutation(async ({ input }) => {
      const plan = await requirePlan(input.planId);
      if (plan.stage !== "liberado") throw new TRPCError({ code: "PRECONDITION_FAILED", message: "O relatório é liberado depois da contratação do prazo." });
      return { text: await draftExecutiveSummary(input.planId) };
    }),
    /** Conclui a sessão de clareza com a decisão sobre o prazo (manter ou sugerir upgrade/downgrade). */
    concludeSession: adminProcedure.input(z.object({ planId: z.number().int().positive(), decision: z.discriminatedUnion("kind", [z.object({ kind: z.literal("manter") }), z.object({ kind: z.literal("ajustar"), to: z.enum(PLAN_PERIODS), note: z.string().max(2000) })]) })).mutation(async ({ input }) => {
      const result = await concludeSession(input.planId, input.decision);
      const plan = await getPlanById(input.planId);
      if (plan) await recordJourneyEvent(plan.userId, "sessao_concluida", { assessmentId: plan.assessmentId, planId: plan.id });
      return result;
    }),
    reopenSession: adminProcedure.input(z.object({ planId: z.number().int().positive() })).mutation(async ({ input }) => {
      await reopenSession(input.planId);
      return { ok: true as const };
    }),
    /** Link de pagamento do prazo, para a consultora enviar ao cliente que ainda não contratou. */
    adminCheckout: adminProcedure.input(z.object({ planId: z.number().int().positive(), period: z.enum(PLAN_PERIODS) })).mutation(async ({ ctx, input }) => {
      const plan = await requirePlan(input.planId);
      if (plan.paymentStatus === "paid") throw new TRPCError({ code: "PRECONDITION_FAILED", message: "Este planejamento já foi contratado." });
      const { company } = await loadDiagnostic(plan.assessmentId);
      const owner = await getUserById(plan.userId);
      try {
        return await createPlanCheckout(ctx.req, { email: company?.email || owner?.email, name: company?.responsibleName ?? owner?.name }, plan.id, await planQuote(plan, input.period), "/app");
      } catch (error) {
        throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: error instanceof Error ? error.message : "Não foi possível gerar o pagamento." });
      }
    }),
    /** Link da diferença do upgrade sugerido, para a consultora enviar. */
    adminAdjustmentCheckout: adminProcedure.input(z.object({ planId: z.number().int().positive() })).mutation(async ({ ctx, input }) => {
      const plan = await requirePlan(input.planId);
      const upgrade = openUpgrade(plan);
      if (!upgrade) throw new TRPCError({ code: "PRECONDITION_FAILED", message: "Não há upgrade aguardando pagamento." });
      const { company } = await loadDiagnostic(plan.assessmentId);
      const owner = await getUserById(plan.userId);
      try {
        return await createAdjustmentCheckout(ctx.req, { email: company?.email || owner?.email, name: company?.responsibleName ?? owner?.name }, plan.id, upgrade, "/app");
      } catch (error) {
        throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: error instanceof Error ? error.message : "Não foi possível gerar o pagamento." });
      }
    }),
    /** A consultora registra a resposta que o cliente deu por outro canal (WhatsApp, reunião). */
    adminRespondAdjustment: adminProcedure.input(z.object({ planId: z.number().int().positive(), choice: z.enum(["manter", "credito", "devolucao"]) })).mutation(({ input }) => respondAdjustment(input.planId, input.choice, "consultora")),
    settleAdjustment: adminProcedure.input(z.object({ planId: z.number().int().positive(), action: z.enum(["cancelar", "devolvido"]) })).mutation(async ({ input }) => {
      await settleAdjustment(input.planId, input.action);
      return { ok: true as const };
    }),
    /** Só para diagnósticos de teste: registra a contratação (ou o upgrade sugerido) sem cobrança. */
    releaseTest: adminProcedure.input(z.object({ planId: z.number().int().positive(), period: z.enum(PLAN_PERIODS) })).mutation(async ({ input }) => {
      const plan = await requirePlan(input.planId);
      if (!(await isTestPlan(plan))) throw new TRPCError({ code: "FORBIDDEN", message: "A liberação sem pagamento é só para diagnósticos de teste." });
      if (plan.paymentStatus === "paid") {
        const upgrade = openUpgrade(plan);
        if (!upgrade) throw new TRPCError({ code: "PRECONDITION_FAILED", message: "Este planejamento já foi contratado." });
        await markAdjustmentPaid(plan.id, upgrade.to, "teste-admin", 0);
        return { ok: true as const };
      }
      await markPlanPaid(plan.id, input.period, "teste-admin", 0);
      return { ok: true as const };
    }),
    /** Link público da agenda da sessão de clareza (mesmo link em todo o site). */
    bookingUrl: publicProcedure.query(() => clarityBookingUrl()),
    /** Cliente: em que passo da contratação do planejamento ele está (administradoras veem em modo teste). */
    journey: protectedProcedure.query(async ({ ctx }) => {
      if (!planningClientEnabled() && ctx.user.role !== "admin") return null;
      return clientJourney(ctx.user.id);
    }),
    confirmBooking: protectedProcedure.input(z.object({ planId: z.number().int().positive(), scheduledFor: z.string().datetime({ offset: true }) })).mutation(async ({ ctx, input }) => {
      const plan = await getPlanById(input.planId);
      if ((!planningClientEnabled() && ctx.user.role !== "admin") || !plan || plan.userId !== ctx.user.id) throw new TRPCError({ code: "NOT_FOUND", message: "Planejamento não encontrado." });
      const when = new Date(input.scheduledFor);
      const now = Date.now();
      if (when.getTime() < now - 60 * 60 * 1000 || when.getTime() > now + 180 * 86400000) throw new TRPCError({ code: "BAD_REQUEST", message: "Informe a data e o horário que você escolheu na agenda." });
      await recordBooking(plan, when);
      await recordJourneyEvent(ctx.user.id, "sessao_agendada", { assessmentId: plan.assessmentId, planId: plan.id, role: ctx.user.role });
      return { planId: plan.id, scheduledFor: when };
    }),
    /** Cliente: contrata o prazo a partir do diagnóstico liberado, aceitando as condições. */
    checkout: protectedProcedure.input(z.object({ assessmentId: z.number().int().positive(), period: z.enum(PLAN_PERIODS), acceptTerms: z.literal(true) })).mutation(async ({ ctx, input }) => {
      if (!planningClientEnabled() && ctx.user.role !== "admin") throw new TRPCError({ code: "NOT_FOUND", message: "Planejamento não encontrado." });
      const assessment = await getAssessmentForUser(input.assessmentId, ctx.user.id);
      if (!assessment || assessment.status !== "approved") throw new TRPCError({ code: "NOT_FOUND", message: "Diagnóstico não encontrado." });
      const plan = await openOrCreatePlan(assessment.id);
      if (plan.paymentStatus === "paid") throw new TRPCError({ code: "PRECONDITION_FAILED", message: "Este planejamento já foi contratado." });
      await recordTermsAccepted(plan.id);
      await recordJourneyEvent(ctx.user.id, "planejamento_pagamento_aberto", { assessmentId: assessment.id, planId: plan.id, source: input.period, role: ctx.user.role });
      try {
        return await createPlanCheckout(ctx.req, ctx.user, plan.id, await planQuote(plan, input.period), "/app");
      } catch (error) {
        throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: error instanceof Error ? error.message : "Não foi possível iniciar o pagamento." });
      }
    }),
    confirmPayment: protectedProcedure.input(z.object({ planId: z.number().int().positive(), paymentId: z.string().regex(/^\d{1,30}$/) })).mutation(async ({ ctx, input }) => {
      const plan = await getPlanById(input.planId);
      if (!plan || plan.userId !== ctx.user.id) throw new TRPCError({ code: "NOT_FOUND", message: "Planejamento não encontrado." });
      const paid = await confirmPlanCheckout(input.paymentId, plan.id);
      return { paid: paid || (plan.paymentStatus === "paid" && !openUpgrade(plan)) };
    }),
    publish: adminProcedure.input(z.object({ planId: z.number().int().positive(), published: z.boolean() })).mutation(async ({ input }) => {
      await requirePlan(input.planId);
      if (input.published && !planningClientEnabled()) throw new TRPCError({ code: "PRECONDITION_FAILED", message: "Modo teste: a publicação para o cliente está desativada." });
      if (input.published) {
        const plan = await requirePlan(input.planId);
        if (plan.stage !== "liberado" || plan.paymentStatus !== "paid") throw new TRPCError({ code: "PRECONDITION_FAILED", message: "Só é possível publicar um planejamento contratado." });
        const issues = tierViolations(parsePlanData(JSON.parse(plan.data || "{}")), plan.period);
        if (issues.length) throw new TRPCError({ code: "PRECONDITION_FAILED", message: issues[0] });
      }
      await setPlanStatus(input.planId, input.published ? "published" : "draft");
      if (input.published) {
        const plan = await requirePlan(input.planId);
        await recordJourneyEvent(plan.userId, "plano_publicado", { assessmentId: plan.assessmentId, planId: plan.id });
      }
      return { published: input.published };
    }),
    /** O cliente (dono do plano publicado) e a consultora marcam a situação de uma etapa. */
    setActionStatus: protectedProcedure.input(z.object({ planId: z.number().int().positive(), actionId: z.string().min(1).max(40), status: z.enum(["nao_iniciada", "em_andamento", "concluida", "bloqueada"]) })).mutation(async ({ ctx, input }) => {
      const plan = await getPlanById(input.planId);
      const isAdmin = ctx.user.role === "admin";
      if (!plan || (!isAdmin && (!planningClientEnabled() || plan.userId !== ctx.user.id || plan.status !== "published"))) throw new TRPCError({ code: "NOT_FOUND", message: "Planejamento não encontrado." });
      const updated = await updateActionStatus(input.planId, input.actionId, input.status);
      if (input.status === "concluida") await recordJourneyEvent(ctx.user.id, "etapa_concluida", { assessmentId: plan.assessmentId, planId: plan.id, role: ctx.user.role });
      return updated;
    }),
    mine: protectedProcedure.query(({ ctx }) => (planningClientEnabled() ? listPublishedPlansForUser(ctx.user.id) : [])),
    view: protectedProcedure.input(z.object({ planId: z.number().int().positive() })).query(async ({ ctx, input }) => {
      const plan = await getPlanById(input.planId);
      const isAdmin = ctx.user.role === "admin";
      // Mesmo erro para "não existe" e "não é seu", para não revelar planos de outras empresas.
      if (!plan || (!isAdmin && (!planningClientEnabled() || plan.userId !== ctx.user.id || plan.status !== "published"))) throw new TRPCError({ code: "NOT_FOUND", message: "Planejamento não encontrado." });
      const { result, company } = await loadDiagnostic(plan.assessmentId);
      if (plan.userId === ctx.user.id) await recordJourneyEvent(ctx.user.id, "plano_visto", { assessmentId: plan.assessmentId, planId: plan.id, role: ctx.user.role });
      const clientPlan = toClientPlan(plan);
      // Fase 3 (serviços da consultoria e parceiros) só no painel da consultora por enquanto.
      return { plan: { ...clientPlan, data: clientSafePlan(clientPlan.data) }, diagnostic: result, companyName: company?.name ?? null, sector: company?.sector ?? null, preview: plan.status !== "published" };
    }),
  }),
});

export type AppRouter = typeof appRouter;
