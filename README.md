# Vision

Веб-приложение для построения и сохранения учебных 3D-чертежей. Проект разделен на backend и frontend, а текущая FastAPI-версия редактора отдается из `backend/app/static`.

## Структура

```text
backend/app/        FastAPI-приложение: routers, schemas, services, utils
backend/app/static/ Текущий рабочий веб-редактор, который отдает FastAPI
backend/data/       Локальное JSON-хранилище для прототипа
frontend/           Vite/Vue-клиентская часть
database/           SQL-инициализация PostgreSQL
docs/               Документация
```

## Backend

```bash
uv sync
uv run uvicorn backend.app.main:app --host 127.0.0.1 --port 8000
```

Совместимый старый путь тоже работает:

```bash
uv run uvicorn main:app --host 127.0.0.1 --port 8000
```

После запуска откройте:

```text
http://127.0.0.1:8000
```

## Frontend

```bash
cd frontend
npm install
npm run dev
```

## API

- `GET /api/health` - проверка сервиса.
- `POST /api/auth/register` - регистрация по никнейму, email и паролю.
- `POST /api/auth/login` - вход по никнейму или email.
- `GET /api/auth/me` - текущий пользователь.
- `POST /api/auth/logout` - выход из аккаунта.
- `GET /api/profile` - профиль текущего пользователя.
- `PUT /api/profile` - обновить никнейм или email профиля.
- `GET /api/scenes` - список сохраненных сцен текущего пользователя.
- `POST /api/scenes` - создать сцену.
- `POST /api/scenes/import` - импортировать сцену в аккаунт.
- `GET /api/scenes/{scene_id}` - получить сцену.
- `PUT /api/scenes/{scene_id}` - обновить сцену.
- `DELETE /api/scenes/{scene_id}` - удалить сцену.
- `GET /api/scenes/{scene_id}/export` - экспортировать сохраненную сцену.
- `POST /api/export` - совместимый экспорт несохраненного payload.

Запросы к профилю и сценам требуют заголовок `Authorization: Bearer <token>`.

## PostgreSQL в Docker

Через `docker-compose.yml` поднимаются два основных сервиса:

- `postgres` - реляционная база PostgreSQL с таблицами `users` и `projects`.
- `backend` - FastAPI-приложение, подключенное к базе через `DATABASE_URL`.

Создайте `.env` по образцу `.env.example`, затем запустите:

```bash
docker compose up --build -d
```

Проверка:

```bash
docker compose ps
docker compose logs -f backend
```

Резервная копия PostgreSQL:

```bash
docker compose exec postgres pg_dump -U vision -d vision -F c -f /tmp/vision.dump
docker cp vision-postgres-1:/tmp/vision.dump database/backups/vision.dump
```

Рабочий интерфейс и API публикуются контейнером Nginx на внешнем порту `80`.
FastAPI-контейнер backend доступен только внутри Docker-сети на порту `8000`,
а PostgreSQL не публикуется на хост. Контейнер Vite запускается отдельно только
для разработки:

```bash
docker compose --profile dev up frontend
```

В таблице `users` хранится профиль пользователя: логин (`nickname`), email и хеш пароля. В таблице `projects` хранится владелец проекта, имя проекта и JSON-конфиг сцены в поле `config`.
