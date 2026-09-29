// The app's tsconfig has no Node types (the app never runs on Node). The
// journey helpers run in Playwright's Node process and use these few APIs.
declare const __dirname: string;
declare const Buffer: { from(text: string, encoding: 'utf8'): Uint8Array & { readonly __buffer?: never } };

declare module 'node:fs' {
  export function readFileSync(path: string, encoding: 'utf8'): string;
  export function writeFileSync(path: string, data: string): void;
  export function existsSync(path: string): boolean;
  export function mkdirSync(path: string, options?: { recursive?: boolean }): void;
}

declare module 'node:path' {
  export function join(...parts: string[]): string;
  export function dirname(path: string): string;
}
