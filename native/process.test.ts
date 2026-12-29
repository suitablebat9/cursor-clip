import {test, expect} from 'bun:test';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {stopChild} from './process';

async function bounded(action: Promise<unknown>) {
  let timeout: ReturnType<typeof setTimeout>;
  try {
    await Promise.race([action, new Promise((_, reject) => {
      timeout = setTimeout(() => reject(Error('Fixture cleanup did not finish')), 2000);
    })]);
  } finally {clearTimeout(timeout!);}
}

test('cleanup finishes after the real child has already exited', async () => {
  const child = spawn(process.execPath, ['-e', 'process.exit(0)'], {stdio: 'ignore'});
  await once(child, 'exit');
  await bounded(stopChild(child));
  expect(child.exitCode).toBe(0);
});

test('cleanup stops a still-running disposable child', async () => {
  const child = spawn('/usr/bin/tail', ['-f', '/dev/null'], {stdio: 'ignore'});
  await once(child, 'spawn');
  const observedExit = once(child, 'exit');
  try {
    await bounded(Promise.all([stopChild(child), observedExit]));
    expect((await observedExit)[1]).toBe('SIGTERM');
  } finally {child.kill('SIGTERM');}
});

async function signalFixture(refuse: boolean) {
  const child = spawn(process.execPath, ['-e', `
    let attempts = 0;
    process.on("SIGTERM", () => {
      console.log("term" + ++attempts);
      if (!${refuse} && attempts === 2) process.exit(0);
    });
    process.stdin.on("data", () => process.exit(0));
    process.stdin.resume();
    console.log("ready");
  `], {stdio: ['pipe', 'pipe', 'ignore']});
  let output = '';
  child.stdout!.on('data', data => { output += data.toString(); });
  await once(child.stdout!, 'data');
  return {child, output: () => output};
}

async function releaseFixture(child: ReturnType<typeof spawn>) {
  if (child.exitCode === null && child.signalCode === null) {
    const exit = once(child, 'exit');
    child.stdin!.end('release\n');
    await Promise.race([exit, Bun.sleep(2000).then(() => { throw Error('Fixture release failed'); })]);
  }
}

test('cleanup retries a real child that ignores its first SIGTERM', async () => {
  const fixture = await signalFixture(false);
  try {
    await stopChild(fixture.child, {graceMs: 50});
    expect(fixture.child.exitCode).toBe(0);
    expect(fixture.output()).toContain('term1');
    expect(fixture.output()).toContain('term2');
  } finally { await releaseFixture(fixture.child); }
});

test('persistent refusal returns a bounded PID error and leaves the child running', async () => {
  const fixture = await signalFixture(true);
  const started = performance.now();
  try {
    await expect(stopChild(fixture.child, {graceMs: 50})).rejects.toThrow(
      `Fixture PID ${fixture.child.pid} refused graceful termination after 2 SIGTERM attempts (100ms); process left running`);
    expect(performance.now() - started).toBeLessThan(1000);
    expect(fixture.child.exitCode).toBe(null);
    expect(fixture.child.signalCode).toBe(null);
    expect(fixture.output()).toContain('term2');
  } finally { await releaseFixture(fixture.child); }
  expect(fixture.child.exitCode).toBe(0);
});
