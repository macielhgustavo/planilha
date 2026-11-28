import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Diário Letivo | Frequência escolar",
  description: "Gestão de frequência escolar, calendário letivo e exportação em Excel para Ponta Grossa.",
  icons: { icon: "/favicon.svg" },
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="pt-BR"><body>{children}</body></html>;
}
