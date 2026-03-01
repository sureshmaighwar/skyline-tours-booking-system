/**
 * HTML document wrapper for web builds (Expo).
 * expo-router/html only exports ScrollViewStyleReset in types; use manual shell.
 */
import { ScrollViewStyleReset } from "expo-router/html";

export default function RootHtml({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        <meta charSet="utf-8" />
        <meta httpEquiv="X-UA-Compatible" content="IE=edge" />
        <meta name="viewport" content="width=device-width, initial-scale=1, shrink-to-fit=no" />
        <title>Skyline Tours</title>
        <ScrollViewStyleReset />
      </head>
      <body>{children}</body>
    </html>
  );
}
