"use client";

import { useState } from "react";
import { Search, X } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Skeleton } from "@/components/ui/Skeleton";
import { useDebounced } from "@/hooks/use-debounced";
import { useOdooProductSearch } from "@/hooks/use-integrations";
import { formatMoney } from "@/lib/money";
import { errorText } from "@/services/api-response";
import styles from "./ProductPicker.module.css";

interface Props {
  label: string;
  value: { id: number; name: string } | null;
  onChange: (product: { id: number; name: string } | null) => void;
  disabled?: boolean;
}

/** Pick one Odoo product: shows the current choice, and searches the connected Odoo while changing it. */
export function ProductPicker({ label, value, onChange, disabled }: Props) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const debounced = useDebounced(query.trim(), 250);
  const search = useOdooProductSearch(debounced, open);

  function close() {
    setOpen(false);
    setQuery("");
  }

  return (
    <div className={styles.picker}>
      <div className={styles.current}>
        {value ? (
          <>
            <span className={styles.name}>{value.name}</span>
            <span className={styles.id}>Odoo #{value.id}</span>
          </>
        ) : (
          <span className={styles.none}>No product chosen</span>
        )}
      </div>
      <div className={styles.actions}>
        <Button variant="secondary" size="sm" onClick={() => setOpen((o) => !o)} disabled={disabled} aria-expanded={open}>
          {value ? "Change" : "Choose product"}
        </Button>
        {value ? (
          <Button variant="ghost" size="sm" onClick={() => onChange(null)} disabled={disabled} aria-label={`Clear the product for ${label}`}>
            <X size={14} aria-hidden />
          </Button>
        ) : null}
      </div>

      {open ? (
        <div className={styles.panel}>
          <label className={styles.search}>
            <Search size={16} aria-hidden />
            <input
              autoFocus
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => e.key === "Escape" && close()}
              placeholder="Search Odoo products by name or reference"
              aria-label={`Search Odoo products for ${label}`}
            />
          </label>
          {search.isPending ? (
            <div className={styles.skeletons} aria-busy="true">
              <Skeleton height="2.25rem" />
              <Skeleton height="2.25rem" />
              <Skeleton height="2.25rem" />
            </div>
          ) : search.error ? (
            <p className={styles.error} role="alert">
              {errorText(search.error)}
            </p>
          ) : search.data && search.data.length === 0 ? (
            <p className={styles.empty}>No sellable products found{debounced ? ` for “${debounced}”` : ""}. Create the product in Odoo first.</p>
          ) : (
            <ul className={styles.results} role="listbox" aria-label="Odoo products">
              {search.data?.map((p) => (
                <li key={p.id} role="option" aria-selected={value?.id === p.id}>
                  <button
                    type="button"
                    className={styles.result}
                    onClick={() => {
                      onChange({ id: p.id, name: p.name });
                      close();
                    }}
                  >
                    <span className={styles.resultName}>{p.name}</span>
                    <span className={styles.resultMeta}>
                      {p.code ? `${p.code} · ` : ""}#{p.id}
                      {p.price ? ` · ${formatMoney(p.price)}` : ""}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          <div className={styles.panelFooter}>
            <Button variant="ghost" size="sm" onClick={close}>
              Cancel
            </Button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
