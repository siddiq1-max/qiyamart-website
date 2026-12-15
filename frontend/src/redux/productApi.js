import { createApi, fetchBaseQuery } from '@reduxjs/toolkit/query/react';

const API_BASE_URL = import.meta.env.VITE_API_URL || 'https://api.qiyammart.com/api/v1';

export const productApi = createApi({
  reducerPath: 'productApi',
  baseQuery: fetchBaseQuery({ baseUrl: `${API_BASE_URL}/catalog/` }),
  endpoints: (builder) => ({
    getProducts: builder.query({
      query: ({ page = 1, search = '', category = '', ordering = '' }) => 
        `products/?page=${page}&search=${search}&category__slug=${category}&ordering=${ordering}`,
      serializeQueryArgs: ({ endpointName, queryArgs }) => {
        return `${endpointName}-${queryArgs.search}-${queryArgs.category}-${queryArgs.ordering}`;
      },
      merge: (currentCache, newItems) => {
        currentCache.results.push(...newItems.results);
        currentCache.next = newItems.next;
      },
      forceRefetch({ currentArg, previousArg }) {
        return currentArg?.page !== previousArg?.page;
      },
    }),
  }),
});

export const { useGetProductsQuery } = productApi;