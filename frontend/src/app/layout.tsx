import "./globals.css";
import { AuthProvider } from "@/lib/auth";

export const metadata = { title: "Examens IA — Votre espace d’évaluation", description: "Passez vos examens, suivez vos cours et consultez vos corrections dans un espace clair et accessible." };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="fr">
      <body>
        <AuthProvider>{children}</AuthProvider>
      </body>
    </html>
  );
}
