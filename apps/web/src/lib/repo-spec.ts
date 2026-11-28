/** Repository names as people type them. Pure: used by the server and by the browser (form hints). */

const REPO = /^[A-Za-z0-9-]+\/[A-Za-z0-9._-]+$/;

export function parseRepo(input: string): string | null {
  const s = input.trim().replace(/^https?:\/\/github\.com\//, '').replace(/^github\.com\//, '').replace(/\.git$/, '').replace(/\/$/, '');
  return REPO.test(s) ? s : null;
}

/** "owner/name", "owner/name#apps/web", or a github.com/owner/name/tree/main/apps/web URL → the repository and the folder inside it. */
export function parseRepoSpec(input: string): { repo: string; subdir: string | null } | null {
  const raw = input.trim();
  let subdir: string | null = null;
  let base = raw;
  const hash = raw.indexOf('#');
  if (hash >= 0) { base = raw.slice(0, hash); subdir = raw.slice(hash + 1); }
  else {
    const m = /^(?:https?:\/\/)?github\.com\/([^/]+\/[^/]+)\/tree\/[^/]+\/(.+)$/.exec(raw);
    if (m) { base = m[1]!; subdir = m[2]!; }
  }
  const repo = parseRepo(base);
  if (!repo) return null;
  if (subdir !== null) {
    const parts = subdir.split('/').filter((x) => x && x !== '.');
    if (parts.some((x) => x === '..' || /[\\\0]/.test(x))) return null;
    subdir = parts.join('/') || null;
  }
  return { repo, subdir };
}
