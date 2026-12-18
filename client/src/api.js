export async function api(method, path, body) {
  const user = getSavedUser();
  let response;
  let data;
  try {
    response = await fetch("/api" + path, {
      method,
      headers: {
        "Content-Type": "application/json",
        Authorization: user ? user.token : "",
      },
      body: body ? JSON.stringify(body) : undefined,
    });
    data = await response.json();
  } catch {
    throw new Error("Сервер не отвечает. Проверьте, что он запущен.");
  }
  if (!response.ok) {
    throw new Error(data.error || "Ошибка сервера");
  }
  return data;
}

export function getSavedUser() {
  return JSON.parse(localStorage.getItem("user"));
}

export function saveUser(user) {
  if (user) localStorage.setItem("user", JSON.stringify(user));
  else localStorage.removeItem("user");
}
