// "/" has no content: the auth gate (root layout) sends the user to /sign-in,
// /onboarding or /beranda.
import { LoadingState } from '@/ui';

export default function Index() {
  return <LoadingState />;
}
