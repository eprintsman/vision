# Стереометрия 3D

Веб-сервис на FastAPI для построения учебных 3D-чертежей: базовые тела,
точки, плоскости, подписи, редактирование координат и размеров в реальном
времени, экспорт сцены в JSON и PNG.

## Запуск

```bash
uv sync
uv run uvicorn main:app --host 127.0.0.1 --port 8000
```

После запуска откройте:

```text
http://127.0.0.1:8000
```

## API

- `GET /api/health` - проверка сервиса.
- `GET /api/scenes` - список сохраненных сцен.
- `POST /api/scenes` - создать сцену.
- `GET /api/scenes/{scene_id}` - получить сцену.
- `PUT /api/scenes/{scene_id}` - обновить сцену.
- `DELETE /api/scenes/{scene_id}` - удалить сцену.
- `POST /api/export` - подготовить JSON-экспорт сцены.
