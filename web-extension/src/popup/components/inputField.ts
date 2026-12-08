const EYE_ICON_SVG = `
  <svg aria-hidden="true" class="h-[18px] w-[18px]" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8">
    <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z" />
    <circle cx="12" cy="12" r="3" />
  </svg>
`;

export interface InputFieldOptions {
  id: string;
  label: string;
  type?: 'text' | 'email' | 'password' | 'url' | 'number';
  placeholder?: string;
  required?: boolean;
  autoComplete?: string;
  prominent?: boolean;
}

export interface InputFieldComponent {
  element: HTMLDivElement;
  input: HTMLInputElement;
  getValue: () => string;
  setValue: (value: string) => void;
  resetVisibility: () => void;
}

export function createInputField(options: InputFieldOptions): InputFieldComponent {
  const type = options.type ?? 'text';
  const isPassword = type === 'password';

  const container = document.createElement('div');
  container.className =
    'flex items-center gap-2 rounded-[10px] border border-outline-variant bg-surface px-3 py-1.5 transition-colors duration-100 focus-within:border-primary focus-within:ring-1 focus-within:ring-primary';

  const labelEl = document.createElement('label');
  labelEl.htmlFor = options.id;
  labelEl.className = 'flex min-w-0 flex-1 flex-col gap-0.5';

  const labelText = document.createElement('span');
  labelText.textContent = options.label;
  labelText.className =
    'text-[11px] font-medium leading-[14px] tracking-[0.1px] text-on-surface-variant';

  const input = document.createElement('input');
  input.id = options.id;
  input.type = type;
  input.required = options.required ?? false;

  if (options.required) {
    input.setAttribute('aria-required', 'true');
  }

  if (options.placeholder) {
    input.placeholder = options.placeholder;
  }

  if (options.autoComplete) {
    input.autocomplete = options.autoComplete as AutoFill;
  }

  input.className = options.prominent
    ? 'w-full bg-transparent font-display text-[15px] font-semibold leading-5 text-on-surface outline-none placeholder:text-outline'
    : 'w-full bg-transparent font-sans text-[14px] font-medium leading-5 text-on-surface outline-none placeholder:text-outline';

  labelEl.append(labelText, input);
  container.append(labelEl);

  let toggleBtn: HTMLButtonElement | null = null;

  if (isPassword) {
    toggleBtn = document.createElement('button');
    toggleBtn.type = 'button';
    toggleBtn.setAttribute('aria-label', 'Show password');
    toggleBtn.setAttribute('aria-pressed', 'false');
    toggleBtn.className =
      'inline-flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-md text-on-surface-variant transition-colors duration-100 hover:bg-surface-low hover:text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary';
    toggleBtn.innerHTML = EYE_ICON_SVG;

    toggleBtn.addEventListener('click', () => {
      const revealing = input.type === 'password';
      input.type = revealing ? 'text' : 'password';
      toggleBtn?.setAttribute('aria-pressed', String(revealing));
      toggleBtn?.setAttribute('aria-label', revealing ? 'Hide password' : 'Show password');
    });

    container.append(toggleBtn);
  }

  return {
    element: container,
    input,
    getValue: () => input.value,
    setValue: (value: string) => {
      input.value = value;
    },
    resetVisibility: () => {
      if (isPassword) {
        input.type = 'password';
        toggleBtn?.setAttribute('aria-pressed', 'false');
        toggleBtn?.setAttribute('aria-label', 'Show password');
      }
    },
  };
}
