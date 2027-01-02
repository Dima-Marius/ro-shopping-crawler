import "@fontsource-variable/fraunces/full.css";
import "@fontsource-variable/fraunces/full-italic.css";
import "@fontsource-variable/dm-sans";
import "./globals.css";
import { Shell } from "@/components/common";
export const metadata = {
  title: "Early Bird — Oferte și rețete",
  description:
    "Catch the best deals. Compară prețuri la alimente în București și planifică meniul săptămânii.",
  icons: { icon: "/early-bird.svg" },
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
