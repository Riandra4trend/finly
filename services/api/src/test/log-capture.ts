import type { DestinationStream } from 'pino';

export type TLogLine = Record<string, unknown>;

export type TLogCapture = {
  stream: DestinationStream;
  lines: () => TLogLine[];
  text: () => string;
};

export const captureLogs = (): TLogCapture => {
  const chunks: string[] = [];
  const text = (): string => chunks.join('');
  return {
    stream: {
      write: (line: string): void => {
        chunks.push(line);
      },
    },
    lines: (): TLogLine[] =>
      text()
        .split('\n')
        .filter((line) => line.length > 0)
        .map((line) => JSON.parse(line) as TLogLine),
    text,
  };
};
