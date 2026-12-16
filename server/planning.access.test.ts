import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("./planning", async importOriginal => {
  const actual = await importOriginal<typeof import("./planning")>();
  const plan = { id: 7, assessmentId: 3, companyId: 1, userId: 42, status: "published", data: "{}", revision: 0, stage: "contratacao", period: null, priceInCents: null, paymentStatus: "pending", paymentId: null, paidAt: null, sessionValidatedAt: new Date(), publishedAt: new Date(), createdAt: new Date(), updatedAt: new Date() };
  return {
    ...actual,
    getPlanById: vi.fn(async () => plan),
    listPublishedPlansForUser: vi.fn(async () => [{ id: 7, assessmentId: 3, publishedAt: new Date(), updatedAt: new Date() }]),
    loadDiagnostic: vi.fn(async () => ({ result: { dimensions: [] }, company: { name: "Teste", sector: "x" } })),
    setPlanStatus: vi.fn(async () => undefined),
    isTestPlan: vi.fn(async () => false),
    getPlanByAssessment: vi.fn(async () => undefined),
    recordBooking: vi.fn(async () => 7),
    markPlanPaid: vi.fn(async () => true),
    planQuotes: vi.fn(async () => ({ trimestral: { priceInCents: 159700 } })),
    clientJourney: vi.fn(async () => ({ step: "contratar", assessmentId: 3, planId: null, quotes: { trimestral: { priceInCents: 159700 } }, objectives: [], credit: null })),
  };
});

vi.mock("./db", async importOriginal => {
  const actual = await importOriginal<typeof import("./db")>();
  const approved = { id: 3, userId: 42, status: "approved" };
  return { ...actual, getAssessmentForUser: vi.fn(async (id: number, userId: number) => (id === 3 && userId === 42 ? approved : undefined)), getAssessmentsForUser: vi.fn(async (userId: number) => (userId === 42 ? [approved] : [])) };
});

import { appRouter } from "./routers";
import type { TrpcContext } from "./_core/context";

function ctx(role: "user" | "admin", id = 42): TrpcContext {
  return { user: { id, openId: `u${id}`, email: "a@b.com", name: "A", loginMethod: "x", role, createdAt: new Date(), updatedAt: new Date(), lastSignedIn: new Date() }, req: { protocol: "https", headers: {} } as TrpcContext["req"], res: { clearCookie: () => {} } as unknown as TrpcContext["res"] } as TrpcContext;
}

describe("Produto 2 em modo teste (somente admin)", () => {
  afterEach(() => { delete process.env.PLANNING_CLIENT_ENABLED; delete process.env.CLARITY_BOOKING_URL; });

  it("cliente não vê o plano nem o cartão enquanto o modo teste estiver ativo", async () => {
    const caller = appRouter.createCaller(ctx("user"));
    await expect(caller.planning.mine()).resolves.toEqual([]);
    await expect(caller.planning.view({ planId: 7 })).rejects.toMatchObject({ code: "NOT_FOUND" });
  });

  it("administradora pré-visualiza, mas não publica", async () => {
    const caller = appRouter.createCaller(ctx("admin", 1));
    await expect(caller.planning.view({ planId: 7 })).resolves.toMatchObject({ companyName: "Teste" });
    await expect(caller.planning.publish({ planId: 7, published: true })).rejects.toMatchObject({ code: "PRECONDITION_FAILED" });
  });

  it("com PLANNING_CLIENT_ENABLED=true o cliente dono acessa o plano publicado", async () => {
    process.env.PLANNING_CLIENT_ENABLED = "true";
    const caller = appRouter.createCaller(ctx("user"));
    await expect(caller.planning.mine()).resolves.toHaveLength(1);
    await expect(caller.planning.view({ planId: 7 })).resolves.toMatchObject({ companyName: "Teste" });
    await expect(appRouter.createCaller(ctx("user", 99)).planning.view({ planId: 7 })).rejects.toMatchObject({ code: "NOT_FOUND" });
  });

  it("liberação sem pagamento só vale para diagnóstico de teste", async () => {
    const caller = appRouter.createCaller(ctx("admin", 1));
    await expect(caller.planning.releaseTest({ planId: 7, period: "trimestral" })).rejects.toMatchObject({ code: "FORBIDDEN" });
  });

  it("a contratação só aparece ao cliente fora do modo teste", async () => {
    const caller = appRouter.createCaller(ctx("user"));
    await expect(caller.planning.journey()).resolves.toBeNull();
    process.env.PLANNING_CLIENT_ENABLED = "true";
    await expect(caller.planning.journey()).resolves.toMatchObject({ step: "contratar", assessmentId: 3 });
    delete process.env.PLANNING_CLIENT_ENABLED;
    await expect(appRouter.createCaller(ctx("admin", 42)).planning.journey()).resolves.toMatchObject({ step: "contratar" });
  });

  it("contratar exige aceitar as condições e um diagnóstico liberado do próprio cliente", async () => {
    process.env.PLANNING_CLIENT_ENABLED = "true";
    const caller = appRouter.createCaller(ctx("user"));
    await expect(caller.planning.checkout({ assessmentId: 3, period: "trimestral", acceptTerms: false as unknown as true })).rejects.toMatchObject({ code: "BAD_REQUEST" });
    await expect(appRouter.createCaller(ctx("user", 99)).planning.checkout({ assessmentId: 3, period: "trimestral", acceptTerms: true })).rejects.toMatchObject({ code: "NOT_FOUND" });
  });

  it("não publica plano ainda não contratado", async () => {
    process.env.PLANNING_CLIENT_ENABLED = "true";
    const caller = appRouter.createCaller(ctx("admin", 1));
    await expect(caller.planning.publish({ planId: 7, published: true })).rejects.toMatchObject({ code: "PRECONDITION_FAILED" });
  });

  it("agendamento: só o dono do planejamento, com data válida e fora do modo teste", async () => {
    const caller = appRouter.createCaller(ctx("user"));
    const when = new Date(Date.now() + 10 * 86400000).toISOString();
    await expect(caller.planning.confirmBooking({ planId: 7, scheduledFor: when })).rejects.toMatchObject({ code: "NOT_FOUND" });
    process.env.PLANNING_CLIENT_ENABLED = "true";
    await expect(caller.planning.confirmBooking({ planId: 7, scheduledFor: when })).resolves.toMatchObject({ planId: 7 });
    await expect(caller.planning.confirmBooking({ planId: 7, scheduledFor: "2020-01-01T10:00:00.000Z" })).rejects.toMatchObject({ code: "BAD_REQUEST" });
    await expect(appRouter.createCaller(ctx("user", 99)).planning.confirmBooking({ planId: 7, scheduledFor: when })).rejects.toMatchObject({ code: "NOT_FOUND" });
  });

  it("ajuste de prazo é exclusivo da administradora", async () => {
    process.env.PLANNING_CLIENT_ENABLED = "true";
    const procedures = Object.keys(appRouter._def.procedures);
    expect(procedures).not.toContain("planning.respondAdjustment");
    expect(procedures).not.toContain("planning.adjustmentCheckout");
    await expect(appRouter.createCaller(ctx("user")).planning.adminRespondAdjustment({ planId: 7, choice: "manter" })).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(appRouter.createCaller(ctx("user")).planning.adminAdjustmentCheckout({ planId: 7 })).rejects.toMatchObject({ code: "FORBIDDEN" });
  });
});
