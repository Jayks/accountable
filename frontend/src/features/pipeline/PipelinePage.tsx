import { Plus } from "lucide-react";
import { useMemo, useState } from "react";

import { todayISO } from "../../shared/format";
import { Button } from "../../shared/ui/Button";
import { ErrorPanel } from "../../shared/ui/EmptyState";
import { PageTitle } from "../../shared/ui/PageTitle";
import { Skeleton } from "../../shared/ui/Skeleton";
import { useDeals } from "../deals/api";
import { DealForm } from "../deals/DealForm";
import type { StageKey } from "../deals/stages";
import { PipelineBoard } from "./PipelineBoard";
import { BoardSummary } from "./BoardSummary";
import { columnsOf, openTotals } from "./board";
import styles from "./pipeline.module.css";

export function PipelinePage() {
  const deals = useDeals();
  const [adding, setAdding] = useState<StageKey | null>(null);
  const totals = useMemo(() => (deals.data ? openTotals(columnsOf(deals.data, todayISO())) : null), [deals.data]);

  return (
    <div className="page">
      <PageTitle
        actions={
          <>
            {totals && <BoardSummary totals={totals} />}
            <span style={{ flex: 1 }} />
            <Button variant="primary" icon={<Plus size={16} />} onClick={() => setAdding("new")}>
              New deal
            </Button>
          </>
        }
      >
        Pipeline
      </PageTitle>
      {deals.isError ? (
        <ErrorPanel message="The pipeline couldn't load." onRetry={() => void deals.refetch()} />
      ) : !deals.data ? (
        <div className={styles.board} role="status" aria-label="Loading">
          {Array.from({ length: 5 }, (_, i) => (
            <Skeleton key={i} height={320} style={{ borderRadius: 12 }} />
          ))}
        </div>
      ) : (
        <PipelineBoard deals={deals.data} onAdd={setAdding} />
      )}
      <DealForm
        open={adding !== null}
        onOpenChange={(open) => !open && setAdding(null)}
        defaults={{ stage: adding ?? "new" }}
      />
    </div>
  );
}
