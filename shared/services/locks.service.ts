import api from "./api";

export function unlock(roomId: string) {
  return api.post(`/locks/${roomId}/unlock/`);
}

export function lock(roomId: string) {
  return api.post(`/locks/${roomId}/lock/`);
}

export function getStatus(roomId: string) {
  return api.get(`/locks/${roomId}/status/`);
}

export function getAccessLogs(roomId: string) {
  return api.get(`/locks/${roomId}/access-logs/`);
}
