import { z } from "./zod";
import type { AttendanceStatus, AttendanceSummary } from "@/lib/logic";
import { decimal } from "@/lib/logic/format";
import { calendarDate, optionalText } from "./courses";

/** Input for attendance, and its words (docs/ux/COPY.md 7.2). Shared with the browser, so no server imports here. */

export const attendanceInput = z.strictObject({
  heldOn: calendarDate,
  status: z.enum(["attended", "missed"], "Choose Attended or Missed."),
  meetingId: z.uuid().optional(),
  note: optionalText(2000).optional(),
});

export const attendancePatch = attendanceInput.omit({ meetingId: true }).partial();

export type AttendanceInput = z.output<typeof attendanceInput>;
export type AttendancePatch = z.output<typeof attendancePatch>;

export const ATTENDANCE_WORDS: Record<AttendanceStatus, string> = {
  no_plan: "Not set up",
  safe: "Safe",
  close: "Close to the limit",
  at_limit: "At the limit",
  below: "Past the limit",
  done: "Finished",
};

const classes = (count: number): string => (count === 1 ? "1 class" : `${count} classes`);
const oneDecimal = (value: number | null): string => decimal(value ?? 0);

/** What a summary means for the student, for notifications, toasts and the attendance tab. */
export function attendanceSentence(summary: AttendanceSummary): string {
  const { attended, bestCase, canMiss, classesLeft, held, maxMisses, missed, rateNow } = summary;
  const minimum = `the ${summary.minAttendance}% minimum`;
  switch (summary.status) {
    case "no_plan": {
      const soFar = `So far you attended ${attended} of ${classes(held)} (${oneDecimal(rateNow)}%). `;
      return `${held > 0 ? soFar : ""}Add the number of classes in the term to see how many you can miss.`;
    }
    case "safe":
      return canMiss === classesLeft
        ? `You will meet ${minimum} even if you miss the ${classesLeft} classes that are left.`
        : `You can miss ${canMiss} more classes and still meet ${minimum}.`;
    case "close":
      return `You can miss only ${canMiss} more ${canMiss === 1 ? "class" : "classes"} and still meet ${minimum}.`;
    case "at_limit":
      return `You cannot miss any more classes. Attend ${
        classesLeft === 1 ? "the 1 that is left" : `all ${classesLeft} that are left`
      } to meet ${minimum}.`;
    case "below":
      return classesLeft > 0
        ? `You missed ${classes(missed)}. The most for ${summary.minAttendance}% is ${maxMisses}. If you attend every class that is left, you will finish with ${oneDecimal(bestCase)}%. Ask your instructor what you can do.`
        : `All classes are finished. You attended ${oneDecimal(rateNow)}%, under ${minimum}. Ask your instructor what you can do.`;
    case "done":
      return `All classes are finished. You attended ${oneDecimal(rateNow)}% and met ${minimum}.`;
  }
}
