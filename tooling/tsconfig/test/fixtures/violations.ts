// Deliberate type errors. Every preset must report both of them, under both
// compilers (see ../presets.test.ts).

// TS7006: implicit any (strict).
export function echo(value) {
  return value;
}

// TS2322: an index read may be undefined (noUncheckedIndexedAccess).
const amounts: number[] = [];
export const first: number = amounts[0];
