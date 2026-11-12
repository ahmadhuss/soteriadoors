"use client";

import { useState } from "react";
import { Bot, PlugZap } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { InlineAlert } from "@/components/ui/InlineAlert";
import { IntegrationsSkeleton } from "@/components/skeletons/PageSkeletons";
import { PageHeader } from "@/components/ui/PageHeader";
import { StatusChip } from "@/components/ui/StatusChip";
import { useToast } from "@/components/ui/Toast";
import type { OdooTestResultDto } from "@/contracts";
import { useIntegrations, useTestOdooConnection } from "@/hooks/use-integrations";
import { useSession } from "@/hooks/use-session";
import { errorText } from "@/services/api-response";
import { CustomerCreationToggle } from "./CustomerCreationToggle";
import { ProductMappingCard } from "./ProductMappingCard";
import styles from "./IntegrationsView.module.css";

export function IntegrationsView() {
  const toast = useToast();
  const { can } = useSession();
  const { data, isPending, error } = useIntegrations();
  const test = useTestOdooConnection();
  const [result, setResult] = useState<OdooTestResultDto | null>(null);

  function runTest() {
    setResult(null);
    test.mutate(undefined, {
      onSuccess: (r) => setResult(r),
      onError: (e) => toast.error(errorText(e)),
    });
  }

  if (isPending) return <IntegrationsSkeleton />;
  if (error || !data) return <InlineAlert tone="danger" title="Could not load integrations">{errorText(error)}</InlineAlert>;

  const odooTone = data.odoo.mode === "Live" ? "success" : data.odoo.mode === "Not connected" ? "neutral" : "danger";
  const testDisabledReason = !can.configure
    ? "Only an Admin can run the connection test."
    : !data.odoo.canTest
      ? "Set ODOO_BASE_URL and ODOO_API_KEY in the server environment first."
      : null;

  return (
    <>
      <PageHeader title="Integrations" description="Status of the AI provider and the Odoo connection. Both are optional and Atome works without either; keys and credentials are never shown here." />
      <div className={styles.grid}>
        <Card
          title="Specification extraction"
          actions={<Bot size={18} aria-hidden />}
        >
          <div className={styles.body}>
            <div className={styles.chips}>
              <StatusChip tone="success">Rule-based: available</StatusChip>
              <StatusChip tone={data.ai.state === "Configured" ? "success" : "neutral"}>
                AI: {data.ai.state === "Configured" ? "available" : "not configured"}
              </StatusChip>
            </div>
            <InlineAlert tone="brand" title="Rule-based extraction is always available">
              A deterministic extractor reads simple phrasing offline. No network call is made and nothing is sent to a model.
            </InlineAlert>
            {data.ai.state === "Configured" ? (
              <InlineAlert tone="info" title="AI-assisted extraction">
                Primary model <code>{data.ai.model}</code>
                {data.ai.fallbackModel && data.ai.fallbackModel !== data.ai.model ? (
                  <>
                    , falling back to <code>{data.ai.fallbackModel}</code> on timeouts or provider errors
                  </>
                ) : null}
                . Specification text is sent to the AI provider when this method is chosen; results are validated against a strict structure and always need human review.
              </InlineAlert>
            ) : (
              <p className={styles.help}>
                To enable AI-assisted extraction, add the AI API key to the server environment (<code>.env</code>) and restart the server.
              </p>
            )}
          </div>
        </Card>

        <Card title="Odoo 19 (JSON-2 API)" actions={<PlugZap size={18} aria-hidden />}>
          <div className={styles.body}>
            <StatusChip tone={odooTone}>{data.odoo.mode}</StatusChip>
            {data.odoo.mode === "Not connected" ? (
              <InlineAlert tone="brand" title="Odoo is not connected">
                Draft quotations are saved in Atome as local <code>QT-…</code> records and stay not synced. No Odoo record is created.
              </InlineAlert>
            ) : data.odoo.mode === "Connection Error" ? (
              <InlineAlert tone="danger" title="Connection Error">
                {data.odoo.detail}
              </InlineAlert>
            ) : (
              <InlineAlert tone="success" title="Connected">
                {data.odoo.detail} Quotations are created as draft <code>sale.order</code> records only (never confirmed).
              </InlineAlert>
            )}

            <div className={styles.test}>
              <Button onClick={runTest} loading={test.isPending} disabled={testDisabledReason !== null}>
                Test Odoo Connection
              </Button>
              {testDisabledReason ? <p className={styles.help}>{testDisabledReason}</p> : null}
            </div>
            {result ? (
              <InlineAlert tone={result.ok ? "success" : "warning"} title={result.ok ? "Connection test succeeded" : "Connection test did not pass"}>
                {result.message}
              </InlineAlert>
            ) : null}

            <CustomerCreationToggle canEdit={can.configure && data.odoo.canTest} />

            <details className={styles.details}>
              <summary>Live mode requirements</summary>
              <ul>
                <li>
                  Server-side env only: <code>ODOO_BASE_URL</code>, <code>ODOO_DATABASE</code> and <code>ODOO_API_KEY</code>. Setting the base URL and key turns on the live connection; the products for each door category are chosen below.
                </li>
                <li>Use a dedicated least-privilege integration user and API key; reach Odoo through a secured tunnel — never expose an unauthenticated database manager.</li>
                <li>Each JSON-2 call is its own transaction, so multi-step creation is not atomic. Uncertain outcomes become a manual reconciliation state.</li>
                <li>No automatic sync, manufacturing orders, inventory moves, invoicing or purchase confirmation.</li>
              </ul>
            </details>
          </div>
        </Card>

        <ProductMappingCard odooConnected={data.odoo.canTest} className={styles.wide} />
      </div>
    </>
  );
}
