export interface TextareaFieldOptions {
  id: string;
  label: string;
  placeholder?: string;
  rows?: number;
}

export interface TextareaFieldComponent {
  element: HTMLLabelElement;
  getValue: () => string;
  setValue: (value: string) => void;
}

export function createTextareaField(options: TextareaFieldOptions): TextareaFieldComponent {
  const container = document.createElement('label');
  container.htmlFor = options.id;
  container.className =
    'flex flex-col gap-0.5 rounded-[10px] border border-outline-variant bg-surface px-3 py-1.5 transition-colors duration-100 focus-within:border-primary focus-within:ring-1 focus-within:ring-primary';

  const labelText = document.createElement('span');
  labelText.textContent = options.label;
  labelText.className =
    'text-[11px] font-medium leading-[14px] tracking-[0.1px] text-on-surface-variant';

  const textarea = document.createElement('textarea');
  textarea.id = options.id;
  textarea.rows = options.rows ?? 2;
  textarea.placeholder = options.placeholder ?? '';
  textarea.className =
    'w-full resize-none bg-transparent font-sans text-[13.5px] font-normal leading-[18px] text-on-surface outline-none placeholder:text-outline';

  container.append(labelText, textarea);

  return {
    element: container,
    getValue: () => textarea.value,
    setValue: (value: string) => {
      textarea.value = value;
    },
  };
}
