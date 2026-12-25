import { useEffect, useState } from 'react';

/**
 * Integer input that can be emptied and typed over: only a valid value in [min, max] is passed on while typing. Leaving the
 * field puts a number out of range back in it, and an empty field back to `empty` (default: the value it had).
 */
export function NumberInput({ value, min, max, empty, onChange, className, label }: {
  value: number; min: number; max: number; empty?: number; onChange: (v: number) => void; className?: string; label?: string;
}) {
  const [text, setText] = useState(String(value));
  useEffect(() => setText(String(value)), [value]);
  return (
    <input type="number" inputMode="numeric" min={min} max={max} value={text} aria-label={label} className={className}
      onFocus={(e) => e.currentTarget.select()}
      onChange={(e) => {
        setText(e.target.value);
        const n = Number(e.target.value);
        if (e.target.value !== '' && Number.isInteger(n) && n >= min && n <= max) onChange(n);
      }}
      onBlur={() => {
        const next = text === '' ? empty ?? value : Math.min(max, Math.max(min, Math.round(Number(text))));
        setText(String(next));
        if (next !== value) onChange(next);
      }}
    />
  );
}
