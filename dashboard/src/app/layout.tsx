import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Automation Dashboard",
  description: "GitHub ticket automation pipeline control plane",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body className="bg-gray-50 text-gray-900 dark:bg-gray-950 dark:text-gray-100 min-h-screen">
        {children}
      </body>
    </html>
  );
}
