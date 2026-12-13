import { Geist, Geist_Mono } from "next/font/google";
import type { Metadata } from 'next'
import { Analytics } from '@vercel/analytics/next';
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL("https://gitwiki.askclerio.dev"),
  title: {
    default: "GitWiki",
    template: "%s | GitWiki",
  },
  description:
    "Chat with any GitHub repository. GitWiki is a repo-aware AI assistant that answers questions about your codebase using retrieval-augmented generation.",
  keywords: [
    "GitWiki",
    "Git AutoWiki",
    "AI",
    "RAG",
    "Code Search",
    "GitHub",
    "Repository Chat",
    "Next.js",
    "Pinecone",
    "Inngest",
  ],
  openGraph: {
    type: "website",
    locale: "en_US",
    url: "https://gitwiki.askclerio.dev",
    title: "GitWiki - Chat with Any Codebase",
    description:
      "Ask questions about any GitHub repository and get answers grounded in the actual code.",
    siteName: "GitWiki",
    images: [
      {
        url: "/gitwikiogimage.png",
        width: 1920,
        height: 1080,
        alt: "GitWiki Image",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
  creator: "@himanshubalani5",
    title: "GitWiki - Chat with Any Codebase",
    description:
      "Ask questions about any GitHub repository and get answers grounded in the actual code.",
    images: [{ url: "/twitterogimage.png", alt: "GitWiki Image" }],
  },
  icons: {
    icon: "/favicon.png",
    apple:"/apple-touch.png"
  },
};


const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body
        className={`${geistSans.variable} ${geistMono.variable} antialiased font-sans bg-[var(--surface-base)] text-[var(--text-primary)]`}
      >
        {children}
        <Analytics />
      </body>
    </html>
  );
}