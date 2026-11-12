import { useId, type ComponentProps, type ReactNode } from "react";
import styles from "./Field.module.css";

interface FieldProps {
  label: string;
  hint?: string;
  error?: string;
  required?: boolean;
  className?: string;
  children: (a11y: { id: string; "aria-invalid": boolean | undefined; "aria-describedby": string | undefined }) => ReactNode;
}

/** Label + control + hint/error wrapper. The control gets matching id / aria attributes. */
export function Field({ label, hint, error, required, className, children }: FieldProps) {
  const id = useId();
  const describedBy = error ? `${id}-err` : hint ? `${id}-hint` : undefined;
  return (
    <div className={[styles.field, className].filter(Boolean).join(" ")}>
      <label htmlFor={id} className={styles.label}>
        {label}
        {required ? (
          <span className={styles.required} aria-hidden>
            {" "}
            *
          </span>
        ) : null}
      </label>
      {children({ id, "aria-invalid": error ? true : undefined, "aria-describedby": describedBy })}
      {error ? (
        <p id={`${id}-err`} className={styles.error} role="alert">
          {error}
        </p>
      ) : hint ? (
        <p id={`${id}-hint`} className={styles.hint}>
          {hint}
        </p>
      ) : null}
    </div>
  );
}

type InputBase = Omit<ComponentProps<"input">, "id"> & { label: string; hint?: string; error?: string; wrapperClassName?: string };

export function Input({ label, hint, error, wrapperClassName, required, className, ...rest }: InputBase) {
  return (
    <Field label={label} hint={hint} error={error} required={required} className={wrapperClassName}>
      {(a11y) => <input {...rest} {...a11y} required={required} className={[styles.control, className].filter(Boolean).join(" ")} />}
    </Field>
  );
}

type SelectBase = Omit<ComponentProps<"select">, "id"> & {
  label: string;
  hint?: string;
  error?: string;
  wrapperClassName?: string;
  options: { value: string; label: string }[];
  placeholder?: string;
};

export function Select({ label, hint, error, wrapperClassName, options, placeholder, required, className, ...rest }: SelectBase) {
  return (
    <Field label={label} hint={hint} error={error} required={required} className={wrapperClassName}>
      {(a11y) => (
        <select {...rest} {...a11y} required={required} className={[styles.control, styles.select, className].filter(Boolean).join(" ")}>
          {placeholder !== undefined ? <option value="">{placeholder}</option> : null}
          {options.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
      )}
    </Field>
  );
}

type TextareaBase = Omit<ComponentProps<"textarea">, "id"> & { label: string; hint?: string; error?: string; wrapperClassName?: string };

export function Textarea({ label, hint, error, wrapperClassName, required, className, ...rest }: TextareaBase) {
  return (
    <Field label={label} hint={hint} error={error} required={required} className={wrapperClassName}>
      {(a11y) => (
        <textarea {...rest} {...a11y} required={required} className={[styles.control, styles.textarea, className].filter(Boolean).join(" ")} />
      )}
    </Field>
  );
}
