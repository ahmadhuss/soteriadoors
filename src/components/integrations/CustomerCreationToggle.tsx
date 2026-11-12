"use client";

import { Skeleton } from "@/components/ui/Skeleton";
import { useToast } from "@/components/ui/Toast";
import { useOdooSettings, useSaveOdooSettings } from "@/hooks/use-integrations";
import { errorText } from "@/services/api-response";
import styles from "./CustomerCreationToggle.module.css";

/** Whether Atome may create a missing customer in Odoo while creating a quotation. */
export function CustomerCreationToggle({ canEdit }: { canEdit: boolean }) {
  const toast = useToast();
  const { data, isPending, error } = useOdooSettings();
  const save = useSaveOdooSettings();

  if (isPending) return <Skeleton height="3rem" />;
  if (error || !data) return <p className={styles.error}>{errorText(error)}</p>;

  function change(next: boolean) {
    save.mutate(
      { createCustomers: next },
      {
        onSuccess: () => toast.success(next ? "Customers will be created in Odoo automatically." : "Automatic customer creation is off."),
        onError: (e) => toast.error(errorText(e)),
      },
    );
  }

  return (
    <div className={styles.row}>
      <label className={styles.label}>
        <input
          type="checkbox"
          role="switch"
          className={styles.switch}
          checked={data.createCustomers}
          disabled={!canEdit || save.isPending}
          onChange={(e) => change(e.target.checked)}
        />
        <span>
          <strong>Create customers in Odoo automatically</strong>
          <small>
            If a quotation&apos;s customer isn&apos;t in Odoo yet, Atome creates it. The Odoo API user needs the <em>Contact Creation</em> access right. {!canEdit ? "Only an Admin can change this." : ""}
          </small>
        </span>
      </label>
    </div>
  );
}
