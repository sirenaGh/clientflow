import { useEffect, useState } from "react";

export function TaskCheckbox({
  completed,
  title,
  onToggle,
}: {
  completed: boolean;
  title: string;
  onToggle: (completed: boolean) => Promise<boolean>;
}) {
  const [checked, setChecked] = useState(completed),
    [busy, setBusy] = useState(false);
  useEffect(() => setChecked(completed), [completed]);
  return (
    <input
      type="checkbox"
      aria-label={"Complete " + title}
      checked={checked}
      disabled={busy}
      onChange={async (e) => {
        const next = e.target.checked;
        setChecked(next);
        setBusy(true);
        try {
          if (!(await onToggle(next))) setChecked(completed);
        } catch {
          setChecked(completed);
        } finally {
          setBusy(false);
        }
      }}
    />
  );
}
