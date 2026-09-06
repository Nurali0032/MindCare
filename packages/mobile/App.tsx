import type { JSX } from 'react';
import { useMemo } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import {
  DEFAULT_QUERY_STALE_TIME_MS,
  QUERY_RETRY_COUNT,
} from './constants';
import { isRetryableApiError } from './api/client';
import { RootNavigator } from './navigation/RootNavigator';

export default function App(): JSX.Element {
  const queryClient = useMemo(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            retry: (failureCount, error) =>
              failureCount < QUERY_RETRY_COUNT &&
              isRetryableApiError(error),
            staleTime: DEFAULT_QUERY_STALE_TIME_MS,
          },
        },
      }),
    [],
  );

  return (
    <SafeAreaProvider>
      <QueryClientProvider client={queryClient}>
        <RootNavigator />
      </QueryClientProvider>
    </SafeAreaProvider>
  );
}
