import type { ReactNode } from "react";
import { SessionProvider } from "./lib/session";
import "./styles.css";

export const metadata = {
  title: "Assist NG",
  description: "Assist NG — Financial Trust Infrastructure"
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>
        <SessionProvider>{children}</SessionProvider>
      </body>
    </html>
  );
}
