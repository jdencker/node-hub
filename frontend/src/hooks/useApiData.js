import { useCallback, useEffect, useState } from "react";

/**
 * Loading/error/data lifecycle for SIMPLE reads: fetch on mount, refetch when
 * the (memoized) fetcher changes, expose `refetch` for user-triggered
 * refreshes.
 *
 * Deliberately narrow: mutations, partial-failure fleet orchestration, and
 * multi-request flows keep their own policies at the call site — a generic
 * hook would only obscure them.
 */
export function useApiData(fetcher) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const refetch = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setData(await fetcher());
    } catch (fetchError) {
      setError(fetchError);
    } finally {
      setLoading(false);
    }
  }, [fetcher]);

  useEffect(() => {
    refetch();
  }, [refetch]);

  return { data, loading, error, refetch };
}
