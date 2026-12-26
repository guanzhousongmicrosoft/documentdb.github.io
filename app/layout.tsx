import type { Metadata } from "next";
import "./globals.css";
import { codeFont, headlineFont, textFont } from "./fonts";
import AnnouncementBar from "./components/AnnouncementBar";
import Navbar from "./components/Navbar";
import SectionHistory from "./components/SectionHistory";
import SiteFooter from "./components/SiteFooter";
import { getMetadata } from "./services/metadataService";
import StructuredData, { projectStructuredData } from "./components/StructuredData";

export const metadata: Metadata = getMetadata({
  title: 'DocumentDB - Open Source Document Database', 
  description: 'DocumentDB is an MIT-licensed, open-source, MongoDB-compatible document database built on PostgreSQL and governed by the Linux Foundation.',
});

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    // The home page notes on this element that its opening has played, before React is there
    <html lang="en" className={`${headlineFont.variable} ${textFont.variable} ${codeFont.variable}`} suppressHydrationWarning>
      <body className="font-sans antialiased">
        <StructuredData data={projectStructuredData} />
        <a href="#content" className="skip-link">Skip to content</a>
        <AnnouncementBar />
        <Navbar />
        <div id="content" tabIndex={-1}>{children}</div>
        <SiteFooter />
        <SectionHistory />
      </body>
    </html>
  );
}
