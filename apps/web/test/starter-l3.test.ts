import { describe, expect, it } from 'vitest';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { emptySkill, scaffold } from '@/lib/project';

describe('starter apps on Layer 3', () => {
  it('the plain starter goes to each step\'s screen, and its code parses', () => {
    const files = scaffold('Demo', emptySkill('Demo', 'x'), '/* sdk */', 'static');
    const js = files.find((f) => f.path === 'app.js')!.content;
    expect(js).toContain('navigate: (sc) =>');
    // It is an ES module (top-level await): check it parses as one.
    const f = join(mkdtempSync(join(tmpdir(), 'entoli-starter-')), 'app.mjs');
    writeFileSync(f, js);
    expect(() => execFileSync(process.execPath, ['--check', f], { stdio: 'pipe' })).not.toThrow();
  });
});
