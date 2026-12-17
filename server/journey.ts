import { and, desc, eq, gte, inArray, sql } from "drizzle-orm";
import { journeyEvents } from "../drizzle/schema";
import { getDb, getUserById } from "./db";
import { JOURNEY_EVENTS, type JourneyEvent } from "@shared/journey";

/** Eventos de "abrir uma página": a mesma pessoa só conta de novo depois desse intervalo. */
const VIEW_EVENTS: JourneyEvent[] = ["resultado_visto", "relatorio_visto", "plano_visto"];
const VIEW_WINDOW_MS = 30 * 60 * 1000;

/**
 * Registra um passo da jornada. Nunca derruba a operação principal: qualquer falha só vai para o log.
 * Administradoras não geram eventos (testes e conferências não entram nas métricas).
 */
export async function recordJourneyEvent(userId: number, event: JourneyEvent, extra: { assessmentId?: number | null; planId?: number | null; source?: string | null; role?: string } = {}) {
  try {
    const db = await getDb();
    if (!db || !(event in JOURNEY_EVENTS)) return;
    const role = extra.role ?? (await getUserById(userId))?.role;
    if (role === "admin") return;
    if (VIEW_EVENTS.includes(event)) {
      const [last] = await db.select({ createdAt: journeyEvents.createdAt }).from(journeyEvents)
        .where(and(eq(journeyEvents.userId, userId), eq(journeyEvents.event, event))).orderBy(desc(journeyEvents.createdAt)).limit(1);
      if (last && Date.now() - new Date(last.createdAt).getTime() < VIEW_WINDOW_MS) return;
    }
    await db.insert(journeyEvents).values({ userId, event, assessmentId: extra.assessmentId ?? null, planId: extra.planId ?? null, source: extra.source?.slice(0, 60) ?? null });
  } catch (error) {
    console.error("[Jornada] Falha ao registrar evento", event, error);
  }
}

/**
 * Resumo para o painel: pessoas únicas por evento no período, cliques por origem e,
 * por pessoa, a última vez de cada evento (para as etapas do funil de leads).
 */
export async function journeySummary(sinceDays: number | null) {
  const db = await getDb();
  if (!db) return { people: {} as Record<string, number>, total: {} as Record<string, number>, sources: {} as Record<string, number>, lastByUser: {} as Record<number, Record<string, string>> };
  const since = sinceDays ? new Date(Date.now() - sinceDays * 86400000) : new Date(0);
  const counts = await db.select({ event: journeyEvents.event, people: sql<number>`count(distinct ${journeyEvents.userId})`, total: sql<number>`count(*)` })
    .from(journeyEvents).where(gte(journeyEvents.createdAt, since)).groupBy(journeyEvents.event);
  const sources = await db.select({ source: journeyEvents.source, people: sql<number>`count(distinct ${journeyEvents.userId})` })
    .from(journeyEvents).where(and(gte(journeyEvents.createdAt, since), eq(journeyEvents.event, "planejamento_interesse"))).groupBy(journeyEvents.source);
  const last = await db.select({ userId: journeyEvents.userId, event: journeyEvents.event, at: sql<string>`max(${journeyEvents.createdAt})` })
    .from(journeyEvents).where(inArray(journeyEvents.event, ["planejamento_interesse", "planejamento_prazo_escolhido", "planejamento_pagamento_aberto"])).groupBy(journeyEvents.userId, journeyEvents.event);
  const lastByUser: Record<number, Record<string, string>> = {};
  for (const row of last) (lastByUser[row.userId] ??= {})[row.event] = new Date(row.at).toISOString();
  return {
    people: Object.fromEntries(counts.map(row => [row.event, Number(row.people)])),
    total: Object.fromEntries(counts.map(row => [row.event, Number(row.total)])),
    sources: Object.fromEntries(sources.map(row => [row.source ?? "sem_origem", Number(row.people)])),
    lastByUser,
  };
}

/** Linha do tempo de uma pessoa (mais recente primeiro). */
export async function journeyOfUser(userId: number) {
  const db = await getDb();
  if (!db) return [];
  return db.select().from(journeyEvents).where(eq(journeyEvents.userId, userId)).orderBy(desc(journeyEvents.createdAt)).limit(200);
}
