import type { ReactNode } from "react";
import { assistCssVariables } from "@assist/ui";
import { SessionProvider } from "./lib/session";
import "./styles.css";

export const metadata = {
  title: "Assist",
  description: "Assist — Financial Trust Infrastructure"
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <head>
        <style dangerouslySetInnerHTML={{ __html: assistCssVariables }} />
      </head>
      <body>
        <SessionProvider>{children}</SessionProvider>
      </body>
    </html>
  );
}
