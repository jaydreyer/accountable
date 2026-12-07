import { Link } from "react-router";

export function NotFound({ what = "page" }: { what?: string }) {
  return (
    <div className="not-found">
      <h1>We couldn't find that {what}</h1>
      <p className="muted">It may have been deleted, or the address is wrong.</p>
      <p>
        <Link to="/">Go to the dashboard</Link>
      </p>
    </div>
  );
}
