import type { OfferDraft } from '../../shared/storage';
import type {
  ApplicationSource,
  CreateApplicationPayload,
  ExtractedJobOffer,
  InitialApplicationStatus,
  WorkMode,
} from '../../shared/types';
import { createInputField } from '../components/inputField';
import { createPrimaryButton } from '../components/primaryButton';
import { createSelectField } from '../components/selectField';
import { createTextareaField } from '../components/textareaField';
import { createToast } from '../components/toast';

const USER_ICON_SVG = `
  <svg aria-hidden="true" class="h-4 w-4 shrink-0 text-on-surface-variant" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8">
    <circle cx="12" cy="8" r="4" />
    <path d="M5 20a7 7 0 0 1 14 0" />
  </svg>
`;

const REFRESH_ICON_SVG = `
  <svg aria-hidden="true" class="h-3.5 w-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2">
    <path d="M21 12a9 9 0 1 1-2.64-6.36" />
    <path d="M21 3v6h-6" />
  </svg>
`;

const SOURCE_OPTIONS = [
  { value: 'justjoin', label: 'justjoin.it' },
  { value: 'nofluff', label: 'nofluffjobs.com' },
  { value: 'pracuj', label: 'pracuj.pl' },
  { value: 'linkedin', label: 'linkedin.com' },
  { value: 'other', label: 'Other' },
] as const;

const WORK_MODE_OPTIONS = [
  { value: 'remote', label: 'Remote' },
  { value: 'hybrid', label: 'Hybrid' },
  { value: 'office', label: 'Office' },
  { value: 'unknown', label: 'Unknown' },
] as const;

const CURRENCY_OPTIONS = [
  { value: '', label: '-' },
  { value: 'PLN', label: 'PLN' },
  { value: 'EUR', label: 'EUR' },
  { value: 'USD', label: 'USD' },
  { value: 'GBP', label: 'GBP' },
] as const;

const STATUS_OPTIONS = [
  { value: 'saved', label: 'Saved' },
  { value: 'applied', label: 'Applied' },
] as const;

export interface OfferViewOptions {
  userEmail: string;
  onLogout: () => Promise<void>;
  onRescan: () => Promise<void>;
  onDraftChange: (draft: OfferDraft) => void;
  onSave: (payload: CreateApplicationPayload) => Promise<string>;
}

export interface OfferViewComponent {
  element: HTMLElement;
  populate: (offer: ExtractedJobOffer) => void;
  populateFromDraft: (draft: OfferDraft) => void;
  setBadge: (label: string) => void;
  showError: (message: string) => void;
}

function parseOptionalInt(raw: string): number | null {
  const trimmed = raw.trim();

  if (trimmed === '') {
    return null;
  }

  const parsed = Number.parseInt(trimmed, 10);

  return Number.isNaN(parsed) ? null : parsed;
}

function formatMethodBadge(method: ExtractedJobOffer['method']): string {
  if (method === 'json-ld') {
    return 'JSON-LD';
  }

  if (method === 'semantic-dom') {
    return 'DOM';
  }

  return 'Fallback';
}

export function createOfferView(options: OfferViewOptions): OfferViewComponent {
  let currentOfferUrl = '';

  const section = document.createElement('section');
  section.className = 'bg-surface';

  const header = document.createElement('header');
  header.className =
    'flex items-center justify-between gap-2 border-b border-outline-variant/60 bg-surface-low px-3.5 py-2';

  const userInfo = document.createElement('div');
  userInfo.className = 'flex min-w-0 items-center gap-2';
  userInfo.innerHTML = USER_ICON_SVG;

  const emailEl = document.createElement('span');
  emailEl.textContent = options.userEmail;
  emailEl.className = 'truncate text-[13px] font-medium text-on-surface';
  userInfo.append(emailEl);

  const logoutBtn = document.createElement('button');
  logoutBtn.type = 'button';
  logoutBtn.textContent = 'Logout';
  logoutBtn.className =
    'shrink-0 cursor-pointer rounded-lg border border-outline-variant bg-surface px-3 py-1 text-[12px] font-medium text-on-surface transition-colors duration-100 hover:bg-surface-low focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary';
  logoutBtn.addEventListener('click', () => {
    void options.onLogout();
  });

  header.append(userInfo, logoutBtn);

  const toolbar = document.createElement('div');
  toolbar.className =
    'flex items-center justify-between gap-2 border-b border-outline-variant/60 px-3.5 py-2';

  const rescanBtn = document.createElement('button');
  rescanBtn.type = 'button';
  rescanBtn.className =
    'inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-primary px-3 py-1 text-[12px] font-semibold text-on-primary transition-colors duration-100 hover:bg-primary-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:opacity-60';
  rescanBtn.innerHTML = `${REFRESH_ICON_SVG}<span>Rescan</span>`;
  rescanBtn.addEventListener('click', () => {
    rescanBtn.disabled = true;
    void options.onRescan().finally(() => {
      rescanBtn.disabled = false;
    });
  });

  const badgeWrap = document.createElement('div');
  badgeWrap.className = 'flex items-center gap-1.5 text-[12px] text-on-surface-variant';

  const sourceCaption = document.createElement('span');
  sourceCaption.textContent = 'Source:';

  const badgeEl = document.createElement('span');
  badgeEl.textContent = 'Scanning...';
  badgeEl.setAttribute('aria-live', 'polite');
  badgeEl.className =
    'rounded-full border border-outline-variant bg-surface-low px-2.5 py-0.5 font-mono text-[11px] font-medium text-on-surface';

  badgeWrap.append(sourceCaption, badgeEl);
  toolbar.append(rescanBtn, badgeWrap);

  const form = document.createElement('form');
  form.className = 'flex flex-col gap-2 p-3';

  const companyField = createInputField({
    id: 'offer-company',
    label: 'Company',
    placeholder: 'Acme Labs',
    required: true,
    prominent: true,
  });

  const positionField = createInputField({
    id: 'offer-position',
    label: 'Position',
    placeholder: 'Junior PHP Developer',
    required: true,
    prominent: true,
  });

  const rowSourceMode = document.createElement('div');
  rowSourceMode.className = 'grid grid-cols-2 gap-2';

  const sourceField = createSelectField({
    id: 'offer-source',
    label: 'Source',
    options: SOURCE_OPTIONS,
    initialValue: 'other',
  });

  const workModeField = createSelectField({
    id: 'offer-work-mode',
    label: 'Work Mode',
    options: WORK_MODE_OPTIONS,
    initialValue: 'unknown',
  });

  rowSourceMode.append(sourceField.element, workModeField.element);

  const salaryFieldset = document.createElement('fieldset');
  salaryFieldset.className =
    'm-0 rounded-[10px] border border-outline-variant bg-surface-low/60 px-2 pb-2 pt-1';

  const salaryLegend = document.createElement('legend');
  salaryLegend.textContent = 'Salary';
  salaryLegend.className = 'px-1 text-[11px] font-medium text-on-surface-variant';

  const salaryGrid = document.createElement('div');
  salaryGrid.className = 'grid grid-cols-[1fr_1fr_84px] gap-2';

  const salaryMinField = createInputField({
    id: 'offer-salary-min',
    label: 'Min',
    type: 'number',
    placeholder: '12000',
  });
  salaryMinField.input.min = '0';

  const salaryMaxField = createInputField({
    id: 'offer-salary-max',
    label: 'Max',
    type: 'number',
    placeholder: '16000',
  });
  salaryMaxField.input.min = '0';

  const currencyField = createSelectField({
    id: 'offer-currency',
    label: 'Currency',
    options: CURRENCY_OPTIONS,
    initialValue: '',
  });

  salaryGrid.append(salaryMinField.element, salaryMaxField.element, currencyField.element);
  salaryFieldset.append(salaryLegend, salaryGrid);

  const statusField = createSelectField({
    id: 'offer-status',
    label: 'Status',
    options: STATUS_OPTIONS,
    initialValue: 'saved',
  });

  const notesField = createTextareaField({
    id: 'offer-notes',
    label: 'Notes',
    placeholder: 'Optional: B2B, hourly rate, tech stack...',
    rows: 2,
  });

  const toast = createToast();
  const saveButton = createPrimaryButton('Save Application', 'submit');

  const emitDraft = (): void => {
    options.onDraftChange({
      url: currentOfferUrl,
      company: companyField.getValue(),
      position: positionField.getValue(),
      source: sourceField.getValue() as ApplicationSource,
      workMode: workModeField.getValue() as WorkMode,
      salaryMin: salaryMinField.getValue(),
      salaryMax: salaryMaxField.getValue(),
      currency: currencyField.getValue(),
      status: statusField.getValue() as InitialApplicationStatus,
      notes: notesField.getValue(),
    });
  };

  form.addEventListener('input', emitDraft);
  form.addEventListener('change', emitDraft);

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    toast.hide();
    saveButton.setLoading(true, 'Saving...');

    const rawCurrency = currencyField.getValue().trim().toUpperCase();
    const rawNotes = notesField.getValue().trim();

    const payload: CreateApplicationPayload = {
      company: companyField.getValue().trim(),
      position: positionField.getValue().trim(),
      url: currentOfferUrl !== '' ? currentOfferUrl : null,
      source: sourceField.getValue() as ApplicationSource,
      work_mode: workModeField.getValue() as WorkMode,
      salary_min: parseOptionalInt(salaryMinField.getValue()),
      salary_max: parseOptionalInt(salaryMaxField.getValue()),
      currency: rawCurrency !== '' ? rawCurrency : null,
      status: statusField.getValue() as InitialApplicationStatus,
      notes: rawNotes !== '' ? rawNotes : null,
    };

    void options
      .onSave(payload)
      .then((successMessage) => {
        if (successMessage !== '') {
          toast.show('success', successMessage);
        }
      })
      .catch((error: unknown) => {
        const message =
          error instanceof Error ? error.message : 'Failed to save application. Please try again.';
        toast.show('error', message);
      })
      .finally(() => {
        saveButton.setLoading(false);
      });
  });

  form.append(
    companyField.element,
    positionField.element,
    rowSourceMode,
    salaryFieldset,
    statusField.element,
    notesField.element,
    toast.element,
    saveButton.element,
  );

  section.append(header, toolbar, form);

  return {
    element: section,
    populate: (offer: ExtractedJobOffer) => {
      currentOfferUrl = offer.url;
      companyField.setValue(offer.company);
      positionField.setValue(offer.position);
      sourceField.setValue(offer.source);
      workModeField.setValue(offer.workMode);
      salaryMinField.setValue(offer.salaryMin !== null ? String(offer.salaryMin) : '');
      salaryMaxField.setValue(offer.salaryMax !== null ? String(offer.salaryMax) : '');
      currencyField.setValue(offer.currency ?? '');
      statusField.setValue('saved');
      notesField.setValue('');
      badgeEl.textContent = formatMethodBadge(offer.method);
    },
    populateFromDraft: (draft: OfferDraft) => {
      currentOfferUrl = draft.url;
      companyField.setValue(draft.company);
      positionField.setValue(draft.position);
      sourceField.setValue(draft.source);
      workModeField.setValue(draft.workMode);
      salaryMinField.setValue(draft.salaryMin);
      salaryMaxField.setValue(draft.salaryMax);
      currencyField.setValue(draft.currency);
      statusField.setValue(draft.status);
      notesField.setValue(draft.notes);
      badgeEl.textContent = 'Draft';
    },
    setBadge: (label: string) => {
      badgeEl.textContent = label;
    },
    showError: (message: string) => {
      toast.show('error', message);
    },
  };
}
