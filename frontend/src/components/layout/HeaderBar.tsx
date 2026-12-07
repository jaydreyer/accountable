import type { ReactNode } from "react";

export function HeaderBar({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <header className="page-head">
      <h1>{title}</h1>
      {children && <div className="head-actions">{children}</div>}
    </header>
  );
}
