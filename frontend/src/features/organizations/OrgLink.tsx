import { Link } from "react-router";

export function OrgLink({ id, name }: { id: number | null; name: string | null }) {
  if (id === null || name === null) return <span className="muted">No organization</span>;
  return <Link to={`/organizations/${id}`}>{name}</Link>;
}
