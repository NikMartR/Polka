import { useState } from "react";
import { api } from "./api.js";

export default function Login({ onLogin }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [sending, setSending] = useState(false);

  async function send(path) {
    if (!email.includes("@")) {
      setError("Введите правильную почту");
      return;
    }
    if (password.length < 6) {
      setError("Пароль должен быть не короче 6 символов");
      return;
    }
    setError("");
    setSending(true);
    try {
      onLogin(await api("POST", path, { email, password }));
    } catch (e) {
      setError(e.message);
      setSending(false);
    }
  }

  function handleSubmit(event) {
    event.preventDefault();
    send("/login");
  }

  return (
    <form className="box" onSubmit={handleSubmit} noValidate>
      <h1>Вход</h1>
      <label>
        Почта
        <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
      </label>
      <label>
        Пароль
        <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} />
      </label>
      {error && <p className="error">{error}</p>}
      <button type="submit" disabled={sending}>
        Войти
      </button>{" "}
      <button type="button" disabled={sending} onClick={() => send("/register")}>
        Зарегистрироваться
      </button>
    </form>
  );
}
