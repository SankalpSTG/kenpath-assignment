/** Validates the environment when the server starts; a missing value stops the process with a clear message. */
export async function register(): Promise<void> {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { env } = await import("./lib/env");
  try {
    env();
  } catch (e) {
    console.error(e instanceof Error ? e.message : e);
    // Stop the server: a missing value must never run silently. (Indirect call keeps the edge bundler quiet.)
    const proc: { exit?: (code: number) => never } = globalThis.process;
    proc.exit?.(1);
  }
}
