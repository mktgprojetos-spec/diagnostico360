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
    listOffersForUser: vi.fn(async () => [{ id: 7, assessmentId: 3, data: JSON.stringify({ objectives: [{ id: "o", title: "Crescer" }] }), sessionValidatedAt: new Date() }]),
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

  it("escolha do prazo só aparece ao cliente fora do modo teste", async () => {
    const caller = appRouter.createCaller(ctx("user"));
    await expect(caller.planning.offer()).resolves.toBeNull();
    process.env.PLANNING_CLIENT_ENABLED = "true";
    await expect(caller.planning.offer()).resolves.toMatchObject({ planId: 7, objectives: ["Crescer"], quotes: { trimestral: { priceInCents: 159700 } } });
  });

  it("não publica plano ainda não contratado", async () => {
    process.env.PLANNING_CLIENT_ENABLED = "true";
    const caller = appRouter.createCaller(ctx("admin", 1));
    await expect(caller.planning.publish({ planId: 7, published: true })).rejects.toMatchObject({ code: "PRECONDITION_FAILED" });
  });

  it("agendamento: só com link válido do Google Agenda, só para o dono e fora do modo teste", async () => {
    const caller = appRouter.createCaller(ctx("user"));
    process.env.PLANNING_CLIENT_ENABLED = "true";
    await expect(caller.planning.booking()).resolves.toBeNull(); // sem link configurado
    process.env.CLARITY_BOOKING_URL = "https://evil.example.com/agenda";
    await expect(caller.planning.booking()).resolves.toBeNull();
    process.env.CLARITY_BOOKING_URL = "https://calendar.app.google/abc123";
    await expect(caller.planning.booking()).resolves.toMatchObject({ assessmentId: 3, url: "https://calendar.app.google/abc123", scheduledFor: null });
    await expect(appRouter.createCaller(ctx("user", 99)).planning.booking({ assessmentId: 3 })).resolves.toBeNull();
    const when = new Date(Date.now() + 3 * 86400000).toISOString();
    await expect(caller.planning.confirmBooking({ assessmentId: 3, scheduledFor: when })).resolves.toMatchObject({ planId: 7 });
    await expect(caller.planning.confirmBooking({ assessmentId: 3, scheduledFor: "2020-01-01T10:00:00.000Z" })).rejects.toMatchObject({ code: "BAD_REQUEST" });
    delete process.env.PLANNING_CLIENT_ENABLED;
    await expect(caller.planning.booking()).resolves.toBeNull();
    await expect(appRouter.createCaller(ctx("admin", 42)).planning.booking()).resolves.toMatchObject({ assessmentId: 3 });
  });
});
