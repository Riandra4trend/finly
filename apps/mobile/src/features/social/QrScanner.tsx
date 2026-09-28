// Web (and fallback) QR scanner: no camera in the MVP web build; the scan
// screen shows the paste field instead. Android and iOS use QrScanner.native.tsx.
export function QrScanner(_props: { onScan: (data: string) => void }) {
  return null;
}
