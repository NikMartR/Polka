import secrets
import sqlite3
from datetime import date

from flask import Flask, g, jsonify, request
from werkzeug.security import check_password_hash, generate_password_hash

app = Flask(__name__)
app.json.ensure_ascii = False

DB_FILE = "polka.db"
CATEGORIES = ["семейная", "стратегия", "для компании"]


def get_db():
    if "db" not in g:
        g.db = sqlite3.connect(DB_FILE)
        g.db.row_factory = sqlite3.Row
    return g.db


@app.teardown_appcontext
def close_db(error):
    if "db" in g:
        g.db.close()


def create_tables():
    db = sqlite3.connect(DB_FILE)
    db.executescript("""
        CREATE TABLE IF NOT EXISTS users (
            id INTEGER PRIMARY KEY,
            email TEXT UNIQUE,
            password TEXT,
            is_admin INTEGER DEFAULT 0,
            token TEXT
        );
        CREATE TABLE IF NOT EXISTS games (
            id INTEGER PRIMARY KEY,
            title TEXT,
            category TEXT,
            players TEXT
        );
        CREATE TABLE IF NOT EXISTS bookings (
            id INTEGER PRIMARY KEY,
            game_id INTEGER,
            user_id INTEGER,
            start_date TEXT,
            end_date TEXT
        );
    """)
    if db.execute("SELECT COUNT(*) FROM games").fetchone()[0] == 0:
        db.executemany(
            "INSERT INTO games (title, category, players) VALUES (?, ?, ?)",
            [
                ("Каркассон", "семейная", "2-5"),
                ("Билет на поезд", "семейная", "2-5"),
                ("Колонизаторы", "стратегия", "3-4"),
                ("Терраформирование Марса", "стратегия", "1-5"),
                ("Кодовые имена", "для компании", "4-8"),
                ("Диксит", "для компании", "3-6"),
            ],
        )
        db.execute(
            "INSERT INTO users (email, password, is_admin) VALUES (?, ?, 1)",
            ("admin@polka.test", generate_password_hash("admin123")),
        )
    db.commit()
    db.close()


def error(message, status):
    return jsonify(error=message), status


def get_text(name):
    data = request.get_json(silent=True)
    value = data.get(name) if isinstance(data, dict) else None
    return value.strip() if isinstance(value, str) else ""


def current_user():
    token = request.headers.get("Authorization", "")
    if not token:
        return None
    return get_db().execute("SELECT * FROM users WHERE token = ?", (token,)).fetchone()


def start_session(user_id):
    db = get_db()
    token = secrets.token_hex(16)
    db.execute("UPDATE users SET token = ? WHERE id = ?", (token, user_id))
    db.commit()
    user = db.execute("SELECT * FROM users WHERE id = ?", (user_id,)).fetchone()
    return jsonify(token=token, email=user["email"], is_admin=bool(user["is_admin"]))


@app.post("/api/register")
def register():
    email = get_text("email").lower()
    password = get_text("password")
    if "@" not in email:
        return error("Введите правильную почту", 400)
    if len(password) < 6:
        return error("Пароль должен быть не короче 6 символов", 400)

    db = get_db()
    if db.execute("SELECT id FROM users WHERE email = ?", (email,)).fetchone():
        return error("Такая почта уже зарегистрирована", 409)
    cursor = db.execute(
        "INSERT INTO users (email, password) VALUES (?, ?)",
        (email, generate_password_hash(password)),
    )
    return start_session(cursor.lastrowid)


@app.post("/api/login")
def login():
    email = get_text("email").lower()
    user = get_db().execute("SELECT * FROM users WHERE email = ?", (email,)).fetchone()
    if user is None or not check_password_hash(user["password"], get_text("password")):
        return error("Неверная почта или пароль", 401)
    return start_session(user["id"])


@app.post("/api/logout")
def logout():
    user = current_user()
    if user:
        db = get_db()
        db.execute("UPDATE users SET token = NULL WHERE id = ?", (user["id"],))
        db.commit()
    return jsonify(ok=True)


@app.get("/api/games")
def list_games():
    search = request.args.get("search", "").strip().lower()
    category = request.args.get("category", "")
    today = date.today().isoformat()

    result = []
    for game in get_db().execute("SELECT * FROM games ORDER BY title").fetchall():
        if search not in game["title"].lower():
            continue
        if category and game["category"] != category:
            continue
        busy = get_db().execute(
            """SELECT start_date, end_date FROM bookings
               WHERE game_id = ? AND end_date >= ? ORDER BY start_date""",
            (game["id"], today),
        ).fetchall()
        result.append({**dict(game), "busy": [dict(row) for row in busy]})
    return jsonify(result)


@app.post("/api/games")
def add_game():
    user = current_user()
    if user is None or not user["is_admin"]:
        return error("Добавлять игры может только администратор", 403)

    title, category, players = get_text("title"), get_text("category"), get_text("players")
    if not title or not players:
        return error("Заполните название и число игроков", 400)
    if category not in CATEGORIES:
        return error("Выберите категорию из списка", 400)

    db = get_db()
    db.execute(
        "INSERT INTO games (title, category, players) VALUES (?, ?, ?)",
        (title, category, players),
    )
    db.commit()
    return jsonify(ok=True), 201


@app.post("/api/bookings")
def add_booking():
    user = current_user()
    if user is None:
        return error("Сначала войдите в аккаунт", 401)

    try:
        start = date.fromisoformat(get_text("start_date"))
        end = date.fromisoformat(get_text("end_date"))
    except ValueError:
        return error("Выберите обе даты", 400)
    if start < date.today():
        return error("Дата начала уже прошла", 400)
    if end < start:
        return error("Дата возврата раньше даты начала", 400)
    if (end - start).days >= 14:
        return error("Игру можно взять не больше чем на 14 дней", 400)

    game_id = request.get_json().get("game_id")
    db = get_db()
    # защита от одновременной брони
    db.execute("BEGIN IMMEDIATE")
    if not db.execute("SELECT id FROM games WHERE id = ?", (game_id,)).fetchone():
        return error("Такой игры нет", 404)
    # пересечение дат
    taken = db.execute(
        "SELECT id FROM bookings WHERE game_id = ? AND start_date <= ? AND end_date >= ?",
        (game_id, end.isoformat(), start.isoformat()),
    ).fetchone()
    if taken:
        return error("Игра уже занята на эти даты", 409)

    db.execute(
        "INSERT INTO bookings (game_id, user_id, start_date, end_date) VALUES (?, ?, ?, ?)",
        (game_id, user["id"], start.isoformat(), end.isoformat()),
    )
    db.commit()
    return jsonify(ok=True), 201


@app.get("/api/bookings")
def my_bookings():
    user = current_user()
    if user is None:
        return error("Сначала войдите в аккаунт", 401)
    rows = get_db().execute(
        """SELECT bookings.id, games.title, start_date, end_date
           FROM bookings JOIN games ON games.id = bookings.game_id
           WHERE user_id = ? ORDER BY start_date""",
        (user["id"],),
    ).fetchall()
    return jsonify([dict(row) for row in rows])


@app.delete("/api/bookings/<int:booking_id>")
def cancel_booking(booking_id):
    user = current_user()
    if user is None:
        return error("Сначала войдите в аккаунт", 401)
    db = get_db()
    cursor = db.execute(
        "DELETE FROM bookings WHERE id = ? AND user_id = ?", (booking_id, user["id"])
    )
    db.commit()
    if cursor.rowcount == 0:
        return error("Бронь не найдена", 404)
    return jsonify(ok=True)


create_tables()

if __name__ == "__main__":
    app.run(port=8000)
