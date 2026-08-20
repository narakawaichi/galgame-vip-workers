'use client';

import { useEffect, useId, useState } from 'react';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';

const EMPTY_VALUE = '__empty__';

type FormSelectOption = {
  value: string;
  label: string;
  disabled?: boolean;
};

interface FormSelectProps {
  name?: string;
  value?: string;
  defaultValue?: string;
  options: FormSelectOption[];
  placeholder?: string;
  className?: string;
  triggerClassName?: string;
  disabled?: boolean;
  'aria-label'?: string;
  onValueChange?: (value: string) => void;
}

function toSelectValue(value: string) {
  return value === '' ? EMPTY_VALUE : value;
}

function fromSelectValue(value: string) {
  return value === EMPTY_VALUE ? '' : value;
}

export function FormSelect({
  name,
  value,
  defaultValue = '',
  options,
  placeholder,
  className,
  triggerClassName,
  disabled,
  'aria-label': ariaLabel,
  onValueChange,
}: FormSelectProps) {
  const fallbackName = useId();
  const inputName = name ?? fallbackName;
  const controlled = value !== undefined;
  const [internalValue, setInternalValue] = useState(defaultValue);
  const currentValue = controlled ? value : internalValue;

  useEffect(() => {
    if (!controlled) setInternalValue(defaultValue);
  }, [controlled, defaultValue]);

  function change(next: string) {
    const normalized = fromSelectValue(next);
    if (!controlled) setInternalValue(normalized);
    onValueChange?.(normalized);
  }

  return (
    <div className={className}>
      {name ? <input type="hidden" name={inputName} value={currentValue} /> : null}
      <Select value={toSelectValue(currentValue)} onValueChange={change} disabled={disabled}>
        <SelectTrigger className={triggerClassName} aria-label={ariaLabel}>
          <SelectValue placeholder={placeholder} />
        </SelectTrigger>
        <SelectContent>
          {options.map((option) => (
            <SelectItem
              key={option.value || EMPTY_VALUE}
              value={toSelectValue(option.value)}
              disabled={option.disabled}
            >
              {option.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}
