// Social data layer: typed calls to the friends, circles, invites, discovery
// and notifications endpoints, query keys and small hooks. Types come from
// the API's zod schemas in @finly/validation.
import type {
  BlockList,
  CircleActivityPage,
  CircleCreate,
  CircleCreated,
  CircleDetail,
  CircleInviteCreate,
  CircleInviteCreated,
  CircleInviteList,
  CircleInvitePreview,
  CircleInviteRedeemResult,
  CircleList,
  CircleMemberList,
  CircleMembersAddResult,
  CircleUpdate,
  ContactDiscoveryStatus,
  ContactMatchResult,
  FriendLinkCreated,
  FriendLinkPreview,
  FriendList,
  FriendRequestList,
  FriendRequestResult,
  NotificationList,
  ReportReason,
  SocialPrivacy,
  SocialPrivacyPatch,
  UserCard,
} from '@finly/validation';
import { useQuery, useQueryClient } from '@tanstack/react-query';

import { api } from '@/lib/api';
import { useSocketEvent } from '@/lib/socket';
import { useAuthStore } from '@/stores/auth';

const enc = encodeURIComponent;

export const socialKeys = {
  friends: ['friends'] as const,
  requests: ['friend-requests'] as const,
  blocks: ['blocks'] as const,
  privacy: ['social', 'privacy'] as const,
  user: (id: string) => ['users', id] as const,
  circles: (includeArchived = false) => ['circles', { includeArchived }] as const,
  circle: (id: string) => ['circles', id] as const,
  members: (id: string) => ['circles', id, 'members'] as const,
  activity: (id: string) => ['circles', id, 'feed'] as const,
  invites: (id: string) => ['circles', id, 'invites'] as const,
  notifications: ['notifications'] as const,
  unread: ['notifications', 'unread'] as const,
  preferences: ['notification-preferences'] as const,
  discovery: ['contact-discovery'] as const,
};

export const socialApi = {
  // friends
  friends: () => api.get<FriendList>('/v1/friends'),
  removeFriend: (userId: string) => api.delete(`/v1/friends/${enc(userId)}`, { idempotencyKey: true }),
  requests: () => api.get<FriendRequestList>('/v1/friend-requests'),
  sendRequest: (target: { userId: string } | { username: string }) => api.post<FriendRequestResult>('/v1/friend-requests', target, { idempotencyKey: true }),
  acceptRequest: (id: string) => api.post<FriendRequestResult>(`/v1/friend-requests/${enc(id)}/accept`, undefined, { idempotencyKey: true }),
  declineRequest: (id: string) => api.post(`/v1/friend-requests/${enc(id)}/decline`, undefined, { idempotencyKey: true }),
  cancelRequest: (id: string) => api.post(`/v1/friend-requests/${enc(id)}/cancel`, undefined, { idempotencyKey: true }),
  userByUsername: (username: string) => api.get<UserCard>(`/v1/users/by-username/${enc(username)}`),
  user: (id: string) => api.get<UserCard>(`/v1/users/${enc(id)}`),
  createFriendLink: () => api.post<FriendLinkCreated>('/v1/friend-links', undefined, { idempotencyKey: true }),
  revokeFriendLinks: () => api.post('/v1/friend-links/revoke-all', undefined, { idempotencyKey: true }),
  previewFriendLink: (token: string) => api.post<FriendLinkPreview>('/v1/friend-links/preview', { token }),
  redeemFriendLink: (token: string) => api.post<FriendRequestResult>('/v1/friend-links/redeem', { token }, { idempotencyKey: true }),
  blocks: () => api.get<BlockList>('/v1/blocks'),
  block: (userId: string) => api.post('/v1/blocks', { userId }, { idempotencyKey: true }),
  unblock: (userId: string) => api.delete(`/v1/blocks/${enc(userId)}`, { idempotencyKey: true }),
  report: (input: { targetType: 'user' | 'circle'; targetId: string; reason: ReportReason; detail?: string; block?: boolean }) =>
    api.post<{ id: string }>('/v1/abuse-reports', input, { idempotencyKey: true }),
  privacy: () => api.get<SocialPrivacy>('/v1/social/privacy'),
  updatePrivacy: (patch: SocialPrivacyPatch) => api.patch<SocialPrivacy>('/v1/social/privacy', patch, { idempotencyKey: true }),
  // discovery
  discoveryStatus: () => api.get<ContactDiscoveryStatus>('/v1/contact-discovery'),
  discoveryConsent: () => api.post<ContactDiscoveryStatus>('/v1/contact-discovery/consent', undefined, { idempotencyKey: true }),
  discoveryWithdraw: () => api.delete<ContactDiscoveryStatus>('/v1/contact-discovery/consent', { idempotencyKey: true }),
  matchContacts: (phones: string[]) => api.post<ContactMatchResult>('/v1/contact-discovery/matches', { phones }),
  // circles
  circles: (includeArchived = false) => api.get<CircleList>('/v1/circles', { query: { includeArchived } }),
  circle: (id: string) => api.get<CircleDetail>(`/v1/circles/${enc(id)}`),
  createCircle: (input: CircleCreate, idempotencyKey: string) => api.post<CircleCreated>('/v1/circles', input, { idempotencyKey }),
  updateCircle: (id: string, input: CircleUpdate) => api.patch<CircleDetail>(`/v1/circles/${enc(id)}`, input, { idempotencyKey: true }),
  archiveCircle: (id: string) => api.post<CircleDetail>(`/v1/circles/${enc(id)}/archive`, undefined, { idempotencyKey: true }),
  unarchiveCircle: (id: string) => api.post<CircleDetail>(`/v1/circles/${enc(id)}/unarchive`, undefined, { idempotencyKey: true }),
  transferOwnership: (id: string, userId: string) => api.post<CircleDetail>(`/v1/circles/${enc(id)}/transfer-ownership`, { userId }, { idempotencyKey: true }),
  members: (id: string) => api.get<CircleMemberList>(`/v1/circles/${enc(id)}/members`),
  addMembers: (id: string, userIds: string[]) => api.post<CircleMembersAddResult>(`/v1/circles/${enc(id)}/members`, { userIds }, { idempotencyKey: true }),
  setRole: (id: string, userId: string, role: 'admin' | 'member') => api.patch(`/v1/circles/${enc(id)}/members/${enc(userId)}`, { role }, { idempotencyKey: true }),
  removeMember: (id: string, userId: string) => api.delete(`/v1/circles/${enc(id)}/members/${enc(userId)}`, { idempotencyKey: true }),
  approveMember: (id: string, userId: string) => api.post(`/v1/circles/${enc(id)}/members/${enc(userId)}/approve`, undefined, { idempotencyKey: true }),
  rejectMember: (id: string, userId: string) => api.post(`/v1/circles/${enc(id)}/members/${enc(userId)}/reject`, undefined, { idempotencyKey: true }),
  leaveCircle: (id: string) => api.post(`/v1/circles/${enc(id)}/leave`, undefined, { idempotencyKey: true }),
  activity: (id: string, cursor?: string) => api.get<CircleActivityPage>(`/v1/circles/${enc(id)}/activity`, { query: { cursor, limit: 30 } }),
  // invites
  invites: (id: string) => api.get<CircleInviteList>(`/v1/circles/${enc(id)}/invites`),
  createInvite: (id: string, input: CircleInviteCreate) => api.post<CircleInviteCreated>(`/v1/circles/${enc(id)}/invites`, input, { idempotencyKey: true }),
  revokeInvite: (id: string, inviteId: string) => api.post(`/v1/circles/${enc(id)}/invites/${enc(inviteId)}/revoke`, undefined, { idempotencyKey: true }),
  previewInvite: (token: string, signedIn: boolean) => api.post<CircleInvitePreview>('/v1/circle-invites/preview', { token }, { auth: signedIn }),
  redeemInvite: (token: string) => api.post<CircleInviteRedeemResult>('/v1/circle-invites/redeem', { token }, { idempotencyKey: true }),
  // notifications
  notifications: (cursor?: string) => api.get<NotificationList>('/v1/notifications', { query: { cursor, limit: 30 } }),
  unreadCount: () => api.get<{ unreadCount: number }>('/v1/notifications/unread-count'),
  markRead: (id: string) => api.post(`/v1/notifications/${enc(id)}/read`),
  markAllRead: () => api.post('/v1/notifications/read-all'),
  preferences: () => api.get<{ items: { category: string; inApp: boolean; push: boolean }[] }>('/v1/notification-preferences'),
  setPreference: (p: { category: string; inApp: boolean; push: boolean }) => api.put('/v1/notification-preferences', p),
  registerPushToken: (token: string) => api.put('/v1/notifications/push-token', { provider: 'expo', token }),
  unregisterPushToken: () => api.delete('/v1/notifications/push-token'),
};

const signedInSelector = (s: { status: string }) => s.status === 'signedIn';

export function useFriends() {
  const signedIn = useAuthStore(signedInSelector);
  return useQuery({ queryKey: socialKeys.friends, queryFn: socialApi.friends, enabled: signedIn });
}

export function useFriendRequests() {
  const signedIn = useAuthStore(signedInSelector);
  return useQuery({ queryKey: socialKeys.requests, queryFn: socialApi.requests, enabled: signedIn });
}

export function useCircles(includeArchived = false) {
  const signedIn = useAuthStore(signedInSelector);
  return useQuery({ queryKey: socialKeys.circles(includeArchived), queryFn: () => socialApi.circles(includeArchived), enabled: signedIn });
}

export function useCircle(id: string | undefined) {
  return useQuery({ queryKey: socialKeys.circle(id ?? ''), queryFn: () => socialApi.circle(id ?? ''), enabled: Boolean(id) });
}

export function useCircleMembers(id: string) {
  return useQuery({ queryKey: socialKeys.members(id), queryFn: () => socialApi.members(id), enabled: Boolean(id) });
}

/**
 * Unread notification count, refreshed by the notification:new socket event.
 * Also applies the server's `invalidate { keys }` hints (TanStack Query keys)
 * while mounted (the Beranda widget and the Circle tab mount it).
 */
export function useUnreadCount() {
  const signedIn = useAuthStore(signedInSelector);
  const queryClient = useQueryClient();
  useSocketEvent('notification:new', () => {
    void queryClient.invalidateQueries({ queryKey: socialKeys.notifications });
  });
  useSocketEvent<{ keys?: unknown }>('invalidate', (payload) => {
    if (!Array.isArray(payload?.keys)) return;
    for (const key of payload.keys) if (Array.isArray(key)) void queryClient.invalidateQueries({ queryKey: key as unknown[] });
  });
  return useQuery({ queryKey: socialKeys.unread, queryFn: socialApi.unreadCount, enabled: signedIn, refetchInterval: 60_000 });
}

/** Refetch circle data when the server says a circle changed. */
export function useCircleRealtime(circleId: string) {
  const queryClient = useQueryClient();
  useSocketEvent<{ circleId?: string }>('circle:updated', (payload) => {
    if (payload?.circleId === circleId) void queryClient.invalidateQueries({ queryKey: socialKeys.circle(circleId) });
  });
  useSocketEvent<{ circleId?: string }>('activity:new', (payload) => {
    if (payload?.circleId === circleId) void queryClient.invalidateQueries({ queryKey: socialKeys.activity(circleId) });
  });
}

/** Invalidate everything social after a mutation (cheap: small lists). */
export function invalidateSocial(queryClient: ReturnType<typeof useQueryClient>, circleId?: string) {
  void queryClient.invalidateQueries({ queryKey: ['circles'] });
  void queryClient.invalidateQueries({ queryKey: socialKeys.friends });
  void queryClient.invalidateQueries({ queryKey: socialKeys.requests });
  if (circleId) void queryClient.invalidateQueries({ queryKey: socialKeys.circle(circleId) });
}
