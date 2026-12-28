export interface ClassTime {
  weekday: number;
  startMinute: number;
  endMinute: number;
}
export interface AddedCourse {
  id: string;
  name: string;
  pattern: number;
  times: ClassTime[];
}
export interface AddedDeadline {
  title: string;
  /** YYYY-MM-DD, in the student's zone. */
  date: string;
  /** "23:59" */
  time: string;
}
/** What the button below a step can ask of it. */
export interface StepHandle {
  /** Saves something half typed. True when there is nothing left to save. */
  saveTyped: () => Promise<boolean>;
}
