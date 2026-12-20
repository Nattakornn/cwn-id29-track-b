import { readFileSync } from "node:fs";
import { join } from "node:path";
import { UtcClock } from "./UtcClock";
import { shortCommit } from "../lib/git-commit";

// FR-13: STUDENT_TAG · AI_MODE · short commit · server UTC time · (GPU) instance id.
// Read at request time so the running container's env is shown, not the build env.
function buildFileCommit(): string | null {
  for (const file of ["BUILD_COMMIT", ".build-commit"]) {
    try {
      const value = readFileSync(join(process.cwd(), file), "utf8").trim();
      if (value) return value.slice(0, 7);
    } catch { /* not present */ }
  }
  return null;
}

export function BuildStamp() {
  const tag = process.env.STUDENT_TAG || "hw-29b-axq9g1";
  const nonce = process.env.HW_NONCE || "axq9g1jdl41z";
  const mode = process.env.AI_MODE || "mock";
  const commit = process.env.COMMIT_SHA?.trim().slice(0, 7) || process.env.SOURCE_COMMIT?.trim().slice(0, 7) || shortCommit(buildFileCommit() || "nogit");
  const instance = mode === "gpu" ? process.env.VAST_INSTANCE_ID || "unknown" : "";
  const now = new Date().toISOString();
  return (
    <footer className="stamp" data-testid="build-stamp" data-tag={tag} data-ai-mode={mode}
      data-commit={commit} data-nonce={nonce} data-instance-id={instance || undefined}>
      {tag} · {mode} · {commit} · <UtcClock initial={now} />
      {instance ? <> · instance {instance}</> : null} · nonce {nonce}
    </footer>
  );
}
