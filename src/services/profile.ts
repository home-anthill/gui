import { commonApi } from './common';
import { Profile, ProfileTokenResponse } from '../models/profile';

export interface ActiveSession {
  id: string;
  clientType: 'web' | 'mobile';
  startedAt: string;
  lastRefreshedAt: string;
  expiresAt: string;
  sessionExpiresAt: string;
  current: boolean;
}

export const profileApi = commonApi.injectEndpoints({
  endpoints: builder => ({
    getProfile: builder.query<Profile, void>({
      query: () => ({
        url: `profile`
      }),
      providesTags: ['Profile']
    }),
    newProfileToken: builder.mutation<ProfileTokenResponse, string>({
      query: (id: string) => ({
        url: `profiles/${id}/tokens`,
        method: 'POST',
        body: {}
      })
    }),
    getSessions: builder.query<ActiveSession[], void>({
      query: () => 'sessions',
      keepUnusedDataFor: 0,
    }),
    revokeSessions: builder.mutation<void, string | undefined>({
      query: (id) => ({
        url: id ? `sessions/${encodeURIComponent(id)}` : 'sessions',
        method: 'DELETE',
      }),
    }),
    logout: builder.mutation<void, void>({
      query: () => ({
        url: 'oauth/logout',
        method: 'POST',
        credentials: 'include',
      })
    })
  })
})

// Export hooks for usage in functional components, which are
// auto-generated based on the defined endpoints
export const {
  useGetProfileQuery,
  useGetSessionsQuery,
  useRevokeSessionsMutation,
  useNewProfileTokenMutation,
  useLogoutMutation
} = profileApi
