'use client';

import { useCallback, useEffect, useState } from 'react';
import { getHistory } from '../lib/history';
import { getCatalogue } from '../lib/catalogue';
import { getMeasures, getSettings, runMigration } from '../lib/data';
import { DATA_EVENT } from '../lib/sync';

/**
 * Read-only view of the stored data for the progress screens. Re-read after
 * a sync or when a screen calls reload().
 */
export function useData() {
  const [data, setData] = useState(null);
  const reload = useCallback(() => {
    setData({ history: getHistory(), catalogue: getCatalogue(), measures: getMeasures(), settings: getSettings() });
  }, []);
  useEffect(() => {
    runMigration();
    reload();
    window.addEventListener(DATA_EVENT, reload);
    return () => window.removeEventListener(DATA_EVENT, reload);
  }, [reload]);
  return { data, reload };
}

/** Query parameter read on the client (pages are static: no Suspense needed). */
export function useQueryParam(name) {
  const [value, setValue] = useState(undefined);
  useEffect(() => {
    setValue(new URLSearchParams(window.location.search).get(name));
  }, [name]);
  return value;
}
