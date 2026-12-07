import type { ReactNode } from "react";

/**
 * Every in-app page enters with a short rise-and-fade (re-runs on each navigation). Pure CSS, so
 * server-rendered content never waits on JavaScript and reduced motion is honoured by the
 * global media query.
 */
export default function Template({ children }: { children: ReactNode }) {
  return <div className="page-enter">{children}</div>;
}
