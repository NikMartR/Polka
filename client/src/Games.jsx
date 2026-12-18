import { useEffect, useState } from "react";
import { api } from "./api.js";

const CATEGORIES = ["семейная", "стратегия", "для компании"];

export default function Games({ user }) {
  const [games, setGames] = useState([]);
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  async function loadGames() {
    setLoading(true);
    setError("");
    try {
      const params = new URLSearchParams({ search, category });
      setGames(await api("GET", "/games?" + params));
    } catch (e) {
      setError(e.message);
    }
    setLoading(false);
  }

  useEffect(() => {
    loadGames();
  }, [category]);

  function handleSearch(event) {
    event.preventDefault();
    loadGames();
  }

  return (
    <>
      <h1>Настольные игры</h1>
      <form className="search" onSubmit={handleSearch}>
        <input
          placeholder="Название игры"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <button>Найти</button>
        <select
          aria-label="Категория"
          value={category}
          onChange={(e) => setCategory(e.target.value)}
        >
          <option value="">все категории</option>
          {CATEGORIES.map((name) => (
            <option key={name}>{name}</option>
          ))}
        </select>
      </form>

      {loading && <p>Загрузка...</p>}
      {error && (
        <p className="error">
          {error} <button onClick={loadGames}>Повторить</button>
        </p>
      )}
      {!loading && !error && games.length === 0 && <p>Ничего не найдено</p>}
      {!error && games.map((game) => (
        <GameCard key={game.id} game={game} user={user} onBooked={loadGames} />
      ))}

      {user?.is_admin && <AddGame onAdded={loadGames} />}
    </>
  );
}

function GameCard({ game, user, onBooked }) {
  const [start, setStart] = useState("");
  const [end, setEnd] = useState("");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [sending, setSending] = useState(false);

  async function handleSubmit(event) {
    event.preventDefault();
    setError("");
    setSuccess("");
    if (!start || !end) {
      setError("Выберите обе даты");
      return;
    }
    if (end < start) {
      setError("Дата возврата раньше даты начала");
      return;
    }
    setSending(true);
    try {
      await api("POST", "/bookings", { game_id: game.id, start_date: start, end_date: end });
      setSuccess("Готово, игра забронирована");
      onBooked();
    } catch (e) {
      setError(e.message);
    }
    setSending(false);
  }

  return (
    <div className="box">
      <h2>{game.title}</h2>
      <p>
        {game.category}, игроков: {game.players}
      </p>
      {game.busy.length > 0 && (
        <p>
          Занята: {game.busy.map((b) => `${b.start_date} – ${b.end_date}`).join(", ")}
        </p>
      )}
      {user ? (
        <form onSubmit={handleSubmit}>
          с <input type="date" aria-label="Начало" value={start} onChange={(e) => setStart(e.target.value)} />{" "}
          по <input type="date" aria-label="Возврат" value={end} onChange={(e) => setEnd(e.target.value)} />{" "}
          <button disabled={sending}>{sending ? "Отправка..." : "Забронировать"}</button>
        </form>
      ) : (
        <p>Чтобы забронировать, войдите в аккаунт</p>
      )}
      {error && <p className="error">{error}</p>}
      {success && <p className="success">{success}</p>}
    </div>
  );
}

function AddGame({ onAdded }) {
  const [title, setTitle] = useState("");
  const [players, setPlayers] = useState("");
  const [category, setCategory] = useState(CATEGORIES[0]);
  const [error, setError] = useState("");

  async function handleSubmit(event) {
    event.preventDefault();
    setError("");
    if (!title.trim() || !players.trim()) {
      setError("Заполните название и число игроков");
      return;
    }
    try {
      await api("POST", "/games", { title, players, category });
      setTitle("");
      setPlayers("");
      onAdded();
    } catch (e) {
      setError(e.message);
    }
  }

  return (
    <form className="box" onSubmit={handleSubmit}>
      <h2>Добавить игру</h2>
      <label>
        Название
        <input value={title} onChange={(e) => setTitle(e.target.value)} />
      </label>
      <label>
        Игроков, например 2-4
        <input value={players} onChange={(e) => setPlayers(e.target.value)} />
      </label>
      <label>
        Категория новой игры
        <select value={category} onChange={(e) => setCategory(e.target.value)}>
          {CATEGORIES.map((name) => (
            <option key={name}>{name}</option>
          ))}
        </select>
      </label>
      {error && <p className="error">{error}</p>}
      <button>Добавить</button>
    </form>
  );
}
