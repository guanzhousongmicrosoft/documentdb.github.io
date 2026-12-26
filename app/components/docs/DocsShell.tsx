import type { ReactNode } from "react";

/** One centred frame for the articles and the reference: the section's list, then the page */
export default function DocsShell({ navigation, children }: { navigation: ReactNode; children: ReactNode }) {
  return (
    <div className="wrap max-lg:pt-1 lg:grid lg:grid-cols-[14.5rem_minmax(0,1fr)] lg:gap-x-12">
      {navigation}
      <main className="min-w-0 pb-24">{children}</main>
    </div>
  );
}
