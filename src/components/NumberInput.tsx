import React, { useEffect, useState } from 'react';

interface NumberInputProps {
  value: number;
  onChange: (value: number) => void;
  min?: number;
  max?: number;
  step?: number;
  className?: string;
  style?: React.CSSProperties;
}

/**
 * Champ numérique décimal tolérant la saisie au clavier français (virgule ou point)
 * sans écraser l'état intermédiaire (ex. "35." ou champ temporairement vide).
 */
export const NumberInput: React.FC<NumberInputProps> = ({
  value,
  onChange,
  min,
  max,
  step = 0.1,
  className = 'input',
  style,
}) => {
  const [text, setText] = useState(String(value));
  const [focused, setFocused] = useState(false);

  useEffect(() => {
    if (!focused) {
      setText(String(value));
    }
  }, [value, focused]);

  const clamp = (n: number) => {
    let out = n;
    if (min !== undefined && out < min) out = min;
    if (max !== undefined && out > max) out = max;
    return out;
  };

  const commitText = (raw: string) => {
    const normalized = raw.replace(',', '.').trim();
    const parsed = Number(normalized);
    if (normalized === '' || !Number.isFinite(parsed)) {
      setText(String(value));
      return;
    }
    const clamped = clamp(parsed);
    setText(String(clamped));
    if (clamped !== value) {
      onChange(clamped);
    }
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.value;
    setText(raw);
    const normalized = raw.replace(',', '.').trim();
    // Ne pas forcer tant que l'utilisateur finit de taper une décimale ou un signe
    if (normalized === '' || normalized.endsWith('.') || normalized === '-') return;
    const parsed = Number(normalized);
    if (Number.isFinite(parsed)) {
      if ((min === undefined || parsed >= min) && (max === undefined || parsed <= max)) {
        onChange(parsed);
      }
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      commitText(text);
      (e.target as HTMLInputElement).blur();
    } else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
      e.preventDefault();
      const delta = e.key === 'ArrowUp' ? step : -step;
      const base = Number(text.replace(',', '.'));
      const next = clamp(Number(((Number.isFinite(base) ? base : value) + delta).toFixed(3)));
      setText(String(next));
      onChange(next);
    }
  };

  return (
    <input
      type="text"
      inputMode="decimal"
      className={className}
      style={style}
      value={text}
      onFocus={() => setFocused(true)}
      onBlur={() => {
        setFocused(false);
        commitText(text);
      }}
      onChange={handleChange}
      onKeyDown={handleKeyDown}
    />
  );
};
