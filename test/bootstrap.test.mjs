import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { validateRepositoryProfile } from 'agentic-os';

const json = async path => JSON.parse(await readFile(path, 'utf8'));
if (process.argv.includes('--budgets')) {
  const files = execFileSync('git', ['ls-files', '-z', '--cached', '--others', '--exclude-standard'], { encoding: 'utf8' }).split('\0').filter(Boolean);
  const removed = new Set(execFileSync('git', ['ls-files', '--deleted', '-z'], { encoding: 'utf8' }).split('\0'));
  const present = [...new Set(files)].filter(file => !removed.has(file));
  let bytes = 0;
  for (const file of present) {
    const data = await readFile(file); bytes += data.length;
    assert.ok(data.length < 500000, `${file}: exceeds 500 kB`);
    assert.ok(data.toString('utf8').split('\n').length < 600, `${file}: exceeds 599 lines`);
  }
  console.log(JSON.stringify({ files: present.length, bytes, bounds: 'each file <600 lines and <500 kB' }));
} else {
  test('native profile binds the target and requires protected checks', async () => {
    const profile = validateRepositoryProfile(await json('.agentic-os.json'));
    assert.equal(profile.repository, 'github.com/huijoohwee/81rv10');
    assert.deepEqual(profile.requiredChecks, ['budgets', 'test']);
    assert.ok(profile.capabilities.includes('protected-integration:pull-request'));
    assert.equal(profile.cleanup.worktreeProjection, 'quarantine');
    assert.equal(profile.cleanup.worktreeRegistration, 'quarantine');
    assert.ok(profile.capabilities.includes('quarantine-worktree-cleanup-opt-in'));
    for (const [key, value] of Object.entries(profile.cleanup)) {
      if (!key.startsWith('worktree')) assert.equal(value, 'retain');
    }
  });
  test('consumer pins the exact owner and invokes its validator', async () => {
    const pkg = await json('package.json'), lock = await json('package-lock.json');
    const runtime = pkg.devDependencies['agentic-os'];
    const ownerArchive = /^https:\/\/codeload\.github\.com\/huijoohwee\/agentic-os\/tar\.gz\/([0-9a-f]{40})$/u;
    const revision = runtime.match(ownerArchive)?.[1];
    assert.ok(revision, 'Agentic OS must use an exact owner archive');
    assert.equal(lock.packages[''].devDependencies['agentic-os'], runtime);
    assert.equal(lock.packages['node_modules/agentic-os'].resolved, runtime);
    assert.match(lock.packages['node_modules/agentic-os'].integrity, /^sha512-/u);
    assert.match(pkg.scripts.check, /node_modules\/agentic-os\/bin\/agentic-os-validation\.mjs run$/u);
    const policy = await json('.agentic-os-validation.json');
    assert.equal(policy.repository, 'github.com/huijoohwee/81rv10');
    assert.deepEqual(policy.fallback, ['budgets', 'test']);
  });
  test('committed planning reference is present and preserves the reference product', async () => {
    const plan = await readFile('docs/agentic-drone-dashboard/prd-tad-adr-mvp-gtm.md', 'utf8');
    assert.match(plan, /continuity_id: "agentic-drone-dashboard"/u);
    assert.match(plan, /VCC-01/u);
    assert.match(await readFile('README.md', 'utf8'), /Launch Copilot/u);
  });
}
