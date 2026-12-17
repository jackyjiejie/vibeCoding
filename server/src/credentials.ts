import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const CREDENTIAL_TARGET = 'youdao-local-reader:api-key';
export const CREDENTIAL_USER = 'api-key';

const HELPER_PATH = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../scripts/credential-manager.ps1'
);

export interface CredentialStore {
  get(): Promise<string | null>;
  set(secret: string): Promise<void>;
  delete(): Promise<void>;
}

interface HelperResult {
  code: number | null;
  stdout: string;
  stderr: string;
}

function runHelper(op: 'read' | 'write' | 'delete', secret?: string): Promise<HelperResult> {
  return new Promise((resolve, reject) => {
    if (process.platform !== 'win32') {
      reject(new Error('Windows Credential Manager is only available on Windows'));
      return;
    }
    const args = [
      '-NoProfile',
      '-NonInteractive',
      '-ExecutionPolicy',
      'Bypass',
      '-File',
      HELPER_PATH,
      '-Op',
      op,
      '-Target',
      CREDENTIAL_TARGET,
      '-UserName',
      CREDENTIAL_USER
    ];
    const child = spawn('powershell.exe', args, {
      stdio: ['pipe', 'pipe', 'pipe'],
      windowsHide: true
    });
    let stdout = '';
    let stderr = '';
    let settled = false;
    const finish = (result: HelperResult) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve(result);
    };
    const timer = setTimeout(() => {
      try {
        child.kill();
      } catch {
        // ignore
      }
      if (!settled) {
        settled = true;
        reject(new Error('Credential Manager helper timed out'));
      }
    }, 20_000);
    child.stdout.setEncoding('utf8');
    child.stderr.setEncoding('utf8');
    child.stdout.on('data', (chunk: string) => {
      stdout += chunk;
    });
    child.stderr.on('data', (chunk: string) => {
      stderr += chunk;
    });
    child.on('error', (err) => {
      if (!settled) {
        settled = true;
        clearTimeout(timer);
        reject(new Error(`Credential Manager helper failed to start: ${err.message}`));
      }
    });
    child.on('close', (code) => {
      finish({ code, stdout, stderr });
    });
    if (op === 'write') {
      const payload = Buffer.from(secret ?? '', 'utf8').toString('base64');
      child.stdin.end(payload);
    } else {
      child.stdin.end();
    }
  });
}

/**
 * 读写 Windows 凭据管理器中的通用凭据。
 * 凭据值只经由子进程 stdin/stdout 传输；不写入文件、日志或环境变量。
 */
export class WindowsCredentialStore implements CredentialStore {
  async get(): Promise<string | null> {
    const result = await runHelper('read');
    if (result.code === 3) return null;
    if (result.code !== 0) {
      throw new Error(`无法读取 Windows 凭据管理器：${summarizeStderr(result.stderr)}`);
    }
    const encoded = result.stdout.trim();
    if (!encoded) return null;
    const secret = Buffer.from(encoded, 'base64').toString('utf8');
    return secret.length > 0 ? secret : null;
  }

  async set(secret: string): Promise<void> {
    const result = await runHelper('write', secret);
    if (result.code !== 0 || result.stdout.trim() !== 'OK') {
      throw new Error(`无法写入 Windows 凭据管理器：${summarizeStderr(result.stderr)}`);
    }
  }

  async delete(): Promise<void> {
    const result = await runHelper('delete');
    if (result.code !== 0) {
      throw new Error(`无法删除 Windows 凭据管理器中的凭据：${summarizeStderr(result.stderr)}`);
    }
  }
}

function summarizeStderr(stderr: string): string {
  const text = stderr.replace(/\s+/g, ' ').trim();
  return text.length > 0 ? text.slice(0, 300) : '未知错误';
}
