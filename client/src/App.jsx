import { useState } from "react";
import { api, getSavedUser, saveUser } from "./api.js";
import Bookings from "./Bookings.jsx";
import Games from "./Games.jsx";
import Login from "./Login.jsx";

export default function App() {
  const [user, setUser] = useState(getSavedUser());
  const [page, setPage] = useState("games");

  function handleLogin(newUser) {
    saveUser(newUser);
    setUser(newUser);
    setPage("games");
  }

  async function handleLogout() {
    try {
      await api("POST", "/logout");
    } catch (e) {
      console.log(e.message);
    }
    saveUser(null);
    setUser(null);
    setPage("games");
  }

  return (
    <>
      <header>
        <b>Полка</b>
        <button onClick={() => setPage("games")}>Игры</button>
        {user && <button onClick={() => setPage("bookings")}>Мои брони</button>}
        {user && <button onClick={handleLogout}>Выйти</button>}
        {!user && <button onClick={() => setPage("login")}>Войти</button>}
        {user && <span>{user.email}</span>}
      </header>
      <main>
        {page === "games" && <Games user={user} />}
        {page === "bookings" && <Bookings />}
        {page === "login" && <Login onLogin={handleLogin} />}
      </main>
    </>
  );
}
