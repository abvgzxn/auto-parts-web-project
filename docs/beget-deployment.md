# CI/CD и эксплуатация Beget

Wellcar публикуется как Next.js Static Export. На Beget не запускаются Node.js,
`next start`, systemd или серверный image optimizer. Document root остаётся
`/home/c/cyntaxl9/well-car.ru/public_html/`; переключение document root через
симлинк не предполагается и не подтверждено Beget.

## CI

Job `checks` выполняет `npm ci`, ESLint, TypeScript, build, проверяет ключевые
файлы `out/` и запускает Playwright на статическом сервере. Затем `out/`
получает `.wellcar-manifest.sha256` с SHA-256 всех файлов и загружается как
artifact с SHA коммита. Job `deploy` скачивает этот artifact и не пересобирает
сайт. Перед публикацией проверяется, что SHA всё ещё является HEAD ветки
`main`. Deploy разрешён только push или ручному запуску на `main`; concurrency
`wellcar-production` исключает одновременные deploy.

## Доступы GitHub

Repository Variables: `BEGET_HOST=cyntaxl9.beget.tech`,
`BEGET_USER=cyntaxl9`, `BEGET_WEB_ROOT=/home/c/cyntaxl9/well-car.ru/public_html`.
`BEGET_WEB_ROOT` должен указывать именно на этот каталог и не должен иметь
завершающий `/`.

Repository Secrets:

- `BEGET_SSH_KEY` — отдельный Ed25519 deploy-ключ, только для CI.
- `BEGET_KNOWN_HOSTS` — точная host key строка для `cyntaxl9.beget.tech`.

Владелец создаёт отдельную пару ключей без passphrase для CI, добавляет только
public key в SSH-доступ Beget и сохраняет private key в `BEGET_SSH_KEY`.
Персональный ключ и alias `wellcar` в CI не используются. Workflow требует
`StrictHostKeyChecking=yes` и не применяет `ssh-keyscan`.

## Read-only preflight Beget

После настройки Variables и SSH-доступа можно проверить окружение без изменения
`public_html`:

```bash
export BEGET_HOST=cyntaxl9.beget.tech
export BEGET_USER=cyntaxl9
export BEGET_WEB_ROOT=/home/c/cyntaxl9/well-car.ru/public_html
export SSH_KEY="$HOME/.ssh/wellcar-beget-ci"
ssh -i "$SSH_KEY" -o IdentitiesOnly=yes -o StrictHostKeyChecking=yes \
  -o BatchMode=yes "$BEGET_USER@$BEGET_HOST" \
  'command -v rsync flock find sort tail cut rm sha256sum cmp mktemp sed && rsync --version | sed -n "1p"'
```

Команда только читает PATH и версию rsync. Она не создаёт каталоги и не
изменяет сайт.

## Ручная публикация

```bash
npm ci
npm run lint
npm run typecheck
npm run build
export BEGET_HOST=cyntaxl9.beget.tech
export BEGET_USER=cyntaxl9
export BEGET_WEB_ROOT=/home/c/cyntaxl9/well-car.ru/public_html
export SSH_KEY="$HOME/.ssh/wellcar-beget-ci"
export COMMIT_SHA="$(git rev-parse HEAD)"
export DEPLOY_ID="manual-$(date -u +%Y%m%d-%H%M%S)"
bash scripts/beget/deploy.sh out
```

CI создаёт manifest после build и E2E. Скрипт загружает готовый `out/` в
уникальный staging и проверяет manifest на Beget до изменения сайта. State
хранится в `$HOME/.wellcar`, вне `public_html`. Сначала копируются ресурсы,
затем HTML, XML и Next.js payload, а cleanup старых файлов выполняется после
этого. Это не является полностью атомарной публикацией: document root не
переключается через symlink. Старые hashed-ресурсы сохраняются до завершения
публикации и ограниченно сохраняются в предыдущих staged releases.

Финальный `rsync --delete-delay` ограничен проверенным `public_html` и
сохраняет `.well-known/`, `.htaccess`, `.user.ini`, `php.ini`.

## Backup и rollback

Перед публикацией текущий сайт сохраняется в `$HOME/.wellcar/backups/<id>`.
`DEPLOY_ID` уникален для запуска GitHub Actions (`run_id` и `run_attempt` должны
использоваться при ручной интеграции). Перезапись backup запрещена. Хранятся
пять backup и пять staged release. При ошибке финальной синхронизации скрипт
пытается восстановить созданный backup:

```bash
bash scripts/beget/rollback.sh BACKUP_ID
```

Автоматический rollback вызывается CI только после успешной публикации и
провала production smoke-тестов. Перед ним проверяется, что активен именно
релиз текущей попытки; если уже опубликован более новый релиз, rollback
отказывается выполнять операцию. После восстановления CI повторяет smoke-тесты.
Откат использует общий lock и не требует symlink document root. Если backup
отсутствует или восстановление прервано, deploy нужно остановить и проверить
состояние вручную.

## GitHub Environment

Рекомендуется создать Environment `production`, назначить его job `deploy` и
включить required reviewers для первого запуска. Secrets и Variables менять не
нужно. Environment protection доступен в публичных репозиториях GitHub Free;
для приватного репозитория доступность required reviewers зависит от тарифа и
настроек организации. До подтверждения владельцем первый запуск можно
разрешить только после read-only preflight и проверки backup/rollback на Beget.

## Устаревшее, пока не удалять

- `scripts/server/deploy.sh`, `scripts/server/test_deploy.py`, `scripts/server/README.md` — старый VPS-путь с Git, Node.js, systemd и `current` symlink.
- Старые серверные компоненты: unit `wellcar`, `/var/www/wellcar-deploy`, root-owned wrapper, alias `github-wellcar`, серверный deploy key и sudo rule для restart.
- Старые GitHub Secrets `WELLCAR_SSH_KEY`, `WELLCAR_KNOWN_HOSTS`, `WELLCAR_HOST`, `WELLCAR_USER`.

Удалять их можно только после подтверждения, что старый VPS больше не нужен.
