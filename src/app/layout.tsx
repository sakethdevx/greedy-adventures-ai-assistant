import type { Metadata } from "next";
import { Inter, League_Gothic } from "next/font/google";
import { ChatWidget } from "@/components/chat/chat-widget";
import { site } from "@/lib/data";
import "./globals.css";

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800"],
});

const leagueGothic = League_Gothic({
  variable: "--font-league-gothic",
  subsets: ["latin"],
  weight: "400",
});

export const metadata: Metadata = {
  title: "Greedy Adventures — Find your kind of adventure",
  description: "Skydive around the world.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${inter.variable} ${leagueGothic.variable}`}>
      <body>
        {children}
        <ChatWidget logoUrl={site.brand.logoUrl} />
      </body>
    </html>
  );
}
