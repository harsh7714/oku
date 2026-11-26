import { SERVER_URL } from './serverUrl';

// New private object-storage media uses a stable backend route. Older records
// may contain an absolute URL or a relative local /uploads/... path.
export function getMediaUrl(mediaPath) {
  if (!mediaPath) return '';
  if (typeof mediaPath === 'object') mediaPath = mediaPath.url;
  if (!mediaPath) return '';
  if (/^https?:\/\//i.test(mediaPath)) return mediaPath;
  return `${SERVER_URL}${mediaPath}`;
}

// Shared avatar resolver: any user-shaped object with a profilePicture, or
// a plain generic silhouette (Instagram-style) when none is set.
export function getAvatarUrl(user) {
  return user?.profilePicture
    ? getMediaUrl(user.profilePicture)
    : '/default-avatar.svg';
}
