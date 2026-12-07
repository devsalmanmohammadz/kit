import type { Metadata } from "next";
import { JetBrains_Mono, Plus_Jakarta_Sans } from "next/font/google";
import "./globals.css";

const plusJakarta = Plus_Jakarta_Sans({
  variable: "--font-jakarta",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
});

const jetbrainsMono = JetBrains_Mono({
  variable: "--font-jetbrains",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
});

export const metadata: Metadata = {
  title: {
    default: "ALLKIT — Privacy-first everyday browser tools",
    template: "%s | ALLKIT",
  },
  description:
    "Free, fast, local-first browser tools for developers, data, PDFs, images, design, files, and everyday calculations.",
  metadataBase: new URL("https://allkit.example"),
  openGraph: {
    title: "ALLKIT — Privacy-first everyday browser tools",
    description:
      "Free, fast, local-first browser tools for developers, data, PDFs, images, design, files, and everyday calculations.",
  },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={`${plusJakarta.variable} ${jetbrainsMono.variable} h-full antialiased`}
    >
      <body className="flex min-h-full flex-col bg-background text-foreground transition-colors duration-150">
        {children}
      </body>
    </html>
  );
}
