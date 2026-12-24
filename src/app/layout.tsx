import "@fontsource-variable/inter";
import "@fontsource-variable/manrope";
import "./globals.css";
import { Shell } from "@/components/common";
export const metadata = {
  title: "Coșul Inteligent — Oferte și rețete",
  description: "Compară prețuri la alimente în București și planifică meniul săptămânii.",
  icons: { icon: "/basket.svg" },
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ro">
      <body>
        <Shell>{children}</Shell>
      </body>
    </html>
  );
}
