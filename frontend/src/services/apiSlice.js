import { createApi, fetchBaseQuery } from '@reduxjs/toolkit/query/react';
import { refreshAccessToken } from './api';

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'https://api.qiyammart.com/api/v1';

const rawBaseQuery = fetchBaseQuery({
  baseUrl: API_BASE_URL,
  prepareHeaders: (headers, { getState }) => {
    const token = localStorage.getItem('access_token') || getState().auth.token;
    if (token && token !== 'null' && token !== 'undefined' && token.trim() !== '') {
      headers.set('authorization', `Bearer ${token}`);
    }
    return headers;
  },
});

const baseQueryWithReauth = async (args, api, extraOptions) => {
  let result = await rawBaseQuery(args, api, extraOptions);
  if (result.error?.status === 401) {
    const newToken = await refreshAccessToken();
    if (newToken) {
      result = await rawBaseQuery(args, api, extraOptions);
    }
  }
  return result;
};

export const apiSlice = createApi({
  reducerPath: 'api',
  baseQuery: baseQueryWithReauth,
  tagTypes: ['Analytics', 'Products', 'Orders', 'User', 'Cart'],
  endpoints: (builder) => ({
    getAdminAnalytics: builder.query({
      query: () => 'v1/adminpanel/analytics/',
      providesTags: ['Analytics'],
    }),
  }),
});

export const { useGetAdminAnalyticsQuery } = apiSlice;