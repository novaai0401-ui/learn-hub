/** "track/module/lesson", the key progress, drafts and notes use. Shared by server and client code. */
export function lessonKey(track: string, module: string, lesson: string) {
  return `${track}/${module}/${lesson}`;
}
