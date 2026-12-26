import { DndContext } from "@dnd-kit/core";
import * as Dialog from "@radix-ui/react-dialog";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createRoot } from "react-dom/client";
import { BrowserRouter, Route, Routes } from "react-router";
import { Line, LineChart, ResponsiveContainer } from "recharts";
import { Toaster } from "sonner";

import "@fontsource/instrument-sans/400.css";

const client = new QueryClient();

function Placeholder() {
  return (
    <main>
      <h1>Accountable</h1>
      <DndContext>
        <div style={{ width: 200, height: 60 }}>
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={[{ v: 1 }, { v: 3 }, { v: 2 }]}>
              <Line dataKey="v" isAnimationActive={false} />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </DndContext>
      <Dialog.Root>
        <Dialog.Trigger>Open</Dialog.Trigger>
      </Dialog.Root>
      <Toaster />
    </main>
  );
}

createRoot(document.getElementById("root")!).render(
  <QueryClientProvider client={client}>
    <BrowserRouter>
      <Routes>
        <Route path="*" element={<Placeholder />} />
      </Routes>
    </BrowserRouter>
  </QueryClientProvider>,
);
