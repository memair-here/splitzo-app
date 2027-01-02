import {registerSW} from 'virtual:pwa-register';

export type AppUpdateState =
  | 'idle'
  | 'checking'
  | 'up-to-date'
  | 'update-available'
  | 'updating'
  | 'offline'
  | 'unsupported';

type Listener = (state: AppUpdateState) => void;

let registrationRef: ServiceWorkerRegistration | null = null;
let updateSWFn: ((reloadPage?: boolean) => Promise<void>) | null = null;
let currentState: AppUpdateState = 'idle';
let initialized = false;
const listeners = new Set<Listener>();

function emit(next: AppUpdateState): void {
  currentState = next;
  listeners.forEach((listener) => listener(next));
}

export function getAppUpdateState(): AppUpdateState {
  return currentState;
}

export function subscribeAppUpdate(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function initAppUpdateListener(): void {
  if (initialized || typeof window === 'undefined') return;
  initialized = true;

  if (!('serviceWorker' in navigator)) {
    emit('unsupported');
    return;
  }

  updateSWFn = registerSW({
    immediate: true,
    onNeedRefresh() {
      emit('update-available');
    },
    onRegisteredSW(_swUrl, registration) {
      if (!registration) return;
      registrationRef = registration;

      if (registration.waiting) {
        emit('update-available');
      }

      registration.addEventListener('updatefound', () => {
        const installing = registration.installing;
        if (!installing) return;
        installing.addEventListener('statechange', () => {
          if (
            installing.state === 'installed' &&
            navigator.serviceWorker.controller
          ) {
            emit('update-available');
          }
        });
      });
    },
  });
}

export async function checkForAppUpdate(): Promise<AppUpdateState> {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) {
    emit('unsupported');
    return 'unsupported';
  }

  if (!navigator.onLine) {
    emit('offline');
    return 'offline';
  }

  if (currentState === 'update-available') {
    return 'update-available';
  }

  emit('checking');

  try {
    const reg =
      registrationRef ?? (await navigator.serviceWorker.getRegistration()) ?? null;
    if (!reg) {
      emit('up-to-date');
      return 'up-to-date';
    }
    registrationRef = reg;

    await reg.update();

    if (reg.waiting) {
      emit('update-available');
      return 'update-available';
    }

    if (reg.installing) {
      const becameReady = await new Promise<boolean>((resolve) => {
        const worker = reg.installing;
        if (!worker) {
          resolve(false);
          return;
        }
        const timer = window.setTimeout(() => resolve(false), 6000);
        const onState = () => {
          if (worker.state === 'installed') {
            window.clearTimeout(timer);
            worker.removeEventListener('statechange', onState);
            resolve(Boolean(navigator.serviceWorker.controller));
          } else if (worker.state === 'redundant') {
            window.clearTimeout(timer);
            worker.removeEventListener('statechange', onState);
            resolve(false);
          }
        };
        worker.addEventListener('statechange', onState);
      });

      if (becameReady || reg.waiting) {
        emit('update-available');
        return 'update-available';
      }
    }

    emit('up-to-date');
    return 'up-to-date';
  } catch {
    const fallback: AppUpdateState = navigator.onLine ? 'up-to-date' : 'offline';
    emit(fallback);
    return fallback;
  }
}

export async function applyAppUpdate(): Promise<void> {
  emit('updating');
  try {
    if (updateSWFn) {
      await updateSWFn(true);
      return;
    }
    const reg =
      registrationRef ?? (await navigator.serviceWorker.getRegistration()) ?? null;
    if (reg?.waiting) {
      reg.waiting.postMessage({type: 'SKIP_WAITING'});
      window.setTimeout(() => window.location.reload(), 300);
      return;
    }
    window.location.reload();
  } catch {
    window.location.reload();
  }
}
