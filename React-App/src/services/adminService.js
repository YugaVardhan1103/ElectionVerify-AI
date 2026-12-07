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

export async function updateUserStatus(userId, accountStatus) {
  return request(`/users/${userId}/status`, {
    method: "PATCH",
    body: JSON.stringify({ accountStatus }),
  });
}

export async function deleteUser(userId) {
  return request(`/users/${userId}`, {
    method: "DELETE",
  });
}

export async function listAdvisories(limit = 30) {
  return request(`/advisories?limit=${limit}`);
}

export async function createAdvisory({ title, message, severity = "info" }) {
  return request("/advisories", {
    method: "POST",
    body: JSON.stringify({ title, message, severity }),
  });
}

export async function deleteAdvisory(advisoryId) {
  return request(`/advisories/${advisoryId}`, {
    method: "DELETE",
  });
}
