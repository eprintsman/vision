# API

All scene and profile endpoints require:

```http
Authorization: Bearer <token>
```

## Auth

- `POST /api/auth/register` - create a user by nickname, email and password.
- `POST /api/auth/login` - sign in by nickname or email.
- `POST /api/auth/logout` - delete current session token.
- `GET /api/auth/me` - return current user.

## Profile

- `GET /api/profile` - return current user profile.
- `PUT /api/profile` - update nickname or email.

## Scenes

- `GET /api/scenes` - list current user's scenes.
- `POST /api/scenes` - create a scene.
- `GET /api/scenes/{scene_id}` - return a scene owned by current user.
- `PUT /api/scenes/{scene_id}` - update a scene owned by current user.
- `DELETE /api/scenes/{scene_id}` - delete a scene owned by current user.
- `POST /api/scenes/import` - import a scene into current user's account.
- `GET /api/scenes/{scene_id}/export` - export a saved scene.

`POST /api/export` remains as a compatibility endpoint for exporting an unsaved scene payload.
