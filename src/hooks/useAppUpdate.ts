import {useCallback, useEffect, useState} from 'react';
import {
  type AppUpdateState,
  applyAppUpdate,
  checkForAppUpdate,
  getAppUpdateState,
  subscribeAppUpdate,
} from '../lib/pwaUpdate';

export function useAppUpdate() {
  const [status, setStatus] = useState<AppUpdateState>(() => getAppUpdateState());

  useEffect(() => {
    setStatus(getAppUpdateState());
    return subscribeAppUpdate(setStatus);
  }, []);

  const checkForUpdate = useCallback(async () => {
    return checkForAppUpdate();
  }, []);

  const applyUpdate = useCallback(async () => {
    return applyAppUpdate();
  }, []);

  return {
    status,
    version: typeof __APP_VERSION__ === 'string' ? __APP_VERSION__ : '2.1.0',
    buildDate: typeof __BUILD_DATE__ === 'string' ? __BUILD_DATE__ : '',
    checkForUpdate,
    applyUpdate,
  };
}
