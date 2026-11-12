"use client";

import { useState } from "react";
import { Save } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { InlineAlert } from "@/components/ui/InlineAlert";
import { Skeleton } from "@/components/ui/Skeleton";
import { useToast } from "@/components/ui/Toast";
import type { DoorCategory, ProductMappingDto } from "@/contracts";
import { useProductMapping, useSaveProductMapping } from "@/hooks/use-integrations";
import { useSession } from "@/hooks/use-session";
import { DOOR_CATEGORY_LABEL } from "@/lib/domain";
import { errorText } from "@/services/api-response";
import { ProductPicker } from "./ProductPicker";
import styles from "./ProductMappingCard.module.css";

type Choice = ProductMappingDto["product"];

/** Which Odoo product each door category is quoted as. Chosen here, not in environment variables. */
export function ProductMappingCard({ odooConnected, className }: { odooConnected: boolean; className?: string }) {
  const toast = useToast();
  const { can } = useSession();
  const { data, isPending, error } = useProductMapping();

  return (
    <Card
      className={className}
      title="Odoo products for quotations"
      description="Each door category is quoted in Odoo as the product you choose here. Products are searched live in Odoo."
    >
      {isPending ? (
        <div className={styles.skeleton} role="status" aria-busy="true" aria-label="Loading product mapping">
          {Array.from({ length: 4 }, (_, i) => (
            <Skeleton key={i} height="2.5rem" />
          ))}
        </div>
      ) : error || !data ? (
        <InlineAlert tone="danger" title="Could not load the product mapping">
          {errorText(error)}
        </InlineAlert>
      ) : (
        // Remount when the saved mapping changes so the form starts from the saved values.
        <MappingForm key={JSON.stringify(data)} saved={data} odooConnected={odooConnected} canEdit={can.configure} onSaved={() => toast.success("Product mapping saved.")} onError={(e) => toast.error(errorText(e))} />
      )}
    </Card>
  );
}

function MappingForm({
  saved,
  odooConnected,
  canEdit,
  onSaved,
  onError,
}: {
  saved: ProductMappingDto[];
  odooConnected: boolean;
  canEdit: boolean;
  onSaved: () => void;
  onError: (e: unknown) => void;
}) {
  const save = useSaveProductMapping();
  const [choices, setChoices] = useState<Record<DoorCategory, Choice>>(() => Object.fromEntries(saved.map((m) => [m.category, m.product])) as Record<DoorCategory, Choice>);

  const dirty = saved.some((m) => (m.product?.id ?? null) !== (choices[m.category]?.id ?? null));
  const missing = saved.filter((m) => !choices[m.category]);
  const pickerDisabled = !canEdit || !odooConnected || save.isPending;

  function submit() {
    save.mutate({ mappings: saved.map((m) => ({ category: m.category, product: choices[m.category] })) }, { onSuccess: onSaved, onError });
  }

  return (
    <div className={styles.form}>
      {!odooConnected ? (
        <InlineAlert tone="brand" title="Odoo is not connected">
          Connect Odoo first (see above) to search and choose products. Quotations are saved locally until then.
        </InlineAlert>
      ) : !canEdit ? (
        <InlineAlert tone="info">Only an Admin can change these. You can see the current choices.</InlineAlert>
      ) : missing.length > 0 ? (
        <InlineAlert tone="warning" title="Choose a product for every category you quote">
          Missing: {missing.map((m) => DOOR_CATEGORY_LABEL[m.category]).join(", ")}. A quotation can&apos;t be sent to Odoo for a category without a product.
        </InlineAlert>
      ) : null}

      <ul className={styles.rows}>
        {saved.map((m) => (
          <li key={m.category} className={styles.row}>
            <span className={styles.category}>{DOOR_CATEGORY_LABEL[m.category]}</span>
            <ProductPicker
              label={DOOR_CATEGORY_LABEL[m.category]}
              value={choices[m.category]}
              onChange={(product) => setChoices((c) => ({ ...c, [m.category]: product }))}
              disabled={pickerDisabled}
            />
          </li>
        ))}
      </ul>

      {canEdit ? (
        <div className={styles.footer}>
          {dirty ? <span className={styles.dirty}>Unsaved changes</span> : null}
          <Button icon={<Save size={16} aria-hidden />} onClick={submit} loading={save.isPending} disabled={!dirty || !odooConnected}>
            Save products
          </Button>
        </div>
      ) : null}
    </div>
  );
}
