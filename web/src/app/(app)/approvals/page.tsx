import { ApprovalsPage } from "./View";

// Client-only screen (demo data lives in localStorage, rendered after hydration),
// so there is nothing to prerender for instant-navigation validation.
export const instant = false;

export default function Page() {
  return <ApprovalsPage />;
}
