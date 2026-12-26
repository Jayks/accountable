import { Outlet } from "react-router";

import { TopBar } from "./TopBar";

export function Shell() {
  return (
    <>
      <TopBar />
      <main>
        <Outlet />
      </main>
    </>
  );
}
