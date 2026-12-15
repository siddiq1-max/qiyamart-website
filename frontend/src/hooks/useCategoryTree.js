import { useState, useEffect, useCallback } from 'react';
import api from '../services/api';

// Main categories with their active subcategories, shared by the home and shop pages.
// Cached for a short time so switching pages does not refetch every time.
const CACHE_MS = 60 * 1000;
let cache = null;
let cacheAt = 0;
let inflight = null;

const loadTree = (force = false) => {
  if (!force && cache && Date.now() - cacheAt < CACHE_MS) return Promise.resolve(cache);
  if (!force && inflight) return inflight;

  inflight = api
    .get('/catalog/categories/', { params: { tree: true } })
    .then((res) => {
      const data = Array.isArray(res.data) ? res.data : res.data?.results || [];
      cache = data;
      cacheAt = Date.now();
      return data;
    })
    .finally(() => {
      inflight = null;
    });
  return inflight;
};

export function useCategoryTree() {
  const [categories, setCategories] = useState(cache || []);
  const [loading, setLoading] = useState(!cache);
  const [error, setError] = useState(null);

  useEffect(() => {
    let alive = true;
    loadTree(false)
      .then((data) => {
        if (!alive) return;
        setCategories(data);
        setError(null);
      })
      .catch(() => alive && setError('Could not load categories.'))
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, []);

  const reload = useCallback(() => {
    setLoading(true);
    setError(null);
    return loadTree(true)
      .then((data) => setCategories(data))
      .catch(() => setError('Could not load categories.'))
      .finally(() => setLoading(false));
  }, []);

  return { categories, loading, error, reload };
}