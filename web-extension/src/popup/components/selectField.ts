const CHEVRON_SVG = `
  <svg aria-hidden="true" class="pointer-events-none h-4 w-4 shrink-0 text-on-surface-variant" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
    <path d="m6 9 6 6 6-6" />
  </svg>
`;

export interface SelectOption {
  value: string;
  label: string;
}

export interface SelectFieldOptions {
  id: string;
  label: string;
  options: readonly SelectOption[];
  initialValue?: string;
}

export interface SelectFieldComponent {
  element: HTMLDivElement;
  getValue: () => string;
  setValue: (value: string) => void;
}

export function createSelectField(options: SelectFieldOptions): SelectFieldComponent {
  const container = document.createElement('div');
  container.className =
    'flex items-center gap-1 rounded-[10px] border border-outline-variant bg-surface px-3 py-1.5 transition-colors duration-100 focus-within:border-primary focus-within:ring-1 focus-within:ring-primary';

  const labelEl = document.createElement('label');
  labelEl.htmlFor = options.id;
  labelEl.className = 'flex min-w-0 flex-1 flex-col gap-0.5';

  const labelText = document.createElement('span');
  labelText.textContent = options.label;
  labelText.className =
    'text-[11px] font-medium leading-[14px] tracking-[0.1px] text-on-surface-variant';

  const select = document.createElement('select');
  select.id = options.id;
  select.className =
    'w-full cursor-pointer appearance-none bg-transparent font-sans text-[14px] font-medium leading-5 text-on-surface outline-none';

  for (const opt of options.options) {
    const optionEl = document.createElement('option');
    optionEl.value = opt.value;
    optionEl.textContent = opt.label;
    select.append(optionEl);
  }

  if (options.initialValue !== undefined) {
    select.value = options.initialValue;
  }

  labelEl.append(labelText, select);

  const chevronWrap = document.createElement('span');
  chevronWrap.className = 'pointer-events-none flex items-center self-end pb-0.5';
  chevronWrap.innerHTML = CHEVRON_SVG;

  container.append(labelEl, chevronWrap);

  return {
    element: container,
    getValue: () => select.value,
    setValue: (value: string) => {
      const hasOption = Array.from(select.options).some((opt) => opt.value === value);
      if (hasOption) {
        select.value = value;
      }
    },
  };
}
