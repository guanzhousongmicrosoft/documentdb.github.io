import type { ReactNode } from "react";

/** One centred frame for the articles and the reference: the section's list, then the page */
export default function DocsShell({ navigation, children }: { navigation: ReactNode; children: ReactNode }) {
  return (
    // Without scripts the list cannot fold, so on a small screen it comes after the text
    <div className="wrap max-lg:pt-1 lg:grid lg:grid-cols-[14.5rem_minmax(0,1fr)] lg:gap-x-12 noscript:max-lg:flex noscript:max-lg:flex-col noscript:max-lg:*:[nav]:order-last">
      {/* The list can be longer than a hundred links, and the link at the top of the page stops before it */}
      <a href="#page-text" className="skip-link">Skip to the text</a>
      {navigation}
      <main id="page-text" tabIndex={-1} className="min-w-0 pb-24 outline-none">{children}</main>
    </div>
  );
}
