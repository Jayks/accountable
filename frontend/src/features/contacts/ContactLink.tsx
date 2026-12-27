import { Link } from "react-router";

export function ContactLink({
  id,
  name,
  gap = "No main contact",
}: {
  id: number | null;
  name: string | null;
  gap?: string;
}) {
  if (id === null || name === null) return <span className="muted">{gap}</span>;
  return <Link to={`/contacts/${id}`}>{name}</Link>;
}
