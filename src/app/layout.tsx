import type { Metadata } from "next";
import { Inter } from "next/font/google";
import { AuthProvider } from "@/components/Auth";
import "./globals.css";

const inter = Inter({ variable: "--font-inter", subsets: ["latin"] });

export const metadata: Metadata = {
  title: "Mobilise · Jain Housing",
  description: "Construction manpower mobilisation",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${inter.variable} h-full antialiased`}>
      <body className="min-h-full bg-[#F6F6F3] text-[#1A1D21]">
        <AuthProvider>{children}</AuthProvider>
      </body>
    </html>
  );
}
