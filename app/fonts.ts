import localFont from "next/font/local";

// The Jekyll pages load the same files, so they live with the blog assets.
export const headlineFont = localFont({
  src: "../blogs/assets/fonts/bitter.woff2",
  weight: "100 900",
  variable: "--font-headline",
  display: "swap",
});

// Drawn so that similar characters stay apart: 0 and O, 1, l and I
export const textFont = localFont({
  src: "../blogs/assets/fonts/atkinson-hyperlegible-next.woff2",
  weight: "200 800",
  variable: "--font-text",
  display: "swap",
});

export const codeFont = localFont({
  src: "../blogs/assets/fonts/atkinson-hyperlegible-mono.woff2",
  weight: "200 800",
  variable: "--font-code",
  display: "swap",
});
