import { execFileSync } from 'node:child_process';
import { describe, expect, it } from 'vitest';
import {
  connectionString,
  defaultChoices,
  highlightCommand,
  IMAGE,
  makePassword,
  passwordProblem,
  quote,
  shellCommand,
  startCommand,
  toLines,
  userProblem,
  type Choices,
} from '../app/lib/quickStart';

const choices: Choices = { ...defaultChoices, password: 'k7mpx2qa9rtw4hzd' };
const awkward = `o'br"ien $HOME \`id\` \\ !x ; é`;

// Runs a command in a real shell in which docker only prints its arguments
function argumentsOf(command: string) {
  const script = `docker() { printf '%s\\0' "$@"; }\n${command}`;
  return execFileSync('sh', ['-c', script], { encoding: 'utf8' }).split('\0').slice(0, -1);
}

describe('start command', () => {
  it('works with the defaults', () => {
    expect(startCommand(choices).text).toBe(`docker run -dt --pull always --name documentdb \\
  -p 127.0.0.1:10260:10260 \\
  -v documentdb-data:/data \\
  -e USERNAME='admin' \\
  -e PASSWORD='k7mpx2qa9rtw4hzd' \\
  ghcr.io/documentdb/documentdb/documentdb-local:latest`);
  });

  it('starts empty, and puts the telemetry option before the image', () => {
    const args = argumentsOf(startCommand({ ...choices, telemetry: false }).text);
    expect(args.at(-1)).toBe(IMAGE);
    expect(args).toContain('DOCUMENTDB_USAGE_TELEMETRY=false');
    expect(startCommand(choices).text).not.toContain('TELEMETRY');
  });

  it('hands the exact user name and password to Docker, whatever they contain', () => {
    const typed = { ...choices, user: awkward, password: awkward };
    expect(argumentsOf(startCommand(typed).text)).toContain(`PASSWORD=${awkward}`);
    expect(argumentsOf(startCommand(typed).text)).toContain(`USERNAME=${awkward}`);
    const shell = argumentsOf(shellCommand(typed).text);
    expect(shell.slice(shell.indexOf('-u'), shell.indexOf('-u') + 4)).toEqual(['-u', awkward, '-p', awkward]);
  });

  it('keeps every argument when a field is empty', () => {
    const args = argumentsOf(startCommand({ ...choices, user: '', password: '' }).text);
    expect(args).toContain('USERNAME=<YOUR_USERNAME>');
    expect(args).toContain('PASSWORD=<YOUR_PASSWORD>');
  });

  it('uses PowerShell line ends and quotes', () => {
    const command = startCommand({ ...choices, terminal: 'powershell', password: "it's" }).text;
    expect(command).toContain("-e PASSWORD='it''s' `\n");
    expect(command).not.toContain('\\');
    // PowerShell reads curly quotes as single quotes
    expect(quote('a\u2019b', 'powershell')).toBe("'a\u2019\u2019b'");
  });

  it('knows which part of the text came from which choice', () => {
    const { text, places } = startCommand({ ...choices, telemetry: false });
    expect(places.map(({ choice, start, end }) => [choice, text.slice(start, end)])).toEqual([
      ['user', "'admin'"],
      ['password', "'k7mpx2qa9rtw4hzd'"],
      ['telemetry', '-e DOCUMENTDB_USAGE_TELEMETRY=false'],
    ]);
  });
});

describe('connection string', () => {
  it('encodes the user name and password', () => {
    const { text } = connectionString({ ...choices, user: "o'brien", password: 'a/b@c:d?e#f%' });
    expect(text).toContain('mongodb://o%27brien:a%2Fb%40c%3Ad%3Fe%23f%25@localhost:10260');
    const url = new URL(text);
    expect(decodeURIComponent(url.password)).toBe('a/b@c:d?e#f%');
    expect(url.search).toBe('');
  });

  it('survives half an emoji', () => {
    expect(() => connectionString({ ...choices, password: 'a\ud83d' })).not.toThrow();
  });
});

describe('field checks', () => {
  it('accepts ordinary names and explains the ones the image refuses', () => {
    expect(userProblem('admin')).toBeNull();
    expect(userProblem('rooted')).toBeNull();
    expect(userProblem('root')).toContain('reserved');
    expect(userProblem('PgAdmin')).toContain('start with Pg');
    expect(userProblem('')).toContain('Enter a user name');
    expect(userProblem('é'.repeat(32))).toContain('too long');
  });

  it('asks for a password and warns about quotes that PowerShell drops', () => {
    expect(passwordProblem('', 'sh')).not.toBeNull();
    expect(passwordProblem('a"b', 'sh')).toBeNull();
    expect(passwordProblem('a"b', 'powershell')).toContain('double quote');
  });

  it('makes a readable password of 16 characters', () => {
    expect(makePassword()).toMatch(/^[a-km-np-z2-9]{16}$/);
    expect(makePassword()).not.toBe(makePassword());
  });
});

describe('highlighting', () => {
  it('never changes the text of a command', () => {
    const { text, places } = startCommand({ ...choices, password: awkward, telemetry: false });
    const lines = toLines(highlightCommand(text), places);
    expect(lines.map(({ parts }) => parts.map((part) => part.text).join('')).join('\n')).toBe(text);
    expect(lines.flatMap(({ parts }) => parts).filter(({ marked }) => marked).map((part) => part.text).join('|'))
      .toContain('-e| DOCUMENTDB_USAGE_TELEMETRY=false');
  });
});
