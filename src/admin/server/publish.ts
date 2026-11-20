// The "เผยแพร่" button: check that the site still builds, commit and push the content, then update the test link.
// One run at a time; the admin polls `state` to show progress.
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join } from 'node:path';

/** Only content edited in the admin is committed; code changes are left alone */
const CONTENT_PATHS = ['src/content', 'src/assets/uploads'];
const VERCEL = 'vercel@65.11.0';

export interface Step {
  label: string;
  status: 'waiting' | 'running' | 'done' | 'skipped' | 'failed';
  log: string;
}
export interface PublishState {
  running: boolean;
  steps: Step[];
  finishedAt?: string;
}

export class Publisher {
  state: PublishState = { running: false, steps: [] };

  constructor(private root: string) {}

  private run(command: string, args: string[], step?: Step): Promise<{ code: number; output: string }> {
    return new Promise((resolve) => {
      const child = spawn(command, args, { cwd: this.root, env: { ...process.env, FORCE_COLOR: '0' } });
      let output = '';
      const collect = (chunk: Buffer) => {
        output += chunk.toString();
        if (step) step.log = output.slice(-4000);
      };
      child.stdout.on('data', collect);
      child.stderr.on('data', collect);
      child.on('error', (error) => resolve({ code: 1, output: `${output}\n${error.message}` }));
      child.on('close', (code) => resolve({ code: code ?? 1, output }));
    });
  }

  /** How much is waiting to be published */
  async pending(): Promise<{ changed: number; unpushed: number; branch: string }> {
    const status = await this.run('git', ['status', '--porcelain', '--', ...CONTENT_PATHS]);
    const unpushed = await this.run('git', ['rev-list', '--count', '@{u}..HEAD']);
    const branch = await this.run('git', ['rev-parse', '--abbrev-ref', 'HEAD']);
    return {
      changed: status.output.split('\n').filter(Boolean).length,
      unpushed: unpushed.code === 0 ? Number(unpushed.output.trim()) || 0 : 0,
      branch: branch.output.trim(),
    };
  }

  /** Starts a run; returns false when one is already going */
  start(): boolean {
    if (this.state.running) return false;
    const deploys = existsSync(join(this.root, '.vercel/project.json'));
    const steps: Step[] = [
      { label: 'ตรวจว่าเว็บสร้างได้ไม่มีข้อผิดพลาด', status: 'waiting', log: '' },
      { label: 'บันทึกการแก้ไขขึ้น GitHub', status: 'waiting', log: '' },
      { label: 'อัปเดตลิงก์ทดสอบ (Vercel)', status: deploys ? 'waiting' : 'skipped', log: deploys ? '' : 'เครื่องนี้ยังไม่ได้เชื่อมกับ Vercel' },
    ];
    this.state = { running: true, steps };
    void this.execute(steps, deploys).finally(() => {
      this.state.running = false;
      this.state.finishedAt = new Date().toISOString();
    });
    return true;
  }

  private async execute([build, push, deploy]: Step[], deploys: boolean): Promise<void> {
    const fail = (step: Step, rest: Step[]) => {
      step.status = 'failed';
      for (const s of rest) if (s.status === 'waiting') s.status = 'skipped';
    };

    build.status = 'running';
    if ((await this.run('npm', ['run', 'build'], build)).code !== 0) return fail(build, [push, deploy]);
    build.status = 'done';

    push.status = 'running';
    await this.run('git', ['add', '-A', '--', ...CONTENT_PATHS], push);
    const staged = await this.run('git', ['diff', '--cached', '--quiet', '--', ...CONTENT_PATHS]);
    if (staged.code !== 0) {
      const commit = await this.run('git', ['commit', '-m', 'Update site content from the admin', '--', ...CONTENT_PATHS], push);
      if (commit.code !== 0) return fail(push, [deploy]);
    }
    if ((await this.run('git', ['push', 'origin', 'HEAD'], push)).code !== 0) return fail(push, [deploy]);
    push.status = 'done';

    if (!deploys) return;
    deploy.status = 'running';
    if ((await this.run('npx', ['--yes', VERCEL, 'deploy', '--prod', '--yes'], deploy)).code !== 0) return fail(deploy, []);
    deploy.status = 'done';
  }
}
