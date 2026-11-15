import type { LegacyPage as LegacyPageContent } from "@/lib/legacy-pages";
import { LegacyInteractions } from "./LegacyInteractions";
import { LegacyRuntime } from "./LegacyRuntime";

type LegacyPageProps = {
  page: LegacyPageContent;
};

export function LegacyPage({ page }: LegacyPageProps) {
  // Legacy HTML can contain browser-normalized whitespace or imperfect markup.
  // Keep the adjacent admin link in this same isolated container so it cannot
  // become a separately hydrated sibling and trigger a mismatch.
  const body = `${page.body}<div class="admin-access-bar"><a href="/admin">Admin Access</a></div>`;

  return (
    <>
      <div key={page.revision} suppressHydrationWarning dangerouslySetInnerHTML={{ __html: body }} />
      <LegacyInteractions key={`interactions-${page.revision}`} />
      <LegacyRuntime key={`runtime-${page.revision}`} />
    </>
  );
}
