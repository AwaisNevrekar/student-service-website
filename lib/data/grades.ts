import "server-only";
import { and, eq } from "drizzle-orm";
import { gradeComponents, gradeScores } from "@/db/schema";
import { db, type Transaction } from "@/lib/db";
import {
  scoreProblems,
  type ComponentInput,
  type ComponentPatch,
  type ScoreInput,
  type ScorePatch,
} from "@/lib/schemas/grades";
import {
  change,
  componentColumns,
  findCourse,
  limitReached,
  one,
  refuse,
  scoreColumns,
  type GradeComponent,
  type GradeScore,
} from "./courses";

const MAX_COMPONENTS = 20;
const MAX_SCORES = 50;

const myComponent = (userId: string, componentId: string) =>
  and(eq(gradeComponents.userId, userId), eq(gradeComponents.id, componentId));
const myScore = (userId: string, scoreId: string) =>
  and(eq(gradeScores.userId, userId), eq(gradeScores.id, scoreId));

/** A new part goes to the end. */
export function createComponent(userId: string, courseId: string, input: ComponentInput): Promise<GradeComponent> {
  return change(userId, async (tx) => {
    await findCourse(tx, userId, courseId);
    const { length: position } = await componentsOf(tx, userId, courseId);
    if (position >= MAX_COMPONENTS) {
      throw limitReached(`This course has ${MAX_COMPONENTS} parts, the most it can have. Put small ones together.`);
    }
    return one(
      await tx.insert(gradeComponents).values({ ...input, position, userId, courseId }).returning(componentColumns),
    );
  });
}

export function updateComponent(
  userId: string,
  componentId: string,
  { position, ...fields }: ComponentPatch,
): Promise<GradeComponent> {
  return change(userId, async (tx) => {
    const component = { ...(await findComponent(tx, userId, componentId)), ...fields };
    await tx.update(gradeComponents).set(component).where(myComponent(userId, componentId));
    if (position !== undefined) {
      const others = (await componentsOf(tx, userId, component.courseId)).filter(({ id }) => id !== componentId);
      await savePositions(tx, userId, others.toSpliced(position, 0, component));
    }
    return findComponent(tx, userId, componentId);
  });
}

/** Deletes its scores with it, and closes the gap in the order. */
export function deleteComponent(userId: string, componentId: string): Promise<void> {
  return change(userId, async (tx) => {
    const { courseId } = one(
      await tx
        .delete(gradeComponents)
        .where(myComponent(userId, componentId))
        .returning({ courseId: gradeComponents.courseId }),
    );
    await savePositions(tx, userId, await componentsOf(tx, userId, courseId));
  });
}

export function createScore(userId: string, componentId: string, input: ScoreInput): Promise<GradeScore> {
  return change(userId, async (tx) => {
    await findComponent(tx, userId, componentId);
    const existing = await tx.$count(
      gradeScores,
      and(eq(gradeScores.userId, userId), eq(gradeScores.componentId, componentId)),
    );
    if (existing >= MAX_SCORES) throw limitReached(`This part has ${MAX_SCORES} scores, the most it can have.`);
    return one(await tx.insert(gradeScores).values({ ...input, userId, componentId }).returning(scoreColumns));
  });
}

export function updateScore(userId: string, scoreId: string, patch: ScorePatch): Promise<GradeScore> {
  return change(userId, async (tx) => {
    const current = one(await tx.select(scoreColumns).from(gradeScores).where(myScore(userId, scoreId)));
    refuse(scoreProblems({ ...current, ...patch }));
    if (Object.keys(patch).length === 0) return current;
    return one(await tx.update(gradeScores).set(patch).where(myScore(userId, scoreId)).returning(scoreColumns));
  });
}

export async function deleteScore(userId: string, scoreId: string): Promise<void> {
  one(await db().delete(gradeScores).where(myScore(userId, scoreId)).returning({ id: gradeScores.id }));
}

async function findComponent(tx: Transaction, userId: string, componentId: string): Promise<GradeComponent> {
  return one(await tx.select(componentColumns).from(gradeComponents).where(myComponent(userId, componentId)));
}

type Placed = Pick<GradeComponent, "id" | "position">;

function componentsOf(tx: Transaction, userId: string, courseId: string): Promise<Placed[]> {
  return tx
    .select({ id: gradeComponents.id, position: gradeComponents.position })
    .from(gradeComponents)
    .where(and(eq(gradeComponents.userId, userId), eq(gradeComponents.courseId, courseId)))
    .orderBy(gradeComponents.position, gradeComponents.id);
}

/** Numbers the parts 0, 1, 2... in the given order, writing only those that moved. */
async function savePositions(tx: Transaction, userId: string, ordered: readonly Placed[]): Promise<void> {
  for (const [position, component] of ordered.entries()) {
    if (component.position === position) continue;
    await tx.update(gradeComponents).set({ position }).where(myComponent(userId, component.id));
  }
}
