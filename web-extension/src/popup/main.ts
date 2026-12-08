import '@fontsource/instrument-sans/400.css';
import '@fontsource/instrument-sans/500.css';
import '@fontsource/instrument-sans/600.css';
import '@fontsource/mulish/600.css';
import '@fontsource/mulish/700.css';
import '@fontsource/spline-sans-mono/500.css';
import './index.css';

import { ApiError, createApplication, login, logout, register } from '../shared/api';
import {
  clearAuthSession,
  clearOfferDraft,
  DEFAULT_API_BASE_URL,
  getApiBaseUrl,
  getAuthSession,
  getOfferDraft,
  setApiBaseUrl,
  setAuthSession,
  setOfferDraft,
} from '../shared/storage';
import type { AuthSession, ExtractedJobOffer } from '../shared/types';
import { createLoginView } from './views/loginView';
import { createOfferView, type OfferViewComponent } from './views/offerView';
import { createRegisterView } from './views/registerView';

declare global {
  interface Window {
    JobTrackerContent?: {
      extractCurrentPageOffer: () => Promise<ExtractedJobOffer>;
    };
  }
}

type AuthMode = 'login' | 'register';

let currentApiUrl = DEFAULT_API_BASE_URL;
let currentSession: AuthSession | null = null;
let authMode: AuthMode = 'login';

function formatApiError(error: unknown): string {
  if (error instanceof ApiError) {
    const fieldMessages = Object.values(error.fieldErrors).flat();

    if (fieldMessages.length > 0) {
      return fieldMessages.join(' ');
    }

    return error.message;
  }

  return 'Unexpected error occurred.';
}

async function getActiveTab(): Promise<chrome.tabs.Tab | null> {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });

  return tab ?? null;
}

async function extractFromTab(tabId: number): Promise<ExtractedJobOffer | null> {
  await chrome.scripting.executeScript({
    target: { tabId },
    files: ['content.js'],
  });

  const [execution] = await chrome.scripting.executeScript({
    target: { tabId },
    func: () => window.JobTrackerContent?.extractCurrentPageOffer() ?? null,
  });

  return (execution?.result as ExtractedJobOffer | null) ?? null;
}

async function loadOfferIntoView(offerView: OfferViewComponent, forceRescan = false): Promise<void> {
  const tab = await getActiveTab();
  const activeUrl = tab?.url ?? '';

  if (!forceRescan && activeUrl !== '') {
    const draft = await getOfferDraft();

    if (draft !== null && draft.url === activeUrl) {
      offerView.populateFromDraft(draft);
      return;
    }
  }

  offerView.setBadge('Scanning...');

  if (tab?.id === undefined) {
    offerView.setBadge('Manual');
    return;
  }

  try {
    const offer = await extractFromTab(tab.id);

    if (offer === null) {
      offerView.setBadge('Manual');
      return;
    }

    offerView.populate(offer);
  } catch {
    offerView.setBadge('Manual');
  }
}

function render(root: HTMLElement, loginError: string | null = null): void {
  if (currentSession !== null) {
    const activeSession = currentSession;

    const offerView = createOfferView({
      userEmail: activeSession.user.email,
      onLogout: async () => {
        try {
          await logout(currentApiUrl, activeSession.token);
        } catch {
          // Clear local session even if token is already invalid or server is unreachable
        }

        await Promise.all([clearAuthSession(), clearOfferDraft()]);
        currentSession = null;
        authMode = 'login';
        render(root);
      },
      onRescan: async () => {
        await clearOfferDraft();
        await loadOfferIntoView(offerView, true);
      },
      onDraftChange: (draft) => {
        void setOfferDraft(draft);
      },
      onSave: async (payload) => {
        try {
          const created = await createApplication(currentApiUrl, activeSession.token, payload);
          await clearOfferDraft();
          return `Application saved successfully. (#${created.id})`;
        } catch (error) {
          if (error instanceof ApiError && error.status === 401) {
            await clearAuthSession();
            currentSession = null;
            authMode = 'login';
            render(root, 'Session expired. Please log in again.');
            return '';
          }

          throw new Error(formatApiError(error));
        }
      },
    });

    root.replaceChildren(offerView.element);
    void loadOfferIntoView(offerView);
    return;
  }

  if (authMode === 'register') {
    const registerView = createRegisterView({
      initialApiUrl: currentApiUrl,
      onRegister: async (rawApiUrl, name, email, password, passwordConfirmation) => {
        try {
          currentApiUrl = await setApiBaseUrl(rawApiUrl);
          const session = await register(
            currentApiUrl,
            name,
            email,
            password,
            passwordConfirmation,
          );
          await setAuthSession(session);
          currentSession = session;
          render(root);
        } catch (error) {
          throw new Error(formatApiError(error));
        }
      },
      onGoToLogin: () => {
        authMode = 'login';
        render(root);
      },
    });

    root.replaceChildren(registerView);
    return;
  }

  const loginView = createLoginView({
    initialApiUrl: currentApiUrl,
    initialError: loginError,
    onLogin: async (rawApiUrl, email, password) => {
      try {
        currentApiUrl = await setApiBaseUrl(rawApiUrl);
        const session = await login(currentApiUrl, email, password);
        await setAuthSession(session);
        currentSession = session;
        render(root);
      } catch (error) {
        throw new Error(formatApiError(error));
      }
    },
    onGoToRegister: () => {
      authMode = 'register';
      render(root);
    },
  });

  root.replaceChildren(loginView);
}

async function initPopup(): Promise<void> {
  const root = document.getElementById('root');

  if (root === null) {
    return;
  }

  const [storedUrl, storedSession] = await Promise.all([getApiBaseUrl(), getAuthSession()]);
  currentApiUrl = storedUrl;
  currentSession = storedSession;
  render(root);
}

void initPopup();
