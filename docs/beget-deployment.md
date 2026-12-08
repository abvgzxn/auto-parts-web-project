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

## Результат миграции и очистка legacy

Beget Blog полностью заменил прежнюю VPS-инфраструктуру. В репозитории больше
нет VPS deploy-скриптов, Caddy/systemd-конфигураций или production-команд для
`/var/www`, `current` symlink и `next start`. Действующий путь — только
`scripts/beget/` и workflow `.github/workflows/ci.yml`.

При миграции были зафиксированы следующие обязательные настройки:

- `BEGET_HOST`, `BEGET_USER` и `BEGET_WEB_ROOT` — GitHub **Repository Variables**,
  не Secrets.
- `BEGET_WEB_ROOT` не содержит завершающий `/`.
- `.wellcar-manifest.sha256` — скрытый файл, поэтому artifact upload требует
  `include-hidden-files: true`.
- `SSH_KEY` нельзя задавать как `~/.ssh/wellcar-beget` через environment:
  Bash не раскрывает тильду внутри значения переменной. Нужно удалить override и
  использовать default `$HOME/.ssh/wellcar-beget` в deploy/rollback scripts.

Последний подтверждённый production deploy: `run-47403927478-1`. Резервные
копии и staged releases хранятся на Beget в `$HOME/.wellcar`; эту директорию и
резервные копии нельзя удалять во время очистки репозитория.

## Диагностика

- `SSH key file not found`: проверьте, что `SSH_KEY` не содержит нераскрытую
  тильду; в CI путь должен браться из `$HOME`.
- `Invalid static artifact` или manifest mismatch: проверьте, что build создал
  `out/.wellcar-manifest.sha256`, а upload/download artifact сохраняет hidden
  files.
- `known_hosts` или host key error: проверьте `BEGET_KNOWN_HOSTS` и совпадение
  записи с `BEGET_HOST`; не используйте `ssh-keyscan` и не отключайте
  `StrictHostKeyChecking`.
- `Invalid BEGET_WEB_ROOT`: используйте точный абсолютный путь Beget без
  завершающего `/`, например `/home/c/cyntaxl9/well-car.ru/public_html`.
- `active release changed; refusing rollback`: между deploy и rollback уже
  появился новый релиз. Не обходите защиту; сначала проверьте active state.
- `backup not found`: остановите повторные операции и проверьте
  `$HOME/.wellcar/backups/<BACKUP_ID>` read-only способом.

## Secrets для ручного удаления

После подтверждения владельцем, что старый VPS и его доступы больше не нужны,
удалите вручную устаревшие GitHub Secrets:

- `WELLCAR_SSH_KEY`
- `WELLCAR_KNOWN_HOSTS`
- `WELLCAR_HOST`
- `WELLCAR_USER`

Не удаляйте действующие `BEGET_SSH_KEY` и `BEGET_KNOWN_HOSTS`. Секреты и
Variables не изменяются этим репозиторием автоматически.

## Controlled CMS publication

The normal baseline behavior remains the default for pull requests, feature
branches, main pushes, and ordinary manual runs. CMS mode is available only from
`main` through a manual `workflow_dispatch` with:

```text
cms_mode=cms
approved_content_sha=<40-character SHA from wellcar-content/main>
```

The CMS checks job uses the `content-ingestion-production` Environment, which is
restricted to `main` and contains only the read-only
`WELLCAR_CONTENT_READ_TOKEN`. It checks out `wellcar-content` by the exact
approved SHA with persisted credentials disabled, validates and ingests the
content, writes verified source/content provenance, and runs the same lint,
typecheck, Beget, build, manifest, and E2E checks as the trusted PoC.

The `production` Environment remains the only job with Beget deployment
credentials. A final freshness job resolves `wellcar-content/main` again,
compares it with the approved SHA and artifact identity, and verifies the
manifest before the production deploy job starts. The deploy job then uses the
existing production concurrency, backup, manifest, smoke-test, and protected
rollback path. It does not accept CMS content from a PoC branch.

The final freshness check and remote publication are not an atomic transaction.
If `wellcar-content/main` changes after the last GitHub API check, the release
may still be published with the already-approved SHA. This bounded race window
is documented rather than hidden; the next controlled run must use the new
approved SHA. The remote lock still prevents concurrent releases and stale
rollback over a newer active release.

### CMS publication checklist

Before each CMS run, confirm all four approved banner files in the private
`wellcar-content` repository. Confirm their titles, descriptions, alt text, and
referenced image paths. Remove test content and do not use a test commit as an
approved SHA. An incomplete package is rejected; it is not completed from
baseline.

The source file is `content/hero/banner.json` and must contain exactly these
fields:

```text
title
description
desktopImage
mobileImage
imageAlt
```

The current tracked production baseline is the comparison reference:

```text
title: Автомобильные аккумуляторы
description: Аккумуляторы для всех моделей легковых автомобилей, а также для квадроциклов и снегоходов
desktopImage: /images/hero/batteries-banner.webp
mobileImage: /images/hero/batteries-mobile-v2.webp
imageAlt: Красные автомобильные аккумуляторы FB
```

The approved private content must reference the agreed production images under
`public/images/hero/`. The validator then copies only the referenced files into
the generated CMS namespace; it must not include the PoC fixture names or the
test title.

The approved content SHA must be recorded separately and supplied as
`approved_content_sha`. If `wellcar-content/main` changes after approval, the
workflow refuses to publish. The production deploy itself creates the backup;
the release is not accepted until production smoke tests and the post-publish
manifest check pass.

The static artifact contains only the intended public export. It must not
contain `content-repository/`, private repository metadata, credentials,
development admin configuration, or test-only CMS payload. Logs must contain
SHA and status information only, never private JSON or image contents.
