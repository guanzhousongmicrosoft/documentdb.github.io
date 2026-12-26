import type { Metadata } from "next";
import "./globals.css";
import { codeFont, headlineFont, textFont } from "./fonts";
import AnnouncementBar from "./components/AnnouncementBar";
import Navbar from "./components/Navbar";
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
    <html lang="en" className={`${headlineFont.variable} ${textFont.variable} ${codeFont.variable}`}>
      <body className="font-sans antialiased">
        <StructuredData data={projectStructuredData} />
        <a href="#content" className="skip-link">Skip to content</a>
        <AnnouncementBar />
        <Navbar />
        <div id="content" tabIndex={-1}>{children}</div>
        <SiteFooter />
      </body>
    </html>
  );
}
