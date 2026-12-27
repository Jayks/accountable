import * as Popover from "@radix-ui/react-popover";
import { Building2, Handshake, Search, User } from "lucide-react";
import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { Link, useNavigate } from "react-router";

import { compactMoney } from "../../shared/format";
import { stageLabel } from "../deals/stages";
import { useSearch } from "./api";
import styles from "./search.module.css";

const WAIT_MS = 150;

type Group = { title: string; icon: ReactNode; items: { to: string; name: string; context: string }[] };

/** The top bar's search: organizations, contacts and deals by name (R8). */
export function GlobalSearch() {
  const [text, setText] = useState("");
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const results = useRef<HTMLDivElement>(null);
  const navigate = useNavigate();

  useEffect(() => {
    const timer = setTimeout(() => setQuery(text.trim()), WAIT_MS);
    return () => clearTimeout(timer);
  }, [text]);

  const search = useSearch(query);
  const current = query === text.trim();
  const data = current ? search.data : undefined;
  const failed = current && search.isError;

  const groups: Group[] = data
    ? [
        {
          title: "Organizations",
          icon: <Building2 size={14} aria-hidden="true" />,
          items: data.organizations.map((o) => ({
            to: `/organizations/${o.id}`,
            name: o.name,
            context: o.industry ?? "Organization",
          })),
        },
        {
          title: "Contacts",
          icon: <User size={14} aria-hidden="true" />,
          items: data.contacts.map((c) => ({
            to: `/contacts/${c.id}`,
            name: c.name,
            context: c.organization_name ?? "No organization",
          })),
        },
        {
          title: "Deals",
          icon: <Handshake size={14} aria-hidden="true" />,
          items: data.deals.map((d) => ({
            to: `/deals/${d.id}`,
            name: d.name,
            context: `${stageLabel(d.stage)} · ${compactMoney(d.value)}${d.organization_name ? ` · ${d.organization_name}` : ""}`,
          })),
        },
      ].filter((g) => g.items.length > 0)
    : [];

  const clear = () => {
    setText("");
    setQuery("");
    setOpen(false);
  };

  const links = () => Array.from(results.current?.querySelectorAll<HTMLAnchorElement>("a") ?? []);

  const onInputKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Escape") clear();
    if (event.key === "ArrowDown") {
      event.preventDefault();
      links()[0]?.focus();
    }
    if (event.key === "Enter") {
      const first = groups[0]?.items[0];
      if (first) {
        navigate(first.to);
        clear();
      }
    }
  };

  const onResultsKeyDown = (event: KeyboardEvent) => {
    const all = links();
    const index = all.indexOf(document.activeElement as HTMLAnchorElement);
    if (event.key === "ArrowDown") {
      event.preventDefault();
      all[Math.min(index + 1, all.length - 1)]?.focus();
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      if (index <= 0) input.current?.focus();
      else all[index - 1].focus();
    } else if (event.key === "Escape") {
      clear();
      input.current?.focus();
    }
  };

  const showPopover = open && text.trim() !== "";

  return (
    <Popover.Root open={showPopover} onOpenChange={setOpen}>
      <Popover.Anchor asChild>
        <label className={styles.box}>
          <Search size={16} aria-hidden="true" />
          <input
            ref={input}
            type="search"
            role="searchbox"
            aria-label="Search organizations, contacts and deals"
            placeholder="Search organizations, contacts and deals"
            autoComplete="off"
            value={text}
            onChange={(e) => {
              setText(e.target.value);
              setOpen(true);
            }}
            onFocus={() => setOpen(true)}
            onKeyDown={onInputKeyDown}
          />
        </label>
      </Popover.Anchor>
      <Popover.Portal>
        <Popover.Content
          className={styles.popover}
          align="end"
          sideOffset={8}
          onOpenAutoFocus={(e) => e.preventDefault()}
          onInteractOutside={(e) => {
            if (input.current?.contains(e.target as Node)) e.preventDefault();
          }}
          onKeyDown={onResultsKeyDown}
          aria-label="Search results"
        >
          <div ref={results}>
            {failed && <p className={styles.none}>Search isn't working right now. Try again.</p>}
            {!data && !failed && <p className={styles.none}>Searching…</p>}
            {data && groups.length === 0 && <p className={styles.none}>No matches</p>}
            {groups.map((group) => (
              <section key={group.title} aria-label={group.title}>
                <div className={styles.heading}>
                  {group.icon}
                  {group.title}
                </div>
                {group.items.map((item) => (
                  <Link key={item.to} to={item.to} className={styles.result} onClick={clear}>
                    <span className={styles.resultName}>{item.name}</span>
                    <span className={styles.resultContext}>{item.context}</span>
                  </Link>
                ))}
              </section>
            ))}
          </div>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
