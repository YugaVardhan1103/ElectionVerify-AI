import { request } from "./api.js";

export async function listUsers(page = 1, limit = 50) {
  return request(`/users?page=${page}&limit=${limit}`);
}

export async function updateUserRole(userId, role) {
  return request(`/users/${userId}/role`, {
    method: "PATCH",
    body: JSON.stringify({ role }),
  });
}
