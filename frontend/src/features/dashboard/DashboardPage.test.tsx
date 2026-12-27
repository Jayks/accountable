import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import { mockApi, renderScreen, respond } from "../../test-utils";
import type { ActivityEntry, StageChangeEntry } from "../activities/api";
import type { Dashboard, FollowUp } from "./api";
import { DashboardPage } from "./DashboardPage";
import { FollowUps } from "./FollowUps";
import { HeadlineTiles } from "./HeadlineTiles";
import { RecentActivity } from "./RecentActivity";

// Saturday, December 26, 2026, 9am: only Date is faked, so promises and timers run as usual.
beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(2026, 11, 26, 9, 0));
});
afterEach(() => vi.useRealTimers());

const months = Array.from({ length: 12 }, (_, i) => {
  const month = i === 0 ? "2026-01" : `2026-${String(i + 1).padStart(2, "0")}`;
  return { month, won_count: i % 3, won_value: (i % 3) * 10000, lost_count: i % 2 };
});

const followUp = (id: number, overrides: Partial<FollowUp> = {}): FollowUp => ({
  activity_id: id,
  date: "2026-12-28",
  overdue: false,
  description: `Follow-up ${id}`,
  contact: null,
  deal: null,
  organization: null,
  ...overrides,
});

const activity = (overrides: Partial<ActivityEntry> = {}): ActivityEntry => ({
  kind: "activity",
  id: 1,
  at: "2026-12-26T08:15:00",
  type: "call",
  description: "Called about the renewal",
  follow_up_date: null,
  follow_up_done: false,
  overdue: false,
  contact: { id: 7, name: "Ada Lovelace" },
  deal: null,
  organization: { id: 3, name: "Analytical Engines" },
  ...overrides,
});

const stageChange = (overrides: Partial<StageChangeEntry> = {}): StageChangeEntry => ({
  kind: "stage_change",
  id: 1,
  at: "2026-12-25T16:20:00",
  text: "Moved from Negotiation to Lost",
  from_stage: "negotiation",
  to_stage: "lost",
  lost_reason: "Went with a competitor",
  contact: null,
  deal: { id: 11, name: "Engine upgrade" },
  organization: null,
  ...overrides,
});

const dashboard = (overrides: Partial<Dashboard> = {}): Dashboard => ({
  open: {
    count: 4,
    value: 200000,
    expected: 50000,
    late_count: 1,
    by_stage: [
      { stage: "new", count: 1, value: 20000 },
      { stage: "qualified", count: 1, value: 30000 },
      { stage: "proposal", count: 1, value: 50000 },
      { stage: "negotiation", count: 1, value: 100000 },
    ],
  },
  won_this_month: { count: 2, value: 24200, last_month_value: 20000 },
  win_rate: 0.6,
  won_12: 6,
  lost_12: 4,
  months,
  funnel: [
    { stage: "new", count: 5, value: 215000 },
    { stage: "qualified", count: 4, value: 195000 },
    { stage: "proposal", count: 3, value: 165000 },
    { stage: "negotiation", count: 2, value: 115000 },
    { stage: "won", count: 1, value: 15000 },
  ],
  follow_ups: [followUp(1, { overdue: true, date: "2026-12-20" }), followUp(2)],
  recent: [activity(), stageChange()],
  ...overrides,
});

describe("DashboardPage", () => {
  it("shows a loading state until the figures arrive", async () => {
    mockApi({ "GET /api/dashboard": dashboard() });
    renderScreen(<DashboardPage />);
    expect(screen.getByRole("status", { name: "Loading" })).toBeInTheDocument();
    expect(await screen.findByText("Saturday, December 26")).toBeInTheDocument();
    expect(screen.queryByRole("status", { name: "Loading" })).not.toBeInTheDocument();
  });

  it("greets, compares the month with the last one and shows every panel", async () => {
    mockApi({ "GET /api/dashboard": dashboard() });
    renderScreen(<DashboardPage />);
    const heading = await screen.findByRole("heading", { level: 1, name: /^Good morning/ });
    expect(heading).toHaveTextContent(
      "Good morning. December is up 21% on November, with 2 follow-ups waiting on you.",
    );
    expect(within(heading).getByText("up 21%")).toBeInTheDocument();
    for (const name of [
      "Revenue won, last 12 months",
      "Pipeline by stage",
      "Deals won and lost",
      "Follow-ups",
      "Recent activity",
    ])
      expect(screen.getByRole("heading", { name })).toBeInTheDocument();
    expect(screen.getByText("1 overdue")).toBeInTheDocument();
  });

  it("leaves out the comparison and the overdue hint when there is nothing to say", async () => {
    mockApi({
      "GET /api/dashboard": dashboard({
        won_this_month: { count: 0, value: 0, last_month_value: 0 },
        follow_ups: [followUp(2)],
      }),
    });
    renderScreen(<DashboardPage />);
    const heading = await screen.findByRole("heading", { level: 1, name: /^Good morning/ });
    expect(heading).toHaveTextContent("Good morning. You have 1 follow-up waiting on you and nothing is overdue.");
    expect(within(heading).queryByRole("emphasis")).not.toBeInTheDocument();
    expect(screen.queryByText(/overdue$/, { selector: "span" })).not.toBeInTheDocument();
  });

  it("says when the dashboard couldn't load, and loads it again on Retry", async () => {
    let fail = true;
    const calls = mockApi({
      "GET /api/dashboard": () => (fail ? respond(500, { detail: "Server error" }) : dashboard()),
    });
    renderScreen(<DashboardPage />);
    expect(await screen.findByRole("alert")).toHaveTextContent("The dashboard couldn't load.");
    fail = false;
    await userEvent.click(screen.getByRole("button", { name: "Retry" }));
    expect(await screen.findByText("Saturday, December 26")).toBeInTheDocument();
    expect(calls.filter((c) => c.path === "/api/dashboard")).toHaveLength(2);
  });
});

describe("HeadlineTiles", () => {
  const tile = (name: string) => screen.getByRole("region", { name });

  it("shows the open pipeline, expected revenue, this month's wins and the win rate", () => {
    renderScreen(<HeadlineTiles data={dashboard()} />);
    expect(tile("Open pipeline")).toHaveTextContent("$200K");
    expect(tile("Open pipeline")).toHaveTextContent("4 open deals · 1 late");
    expect(within(tile("Open pipeline")).getByRole("img", { name: "Open value by stage" })).toBeInTheDocument();
    expect(tile("Expected revenue")).toHaveTextContent("$50K");
    expect(tile("Expected revenue")).toHaveTextContent("25% of open value");
    expect(tile("Won this month")).toHaveTextContent("$24.2K");
    expect(tile("Won this month")).toHaveTextContent("2 deals · ▲ 21% on last month");
    expect(tile("Win rate")).toHaveTextContent("60%");
    expect(tile("Win rate")).toHaveTextContent("6 won, 4 lost in 12 months (10 closed)");
  });

  it("says when this month is behind or level with the last", () => {
    const { unmount } = renderScreen(
      <HeadlineTiles data={dashboard({ won_this_month: { count: 1, value: 5000, last_month_value: 10000 } })} />,
    );
    expect(tile("Won this month")).toHaveTextContent("1 deal · ▼ 50% on last month");
    unmount();
    renderScreen(
      <HeadlineTiles data={dashboard({ won_this_month: { count: 1, value: 10000, last_month_value: 10000 } })} />,
    );
    expect(tile("Won this month")).toHaveTextContent("1 deal · level with last month");
  });

  it("copes with an empty pipeline and no closed deals", () => {
    renderScreen(
      <HeadlineTiles
        data={dashboard({
          open: { count: 0, value: 0, expected: 0, late_count: 0, by_stage: [] },
          won_this_month: { count: 0, value: 0, last_month_value: 0 },
          win_rate: null,
          won_12: 0,
          lost_12: 0,
        })}
      />,
    );
    expect(tile("Open pipeline")).toHaveTextContent("0 open deals");
    expect(tile("Open pipeline")).not.toHaveTextContent("late");
    expect(tile("Expected revenue")).toHaveTextContent("0% of open value");
    expect(tile("Won this month")).toHaveTextContent("0 deals");
    expect(tile("Won this month")).not.toHaveTextContent("last month");
    expect(tile("Win rate")).toHaveTextContent("No closed deals yet");
  });
});

describe("FollowUps", () => {
  it("says when no follow-ups are waiting", () => {
    renderScreen(<FollowUps items={[]} />);
    expect(screen.getByText("No follow-ups waiting.")).toBeInTheDocument();
  });

  it("shows each follow-up with its links, due date and an overdue badge", () => {
    renderScreen(
      <FollowUps
        items={[
          followUp(1, {
            overdue: true,
            date: "2026-12-20",
            contact: { id: 7, name: "Ada Lovelace" },
            deal: { id: 11, name: "Engine upgrade" },
          }),
          followUp(2, { date: "2026-12-27" }),
          followUp(3, { date: "2026-12-26" }),
          followUp(4, { date: "2027-01-04" }),
        ]}
      />,
    );
    const items = screen.getAllByRole("listitem");
    expect(within(items[0]).getByText("Overdue")).toBeInTheDocument();
    expect(within(items[0]).getByText("Dec 20")).toBeInTheDocument();
    expect(within(items[0]).getByRole("link", { name: "Ada Lovelace" })).toHaveAttribute("href", "/contacts/7");
    expect(within(items[0]).getByRole("link", { name: "Engine upgrade" })).toHaveAttribute("href", "/deals/11");
    expect(within(items[1]).getByText("Tomorrow")).toBeInTheDocument();
    expect(within(items[1]).queryByText("Overdue")).not.toBeInTheDocument();
    expect(within(items[1]).queryByRole("link")).not.toBeInTheDocument();
    expect(within(items[2]).getByText("Today")).toBeInTheDocument();
    expect(within(items[3]).getByText("Jan 4, 2027")).toBeInTheDocument();
  });

  it("shows five, then all of them on Show all, and five again on Show fewer", async () => {
    renderScreen(<FollowUps items={Array.from({ length: 7 }, (_, i) => followUp(i + 1))} />);
    expect(screen.getAllByRole("listitem")).toHaveLength(5);
    const toggle = screen.getByRole("button", { name: "Show all 7" });
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    await userEvent.click(toggle);
    expect(screen.getAllByRole("listitem")).toHaveLength(7);
    expect(toggle).toHaveAttribute("aria-expanded", "true");
    await userEvent.click(screen.getByRole("button", { name: "Show fewer" }));
    expect(screen.getAllByRole("listitem")).toHaveLength(5);
  });

  it("has no Show all button with five or fewer", () => {
    renderScreen(<FollowUps items={Array.from({ length: 5 }, (_, i) => followUp(i + 1))} />);
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });

  it("marks a follow-up done when its box is ticked", async () => {
    const calls = mockApi({ "PATCH /api/activities/2/follow-up": { id: 2 } });
    renderScreen(<FollowUps items={[followUp(2)]} />);
    await userEvent.click(screen.getByRole("checkbox", { name: "Mark follow-up done: Follow-up 2" }));
    await waitFor(() =>
      expect(calls).toContainEqual(
        expect.objectContaining({ method: "PATCH", path: "/api/activities/2/follow-up", body: { done: true } }),
      ),
    );
  });
});

describe("RecentActivity", () => {
  it("says when nothing has happened yet", () => {
    renderScreen(<RecentActivity entries={[]} />);
    expect(screen.getByText("Nothing has happened yet.")).toBeInTheDocument();
  });

  it("shows an activity with its type, time, text and links", () => {
    renderScreen(<RecentActivity entries={[activity()]} />);
    const entry = screen.getByRole("listitem");
    expect(entry).toHaveTextContent("Call");
    expect(entry).toHaveTextContent("Today, 08:15");
    expect(entry).toHaveTextContent("Called about the renewal");
    expect(within(entry).getByRole("link", { name: "Ada Lovelace" })).toHaveAttribute("href", "/contacts/7");
    expect(within(entry).getByRole("link", { name: "Analytical Engines" })).toHaveAttribute("href", "/organizations/3");
  });

  it("links an activity to its deal rather than its contact", () => {
    renderScreen(<RecentActivity entries={[activity({ type: "email", deal: { id: 11, name: "Engine upgrade" } })]} />);
    const entry = screen.getByRole("listitem");
    expect(entry).toHaveTextContent("Email");
    expect(within(entry).getByRole("link", { name: "Engine upgrade" })).toHaveAttribute("href", "/deals/11");
    expect(within(entry).queryByRole("link", { name: "Ada Lovelace" })).not.toBeInTheDocument();
  });

  it("shows a note with no links when it belongs to nothing", () => {
    renderScreen(
      <RecentActivity entries={[activity({ type: "note", contact: null, organization: null, description: "Idea" })]} />,
    );
    const entry = screen.getByRole("listitem");
    expect(entry).toHaveTextContent("Note");
    expect(within(entry).queryByRole("link")).not.toBeInTheDocument();
  });

  it("shows a stage change with its reason for losing", () => {
    renderScreen(<RecentActivity entries={[stageChange()]} />);
    const entry = screen.getByRole("listitem");
    expect(entry).toHaveTextContent("Stage change");
    expect(entry).toHaveTextContent("Yesterday, 16:20");
    expect(entry).toHaveTextContent("Moved from Negotiation to Lost");
    expect(entry).toHaveTextContent("Reason: Went with a competitor");
    expect(within(entry).getByRole("link", { name: "Engine upgrade" })).toHaveAttribute("href", "/deals/11");
  });

  it("shows no reason for a stage change that has none", () => {
    renderScreen(
      <RecentActivity
        entries={[stageChange({ text: "Moved from New to Qualified", to_stage: "qualified", lost_reason: null })]}
      />,
    );
    expect(screen.getByRole("listitem")).not.toHaveTextContent("Reason");
  });
});
